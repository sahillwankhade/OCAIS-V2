-- 003_functions_and_triggers.sql
-- Database functions, triggers, and RPC procedures for OCAIS V2

-- ============================================================================
-- UPDATED_AT TRIGGERS (Auto-updating timestamps)
-- ============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Attach updated_at trigger to tables that need it
CREATE TRIGGER update_hospitals_updated_at BEFORE UPDATE ON hospitals
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_doctors_updated_at BEFORE UPDATE ON doctors
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_patients_updated_at BEFORE UPDATE ON patients
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_family_members_updated_at BEFORE UPDATE ON family_members
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_staff_accounts_updated_at BEFORE UPDATE ON staff_accounts
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_appointments_updated_at BEFORE UPDATE ON appointments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_doctor_schedules_updated_at BEFORE UPDATE ON doctor_schedules
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_hospital_devices_updated_at BEFORE UPDATE ON hospital_devices
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_digital_forms_updated_at BEFORE UPDATE ON digital_forms
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_prescriptions_updated_at BEFORE UPDATE ON prescriptions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_payments_updated_at BEFORE UPDATE ON payments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_notifications_updated_at BEFORE UPDATE ON notifications
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- UNIQUE CONSTRAINTS FOR DOUBLE-BOOKING PREVENTION
-- ============================================================================
-- Unique index for active appointments to prevent double-booking
-- Excludes COMPLETED/CANCELLED/NO_SHOW/SKIPPED states to allow historical token reuse
CREATE UNIQUE INDEX uq_appointments_active_token
    ON appointments (doctor_id, slot_date, token_number)
    WHERE deleted_at IS NULL
    AND state NOT IN ('COMPLETED', 'CANCELLED', 'NO_SHOW', 'SKIPPED');

-- ============================================================================
-- QR PAYLOAD GENERATION
-- ============================================================================
-- Generate signed QR payload for check-in with replay prevention
CREATE OR REPLACE FUNCTION generate_qr_payload(
    p_appointment_id UUID,
    p_nonce TEXT DEFAULT NULL
)
RETURNS TEXT AS $$
DECLARE
    v_payload TEXT;
    v_signature TEXT;
    v_signing_key TEXT := current_setting('app.qr_signing_key', true);
BEGIN
    -- Verify the appointment exists and is in a valid state
    IF NOT EXISTS (
        SELECT 1 FROM appointments
        WHERE id = p_appointment_id
        AND deleted_at IS NULL
        AND state IN ('BOOKED', 'CHECKED_IN')
    ) THEN
        RAISE EXCEPTION 'Invalid appointment for QR generation';
    END IF;

    v_payload := p_appointment_id::TEXT || ':' || EXTRACT(EPOCH FROM NOW())::TEXT || ':' || COALESCE(p_nonce, gen_random_uuid()::TEXT);
    v_signature := encode(hmac(v_payload, v_signing_key, 'sha256'), 'hex');
    RETURN v_payload || ':' || v_signature;
END;
$$ LANGUAGE plpgsql STABLE;

-- Verify QR payload with replay prevention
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
    v_signing_key TEXT := current_setting('app.qr_signing_key', true);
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
    v_expected_signature := encode(hmac(v_appointment_id::TEXT || ':' || v_timestamp || ':' || v_nonce, v_signing_key, 'sha256'), 'hex');

    IF v_signature != v_expected_signature THEN
        RAISE EXCEPTION 'Invalid QR signature - possible tampering';
    END IF;

    -- Check if already used (replay prevention via nonce tracking)
    IF EXISTS (
        SELECT 1 FROM app_sessions
        WHERE identity->>'qr_nonce' = v_nonce
        AND expires_at > NOW()
    ) THEN
        RAISE EXCEPTION 'QR payload already used - possible replay attack';
    END IF;

    -- Check appointment is still valid
    IF NOT EXISTS (
        SELECT 1 FROM appointments
        WHERE id = v_appointment_id
        AND deleted_at IS NULL
        AND state IN ('BOOKED', 'CHECKED_IN')
    ) THEN
        RAISE EXCEPTION 'Appointment no longer valid for check-in';
    END IF;

    RETURN v_appointment_id;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- SESSION VALIDATION FUNCTIONS
