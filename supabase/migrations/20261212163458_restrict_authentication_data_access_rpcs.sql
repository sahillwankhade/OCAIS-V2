CREATE FUNCTION public.patient_profile_exists_for_subject(p_subject uuid)
RETURNS boolean
LANGUAGE sql
STABLE
STRICT
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.patients
    WHERE user_id = p_subject
      AND deleted_at IS NULL
  );
$$;

REVOKE ALL ON FUNCTION public.patient_profile_exists_for_subject(uuid)
  FROM PUBLIC, anon, authenticated, authenticator, service_role;
GRANT EXECUTE ON FUNCTION public.patient_profile_exists_for_subject(uuid)
  TO service_role;

CREATE FUNCTION public.record_authentication_audit_event(
  p_action text,
  p_role text,
  p_request_id uuid,
  p_actor_id uuid,
  p_hospital_id uuid
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_action IS NULL
     OR p_role IS NULL
     OR p_request_id IS NULL
     OR p_action NOT IN (
       'auth_success', 'auth_failure', 'mfa_challenge', 'mfa_success', 'mfa_failure',
       'session_created', 'session_revoked', 'credential_rotated',
       'account_deactivated', 'suspicious_attempt'
     )
     OR p_role NOT IN (
       'patient', 'doctor', 'receptionist', 'admin', 'superadmin', 'station', 'unknown'
     ) THEN
    RAISE EXCEPTION 'Invalid authentication audit event' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.audit_logs
    (action, role, request_id, user_id, hospital_id, entity_type, entity_id)
  VALUES
    (p_action, p_role, p_request_id, p_actor_id, p_hospital_id,
     'authentication', coalesce(p_actor_id, p_request_id));
END;
$$;

REVOKE ALL ON FUNCTION public.record_authentication_audit_event(
  text, text, uuid, uuid, uuid
) FROM PUBLIC, anon, authenticated, authenticator, service_role;
GRANT EXECUTE ON FUNCTION public.record_authentication_audit_event(
  text, text, uuid, uuid, uuid
) TO service_role;
