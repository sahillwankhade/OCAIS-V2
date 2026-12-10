-- The roster and witness/incident registration are owner-only and empty by default.
ALTER TABLE ocais_private.administrator_guard
    ADD COLUMN platform_recovery_case uuid REFERENCES ocais_private.platform_appointments(id);
CREATE OR REPLACE FUNCTION ocais_private.guard_administrators()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_scopes text[];
    v_guard ocais_private.administrator_guard;
BEGIN
    IF TG_WHEN = 'BEFORE' THEN
        PERFORM ocais_private.lock_administrator_guard();
        RETURN NULL;
    END IF;

    SELECT * INTO v_guard FROM ocais_private.administrator_guard WHERE singleton;
    WITH ready AS (
        SELECT v.staff_id, v.operator_id, v.person_id
        FROM ocais_private.verified_operators v
        LEFT JOIN public.staff_accounts a ON a.id = v.staff_id AND a.disabled_at IS NULL AND a.deleted_at IS NULL
        LEFT JOIN public.platform_operators o ON o.id = v.operator_id AND o.disabled_at IS NULL
        JOIN auth.users u ON u.id = coalesce(a.auth_user_id,o.auth_user_id)
          AND u.deleted_at IS NULL AND u.banned_until IS NULL AND NOT u.is_anonymous
          AND u.email = CASE WHEN a.id IS NOT NULL THEN 'hospital-' || a.id::text ELSE 'admin-' || o.id::text END || '@staff.ocais.invalid'
        JOIN public.auth_factors f ON f.account_id = coalesce(a.id,o.id)
          AND f.portal = CASE WHEN a.id IS NOT NULL THEN 'hospital' ELSE 'admin' END
        WHERE v.ready_at <= clock_timestamp() AND v.revoked_at IS NULL
    ), scopes AS (
        SELECT 'platform' AS scope, person_id FROM ready WHERE operator_id IS NOT NULL
        UNION
        SELECT 'hospital:' || a.hospital_id::text, r.person_id FROM ready r
        JOIN public.staff_accounts a ON a.id = r.staff_id AND a.role = 'admin'
        JOIN public.hospitals h ON h.id = a.hospital_id AND h.deleted_at IS NULL
        WHERE NOT EXISTS (SELECT 1 FROM public.staff_identities i WHERE i.staff_id = r.staff_id)
        UNION
        SELECT 'hospital:' || m.hospital_id::text, r.person_id FROM ready r
        JOIN public.staff_identities i ON i.staff_id = r.staff_id AND i.revoked_at IS NULL
        JOIN public.staff_memberships m ON m.staff_id = i.staff_id AND m.revoked_at IS NULL AND m.approval_audit_id IS NOT NULL
        JOIN public.staff_role_grants g ON g.membership_id = m.id AND g.hospital_id = m.hospital_id
          AND g.role = 'admin' AND g.revoked_at IS NULL AND g.approval_audit_id IS NOT NULL
        JOIN public.hospitals h ON h.id = m.hospital_id AND h.deleted_at IS NULL
    )
    SELECT coalesce(array_agg(DISTINCT scope ORDER BY scope), '{}') INTO v_scopes FROM scopes;

    IF v_guard.containment_case IS NULL AND NOT v_scopes @> (
        CASE WHEN EXISTS (
            SELECT 1 FROM ocais_private.platform_appointments a WHERE a.id=v_guard.platform_recovery_case
              AND a.action='recover' AND a.state='approved' AND a.incident IS NOT NULL
        ) THEN array_remove(v_guard.eligible_scopes,'platform') ELSE v_guard.eligible_scopes END
    ) THEN
        RAISE EXCEPTION USING ERRCODE = 'P5001', MESSAGE = 'An operational replacement is required';
    END IF;
    UPDATE ocais_private.administrator_guard SET eligible_scopes = v_scopes WHERE singleton;
    RETURN NULL;
END;
$$;

CREATE FUNCTION ocais_private.register_platform_incident(p_case uuid,p_operator uuid,p_incident uuid,
    p_environment uuid,p_evidence uuid,p_witness uuid)
