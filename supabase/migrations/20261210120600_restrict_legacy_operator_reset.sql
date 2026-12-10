-- Check under the credential anchor lock also used for canonical enrollment.
CREATE FUNCTION ocais_private.lock_legacy_reset_target(p_staff uuid, p_hospital uuid)
RETURNS public.staff_accounts LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    v_target public.staff_accounts;
BEGIN
    SELECT * INTO v_target FROM public.staff_accounts
    WHERE id = p_staff AND disabled_at IS NULL AND deleted_at IS NULL
      AND role IN ('doctor', 'receptionist')
      AND (p_hospital IS NULL OR hospital_id = p_hospital)
    FOR UPDATE;
    IF NOT FOUND OR EXISTS (SELECT 1 FROM public.staff_identities WHERE staff_id = p_staff) THEN
        RETURN NULL;
    END IF;
    RETURN v_target;
END;
$$;

REVOKE ALL ON FUNCTION ocais_private.lock_legacy_reset_target(uuid, uuid)
    FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.reset_hospital_operator(
    p_actor_session_hash text, p_target_id uuid, p_new_hash text, p_invitation_hash text, p_request_id uuid
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_session public.app_sessions;
    v_identity jsonb;
    v_target public.staff_accounts;
    v_factor_reset boolean := p_invitation_hash IS NOT NULL;
BEGIN
    SELECT * INTO v_session FROM public.app_sessions
    WHERE token_hash = p_actor_session_hash AND portal = 'hospital' AND created_at > now() - interval '5 minutes';
    IF NOT FOUND THEN RETURN false; END IF;
    v_identity := ocais_private.portal_session_identity(v_session);
    IF v_identity->>'role' IS DISTINCT FROM 'admin' OR v_session.staff_id = p_target_id THEN RETURN false; END IF;
    v_target := ocais_private.lock_legacy_reset_target(p_target_id, (v_identity->>'hospitalId')::uuid);
    IF v_target.id IS NULL OR (v_factor_reset AND p_invitation_hash !~ '^[a-f0-9]{64}$')
       OR (p_new_hash IS NULL AND NOT v_factor_reset) THEN RETURN false; END IF;
    IF p_new_hash IS NOT NULL THEN
        UPDATE public.staff_accounts SET pin_hash = p_new_hash WHERE id = p_target_id;
    END IF;
    IF NOT public.invalidate_operator_sessions(p_target_id, 'hospital', v_factor_reset) THEN RETURN false; END IF;
    DELETE FROM public.auth_operator_invitations WHERE portal = 'hospital' AND account_id = p_target_id;
    IF v_factor_reset THEN
        INSERT INTO public.auth_operator_invitations(token_hash, portal, account_id, account_version)
            SELECT p_invitation_hash, 'hospital', id, credential_version FROM public.staff_accounts WHERE id = p_target_id;
    END IF;
    INSERT INTO public.audit_logs(hospital_id, user_id, role, action, entity_type, entity_id, request_id)
    VALUES (v_target.hospital_id, v_session.staff_id, 'admin',
        CASE WHEN v_factor_reset THEN 'mfa_reset' ELSE 'credential_rotated' END,
        'authentication', p_target_id, p_request_id);
    RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.invalidate_operator_sessions(p_account_id uuid, p_portal text, p_reset_mfa boolean DEFAULT false)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_auth_user uuid;
BEGIN
    IF p_portal = 'hospital' THEN
        IF p_reset_mfa AND (ocais_private.lock_legacy_reset_target(p_account_id, NULL)).id IS NULL THEN
            RETURN false;
        END IF;
        UPDATE public.staff_accounts SET credential_version = gen_random_uuid() WHERE id = p_account_id
            RETURNING auth_user_id INTO v_auth_user;
    ELSIF p_portal = 'admin' THEN
        UPDATE public.platform_operators SET epoch = gen_random_uuid() WHERE id = p_account_id
            RETURNING auth_user_id INTO v_auth_user;
    ELSE
        RETURN false;
    END IF;
    IF NOT FOUND THEN RETURN false; END IF;
    DELETE FROM public.auth_challenges WHERE portal = p_portal AND account_id = p_account_id;
    IF p_reset_mfa THEN
        DELETE FROM public.auth_factors WHERE portal = p_portal AND account_id = p_account_id;
    END IF;
    DELETE FROM auth.sessions WHERE user_id = v_auth_user;
    RETURN true;
END;
$$;
