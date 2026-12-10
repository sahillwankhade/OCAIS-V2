-- Phase 5D.2 exposes only fixed suspension operations to the trusted backend.
CREATE TABLE ocais_private.verified_operators (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    person_id uuid NOT NULL,
    staff_id uuid UNIQUE REFERENCES public.staff_accounts(id) ON DELETE RESTRICT,
    operator_id uuid UNIQUE REFERENCES public.platform_operators(id) ON DELETE RESTRICT,
    version uuid NOT NULL DEFAULT gen_random_uuid(),
    ready_at timestamptz,
    revoked_at timestamptz,
    CHECK (num_nonnulls(staff_id, operator_id) = 1)
);

CREATE TABLE ocais_private.privileged_delegations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    operator_mapping uuid NOT NULL REFERENCES ocais_private.verified_operators(id) ON DELETE RESTRICT,
    hospital_id uuid REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    capability text NOT NULL CHECK (capability IN ('request', 'review', 'execute', 'contain')),
    version uuid NOT NULL DEFAULT gen_random_uuid(),
    revoked_at timestamptz
);
CREATE UNIQUE INDEX privileged_delegation_current
    ON ocais_private.privileged_delegations(operator_mapping, hospital_id, capability) NULLS NOT DISTINCT
    WHERE revoked_at IS NULL;

CREATE TABLE ocais_private.privileged_suspensions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    subject_id uuid NOT NULL REFERENCES ocais_private.verified_operators(id) ON DELETE RESTRICT,
    hospital_id uuid REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    mode text NOT NULL DEFAULT 'planned' CHECK (mode IN ('planned','containment')),
    reason_code text NOT NULL CHECK (reason_code IN ('authorized_suspension','credential_compromise')),
    evidence_ref uuid NOT NULL,
    evidence_revision integer NOT NULL DEFAULT 1 CHECK (evidence_revision > 0),
    subject_proof uuid[] NOT NULL,
    requester_session uuid NOT NULL,
    requester_proof uuid[] NOT NULL,
    reviewer_session uuid,
    reviewer_proof uuid[],
    state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','approved','rejected','expired','revoked','executing','consumed','failed')),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    review_until timestamptz NOT NULL,
    decided_at timestamptz,
    approved_until timestamptz,
    execution_id uuid UNIQUE,
    executed_at timestamptz,
    CHECK (review_until >= created_at),
    CHECK ((reviewer_session IS NULL) = (reviewer_proof IS NULL)),
    CHECK (approved_until IS NULL OR (decided_at IS NOT NULL AND approved_until <= review_until)),
    CHECK (state <> 'approved' OR (mode = 'planned' AND reviewer_session IS NOT NULL AND approved_until IS NOT NULL)),
    CHECK (state <> 'consumed' OR (execution_id IS NOT NULL AND executed_at IS NOT NULL))
);

CREATE TABLE ocais_private.administrator_guard (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    eligible_scopes text[] NOT NULL DEFAULT '{}',
    containment_case uuid REFERENCES ocais_private.privileged_suspensions(id) ON DELETE RESTRICT
);
INSERT INTO ocais_private.administrator_guard DEFAULT VALUES;

ALTER TABLE ocais_private.verified_operators ENABLE ROW LEVEL SECURITY;
ALTER TABLE ocais_private.privileged_delegations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ocais_private.privileged_suspensions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ocais_private.administrator_guard ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ocais_private.verified_operators, ocais_private.privileged_delegations,
    ocais_private.privileged_suspensions, ocais_private.administrator_guard
    FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION ocais_private.lock_administrator_guard()
RETURNS void LANGUAGE sql VOLATILE SET search_path = '' AS $$
    -- A real write also fences repeatable-read transactions with an old snapshot.
    UPDATE ocais_private.administrator_guard SET eligible_scopes = eligible_scopes WHERE singleton;
$$;

CREATE FUNCTION ocais_private.guard_administrators()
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
        WHERE v.ready_at IS NOT NULL AND v.revoked_at IS NULL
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

    IF NOT v_scopes @> v_guard.eligible_scopes AND v_guard.containment_case IS NULL THEN
        RAISE EXCEPTION USING ERRCODE = 'P5001', MESSAGE = 'An operational replacement is required';
    END IF;
    UPDATE ocais_private.administrator_guard SET eligible_scopes = v_scopes WHERE singleton;
    RETURN NULL;