RETURNS uuid LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    v_nominee ocais_private.platform_nominees;
    v_case ocais_private.platform_appointments;
    v_epoch uuid;
BEGIN
    PERFORM ocais_private.lock_administrator_guard();
    IF p_incident IS NULL OR p_witness IS NULL OR p_evidence IS NULL
       OR NOT EXISTS (SELECT 1 FROM ocais_private.platform_environment WHERE id=p_environment) THEN RETURN NULL; END IF;
    SELECT * INTO v_nominee FROM ocais_private.platform_nominees WHERE id=p_operator AND revoked_at IS NULL;
    IF NOT FOUND THEN RETURN NULL; END IF;

    IF p_case IS NOT NULL THEN
        SELECT * INTO v_case FROM ocais_private.platform_appointments WHERE id=p_case FOR UPDATE;
        IF NOT FOUND OR v_case.action <> 'appoint' OR v_case.operator_id<>p_operator OR v_case.state<>'pending'
           OR v_case.incident IS NOT NULL OR v_case.evidence_ref<>p_evidence
           OR v_case.review_until<=clock_timestamp() OR NOT ocais_private.nominee_current(v_case)
           OR (SELECT count(*) FROM ocais_private.ready_platform_people()) <> 1
           OR NOT EXISTS (SELECT 1 FROM ocais_private.ready_platform_people(v_case.sponsor_proof[4]))
           OR ocais_private.privileged_actor(v_case.sponsor_session,NULL,'appoint_request',false) IS DISTINCT FROM v_case.sponsor_proof
           THEN RETURN NULL; END IF;
        UPDATE ocais_private.platform_appointments SET incident=p_incident,target_environment=p_environment,witness_ref=p_witness
        WHERE id=p_case RETURNING * INTO v_case;
    ELSE
        SELECT o.epoch INTO v_epoch FROM public.platform_operators o
        JOIN ocais_private.verified_operators v ON v.operator_id=o.id
        WHERE o.id=p_operator AND v.person_id=v_nominee.person_id AND v.revoked_at IS NULL FOR SHARE OF o;
        IF NOT FOUND THEN RETURN NULL; END IF;
        INSERT INTO ocais_private.platform_appointments(operator_id,person_id,nominee_version,action,evidence_ref,
            review_until,incident,target_environment,witness_ref,target_epoch)
        VALUES (p_operator,v_nominee.person_id,v_nominee.version,'recover',p_evidence,
            clock_timestamp()+interval '72 hours',p_incident,p_environment,p_witness,v_epoch)
        RETURNING * INTO v_case;
    END IF;
    PERFORM ocais_private.audit_platform_appointment(v_case,'incident_registered',v_case.sponsor_proof[4]);
    RETURN v_case.id;
END;
$$;

CREATE FUNCTION ocais_private.revoke_platform_incident(p_incident uuid,p_environment uuid)
RETURNS boolean LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE v_case ocais_private.platform_appointments;
BEGIN
    PERFORM ocais_private.lock_administrator_guard();
    UPDATE ocais_private.platform_appointments SET state='revoked',invitation_hash=NULL,enrollment_hash=NULL,
        staged_password=NULL,staged_factor=NULL,factor_id=NULL,reconciliation_at=NULL
    WHERE incident=p_incident AND target_environment=p_environment AND state IN ('pending','approved','prepared')
    RETURNING * INTO v_case;
    IF NOT FOUND THEN RETURN false; END IF;
    PERFORM ocais_private.audit_platform_appointment(v_case,'incident_revoked',NULL);
    RETURN true;
END;
$$;

CREATE FUNCTION public.approve_platform_quorum(p_case uuid,p_incident uuid,p_environment uuid,p_deadline bigint,
    p_invitation_hash text,p_custodians uuid[],p_macs text[])
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_case ocais_private.platform_appointments;
    v_custodian ocais_private.platform_custodians;
    v_subject uuid;
    v_versions uuid[] := '{}';
    v_message text;
    v_now bigint;
    v_index integer;
    v_new boolean;
