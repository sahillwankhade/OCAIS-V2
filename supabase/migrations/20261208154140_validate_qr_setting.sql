-- 008_validate_qr_setting.sql
-- Validate QR signing key configuration

-- Create a function to validate QR signing key is properly configured
CREATE OR REPLACE FUNCTION validate_qr_signing_key()
RETURNS BOOLEAN AS $$
DECLARE
    v_key TEXT;
BEGIN
    v_key := current_setting('app.qr_signing_key', true);

    -- Check if key is set and has sufficient length (at least 32 bytes for HMAC-SHA256)
    IF v_key IS NULL OR v_key = '' THEN
        RAISE EXCEPTION 'QR signing key (app.qr_signing_key) is not configured. Set it via Supabase Dashboard or ALTER SYSTEM.';
    END IF;

    IF length(v_key) < 32 THEN
        RAISE EXCEPTION 'QR signing key must be at least 32 characters for HMAC-SHA256 security';
    END IF;

    RETURN TRUE;
END;
$$ LANGUAGE plpgsql STABLE;

-- Update generate_qr_payload to validate the signing key
CREATE OR REPLACE FUNCTION generate_qr_payload(
    p_appointment_id UUID,
    p_nonce TEXT DEFAULT NULL
)
RETURNS TEXT AS $$
DECLARE
    v_payload TEXT;
    v_signature TEXT;
    v_signing_key TEXT;
    v_nonce TEXT;
BEGIN
    -- Validate signing key is configured
    PERFORM validate_qr_signing_key();
    v_signing_key := current_setting('app.qr_signing_key', true);

    -- Use provided nonce or generate new one
    v_nonce := COALESCE(p_nonce, gen_random_uuid()::TEXT);

    -- Verify the appointment exists and is in a valid state
    IF NOT EXISTS (
        SELECT 1 FROM appointments
        WHERE id = p_appointment_id
        AND deleted_at IS NULL
        AND state IN ('BOOKED', 'CHECKED_IN')
    ) THEN
        RAISE EXCEPTION 'Invalid appointment for QR generation';
    END IF;

    -- Insert nonce record (atomic - will fail if nonce already exists)
    INSERT INTO qr_nonces (nonce_hash, appointment_id, expires_at)
    VALUES (encode(digest(v_nonce, 'sha256'), 'hex'), p_appointment_id, NOW() + interval '24 hours')
    ON CONFLICT (nonce_hash) DO NOTHING;

    v_payload := p_appointment_id::TEXT || ':' || EXTRACT(EPOCH FROM NOW())::TEXT || ':' || v_nonce;
    v_signature := encode(hmac(v_payload, v_signing_key, 'sha256'), 'hex');
    RETURN v_payload || ':' || v_signature;
END;
$$ LANGUAGE plpgsql STABLE;

-- Update verify_qr_payload to validate signing key
CREATE OR REPLACE FUNCTION verify_qr_payload(
    p_payload TEXT
)
RETURNS UUID AS $$
DECLARE
    v_parts TEXT[];
    v_appointment_id UUID;
    v_timestamp TEXT;
    v_nonce TEXT;
    v_signature TEXT;
    v_expected_signature TEXT;
    v_signing_key TEXT;
    v_nonce_hash TEXT;
BEGIN
    -- Validate signing key is configured
    PERFORM validate_qr_signing_key();
    v_signing_key := current_setting('app.qr_signing_key', true);

    v_parts := string_to_array(p_payload, ':');

    IF array_length(v_parts, 1) != 4 THEN
        RAISE EXCEPTION 'Invalid QR payload format';
    END IF;

    v_appointment_id := v_parts[1]::UUID;
    v_timestamp := v_parts[2];
    v_nonce := v_parts[3];
    v_signature := v_parts[4];

    -- Verify signature
    v_expected_signature := encode(hmac(v_appointment_id::TEXT || ':' || v_timestamp || ':' || v_nonce, v_signing_key, 'sha256'), 'hex');

    IF v_signature != v_expected_signature THEN
        RAISE EXCEPTION 'Invalid QR signature - possible tampering';
    END IF;

    -- Verify appointment is still valid
    IF NOT EXISTS (
        SELECT 1 FROM appointments
        WHERE id = v_appointment_id
        AND deleted_at IS NULL
        AND state IN ('BOOKED', 'CHECKED_IN')
    ) THEN
        RAISE EXCEPTION 'Appointment no longer valid for check-in';
    END IF;

    -- Atomic nonce consumption using UPDATE with WHERE clause
    v_nonce_hash := encode(digest(v_nonce, 'sha256'), 'hex');
    UPDATE qr_nonces
    SET consumed = TRUE,
        consumed_at = NOW()
    WHERE nonce_hash = v_nonce_hash
    AND consumed = FALSE
    AND expires_at > NOW()
    AND appointment_id = v_appointment_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'QR payload already used, expired, or invalid - possible replay attack';
    END IF;

    RETURN v_appointment_id;
END;
$$ LANGUAGE plpgsql;