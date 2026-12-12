-- 5D.5: retire the temporary single-actor reset without enabling recovery.
-- Keep the old signatures fail-closed for callers during an application upgrade.
CREATE OR REPLACE FUNCTION public.reset_hospital_operator(
    p_actor_session_hash text, p_target_id uuid, p_new_hash text, p_invitation_hash text, p_request_id uuid
)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
    SELECT false
$$;
REVOKE ALL ON FUNCTION public.reset_hospital_operator(text,uuid,text,text,uuid)
    FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.reset_hospital_operator(text,uuid,text,text,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.invalidate_operator_sessions(
    p_account_id uuid, p_portal text, p_reset_mfa boolean DEFAULT false
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF p_reset_mfa IS DISTINCT FROM false THEN RETURN false; END IF;
    RETURN ocais_private.invalidate_operator_sessions(p_account_id,p_portal,false);
END;
$$;

-- Preserve isolated first enrollment, not re-enrollment of a bound or canonical account.
ALTER FUNCTION public.issue_operator_onboarding(uuid,text,uuid,uuid,text,text,uuid,boolean)
    SET SCHEMA ocais_private;
REVOKE ALL ON FUNCTION ocais_private.issue_operator_onboarding(uuid,text,uuid,uuid,text,text,uuid,boolean)
    FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.issue_operator_onboarding(
    p_account_id uuid, p_portal text, p_hospital_id uuid, p_auth_user_id uuid,
    p_credential_hash text, p_invitation_hash text, p_operator_reference uuid, p_recovery boolean DEFAULT false
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF p_portal IS DISTINCT FROM 'hospital' OR p_recovery IS DISTINCT FROM false THEN RETURN false; END IF;
    PERFORM ocais_private.lock_administrator_guard();
    PERFORM 1 FROM public.staff_accounts
    WHERE id=p_account_id AND hospital_id=p_hospital_id AND auth_user_id IS NULL
        AND pin_hash='pending_phase_5' AND disabled_at IS NULL AND deleted_at IS NULL
    FOR UPDATE;
    IF NOT FOUND OR EXISTS (SELECT 1 FROM public.staff_identities WHERE staff_id=p_account_id)
    THEN RETURN false; END IF;

    RETURN ocais_private.issue_operator_onboarding(p_account_id,p_portal,p_hospital_id,p_auth_user_id,
        p_credential_hash,p_invitation_hash,p_operator_reference,false);
END;
$$;
REVOKE ALL ON FUNCTION public.issue_operator_onboarding(uuid,text,uuid,uuid,text,text,uuid,boolean)
    FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.issue_operator_onboarding(uuid,text,uuid,uuid,text,text,uuid,boolean) TO service_role;

-- The invoker must not rebind, overwrite or delete/recreate an issued credential anchor.
-- A new administrative staff record can be unbound; the first bind goes through onboarding.
CREATE FUNCTION ocais_private.protect_staff_credentials()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
    IF current_user IN ('anon','authenticated','service_role') AND (
        TG_OP='UPDATE'
        OR (TG_OP='INSERT' AND NEW.auth_user_id IS NOT NULL)
        OR (TG_OP='DELETE' AND (OLD.auth_user_id IS NOT NULL OR OLD.pin_hash <> 'pending_phase_5'))
    ) THEN
        RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Staff credentials require a governed transition';
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER protect_staff_credentials
    BEFORE INSERT OR UPDATE OF id,auth_user_id,pin_hash,credential_version OR DELETE ON public.staff_accounts
    FOR EACH ROW EXECUTE FUNCTION ocais_private.protect_staff_credentials();
REVOKE ALL ON FUNCTION ocais_private.protect_staff_credentials() FROM PUBLIC,anon,authenticated,service_role;
REVOKE TRUNCATE ON public.staff_accounts FROM PUBLIC,anon,authenticated,service_role;

-- The established factor guard also protects Hospital factors. Patient paths are unchanged.
CREATE OR REPLACE FUNCTION ocais_private.protect_platform_factor()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
    IF current_user IN ('anon','authenticated','service_role') AND (
        (TG_OP<>'INSERT' AND OLD.portal IN ('hospital','admin'))
        OR (TG_OP<>'DELETE' AND NEW.portal IN ('hospital','admin'))
    ) THEN
        RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Operator factors require a governed transition';
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

-- Ordinary PIN/password verification can insert an unprepared challenge. Only the
-- existing approved routines may write the factor envelope or scoped enrollment state.
REVOKE INSERT,UPDATE,TRUNCATE ON public.auth_challenges,public.auth_operator_invitations
    FROM PUBLIC,anon,authenticated,service_role;
GRANT INSERT (token_hash,portal,account_id,account_version,purpose) ON public.auth_challenges TO service_role;

-- Earlier Hospital artifacts did not encode their issue purpose. Neither an
-- unclassified invitation nor a previously prepared enrollment can be carried forward.
DELETE FROM public.auth_operator_invitations WHERE portal='hospital';
DELETE FROM public.auth_challenges WHERE portal='hospital' AND purpose='enroll_mfa';