END;
$$;

CREATE TRIGGER lock_privileged_continuity BEFORE INSERT OR UPDATE OF auth_user_id, disabled_at OR DELETE ON public.platform_operators
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();
CREATE TRIGGER verify_privileged_continuity AFTER INSERT OR UPDATE OF auth_user_id, disabled_at OR DELETE ON public.platform_operators
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();

CREATE TRIGGER lock_privileged_continuity BEFORE INSERT OR UPDATE OF auth_user_id, disabled_at, deleted_at, role, hospital_id OR DELETE ON public.staff_accounts
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();
CREATE TRIGGER verify_privileged_continuity AFTER INSERT OR UPDATE OF auth_user_id, disabled_at, deleted_at, role, hospital_id OR DELETE ON public.staff_accounts
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();

CREATE TRIGGER lock_privileged_continuity BEFORE INSERT OR UPDATE OF revoked_at OR DELETE ON public.staff_identities
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();
CREATE TRIGGER verify_privileged_continuity AFTER INSERT OR UPDATE OF revoked_at OR DELETE ON public.staff_identities
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();

CREATE TRIGGER lock_privileged_continuity BEFORE INSERT OR UPDATE OF approval_audit_id, revoked_at OR DELETE ON public.staff_memberships
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();
CREATE TRIGGER verify_privileged_continuity AFTER INSERT OR UPDATE OF approval_audit_id, revoked_at OR DELETE ON public.staff_memberships
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();

CREATE TRIGGER lock_privileged_continuity BEFORE INSERT OR UPDATE OF approval_audit_id, revoked_at OR DELETE ON public.staff_role_grants
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();
CREATE TRIGGER verify_privileged_continuity AFTER INSERT OR UPDATE OF approval_audit_id, revoked_at OR DELETE ON public.staff_role_grants
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();

CREATE TRIGGER lock_privileged_continuity BEFORE INSERT OR UPDATE OF deleted_at OR DELETE ON public.hospitals
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();
CREATE TRIGGER verify_privileged_continuity AFTER INSERT OR UPDATE OF deleted_at OR DELETE ON public.hospitals
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();

CREATE TRIGGER lock_privileged_continuity BEFORE INSERT OR UPDATE OF portal, account_id OR DELETE ON public.auth_factors
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();
CREATE TRIGGER verify_privileged_continuity AFTER INSERT OR UPDATE OF portal, account_id OR DELETE ON public.auth_factors
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();

CREATE TRIGGER lock_privileged_continuity BEFORE INSERT OR UPDATE OR DELETE ON ocais_private.verified_operators
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();
CREATE TRIGGER verify_privileged_continuity AFTER INSERT OR UPDATE OR DELETE ON ocais_private.verified_operators
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();

CREATE TRIGGER lock_privileged_continuity BEFORE INSERT OR UPDATE OF deleted_at, banned_until, email, is_anonymous OR DELETE ON auth.users
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();
CREATE TRIGGER verify_privileged_continuity AFTER INSERT OR UPDATE OF deleted_at, banned_until, email, is_anonymous OR DELETE ON auth.users
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();

CREATE TRIGGER lock_privileged_delegation_changes BEFORE INSERT OR UPDATE OR DELETE ON ocais_private.privileged_delegations
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();

CREATE FUNCTION ocais_private.version_privileged_roster()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    IF NEW IS DISTINCT FROM OLD THEN NEW.version := gen_random_uuid(); END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER version_operator_mapping BEFORE UPDATE ON ocais_private.verified_operators
    FOR EACH ROW EXECUTE FUNCTION ocais_private.version_privileged_roster();
CREATE TRIGGER version_delegation BEFORE UPDATE ON ocais_private.privileged_delegations
    FOR EACH ROW EXECUTE FUNCTION ocais_private.version_privileged_roster();

CREATE FUNCTION ocais_private.privileged_native_session(p_session_hash text)
RETURNS uuid LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT auth_session_id FROM public.app_sessions WHERE token_hash = p_session_hash AND portal IN ('hospital','admin');
$$;

