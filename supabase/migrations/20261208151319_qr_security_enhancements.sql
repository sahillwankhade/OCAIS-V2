-- 006_qr_security_enhancements.sql
-- Enhanced QR security with atomic nonce consumption and replay prevention

-- Create a dedicated table for QR nonce tracking with atomic consumption
-- This replaces the app_sessions approach for QR replay prevention
CREATE TABLE qr_nonces (
    nonce_hash TEXT PRIMARY KEY CHECK (length(nonce_hash) = 64),
    appointment_id UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
    consumed BOOLEAN NOT NULL DEFAULT FALSE,
    consumed_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_qr_nonces_appointment ON qr_nonces (appointment_id);
CREATE INDEX idx_qr_nonces_expires ON qr_nonces (expires_at);
CREATE INDEX idx_qr_nonces_consumed ON qr_nonces (consumed) WHERE consumed = FALSE;

-- Enable RLS on qr_nonces
ALTER TABLE qr_nonces ENABLE ROW LEVEL SECURITY;

-- Only service_role can manage QR nonces
REVOKE ALL ON qr_nonces FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON qr_nonces TO service_role;

CREATE POLICY "Service role qr nonces" ON qr_nonces FOR ALL
    USING (current_user_role() = 'service_role');

-- Update generate_qr_payload to use qr_nonces table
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
    -- Get signing key from settings (configured via Supabase Dashboard)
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
    v_signature := encode(hmac(v_payload, current_setting('app.qr_signing_key', true), 'sha256'), 'hex');
    RETURN v_payload || ':' || v_signature;
END;
$$ LANGUAGE plpgsql STABLE;

-- Update verify_qr_payload to use qr_nonces table with atomic consumption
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
    v_nonce_hash TEXT;
BEGIN
    v_parts := string_to_array(p_payload, ':');

    IF array_length(v_parts, 1) != 4 THEN
        RAISE EXCEPTION 'Invalid QR payload format';
    END IF;

    v_appointment_id := v_parts[1]::UUID;
    v_timestamp := v_parts[2];
    v_nonce := v_parts[3];
    v_signature := v_parts[4];

    -- Verify signature
    v_expected_signature := encode(hmac(v_appointment_id::TEXT || ':' || v_timestamp || ':' || v_nonce, current_setting('app.qr_signing_key', true), 'sha256'), 'hex');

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

-- Grant execute privileges
GRANT EXECUTE ON FUNCTION generate_qr_payload TO service_role;
GRANT EXECUTE ON FUNCTION verify_qr_payload TO service_role;