-- The first scoped login still consumes the accepted PIN/TOTP challenge.
CREATE FUNCTION public.resolve_staff_login_grant(p_staff_id uuid, p_hospital_id uuid, p_role text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT g.id FROM public.staff_memberships m JOIN public.staff_role_grants g ON g.membership_id = m.id
    CROSS JOIN LATERAL ocais_private.staff_scope(p_staff_id, g.id) scope
    WHERE m.staff_id = p_staff_id AND m.hospital_id = p_hospital_id AND g.role::text = p_role
$$;

CREATE FUNCTION public.finish_scoped_staff_login(
    p_challenge_hash text, p_factor_id uuid, p_step bigint, p_auth_session_id uuid,
    p_token_hash text, p_enrolling boolean
) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_grant uuid; v_versions uuid[]; v_expires timestamptz;
BEGIN
    SELECT c.staff_grant_id, scope.versions INTO v_grant, v_versions
    FROM public.auth_challenges c
    CROSS JOIN LATERAL ocais_private.staff_scope(c.account_id, c.staff_grant_id) scope
    WHERE c.token_hash = p_challenge_hash AND c.portal = 'hospital' AND c.expires_at > now();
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

CREATE FUNCTION public.prepare_staff_context_switch(p_token_hash text, p_hospital_id uuid, p_role text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT jsonb_build_object('staffId', s.staff_id, 'userId', n.user_id, 'grantId', allowed.grant_id)
    FROM public.app_sessions s
    JOIN ocais_private.staff_context_families f ON f.token_hash = s.token_hash
    JOIN ocais_private.staff_session_contexts c ON c.native_id = s.auth_session_id AND c.family_id = f.id
    JOIN auth.sessions n ON n.id = s.auth_session_id
    JOIN public.auth_provider_state provider ON provider.token_hash = s.token_hash
    CROSS JOIN LATERAL (SELECT public.resolve_staff_login_grant(s.staff_id, p_hospital_id, p_role) AS grant_id) allowed
    WHERE s.token_hash = p_token_hash AND s.portal = 'hospital'
      AND provider.refresh_lease IS NULL AND s.created_at > now() - interval '5 minutes'
      AND allowed.grant_id <> c.grant_id AND ocais_private.session_identity(s) IS NOT NULL
$$;

CREATE FUNCTION public.list_staff_contexts(p_token_hash text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT coalesce(jsonb_agg(jsonb_build_object(
        'hospitalId', m.hospital_id, 'hospitalName', h.name, 'role', g.role,
        'active', g.id = c.grant_id) ORDER BY h.name, g.role), '[]'::jsonb)
    FROM public.app_sessions s
    JOIN ocais_private.staff_session_contexts c ON c.native_id = s.auth_session_id
    JOIN public.staff_memberships m ON m.staff_id = s.staff_id
    JOIN public.hospitals h ON h.id = m.hospital_id
    JOIN public.staff_role_grants g ON g.membership_id = m.id
    CROSS JOIN LATERAL ocais_private.staff_scope(s.staff_id, g.id) scope
    WHERE s.token_hash = p_token_hash AND s.portal = 'hospital'
      AND ocais_private.session_identity(s) IS NOT NULL
$$;

CREATE OR REPLACE FUNCTION public.touch_auth_session(p_token_hash text, p_portal text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_session public.app_sessions;
    v_identity jsonb;
BEGIN
    SELECT * INTO v_session FROM public.app_sessions s WHERE s.token_hash = p_token_hash AND s.portal = p_portal FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    v_identity := ocais_private.portal_session_identity(v_session);
    IF v_identity IS NULL THEN RETURN NULL; END IF;
    -- Dashboard reloads after a switch and across tabs must not renew the
    -- carried idle deadline. There are no new business activity routes here.
    IF NOT EXISTS (SELECT 1 FROM ocais_private.staff_session_contexts WHERE native_id = v_session.auth_session_id) THEN
        UPDATE public.app_sessions SET last_active_at = greatest(last_active_at, now()) WHERE token_hash = p_token_hash;
    END IF;
    RETURN jsonb_build_object('identity', v_identity, 'portal', v_session.portal,
        'authenticatedAt', extract(epoch FROM v_session.created_at) * 1000,
        'expiresAt', extract(epoch FROM v_session.expires_at) * 1000);
END;
$$;

CREATE FUNCTION public.switch_staff_context(
    p_token_hash text, p_grant_id uuid, p_new_token_hash text, p_new_native_id uuid,
    p_encrypted_state text, p_access_expires_at timestamptz
) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_family uuid;
    v_prior public.app_sessions;
    v_next public.app_sessions;
    v_prior_grant uuid;
    v_user uuid;
    v_versions uuid[];
BEGIN
    -- Lock the family before the current binding. Logout uses the same order.
    SELECT id INTO v_family FROM ocais_private.staff_context_families
    WHERE token_hash = p_token_hash FOR UPDATE;
    IF NOT FOUND OR p_new_token_hash IS NULL OR p_new_token_hash !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
    SELECT * INTO v_prior FROM public.app_sessions WHERE token_hash = p_token_hash AND portal = 'hospital' FOR UPDATE;
    IF NOT FOUND OR v_prior.created_at <= now() - interval '5 minutes'
       OR ocais_private.session_identity(v_prior) IS NULL THEN RETURN NULL; END IF;

    -- A refresh already in progress wins; a later refresh cannot save to a deleted binding.
    PERFORM 1 FROM public.auth_provider_state WHERE token_hash = p_token_hash AND refresh_lease IS NULL FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    SELECT c.grant_id, n.user_id INTO v_prior_grant, v_user
    FROM ocais_private.staff_session_contexts c JOIN auth.sessions n ON n.id = c.native_id
    WHERE c.native_id = v_prior.auth_session_id AND c.family_id = v_family;
    IF NOT FOUND OR p_grant_id IS NOT DISTINCT FROM v_prior_grant
       OR p_new_native_id IS NULL OR p_new_native_id = v_prior.auth_session_id
       OR p_access_expires_at IS NULL OR p_access_expires_at <= now()
       OR NOT EXISTS (SELECT 1 FROM auth.sessions n
           WHERE n.id = p_new_native_id AND n.user_id = v_user AND (n.not_after IS NULL OR n.not_after > now()))
       OR EXISTS (SELECT 1 FROM public.app_sessions WHERE auth_session_id = p_new_native_id)
    THEN RETURN NULL; END IF;

    SELECT scope.versions INTO v_versions FROM ocais_private.staff_scope(v_prior.staff_id, p_grant_id) scope;
    IF NOT FOUND THEN RETURN NULL; END IF;
    v_next := v_prior;
    v_next.token_hash := p_new_token_hash;
    v_next.auth_session_id := p_new_native_id;
    UPDATE ocais_private.staff_context_families SET token_hash = p_new_token_hash WHERE id = v_family;
    INSERT INTO ocais_private.staff_session_contexts(native_id, family_id, grant_id, scope_versions)
        VALUES (p_new_native_id, v_family, p_grant_id, v_versions);
    v_next.identity := ocais_private.session_identity(v_next);
    IF v_next.identity IS NULL THEN RAISE EXCEPTION 'Scoped session changed during switch'; END IF;

    INSERT INTO public.app_sessions SELECT (v_next).*;
    INSERT INTO public.auth_provider_state(token_hash, auth_session_id, encrypted_state, access_expires_at)
        VALUES (p_new_token_hash, p_new_native_id, p_encrypted_state, p_access_expires_at);
    INSERT INTO ocais_private.staff_logout_aliases(token_hash, family_id) VALUES (p_token_hash, v_family);
    DELETE FROM auth.sessions WHERE id = v_prior.auth_session_id;
    INSERT INTO public.audit_logs(hospital_id, user_id, role, action, entity_type, entity_id)
        VALUES ((v_next.identity->>'hospitalId')::uuid, v_prior.staff_id, v_next.identity->>'role',
            'staff_context_switched', 'authentication', p_grant_id);
    RETURN v_next.expires_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_auth_session(p_token_hash text, p_portal text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_native_id uuid; v_family uuid; v_hash text := p_token_hash;
BEGIN
    IF p_portal = 'hospital' THEN
        SELECT id INTO v_family FROM ocais_private.staff_context_families
        WHERE token_hash = p_token_hash FOR UPDATE;
        IF NOT FOUND THEN
            -- Old cookies may revoke the current family, but may never read or switch it.
            SELECT family_id INTO v_family FROM ocais_private.staff_logout_aliases WHERE token_hash = p_token_hash;
        END IF;
        IF v_family IS NOT NULL THEN
            SELECT token_hash INTO v_hash FROM ocais_private.staff_context_families WHERE id = v_family FOR UPDATE;
            IF NOT FOUND THEN RETURN false; END IF;
        END IF;
    END IF;
    DELETE FROM public.app_sessions WHERE token_hash = v_hash AND portal = p_portal
        RETURNING auth_session_id INTO v_native_id;
    IF v_native_id IS NULL THEN RETURN false; END IF;
    DELETE FROM auth.sessions WHERE id = v_native_id;
    RETURN true;
END;
$$;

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
    SELECT * INTO v_target FROM public.staff_accounts
    WHERE id = p_target_id AND deleted_at IS NULL AND disabled_at IS NULL
      AND hospital_id = (v_identity->>'hospitalId')::uuid AND role IN ('doctor', 'receptionist', 'admin')
    FOR UPDATE;
    IF NOT FOUND OR (v_factor_reset AND p_invitation_hash !~ '^[a-f0-9]{64}$')
       OR (p_new_hash IS NULL AND NOT v_factor_reset) THEN RETURN false; END IF;
    -- Anchor row lock also serializes with canonical identity enrollment.
    IF EXISTS (SELECT 1 FROM public.staff_identities WHERE staff_id = p_target_id) THEN RETURN false; END IF;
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

REVOKE ALL ON FUNCTION public.resolve_staff_login_grant(uuid, uuid, text),
    public.finish_scoped_staff_login(text, uuid, bigint, uuid, text, boolean),
    public.prepare_staff_context_switch(text, uuid, text), public.list_staff_contexts(text),
    public.switch_staff_context(text, uuid, text, uuid, text, timestamptz)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_staff_login_grant(uuid, uuid, text),
    public.finish_scoped_staff_login(text, uuid, bigint, uuid, text, boolean),
    public.prepare_staff_context_switch(text, uuid, text), public.list_staff_contexts(text),
    public.switch_staff_context(text, uuid, text, uuid, text, timestamptz)
TO service_role;
