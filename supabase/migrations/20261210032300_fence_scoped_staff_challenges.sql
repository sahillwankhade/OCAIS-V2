-- Bind the credential challenge to the complete scope version so an old PIN
-- check cannot be used after revocation, reapproval or membership edits.
ALTER TABLE public.auth_challenges ADD COLUMN staff_scope_versions uuid[];
CREATE FUNCTION public.begin_scoped_staff_challenge(
    p_hash text, p_staff_id uuid, p_credential_version uuid, p_grant_id uuid
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    INSERT INTO public.auth_challenges(token_hash, portal, account_id, account_version, purpose,
        staff_grant_id, staff_scope_versions)
    SELECT p_hash, 'hospital', a.id, a.credential_version, 'verify_mfa', p_grant_id, scope.versions
    FROM public.staff_accounts a CROSS JOIN LATERAL ocais_private.staff_scope(a.id, p_grant_id) scope
    WHERE a.id = p_staff_id AND a.credential_version = p_credential_version
        AND a.disabled_at IS NULL AND a.deleted_at IS NULL;
    RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.begin_scoped_staff_challenge(text, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.begin_scoped_staff_challenge(text, uuid, uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.finish_scoped_staff_login(
    p_challenge_hash text, p_factor_id uuid, p_step bigint, p_auth_session_id uuid,
    p_token_hash text, p_enrolling boolean
) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_grant uuid; v_versions uuid[]; v_expires timestamptz;
BEGIN
    SELECT c.staff_grant_id, scope.versions INTO v_grant, v_versions
    FROM public.auth_challenges c
    CROSS JOIN LATERAL ocais_private.staff_scope(c.account_id, c.staff_grant_id) scope
    WHERE c.token_hash = p_challenge_hash AND c.portal = 'hospital' AND c.expires_at > now()
        AND c.staff_scope_versions = scope.versions;
    IF NOT FOUND THEN RETURN NULL; END IF;

    INSERT INTO ocais_private.staff_context_families(id, token_hash) VALUES (p_auth_session_id, p_token_hash);
    INSERT INTO ocais_private.staff_session_contexts(native_id, family_id, grant_id, scope_versions)
        VALUES (p_auth_session_id, p_auth_session_id, v_grant, v_versions);
    IF p_enrolling THEN
        v_expires := public.finish_enrolled_operator_login(p_challenge_hash, p_factor_id, p_step,
            p_auth_session_id, p_token_hash, 'hospital');
    ELSE
        v_expires := public.finish_operator_login(p_challenge_hash, p_factor_id, p_step,
            p_auth_session_id, p_token_hash, 'hospital');
    END IF;
    -- Neither a family nor a context may survive a failed MFA transaction.
    IF v_expires IS NULL THEN RAISE EXCEPTION 'Scoped sign-in could not be verified'; END IF;
    RETURN v_expires;
END;
$$;