CREATE FUNCTION ocais_private.privileged_actor(
    p_native uuid, p_hospital uuid, p_capability text, p_recent boolean
)
RETURNS uuid[] LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    v_session public.app_sessions;
    v_identity jsonb;
    v_time timestamptz;
    v_proof uuid[];
BEGIN
    SELECT s.* INTO v_session FROM public.app_sessions s
    JOIN auth.sessions n ON n.id = s.auth_session_id
    WHERE n.id = p_native AND s.portal IN ('admin','hospital')
      AND (n.not_after IS NULL OR n.not_after > clock_timestamp())
    FOR SHARE OF s,n;
    IF NOT FOUND THEN RETURN NULL; END IF;
    v_time := clock_timestamp();
    v_identity := ocais_private.portal_session_identity(v_session);
    IF v_identity IS NULL OR v_session.expires_at <= v_time THEN RETURN NULL; END IF;

    IF v_session.portal = 'hospital' THEN
        IF p_capability <> 'request' OR p_hospital IS NULL OR v_identity->>'role' IS DISTINCT FROM 'admin'
           OR v_identity->>'hospitalId' IS DISTINCT FROM p_hospital::text
           OR NOT ocais_private.staff_clock_valid(v_session,v_time)
           OR (p_recent AND v_session.created_at <= v_time - interval '5 minutes') THEN RETURN NULL; END IF;
        PERFORM 1 FROM public.staff_accounts
        WHERE id=v_session.staff_id AND credential_version=v_session.staff_version FOR SHARE NOWAIT;
    ELSE
        IF v_identity->>'role' IS DISTINCT FROM 'superadmin'
           OR v_session.last_active_at <= v_time - interval '5 minutes'
           OR v_session.created_at <= v_time - interval '8 hours'
           OR (p_recent AND v_session.created_at <= v_time - interval '2 minutes') THEN RETURN NULL; END IF;
        PERFORM 1 FROM public.platform_operators
        WHERE id=(v_identity->>'operatorId')::uuid AND epoch::text=v_session.operator_epoch FOR SHARE NOWAIT;
    END IF;
    IF NOT FOUND THEN RETURN NULL; END IF;

    SELECT ARRAY[v.person_id,v.version,d.version,coalesce(v.staff_id,v.operator_id)] INTO v_proof
    FROM ocais_private.verified_operators v JOIN ocais_private.privileged_delegations d ON d.operator_mapping = v.id
    WHERE v.revoked_at IS NULL AND d.revoked_at IS NULL AND d.capability = p_capability
      AND d.hospital_id IS NOT DISTINCT FROM p_hospital
      AND (v.staff_id = (v_identity->>'staffId')::uuid OR v.operator_id = (v_identity->>'operatorId')::uuid);
    RETURN v_proof;
EXCEPTION WHEN lock_not_available THEN
    -- Do not wait on a credential rotation that may itself be revoking this session.
    RETURN NULL;
END;
$$;

CREATE FUNCTION ocais_private.privileged_subject(p_subject uuid, p_hospital uuid)
RETURNS uuid[] LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    v_subject ocais_private.verified_operators;
    v_proof uuid[];
BEGIN
    SELECT * INTO v_subject FROM ocais_private.verified_operators WHERE id = p_subject AND revoked_at IS NULL;
    IF NOT FOUND THEN RETURN NULL; END IF;
    IF v_subject.operator_id IS NOT NULL THEN
        SELECT ARRAY[v_subject.person_id,v_subject.version,o.epoch] INTO v_proof
        FROM public.platform_operators o WHERE o.id = v_subject.operator_id AND o.disabled_at IS NULL
          AND p_hospital IS NULL FOR SHARE OF o;
    ELSE
        SELECT ARRAY[v_subject.person_id,v_subject.version,a.credential_version]
               || ARRAY(SELECT i.scope_version FROM public.staff_identities i WHERE i.staff_id = a.id)
               || ARRAY(SELECT m.scope_version FROM public.staff_memberships m WHERE m.staff_id = a.id ORDER BY m.id)
               || ARRAY(SELECT g.scope_version FROM public.staff_role_grants g
                        JOIN public.staff_memberships m ON m.id = g.membership_id WHERE m.staff_id = a.id ORDER BY g.id)
        INTO v_proof
        FROM public.staff_accounts a WHERE a.id = v_subject.staff_id AND a.disabled_at IS NULL AND a.deleted_at IS NULL
          AND (p_hospital IS NULL OR (
            a.hospital_id = p_hospital
            AND EXISTS (SELECT 1 FROM public.hospitals h WHERE h.id = p_hospital AND h.deleted_at IS NULL)
            AND NOT EXISTS (SELECT 1 FROM public.staff_memberships m WHERE m.staff_id = a.id AND m.hospital_id <> p_hospital)
          )) FOR SHARE OF a;
    END IF;
    RETURN v_proof;