BEGIN
    PERFORM ocais_private.lock_administrator_guard();
    SELECT * INTO v_case FROM ocais_private.platform_appointments WHERE id=p_case FOR UPDATE;
    v_now := floor(extract(epoch FROM clock_timestamp()));
    IF NOT FOUND OR v_case.incident IS NULL OR v_case.incident IS DISTINCT FROM p_incident
       OR v_case.target_environment IS DISTINCT FROM p_environment
       OR NOT EXISTS (SELECT 1 FROM ocais_private.platform_environment WHERE id=p_environment)
       OR v_case.state NOT IN ('pending','approved','prepared') OR v_case.issue_count>=4 OR v_case.attempts>=5
       OR p_deadline IS NULL OR p_deadline<=v_now OR p_deadline>v_now+900 OR to_timestamp(p_deadline)>v_case.review_until
       OR p_invitation_hash IS NULL OR p_invitation_hash !~ '^[a-f0-9]{64}$'
       OR p_custodians IS NULL OR p_macs IS NULL OR cardinality(p_custodians) NOT BETWEEN 2 AND 3
       OR cardinality(p_custodians)<>cardinality(p_macs) OR array_lower(p_custodians,1)<>1 OR array_lower(p_macs,1)<>1
       OR (SELECT count(*) FROM ocais_private.platform_custodians)<>3
       OR NOT ocais_private.nominee_current(v_case) THEN RETURN false; END IF;

    v_new := v_case.state='pending';
    IF NOT v_new AND (v_case.approved_until IS DISTINCT FROM to_timestamp(p_deadline)
        OR NOT ocais_private.platform_approval_current(v_case)) THEN RETURN false; END IF;
    IF v_case.action='appoint' AND (
        (SELECT count(*) FROM ocais_private.ready_platform_people()) <> 1
        OR NOT EXISTS (SELECT 1 FROM ocais_private.ready_platform_people(v_case.sponsor_proof[4]))
        OR ocais_private.privileged_actor(v_case.sponsor_session,NULL,'appoint_request',false) IS DISTINCT FROM v_case.sponsor_proof
    ) THEN RETURN false; END IF;

    v_message := concat_ws('|','ocais-platform-continuity-v1',p_environment,'isolated-synthetic',p_incident,p_case,
        v_case.action,v_case.operator_id,v_case.person_id,v_case.nominee_version,coalesce(v_case.target_epoch::text,'-'),
        v_case.evidence_ref,v_case.revision,v_case.witness_ref,p_deadline,v_case.issue_count+1,p_invitation_hash);
    FOR v_index IN 1..cardinality(p_custodians) LOOP
        SELECT * INTO v_custodian FROM ocais_private.platform_custodians
        WHERE id=p_custodians[v_index] AND revoked_at IS NULL;
        IF NOT FOUND OR v_custodian.person_id=v_case.person_id OR v_custodian.person_id=v_case.sponsor_proof[1]
           OR v_custodian.version=ANY(v_versions) OR p_macs[v_index] IS NULL OR p_macs[v_index] !~ '^[a-f0-9]{64}$'
           OR extensions.hmac(convert_to(v_message||'|'||v_custodian.id||'|'||v_custodian.version,'UTF8'),
               v_custodian.mac_key,'sha256') IS DISTINCT FROM decode(p_macs[v_index],'hex') THEN RETURN false; END IF;
        v_versions:=array_append(v_versions,v_custodian.version);
    END LOOP;

    UPDATE ocais_private.platform_appointments SET state='approved',
        approved_until=to_timestamp(p_deadline),quorum_versions=v_versions
    WHERE id=p_case RETURNING * INTO v_case;
    PERFORM ocais_private.audit_platform_appointment(v_case,CASE WHEN v_new THEN 'quorum_approved' ELSE 'quorum_reconfirmed' END,NULL);

    IF v_new AND v_case.action='recover' THEN
        SELECT id INTO STRICT v_subject FROM ocais_private.verified_operators
        WHERE operator_id=v_case.operator_id AND person_id=v_case.person_id AND revoked_at IS NULL;
        UPDATE ocais_private.administrator_guard SET platform_recovery_case=p_case WHERE singleton;
        PERFORM ocais_private.apply_operator_suspension(v_subject);
        UPDATE ocais_private.administrator_guard SET platform_recovery_case=NULL WHERE singleton;
        UPDATE ocais_private.platform_appointments SET target_epoch=(
            SELECT epoch FROM public.platform_operators WHERE id=v_case.operator_id)
        WHERE id=p_case RETURNING * INTO v_case;
        PERFORM ocais_private.audit_platform_appointment(v_case,'recovery_fenced',NULL);
    END IF;
    IF NOT ocais_private.write_platform_invitation(v_case,p_invitation_hash,NULL) THEN
        RAISE EXCEPTION USING ERRCODE='P5002', MESSAGE='Continuity authorization could not be committed';
    END IF;
    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION ocais_private.register_platform_incident(uuid,uuid,uuid,uuid,uuid,uuid),
    ocais_private.revoke_platform_incident(uuid,uuid)
    FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.approve_platform_quorum(uuid,uuid,uuid,bigint,text,uuid[],text[])
    FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.approve_platform_quorum(uuid,uuid,uuid,bigint,text,uuid[],text[]) TO service_role;