-- ============================================================================

CREATE OR REPLACE FUNCTION validate_staff_session(
    p_staff_id UUID
)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM app_sessions
        WHERE staff_id = p_staff_id
        AND expires_at > NOW()
    );
END;
$$ LANGUAGE plpgsql STABLE;

-- ============================================================================
-- RATE LIMITING FUNCTIONS
-- ============================================================================

CREATE OR REPLACE FUNCTION allow_auth_attempt(
    p_bucket TEXT,
    p_max_attempts INT DEFAULT 5,
    p_window_seconds INT DEFAULT 60
)
RETURNS BOOLEAN AS $$
DECLARE
    v_attempts INT;
BEGIN
    DELETE FROM auth_attempts WHERE expires_at <= NOW();

    INSERT INTO auth_attempts (bucket, attempts, expires_at)
    VALUES (p_bucket, 1, NOW() + (p_window_seconds || ' seconds')::INTERVAL)
    ON CONFLICT (bucket) DO UPDATE SET
        attempts = CASE
            WHEN auth_attempts.expires_at <= NOW() THEN 1
            ELSE LEAST(auth_attempts.attempts + 1, p_max_attempts + 1)
        END,
        expires_at = CASE
            WHEN auth_attempts.expires_at <= NOW() THEN NOW() + (p_window_seconds || ' seconds')::INTERVAL
            ELSE auth_attempts.expires_at
        END
    RETURNING attempts INTO v_attempts;

    RETURN v_attempts <= p_max_attempts;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION cleanup_expired_auth_attempts()
RETURNS INT AS $$
DECLARE
    v_deleted INT;
BEGIN
    DELETE FROM auth_attempts WHERE expires_at <= NOW();
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- WALK-IN CHECK-IN
-- ============================================================================

CREATE OR REPLACE FUNCTION claim_walk_in(
    p_doctor_id UUID,
    p_hospital_id UUID,
    p_full_name TEXT,
    p_age INT,
    p_gender gender_type,
    p_phone TEXT,
    p_notes TEXT DEFAULT NULL
)
RETURNS TABLE (
    patient_id UUID,
    appointment_id UUID,
    receipt TEXT,
    token_number INT
) AS $$
DECLARE
    v_patient_id UUID;
    v_appointment_id UUID;
    v_token_number INT;
    v_receipt TEXT;
    v_qr_payload TEXT;
BEGIN
    SELECT id INTO v_patient_id FROM patients
    WHERE phone = p_phone AND deleted_at IS NULL
    LIMIT 1;

    IF v_patient_id IS NULL THEN
        INSERT INTO patients (phone, full_name, age, gender, created_at, updated_at)
        VALUES (p_phone, p_full_name, p_age, p_gender, NOW(), NOW())
        RETURNING id INTO v_patient_id;
    END IF;

    SELECT COALESCE(MAX(token_number), 0) + 1 INTO v_token_number
    FROM appointments
    WHERE doctor_id = p_doctor_id
    AND slot_date = CURRENT_DATE
    AND state NOT IN ('CANCELLED', 'COMPLETED', 'NO_SHOW', 'SKIPPED')
    AND deleted_at IS NULL;

    v_receipt := 'WI' || to_char(NOW(), 'YYYYMMDD') || lpad(v_token_number::TEXT, 4, '0');

    -- Generate QR payload for the new appointment (will be updated after insert)
    INSERT INTO appointments (
        hospital_id, doctor_id, patient_id,
        slot_date, slot_start_time, slot_end_time,
        state, is_walk_in, source,
        full_name, age, gender, phone,
        token_number, qr_payload, created_at, updated_at
    ) VALUES (
        p_hospital_id, p_doctor_id, v_patient_id,
        CURRENT_DATE,
        to_char(NOW() + interval '15 minutes', 'HH24:MI'),
        to_char(NOW() + interval '45 minutes', 'HH24:MI'),
        'BOOKED', TRUE, 'walkin',
        p_full_name, p_age, p_gender, p_phone,
        v_token_number,
        'WI-' || v_receipt,
        NOW(), NOW()
    ) RETURNING id INTO v_appointment_id;

    -- Generate proper QR payload now that we have the appointment ID
    v_qr_payload := generate_qr_payload(v_appointment_id);

    UPDATE appointments
    SET qr_payload = v_qr_payload,
        updated_at = NOW()
    WHERE id = v_appointment_id;

    RETURN QUERY SELECT v_patient_id, v_appointment_id, v_receipt, v_token_number;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- HOSPITAL ONBOARDING