END;
$$;

CREATE FUNCTION ocais_private.audit_suspension(p_case ocais_private.privileged_suspensions, p_actor uuid, p_event text)
RETURNS void LANGUAGE sql SET search_path = '' AS $$
    INSERT INTO public.audit_logs (hospital_id,user_id,role,action,entity_type,entity_id,request_id,metadata)
    VALUES (p_case.hospital_id,p_actor,'system','privileged_suspension_' || p_event,
            'authentication',p_case.subject_id,p_case.id,
            jsonb_strip_nulls(jsonb_build_object('evidence_revision',p_case.evidence_revision,'approved_until',p_case.approved_until)));
$$;

CREATE FUNCTION public.request_operator_suspension(
    p_actor_hash text, p_subject uuid, p_hospital uuid, p_evidence uuid
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_actor uuid[];
    v_target uuid[];
    v_native uuid;
    v_case ocais_private.privileged_suspensions;
BEGIN
    PERFORM ocais_private.lock_administrator_guard();
    v_native := ocais_private.privileged_native_session(p_actor_hash);
    v_actor := ocais_private.privileged_actor(v_native,p_hospital,'request',true);
    IF v_actor IS NULL OR p_evidence IS NULL THEN RETURN NULL; END IF;
    v_target := ocais_private.privileged_subject(p_subject,p_hospital);
    IF v_target IS NULL OR v_actor[1] = v_target[1] THEN RETURN NULL; END IF;
    INSERT INTO ocais_private.privileged_suspensions
        (subject_id,hospital_id,reason_code,evidence_ref,subject_proof,requester_session,requester_proof,review_until)
    VALUES (p_subject,p_hospital,'authorized_suspension',p_evidence,v_target,v_native,v_actor,clock_timestamp()+interval '72 hours')
    RETURNING * INTO v_case;
    PERFORM ocais_private.audit_suspension(v_case,v_actor[4],'requested');
    RETURN v_case.id;
END;
$$;

CREATE FUNCTION public.revise_operator_suspension(p_actor_hash text, p_case uuid, p_evidence uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_actor uuid[];
    v_case ocais_private.privileged_suspensions;
BEGIN
    PERFORM ocais_private.lock_administrator_guard();
    SELECT * INTO v_case FROM ocais_private.privileged_suspensions WHERE id=p_case AND mode='planned' FOR UPDATE;
    IF NOT FOUND OR v_case.state NOT IN ('pending','approved') OR v_case.review_until <= clock_timestamp() THEN RETURN false; END IF;
    IF ocais_private.privileged_native_session(p_actor_hash) IS DISTINCT FROM v_case.requester_session THEN RETURN false; END IF;
    v_actor := ocais_private.privileged_actor(v_case.requester_session,v_case.hospital_id,'request',true);
    IF v_actor IS DISTINCT FROM v_case.requester_proof THEN RETURN false; END IF;
    UPDATE ocais_private.privileged_suspensions
    SET evidence_ref=coalesce(p_evidence,evidence_ref), evidence_revision=evidence_revision+1,
        reviewer_session=NULL,reviewer_proof=NULL,approved_until=NULL,decided_at=NULL,
        state=CASE WHEN p_evidence IS NULL THEN 'revoked' ELSE 'pending' END
    WHERE id=p_case RETURNING * INTO v_case;
    PERFORM ocais_private.audit_suspension(v_case,v_actor[4],CASE WHEN p_evidence IS NULL THEN 'revoked' ELSE 'revised' END);
    RETURN true;
END;
$$;

CREATE FUNCTION public.review_operator_suspension(p_actor_hash text, p_case uuid, p_revision integer, p_approve boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_actor uuid[];
    v_native uuid;
    v_case ocais_private.privileged_suspensions;
    v_time timestamptz;
BEGIN
    PERFORM ocais_private.lock_administrator_guard();
    SELECT * INTO v_case FROM ocais_private.privileged_suspensions WHERE id=p_case AND mode='planned' FOR UPDATE;
    IF NOT FOUND OR v_case.state <> 'pending' OR p_revision IS DISTINCT FROM v_case.evidence_revision
       OR p_approve IS NULL THEN RETURN false; END IF;
    v_native := ocais_private.privileged_native_session(p_actor_hash);
    v_actor := ocais_private.privileged_actor(v_native,v_case.hospital_id,'review',true);
    IF v_actor IS NULL OR v_actor[1] IN (v_case.requester_proof[1],v_case.subject_proof[1])
       OR ocais_private.privileged_actor(v_case.requester_session,v_case.hospital_id,'request',false) IS DISTINCT FROM v_case.requester_proof
       OR ocais_private.privileged_subject(v_case.subject_id,v_case.hospital_id) IS DISTINCT FROM v_case.subject_proof THEN RETURN false; END IF;
    v_time := clock_timestamp();
    IF v_case.review_until <= v_time THEN
        UPDATE ocais_private.privileged_suspensions SET state='expired' WHERE id=p_case;
        PERFORM ocais_private.audit_suspension(v_case,v_actor[4],'expired');
        RETURN false;
    END IF;
    UPDATE ocais_private.privileged_suspensions
    SET state=CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
        reviewer_session=v_native,reviewer_proof=v_actor,decided_at=v_time,
        approved_until=CASE WHEN p_approve THEN least(review_until,v_time+interval '15 minutes') END
    WHERE id=p_case RETURNING * INTO v_case;
    PERFORM ocais_private.audit_suspension(v_case,v_actor[4],CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END);
    RETURN true;
END;
$$;

CREATE FUNCTION ocais_private.apply_operator_suspension(p_subject uuid)
RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    v_target ocais_private.verified_operators;
BEGIN
    SELECT * INTO STRICT v_target FROM ocais_private.verified_operators WHERE id=p_subject;
    IF v_target.staff_id IS NOT NULL THEN
        UPDATE public.staff_accounts SET disabled_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=v_target.staff_id;
        PERFORM public.invalidate_operator_sessions(v_target.staff_id,'hospital',false);
        DELETE FROM public.auth_operator_invitations WHERE portal='hospital' AND account_id=v_target.staff_id;
    ELSE
        UPDATE public.platform_operators SET disabled_at=clock_timestamp() WHERE id=v_target.operator_id;
        PERFORM public.invalidate_operator_sessions(v_target.operator_id,'admin',false);
        DELETE FROM public.auth_operator_invitations WHERE portal='admin' AND account_id=v_target.operator_id;
    END IF;
END;
$$;

CREATE FUNCTION public.execute_operator_suspension(p_actor_hash text, p_case uuid, p_execution uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_actor uuid[];
    v_case ocais_private.privileged_suspensions;
BEGIN
    IF p_execution IS NULL THEN RETURN NULL; END IF;
    PERFORM ocais_private.lock_administrator_guard();
    SELECT * INTO v_case FROM ocais_private.privileged_suspensions WHERE id=p_case AND mode='planned' FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    v_actor := ocais_private.privileged_actor(ocais_private.privileged_native_session(p_actor_hash),v_case.hospital_id,'execute',true);
    IF v_actor IS NULL OR v_actor[1] = v_case.subject_proof[1] THEN RETURN NULL; END IF;
    IF v_case.state = 'consumed' AND v_case.execution_id = p_execution THEN RETURN 'already_consumed'; END IF;
    IF v_case.state <> 'approved' OR EXISTS (SELECT 1 FROM ocais_private.privileged_suspensions WHERE execution_id=p_execution) THEN RETURN NULL; END IF;
    IF ocais_private.privileged_actor(v_case.requester_session,v_case.hospital_id,'request',false) IS DISTINCT FROM v_case.requester_proof
       OR ocais_private.privileged_actor(v_case.reviewer_session,v_case.hospital_id,'review',false) IS DISTINCT FROM v_case.reviewer_proof
       OR ocais_private.privileged_subject(v_case.subject_id,v_case.hospital_id) IS DISTINCT FROM v_case.subject_proof THEN
        UPDATE ocais_private.privileged_suspensions SET state='revoked' WHERE id=p_case;
        PERFORM ocais_private.audit_suspension(v_case,v_actor[4],'authority_changed');
        RETURN NULL;
    END IF;
    IF v_case.approved_until <= clock_timestamp() THEN
        UPDATE ocais_private.privileged_suspensions SET state='expired' WHERE id=p_case;
        PERFORM ocais_private.audit_suspension(v_case,v_actor[4],'expired');
        RETURN NULL;
    END IF;
    BEGIN
        UPDATE ocais_private.privileged_suspensions SET state='executing',execution_id=p_execution WHERE id=p_case;
        PERFORM ocais_private.apply_operator_suspension(v_case.subject_id);
        UPDATE ocais_private.privileged_suspensions SET state='consumed',executed_at=clock_timestamp() WHERE id=p_case;
        PERFORM ocais_private.audit_suspension(v_case,v_actor[4],'consumed');
    EXCEPTION WHEN SQLSTATE 'P5001' THEN
        UPDATE ocais_private.privileged_suspensions SET state='failed' WHERE id=p_case;
        PERFORM ocais_private.audit_suspension(v_case,v_actor[4],'replacement_required');
        RETURN NULL;
    END;
    RETURN 'consumed';
END;
$$;

CREATE FUNCTION public.contain_compromised_operator(p_actor_hash text, p_subject uuid, p_hospital uuid, p_evidence uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_actor uuid[];
    v_target uuid[];
    v_native uuid;
    v_case ocais_private.privileged_suspensions;
    v_time timestamptz;
BEGIN
    PERFORM ocais_private.lock_administrator_guard();
    v_native := ocais_private.privileged_native_session(p_actor_hash);
    v_actor := ocais_private.privileged_actor(v_native,p_hospital,'contain',true);
    IF v_actor IS NULL OR p_evidence IS NULL THEN RETURN false; END IF;
    v_target := ocais_private.privileged_subject(p_subject,p_hospital);
    IF v_target IS NULL OR v_actor[1] = v_target[1] THEN RETURN false; END IF;

    v_time := clock_timestamp();
    INSERT INTO ocais_private.privileged_suspensions
        (subject_id,hospital_id,mode,reason_code,evidence_ref,subject_proof,requester_session,requester_proof,
         state,created_at,review_until,execution_id)
    VALUES (p_subject,p_hospital,'containment','credential_compromise',p_evidence,v_target,v_native,v_actor,
            'executing',v_time,v_time,gen_random_uuid())
    RETURNING * INTO v_case;
    UPDATE ocais_private.administrator_guard SET containment_case=v_case.id WHERE singleton;
    PERFORM ocais_private.apply_operator_suspension(v_case.subject_id);
    UPDATE ocais_private.administrator_guard SET containment_case=NULL WHERE singleton;
    UPDATE ocais_private.privileged_suspensions SET state='consumed',executed_at=clock_timestamp() WHERE id=v_case.id;
    PERFORM ocais_private.audit_suspension(v_case,v_actor[4],'contained');
    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION ocais_private.lock_administrator_guard(), ocais_private.guard_administrators(),
    ocais_private.version_privileged_roster(), ocais_private.privileged_native_session(text),
    ocais_private.privileged_actor(uuid,uuid,text,boolean), ocais_private.privileged_subject(uuid,uuid),
    ocais_private.audit_suspension(ocais_private.privileged_suspensions,uuid,text),
    ocais_private.apply_operator_suspension(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.request_operator_suspension(text,uuid,uuid,uuid),
    public.revise_operator_suspension(text,uuid,uuid), public.review_operator_suspension(text,uuid,integer,boolean),
    public.execute_operator_suspension(text,uuid,uuid), public.contain_compromised_operator(text,uuid,uuid,uuid)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.request_operator_suspension(text,uuid,uuid,uuid),
    public.revise_operator_suspension(text,uuid,uuid), public.review_operator_suspension(text,uuid,integer,boolean),
    public.execute_operator_suspension(text,uuid,uuid), public.contain_compromised_operator(text,uuid,uuid,uuid)
    TO service_role;