-- Preserve the Hospital compatibility path but close service-only platform bootstrap and reset.
CREATE OR REPLACE FUNCTION public.issue_operator_onboarding(
    p_account_id uuid, p_portal text, p_hospital_id uuid, p_auth_user_id uuid,
    p_credential_hash text, p_invitation_hash text, p_operator_reference uuid, p_recovery boolean DEFAULT false
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_version uuid;
BEGIN
    IF p_portal IS DISTINCT FROM 'hospital' OR p_recovery IS DISTINCT FROM false OR p_auth_user_id IS NULL
       OR public.lookup_reserved_principal(p_account_id,p_portal) IS DISTINCT FROM p_auth_user_id
       OR p_invitation_hash IS NULL OR p_invitation_hash !~ '^[a-f0-9]{64}$' OR p_credential_hash IS NULL
       OR p_operator_reference IS NULL
       OR NOT EXISTS (SELECT 1 FROM public.hospitals WHERE id=p_hospital_id AND deleted_at IS NULL)
    THEN RETURN false; END IF;
    UPDATE public.staff_accounts SET auth_user_id=p_auth_user_id,pin_hash=p_credential_hash
    WHERE id=p_account_id AND hospital_id=p_hospital_id AND role IN ('doctor','receptionist','admin')
      AND deleted_at IS NULL AND disabled_at IS NULL AND (auth_user_id IS NULL OR auth_user_id=p_auth_user_id)
      AND NOT EXISTS (SELECT 1 FROM public.auth_factors WHERE portal=p_portal AND account_id=p_account_id);
    IF NOT FOUND THEN RETURN false; END IF;
    PERFORM public.invalidate_operator_sessions(p_account_id,p_portal,false);
    SELECT credential_version INTO v_version FROM public.staff_accounts WHERE id=p_account_id;
    INSERT INTO public.auth_operator_invitations(token_hash,portal,account_id,account_version)
    VALUES (p_invitation_hash,p_portal,p_account_id,v_version)
    ON CONFLICT (portal,account_id) DO UPDATE SET token_hash=excluded.token_hash,
        account_version=excluded.account_version,expires_at=excluded.expires_at;
    INSERT INTO public.audit_logs(hospital_id,role,action,entity_type,entity_id,request_id)
    VALUES (p_hospital_id,'system','operator_provisioned','authentication',p_account_id,p_operator_reference);
    RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.prepare_operator_enrollment(
    p_challenge_hash text, p_portal text, p_invitation_hash text, p_factor_id uuid, p_encrypted_factor text
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_pending public.auth_challenges;
BEGIN
    IF p_portal IS DISTINCT FROM 'hospital' THEN RETURN false; END IF;
    SELECT * INTO v_pending FROM public.auth_challenges
    WHERE token_hash = p_challenge_hash AND portal = p_portal AND purpose = 'verify_mfa' AND expires_at > now()
    FOR UPDATE;
    IF NOT FOUND OR p_factor_id IS NULL OR p_encrypted_factor IS NULL OR EXISTS (
        SELECT 1 FROM public.auth_factors WHERE portal = v_pending.portal AND account_id = v_pending.account_id
    ) THEN RETURN false; END IF;
    DELETE FROM public.auth_operator_invitations
    WHERE token_hash = p_invitation_hash AND portal = v_pending.portal AND account_id = v_pending.account_id
      AND account_version = v_pending.account_version AND expires_at > now();
    IF NOT FOUND THEN RETURN false; END IF;
    UPDATE public.auth_challenges SET purpose = 'enroll_mfa', factor_id = p_factor_id, encrypted_factor = p_encrypted_factor
        WHERE token_hash = p_challenge_hash;
    RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.finish_enrolled_operator_login(
    p_challenge_hash text, p_factor_id uuid, p_step bigint, p_auth_session_id uuid, p_token_hash text, p_portal text
)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_pending public.auth_challenges; v_expires timestamptz;
BEGIN
    IF p_portal IS DISTINCT FROM 'hospital' THEN RETURN NULL; END IF;
    SELECT * INTO v_pending FROM public.auth_challenges
    WHERE token_hash = p_challenge_hash AND portal = p_portal AND purpose = 'enroll_mfa'
      AND expires_at > now() AND factor_id = p_factor_id;
    IF NOT FOUND THEN RETURN NULL; END IF;

    IF p_portal = 'hospital' THEN
        PERFORM 1 FROM public.staff_accounts a WHERE a.id = v_pending.account_id FOR UPDATE;
    ELSIF p_portal = 'admin' THEN
        PERFORM 1 FROM public.platform_operators o WHERE o.id = v_pending.account_id FOR UPDATE;
    END IF;
    IF NOT FOUND THEN RETURN NULL; END IF;

    UPDATE public.auth_challenges SET purpose = 'verify_mfa'
    WHERE token_hash = p_challenge_hash AND purpose = 'enroll_mfa' AND expires_at > now();
    IF NOT FOUND THEN RETURN NULL; END IF;
    INSERT INTO public.auth_factors(id, portal, account_id, encrypted_secret)
        VALUES (p_factor_id, p_portal, v_pending.account_id, v_pending.encrypted_factor);
    v_expires := public.finish_operator_login(p_challenge_hash, p_factor_id, p_step, p_auth_session_id, p_token_hash, p_portal);
    IF v_expires IS NULL THEN RAISE EXCEPTION 'Enrollment could not be verified'; END IF;
    RETURN v_expires;
END;
$$;

ALTER FUNCTION public.invalidate_operator_sessions(uuid,text,boolean) SET SCHEMA ocais_private;
REVOKE ALL ON FUNCTION ocais_private.invalidate_operator_sessions(uuid,text,boolean)
    FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.invalidate_operator_sessions(p_account_id uuid,p_portal text,p_reset_mfa boolean DEFAULT false)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF p_portal='admin' AND p_reset_mfa IS DISTINCT FROM false THEN RETURN false; END IF;
    RETURN ocais_private.invalidate_operator_sessions(p_account_id,p_portal,p_reset_mfa);
END;
$$;
REVOKE ALL ON FUNCTION public.invalidate_operator_sessions(uuid,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.invalidate_operator_sessions(uuid,text,boolean) TO service_role;

REVOKE INSERT,UPDATE,DELETE,TRUNCATE ON public.platform_operators FROM PUBLIC,anon,authenticated,service_role;
REVOKE TRUNCATE ON public.auth_factors FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION ocais_private.protect_platform_factor()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    IF current_user='service_role' AND (
        (TG_OP<>'INSERT' AND OLD.portal='admin') OR (TG_OP<>'DELETE' AND NEW.portal='admin')
    ) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Platform factor changes require the governed transition'; END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER protect_platform_factor BEFORE INSERT OR UPDATE OR DELETE ON public.auth_factors
    FOR EACH ROW EXECUTE FUNCTION ocais_private.protect_platform_factor();
REVOKE ALL ON FUNCTION ocais_private.protect_platform_factor() FROM PUBLIC,anon,authenticated,service_role;
