-- Device rows are trusted, preassigned inventory. No hospital caller
-- can create or reassign inventory through this lease interface.
CREATE TABLE ocais_private.station_leases (
    device_id uuid PRIMARY KEY REFERENCES public.hospital_devices(device_id) ON DELETE RESTRICT,
    hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    doctor_id uuid NOT NULL REFERENCES public.doctors(id) ON DELETE RESTRICT,
    device_type public.device_type NOT NULL,
    enrolled_by uuid NOT NULL REFERENCES public.staff_accounts(id) ON DELETE RESTRICT,
    enrolled_at timestamptz NOT NULL,
    credential_hash bytea UNIQUE,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    CHECK (credential_hash IS NULL OR octet_length(credential_hash) = 32),
    CHECK ((credential_hash IS NULL) = (revoked_at IS NOT NULL))
);
ALTER TABLE ocais_private.station_leases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ocais_private.station_leases FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.manage_station_lease(p_device_id uuid, p_action text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    actor jsonb := ocais_private.bound_identity();
    device public.hospital_devices;
    lease ocais_private.station_leases;
    actor_id uuid;
    token text;
    deadline timestamptz;
BEGIN
    IF actor->>'role' IS DISTINCT FROM 'admin'
       OR p_action IS NULL OR p_action NOT IN ('enroll','renew','revoke')
       OR NOT EXISTS (
           SELECT 1 FROM public.app_sessions s JOIN auth.sessions n ON n.id = s.auth_session_id
           WHERE n.user_id = auth.uid() AND n.id::text = auth.jwt()->>'session_id'
             AND s.portal = 'hospital' AND s.created_at > statement_timestamp() - interval '5 minutes'
       ) THEN RETURN NULL; END IF;

    SELECT d.* INTO device FROM public.hospital_devices d
    JOIN public.hospitals h ON h.id = d.hospital_id AND h.deleted_at IS NULL
    JOIN public.doctors doc ON doc.id = d.doctor_id AND doc.hospital_id = h.id AND doc.deleted_at IS NULL
    WHERE d.device_id = p_device_id AND d.hospital_id::text = actor->>'hospitalId'
    FOR UPDATE OF d;
    IF NOT FOUND THEN RETURN NULL; END IF;
    SELECT * INTO lease FROM ocais_private.station_leases WHERE device_id = p_device_id FOR UPDATE;
    IF (p_action = 'enroll' AND lease.device_id IS NOT NULL)
       OR (p_action <> 'enroll' AND (lease.device_id IS NULL OR lease.revoked_at IS NOT NULL))
    THEN RETURN NULL; END IF;
    -- A revoked station cannot self-renew or be reactivated; a replacement
    -- requires a newly approved inventory record. Expired stations can be
    -- re-keyed only by a currently authorized recent-MFA administrator.
    IF p_action = 'renew' AND ROW(device.hospital_id, device.doctor_id, device.device_type)
       IS DISTINCT FROM ROW(lease.hospital_id, lease.doctor_id, lease.device_type)
    THEN RETURN NULL; END IF;

    actor_id := (actor->>'staffId')::uuid;
    IF p_action = 'revoke' THEN
        UPDATE ocais_private.station_leases SET credential_hash = NULL, revoked_at = clock_timestamp()
        WHERE device_id = p_device_id;
    ELSE
        token := encode(extensions.gen_random_bytes(32), 'hex');
        deadline := clock_timestamp() + interval '8 hours';
        IF p_action = 'enroll' THEN
            INSERT INTO ocais_private.station_leases(device_id, hospital_id, doctor_id, device_type, enrolled_by,
                enrolled_at, credential_hash, expires_at)
            VALUES (p_device_id, device.hospital_id, device.doctor_id, device.device_type, actor_id,
                clock_timestamp(), extensions.digest(token, 'sha256'), deadline);
        ELSE
            UPDATE ocais_private.station_leases SET credential_hash = extensions.digest(token, 'sha256'), expires_at = deadline
            WHERE device_id = p_device_id;
        END IF;
    END IF;
    INSERT INTO public.audit_logs(hospital_id, user_id, role, action, entity_type, entity_id)
    VALUES (device.hospital_id, actor_id, 'admin', 'device_' || p_action, 'authentication', p_device_id);
    RETURN jsonb_build_object('deviceId', p_device_id, 'credential', token, 'expiresAt', deadline, 'revoked', p_action = 'revoke');
END;
$$;

CREATE FUNCTION ocais_private.authorize_station(p_device_id uuid, p_credential text, p_type public.device_type)
RETURNS ocais_private.station_leases LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE result ocais_private.station_leases;
BEGIN
    IF p_credential IS NULL OR length(p_credential) <> 64 OR p_credential !~ '^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
    -- Order locks the same way as enrollment, renewal and revocation.
    PERFORM 1 FROM public.hospital_devices WHERE device_id = p_device_id FOR SHARE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    SELECT l.* INTO result
    FROM ocais_private.station_leases l
    JOIN public.hospital_devices i ON i.device_id = l.device_id AND i.hospital_id = l.hospital_id
        AND i.doctor_id = l.doctor_id AND i.device_type = l.device_type
    JOIN public.hospitals h ON h.id = l.hospital_id AND h.deleted_at IS NULL
    JOIN public.doctors d ON d.id = l.doctor_id AND d.hospital_id = l.hospital_id AND d.deleted_at IS NULL
    WHERE l.device_id = p_device_id AND l.device_type = p_type AND l.revoked_at IS NULL
        AND l.credential_hash = extensions.digest(p_credential, 'sha256')
    FOR SHARE OF l, h, d;
    IF NOT FOUND OR result.expires_at <= clock_timestamp() THEN RETURN NULL; END IF;
    RETURN result;
END;
$$;

-- Preserve the legacy HMAC path for existing trusted callers while isolating
-- the new opaque scan identifiers in the existing expiry/replay ledger.
ALTER TABLE public.qr_nonces ADD COLUMN purpose text NOT NULL DEFAULT 'legacy'
    CHECK (purpose IN ('legacy', 'station'));
CREATE INDEX qr_nonces_station_appointment ON public.qr_nonces(appointment_id) WHERE purpose = 'station';

CREATE FUNCTION public.mint_station_identifier(p_appointment_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE token text; deadline timestamptz; target uuid;
BEGIN
    SELECT a.id INTO target FROM public.appointments a
    JOIN public.hospitals h ON h.id = a.hospital_id AND h.deleted_at IS NULL
    JOIN public.doctors d ON d.id = a.doctor_id AND d.hospital_id = h.id AND d.deleted_at IS NULL
    WHERE a.id = p_appointment_id AND a.deleted_at IS NULL AND a.family_member_id IS NULL
      AND a.state = 'BOOKED' AND a.slot_date = (clock_timestamp() AT TIME ZONE h.timezone)::date
      AND ocais_private.is_patient_owner(a.patient_id)
    FOR UPDATE OF a;
    IF NOT FOUND OR EXISTS (SELECT 1 FROM public.qr_nonces
        WHERE appointment_id = target AND purpose = 'station' AND consumed)
    THEN RETURN NULL; END IF;

    UPDATE public.qr_nonces SET expires_at = clock_timestamp()
    WHERE appointment_id = target AND purpose = 'station' AND NOT consumed AND expires_at > clock_timestamp();
    token := encode(extensions.gen_random_bytes(32), 'hex');
    deadline := clock_timestamp() + interval '5 minutes';
    INSERT INTO public.qr_nonces(nonce_hash, appointment_id, expires_at, purpose)
    VALUES (encode(extensions.digest(token, 'sha256'), 'hex'), target, deadline, 'station');
    RETURN jsonb_build_object('identifier', token, 'expiresAt', deadline);
END;
$$;

CREATE FUNCTION public.verify_station_identifier(p_device_id uuid, p_credential text, p_identifier text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE station ocais_private.station_leases; n_hash text; target uuid; token_number int;
BEGIN
    IF p_identifier IS NULL OR length(p_identifier) <> 64 OR p_identifier !~ '^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
    station := ocais_private.authorize_station(p_device_id, p_credential, 'SCAN');
    IF station.device_id IS NULL THEN RETURN NULL; END IF;
    n_hash := encode(extensions.digest(p_identifier, 'sha256'), 'hex');

    SELECT a.id, a.token_number INTO target, token_number FROM public.qr_nonces n
    JOIN public.appointments a ON a.id = n.appointment_id
    JOIN public.hospitals h ON h.id = a.hospital_id
    WHERE n.nonce_hash = n_hash AND n.purpose = 'station'
      AND a.hospital_id = station.hospital_id AND a.doctor_id = station.doctor_id
      AND a.deleted_at IS NULL AND a.state = 'BOOKED'
      AND a.slot_date = (clock_timestamp() AT TIME ZONE h.timezone)::date
    FOR UPDATE OF a;
    IF NOT FOUND OR station.expires_at <= clock_timestamp() THEN RETURN NULL; END IF;

    UPDATE public.qr_nonces SET consumed = true, consumed_at = clock_timestamp()
    WHERE nonce_hash = n_hash AND appointment_id = target AND purpose = 'station'
      AND NOT consumed AND expires_at > clock_timestamp();
    IF NOT FOUND THEN RETURN NULL; END IF;
    INSERT INTO public.audit_logs(hospital_id, role, action, entity_type, entity_id)
    VALUES (station.hospital_id, 'scan', 'device_qr_verified', 'authentication', station.device_id);
    -- Not arrival. The Phase 7 state machine must add a single coordinated
    -- transaction for eligibility, nonce consumption and arrival.
    RETURN jsonb_build_object('verified', true, 'tokenNumber', token_number);
END;
$$;

CREATE FUNCTION public.read_station_display(p_device_id uuid, p_credential text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE station ocais_private.station_leases; result jsonb; local_date date;
BEGIN
    station := ocais_private.authorize_station(p_device_id, p_credential, 'DISPLAY');
    IF station.device_id IS NULL THEN RETURN NULL; END IF;
    SELECT (clock_timestamp() AT TIME ZONE h.timezone)::date INTO local_date FROM public.hospitals h WHERE h.id = station.hospital_id;
    SELECT jsonb_build_object(
        'doctorName', d.full_name, 'cabin', d.cabin_number, 'delayMinutes', greatest(0, d.delay_minutes),
        'currentToken', (SELECT a.token_number FROM public.appointments a
            WHERE a.hospital_id = station.hospital_id AND a.doctor_id = d.id AND a.slot_date = local_date
              AND a.deleted_at IS NULL AND a.state = 'IN_CONSULT'
            ORDER BY a.consultation_start_time DESC NULLS LAST, a.token_number LIMIT 1),
        'upcomingTokens', (SELECT coalesce(jsonb_agg(q.token_number ORDER BY q.slot_start_time, q.token_number), '[]'::jsonb)
            FROM (SELECT a.token_number, a.slot_start_time FROM public.appointments a
                WHERE a.hospital_id = station.hospital_id AND a.doctor_id = d.id AND a.slot_date = local_date
                  AND a.deleted_at IS NULL AND a.state IN ('BOOKED','CHECKED_IN')
                ORDER BY a.slot_start_time, a.token_number LIMIT 10) q))
    INTO result FROM public.doctors d WHERE d.id = station.doctor_id;
    IF station.expires_at <= clock_timestamp() THEN RETURN NULL; END IF;
    RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.manage_station_lease(uuid, text), public.mint_station_identifier(uuid),
    ocais_private.authorize_station(uuid, text, public.device_type),
    public.verify_station_identifier(uuid, text, text), public.read_station_display(uuid, text)
FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.manage_station_lease(uuid, text), public.mint_station_identifier(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_station_identifier(uuid, text, text),
    public.read_station_display(uuid, text) TO service_role;
