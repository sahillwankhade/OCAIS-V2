-- Pin lookup for application functions while preserving existing RPC ACLs.
ALTER FUNCTION public.current_user_hospital_id() SET search_path = '';
ALTER FUNCTION public.current_user_role() SET search_path = '';
ALTER FUNCTION public.current_user_subject_id() SET search_path = '';
ALTER FUNCTION public.current_user_staff_id() SET search_path = '';
ALTER FUNCTION public.update_updated_at_column() SET search_path = '';
ALTER FUNCTION public.validate_qr_signing_key() SET search_path = '';

CREATE OR REPLACE FUNCTION public.claim_walk_in(
    p_doctor_id UUID,
    p_hospital_id UUID,
    p_full_name TEXT,
    p_age INT,
    p_gender public.gender_type,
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
    SELECT id INTO v_patient_id FROM public.patients
    WHERE phone = p_phone AND deleted_at IS NULL
    LIMIT 1;

    IF v_patient_id IS NULL THEN
        INSERT INTO public.patients (phone, full_name, age, gender, created_at, updated_at)
        VALUES (p_phone, p_full_name, p_age, p_gender, NOW(), NOW())
        RETURNING id INTO v_patient_id;
    END IF;

    SELECT COALESCE(MAX(token_number), 0) + 1 INTO v_token_number
    FROM public.appointments
    WHERE doctor_id = p_doctor_id
    AND slot_date = CURRENT_DATE
    AND state NOT IN ('CANCELLED', 'COMPLETED', 'NO_SHOW', 'SKIPPED')
    AND deleted_at IS NULL;

    v_receipt := 'WI' || to_char(NOW(), 'YYYYMMDD') || lpad(v_token_number::TEXT, 4, '0');

    -- Generate QR payload for the new appointment (will be updated after insert)
    INSERT INTO public.appointments (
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
    v_qr_payload := public.generate_qr_payload(v_appointment_id);

    UPDATE public.appointments
    SET qr_payload = v_qr_payload,
        updated_at = NOW()
    WHERE id = v_appointment_id;

    RETURN QUERY SELECT v_patient_id, v_appointment_id, v_receipt, v_token_number;
END;
$$ LANGUAGE plpgsql SET search_path = '';

CREATE OR REPLACE FUNCTION public.register_hospital(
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
    INSERT INTO public.hospitals (name, address, city, state, pincode, phone, email, departments, created_at, updated_at)
    VALUES (p_name, p_address, p_city, p_state, p_pincode, p_phone, p_email, p_departments, NOW(), NOW())
    RETURNING id INTO v_hospital_id;

    INSERT INTO public.staff_accounts (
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
$$ LANGUAGE plpgsql SET search_path = '';

CREATE OR REPLACE FUNCTION public.transition_appointment_state(
    p_appointment_id UUID,
    p_expected_state public.appointment_state,
    p_new_state public.appointment_state,
    p_notes TEXT DEFAULT NULL
)
RETURNS TABLE (
    success BOOLEAN,
    appointment public.appointments
) AS $$
DECLARE
    v_updated_appointment public.appointments;
BEGIN
    UPDATE public.appointments
    SET state = p_new_state,
        updated_at = NOW(),
        notes = CASE WHEN p_notes IS NOT NULL THEN notes ELSE notes END
    WHERE id = p_appointment_id
    AND state = p_expected_state
    AND deleted_at IS NULL
    AND hospital_id = public.current_user_hospital_id()
    RETURNING * INTO v_updated_appointment;

    IF v_updated_appointment IS NULL THEN
        RETURN QUERY SELECT FALSE, NULL::public.appointments;
    END IF;

    RETURN QUERY SELECT TRUE, v_updated_appointment;
END;
$$ LANGUAGE plpgsql SET search_path = '';

CREATE OR REPLACE FUNCTION public.deactivate_staff(p_staff_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
    UPDATE public.staff_accounts
    SET disabled_at = NOW(),
        updated_at = NOW()
    WHERE id = p_staff_id
    AND deleted_at IS NULL;

    UPDATE public.app_sessions
    SET expires_at = NOW() - interval '1 second'
    WHERE staff_id = p_staff_id
    AND expires_at > NOW();

    RETURN TRUE;
END;
$$ LANGUAGE plpgsql SET search_path = '';

CREATE OR REPLACE FUNCTION public.validate_staff_session(
    p_staff_id UUID
)
RETURNS BOOLEAN AS $$
DECLARE
    v_valid BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM public.app_sessions s
        JOIN public.staff_accounts a ON a.id = s.staff_id
        WHERE s.staff_id = p_staff_id
        AND s.expires_at > NOW()
        AND s.staff_version = a.credential_version
        AND a.deleted_at IS NULL
        AND a.disabled_at IS NULL
    ) INTO v_valid;

    RETURN v_valid;
END;
$$ LANGUAGE plpgsql STABLE SET search_path = '';

CREATE OR REPLACE FUNCTION public.get_session_identity(
    p_token_hash TEXT
)
RETURNS JSONB AS $$
DECLARE
    v_identity JSONB;
BEGIN
    SELECT identity INTO v_identity
    FROM public.app_sessions
    WHERE token_hash = p_token_hash
    AND expires_at > NOW()
    AND staff_version = (
        SELECT credential_version FROM public.staff_accounts WHERE id = app_sessions.staff_id
    );

    RETURN v_identity;
END;
$$ LANGUAGE plpgsql STABLE SET search_path = '';

CREATE OR REPLACE FUNCTION public.get_current_session_hospital_id()
RETURNS UUID AS $$
DECLARE
    v_identity JSONB;
BEGIN
    v_identity := public.get_session_identity(current_setting('request.jwt.claim.token_hash', true));
    IF v_identity IS NULL THEN
        RETURN NULL;
    END IF;
    RETURN (v_identity->>'hospital_id')::UUID;
END;
$$ LANGUAGE plpgsql STABLE SET search_path = '';

CREATE OR REPLACE FUNCTION public.get_current_session_staff_id()
RETURNS UUID AS $$
DECLARE
    v_identity JSONB;
BEGIN
    v_identity := public.get_session_identity(current_setting('request.jwt.claim.token_hash', true));
    IF v_identity IS NULL THEN
        RETURN NULL;
    END IF;
    RETURN (v_identity->>'staff_id')::UUID;
END;
$$ LANGUAGE plpgsql STABLE SET search_path = '';

CREATE OR REPLACE FUNCTION public.get_current_session_role()
RETURNS TEXT AS $$
DECLARE
    v_identity JSONB;
BEGIN
    v_identity := public.get_session_identity(current_setting('request.jwt.claim.token_hash', true));
    IF v_identity IS NULL THEN
        RETURN NULL;
    END IF;
    RETURN v_identity->>'role';
END;
$$ LANGUAGE plpgsql STABLE SET search_path = '';

CREATE OR REPLACE FUNCTION public.generate_qr_payload(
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
    PERFORM public.validate_qr_signing_key();
    v_signing_key := current_setting('app.qr_signing_key', true);

    -- Use provided nonce or generate new one
    v_nonce := COALESCE(p_nonce, gen_random_uuid()::TEXT);

    -- Verify the appointment exists and is in a valid state
    IF NOT EXISTS (
        SELECT 1 FROM public.appointments
        WHERE id = p_appointment_id
        AND deleted_at IS NULL
        AND state IN ('BOOKED', 'CHECKED_IN')
    ) THEN
        RAISE EXCEPTION 'Invalid appointment for QR generation';
    END IF;

    -- Insert nonce record (atomic - will fail if nonce already exists)
    INSERT INTO public.qr_nonces (nonce_hash, appointment_id, expires_at)
    VALUES (encode(extensions.digest(v_nonce, 'sha256'), 'hex'), p_appointment_id, NOW() + interval '24 hours')
    ON CONFLICT (nonce_hash) DO NOTHING;

    v_payload := p_appointment_id::TEXT || ':' || EXTRACT(EPOCH FROM NOW())::TEXT || ':' || v_nonce;
    v_signature := encode(extensions.hmac(v_payload, v_signing_key, 'sha256'), 'hex');
    RETURN v_payload || ':' || v_signature;
END;
$$ LANGUAGE plpgsql VOLATILE SET search_path = '';

CREATE OR REPLACE FUNCTION public.verify_qr_payload(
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
    PERFORM public.validate_qr_signing_key();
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
    v_expected_signature := encode(extensions.hmac(v_appointment_id::TEXT || ':' || v_timestamp || ':' || v_nonce, v_signing_key, 'sha256'), 'hex');

    IF v_signature != v_expected_signature THEN
        RAISE EXCEPTION 'Invalid QR signature - possible tampering';
    END IF;

    -- Verify appointment is still valid
    IF NOT EXISTS (
        SELECT 1 FROM public.appointments
        WHERE id = v_appointment_id
        AND deleted_at IS NULL
        AND state IN ('BOOKED', 'CHECKED_IN')
    ) THEN
        RAISE EXCEPTION 'Appointment no longer valid for check-in';
    END IF;

    -- Atomic nonce consumption using UPDATE with WHERE clause
    v_nonce_hash := encode(extensions.digest(v_nonce, 'sha256'), 'hex');
    UPDATE public.qr_nonces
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
$$ LANGUAGE plpgsql SET search_path = '';