-- ============================================================================

CREATE OR REPLACE FUNCTION register_hospital(
    p_name TEXT,
    p_address TEXT,
    p_city TEXT,
    p_state TEXT,
    p_pincode TEXT,
    p_phone TEXT,
    p_email TEXT,
    p_admin_name TEXT,
    p_admin_email TEXT,
    p_departments TEXT[] DEFAULT '{}'
)
RETURNS TABLE (
    hospital_id UUID,
    admin_staff_id UUID
) AS $$
DECLARE
    v_hospital_id UUID;
    v_admin_staff_id UUID;
BEGIN
    INSERT INTO hospitals (name, address, city, state, pincode, phone, email, departments, created_at, updated_at)
    VALUES (p_name, p_address, p_city, p_state, p_pincode, p_phone, p_email, p_departments, NOW(), NOW())
    RETURNING id INTO v_hospital_id;

    INSERT INTO staff_accounts (
        hospital_id, full_name, role, pin_hash, email,
        credential_version, present_today, disabled_at,
        created_at, updated_at
    ) VALUES (
        v_hospital_id, p_admin_name, 'admin', 'pending_phase_5', p_admin_email,
        gen_random_uuid(), FALSE, NULL,
        NOW(), NOW()
    ) RETURNING id INTO v_admin_staff_id;

    RETURN QUERY SELECT v_hospital_id, v_admin_staff_id;
EXCEPTION WHEN OTHERS THEN
    RAISE;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- CLINICAL WORKFLOW RPCS
-- ============================================================================

CREATE OR REPLACE FUNCTION transition_appointment_state(
    p_appointment_id UUID,
    p_expected_state appointment_state,
    p_new_state appointment_state,
    p_notes TEXT DEFAULT NULL
)
RETURNS TABLE (
    success BOOLEAN,
    appointment appointments
) AS $$
DECLARE
    v_updated_appointment appointments;
BEGIN
    UPDATE appointments
    SET state = p_new_state,
        updated_at = NOW(),
        notes = CASE WHEN p_notes IS NOT NULL THEN notes ELSE notes END
    WHERE id = p_appointment_id
    AND state = p_expected_state
    AND deleted_at IS NULL
    AND hospital_id = current_user_hospital_id()
    RETURNING * INTO v_updated_appointment;

    IF v_updated_appointment IS NULL THEN
        RETURN QUERY SELECT FALSE, NULL::appointments;
    END IF;

    RETURN QUERY SELECT TRUE, v_updated_appointment;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- STAFF DEACTIVATION
-- ============================================================================

CREATE OR REPLACE FUNCTION deactivate_staff(p_staff_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
    UPDATE staff_accounts
    SET disabled_at = NOW(),
        updated_at = NOW()
    WHERE id = p_staff_id
    AND deleted_at IS NULL;

    UPDATE app_sessions
    SET expires_at = NOW() - interval '1 second'
    WHERE staff_id = p_staff_id
    AND expires_at > NOW();

    RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- GRANT PRIVILEGES
-- ============================================================================

GRANT EXECUTE ON FUNCTION allow_auth_attempt TO service_role;
GRANT EXECUTE ON FUNCTION cleanup_expired_auth_attempts TO service_role;
GRANT EXECUTE ON FUNCTION validate_staff_session TO service_role;
GRANT EXECUTE ON FUNCTION generate_qr_payload TO service_role;
GRANT EXECUTE ON FUNCTION verify_qr_payload TO service_role;
GRANT EXECUTE ON FUNCTION claim_walk_in TO service_role;
GRANT EXECUTE ON FUNCTION register_hospital TO service_role;
GRANT EXECUTE ON FUNCTION transition_appointment_state TO service_role;
GRANT EXECUTE ON FUNCTION deactivate_staff TO service_role;