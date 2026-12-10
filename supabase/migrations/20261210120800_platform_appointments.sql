-- Platform appointments and recovery share one private subject-bound enrollment ledger.
CREATE TABLE ocais_private.platform_nominees (
    id uuid PRIMARY KEY,
    person_id uuid NOT NULL,
    full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 160),
    official_email text NOT NULL CHECK (char_length(official_email) BETWEEN 5 AND 254 AND official_email = lower(btrim(official_email))
        AND official_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' AND official_email NOT LIKE '%@staff.ocais.invalid'),
    designation text NOT NULL CHECK (char_length(btrim(designation)) BETWEEN 2 AND 120),
    joining_date date NOT NULL,
    mobile text CHECK (mobile ~ '^\+[1-9][0-9]{7,14}$'),
    alternative_contact_ref uuid,
    preferred_language text CHECK (preferred_language IN ('en','hi','mr')),
    timezone text NOT NULL DEFAULT 'Asia/Kolkata' CHECK (char_length(timezone) BETWEEN 1 AND 64),
    organization text NOT NULL DEFAULT 'OCAIS' CHECK (organization = 'OCAIS'),
    identity_evidence uuid NOT NULL,
    contact_evidence uuid NOT NULL,
    contact_hash text NOT NULL CHECK (contact_hash ~ '^[a-f0-9]{64}$'),
    version uuid NOT NULL DEFAULT gen_random_uuid(),
    verified_at timestamptz NOT NULL,
    contact_verified_at timestamptz NOT NULL,
    revoked_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    modified_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX platform_nominee_person ON ocais_private.platform_nominees(person_id);

CREATE TABLE ocais_private.platform_appointments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    operator_id uuid NOT NULL REFERENCES ocais_private.platform_nominees(id),
    person_id uuid NOT NULL,
    nominee_version uuid NOT NULL,
    action text NOT NULL DEFAULT 'appoint' CHECK (action IN ('appoint','recover')),
    authority text NOT NULL DEFAULT 'superadmin' CHECK (authority = 'superadmin'),
    evidence_ref uuid NOT NULL,
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','approved','rejected','prepared','consumed','revoked')),
    requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    review_until timestamptz NOT NULL,
    sponsor_session uuid,
    sponsor_proof uuid[],
    reviewer_session uuid,
    reviewer_proof uuid[],
    approved_until timestamptz,
    incident uuid UNIQUE,
    target_environment uuid,
    witness_ref uuid,
    quorum_versions uuid[],
    target_epoch uuid,
    issue_count integer NOT NULL DEFAULT 0 CHECK (issue_count BETWEEN 0 AND 4),
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
    invitation_hash text UNIQUE CHECK (invitation_hash ~ '^[a-f0-9]{64}$'),
    issued_hashes text[] NOT NULL DEFAULT '{}' CHECK (cardinality(issued_hashes) = issue_count),
    invitation_until timestamptz,
    enrollment_hash text UNIQUE CHECK (enrollment_hash ~ '^[a-f0-9]{64}$'),
    staged_password text,
    staged_factor text,
    factor_id uuid,
    reconciliation_at timestamptz,
    completed_at timestamptz,
    CHECK ((action = 'recover') = (target_epoch IS NOT NULL)),
    CHECK ((sponsor_session IS NULL) = (sponsor_proof IS NULL)),
    CHECK ((reviewer_session IS NULL) = (reviewer_proof IS NULL)),
    CHECK (num_nonnulls(incident,target_environment,witness_ref) IN (0,3)),
    CHECK (approved_until IS NULL OR approved_until <= review_until),
    CHECK (invitation_until IS NULL OR invitation_until <= approved_until),
    CHECK (state <> 'prepared' OR num_nonnulls(staged_password,staged_factor,factor_id,enrollment_hash) = 4),
    CHECK (state <> 'consumed' OR completed_at IS NOT NULL)
);
CREATE INDEX platform_appointment_operator ON ocais_private.platform_appointments(operator_id,state);

-- These tables are empty on install. No public, service-role, or application roster writer.
CREATE TABLE ocais_private.platform_environment (
    id uuid PRIMARY KEY,
    singleton boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton),
    execution_target text NOT NULL CHECK (execution_target = 'isolated-synthetic')
);
CREATE TABLE ocais_private.platform_custodians (
    slot smallint PRIMARY KEY CHECK (slot BETWEEN 1 AND 3),
    id uuid NOT NULL UNIQUE,
    person_id uuid NOT NULL UNIQUE,
    mac_key bytea NOT NULL UNIQUE CHECK (octet_length(mac_key) = 32),
    verified_evidence uuid NOT NULL,
    version uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    revoked_at timestamptz
);
ALTER TABLE ocais_private.platform_appointments ADD FOREIGN KEY (target_environment)
    REFERENCES ocais_private.platform_environment(id);
ALTER TABLE ocais_private.platform_nominees ENABLE ROW LEVEL SECURITY;
ALTER TABLE ocais_private.platform_appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE ocais_private.platform_environment ENABLE ROW LEVEL SECURITY;
ALTER TABLE ocais_private.platform_custodians ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ocais_private.platform_nominees, ocais_private.platform_appointments,
    ocais_private.platform_environment, ocais_private.platform_custodians FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE ocais_private.privileged_delegations DROP CONSTRAINT privileged_delegations_capability_check;
ALTER TABLE ocais_private.privileged_delegations ADD CHECK
    (capability IN ('request','review','execute','contain','appoint_request','appoint_review'));

CREATE TRIGGER lock_platform_nominees BEFORE INSERT OR UPDATE OR DELETE ON ocais_private.platform_nominees
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();
CREATE FUNCTION ocais_private.version_platform_nominee()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    IF NEW IS DISTINCT FROM OLD THEN
        NEW.version := gen_random_uuid();
        NEW.modified_at := clock_timestamp();
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER version_platform_nominees BEFORE UPDATE ON ocais_private.platform_nominees
    FOR EACH ROW EXECUTE FUNCTION ocais_private.version_platform_nominee();
CREATE TRIGGER lock_platform_environment BEFORE INSERT OR UPDATE OR DELETE ON ocais_private.platform_environment
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();
CREATE TRIGGER lock_platform_custodians BEFORE INSERT OR UPDATE OR DELETE ON ocais_private.platform_custodians
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();
CREATE TRIGGER version_platform_custodians BEFORE UPDATE ON ocais_private.platform_custodians
    FOR EACH ROW EXECUTE FUNCTION ocais_private.version_privileged_roster();

CREATE FUNCTION ocais_private.ready_platform_people(p_operator uuid DEFAULT NULL)
RETURNS SETOF uuid LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT DISTINCT v.person_id
    FROM ocais_private.verified_operators v
    JOIN public.platform_operators o ON o.id=v.operator_id AND o.disabled_at IS NULL
    JOIN auth.users u ON u.id=o.auth_user_id AND u.deleted_at IS NULL AND u.banned_until IS NULL
        AND NOT u.is_anonymous AND u.email='admin-'||o.id||'@staff.ocais.invalid'
    JOIN public.auth_factors f ON f.portal='admin' AND f.account_id=o.id
    WHERE v.revoked_at IS NULL AND v.ready_at <= clock_timestamp()
        AND (p_operator IS NULL OR o.id=p_operator);
$$;

CREATE FUNCTION ocais_private.nominee_current(p ocais_private.platform_appointments)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT EXISTS (
        SELECT 1 FROM ocais_private.platform_nominees n WHERE n.id=p.operator_id AND n.person_id=p.person_id
            AND n.version=p.nominee_version AND n.revoked_at IS NULL
            AND n.verified_at <= clock_timestamp() AND n.contact_verified_at <= clock_timestamp()
    ) AND CASE WHEN p.action='appoint' THEN
        NOT EXISTS (SELECT 1 FROM public.platform_operators o WHERE o.id=p.operator_id)
        AND NOT EXISTS (SELECT 1 FROM ocais_private.verified_operators v WHERE v.operator_id IS NOT NULL AND v.person_id=p.person_id)
    ELSE EXISTS (
        SELECT 1 FROM public.platform_operators o JOIN ocais_private.verified_operators v ON v.operator_id=o.id
        WHERE o.id=p.operator_id AND o.epoch=p.target_epoch AND v.person_id=p.person_id AND v.revoked_at IS NULL
    ) END;
$$;

CREATE FUNCTION ocais_private.platform_approval_current(p ocais_private.platform_appointments)
RETURNS boolean LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    IF p.state NOT IN ('approved','prepared') OR p.approved_until IS NULL OR p.approved_until <= clock_timestamp()
       OR NOT ocais_private.nominee_current(p) THEN RETURN false; END IF;
    IF p.action='recover' AND NOT EXISTS (SELECT 1 FROM public.platform_operators o WHERE o.id=p.operator_id AND o.disabled_at IS NOT NULL)
       THEN RETURN false; END IF;
    IF p.sponsor_session IS NOT NULL AND (
        ocais_private.privileged_actor(p.sponsor_session,NULL,'appoint_request',false) IS DISTINCT FROM p.sponsor_proof
        OR NOT EXISTS (SELECT 1 FROM ocais_private.ready_platform_people(p.sponsor_proof[4]))
    ) THEN RETURN false; END IF;
    IF p.incident IS NOT NULL THEN
        RETURN EXISTS (SELECT 1 FROM ocais_private.platform_environment e WHERE e.id=p.target_environment)
            AND (p.action='recover' OR (SELECT count(*) FROM ocais_private.ready_platform_people())=1)
            AND (SELECT count(*) FROM ocais_private.platform_custodians c
                WHERE c.version=ANY(p.quorum_versions) AND c.revoked_at IS NULL) >= 2;
    END IF;
    RETURN p.reviewer_session IS NOT NULL AND p.reviewer_proof IS NOT NULL
        AND EXISTS (SELECT 1 FROM ocais_private.ready_platform_people(p.reviewer_proof[4]))
        AND ocais_private.privileged_actor(p.reviewer_session,NULL,'appoint_review',false) IS NOT DISTINCT FROM p.reviewer_proof;
END;
$$;

CREATE FUNCTION ocais_private.audit_platform_appointment(p ocais_private.platform_appointments,p_event text,p_actor uuid)
RETURNS void LANGUAGE sql SET search_path = '' AS $$
    INSERT INTO public.audit_logs(user_id,role,action,entity_type,entity_id,request_id,metadata)
    VALUES (p_actor,'system','platform_'||p.action||'_'||p_event,'authentication',p.operator_id,p.id,
            jsonb_strip_nulls(jsonb_build_object('revision',p.revision,'incident',p.incident,'witness',p.witness_ref)));
$$;

CREATE FUNCTION public.request_platform_appointment(p_actor_hash text,p_nominee uuid,p_evidence uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_native uuid;
    v_actor uuid[];
    v_nominee ocais_private.platform_nominees;
    v_case ocais_private.platform_appointments;
BEGIN
    PERFORM ocais_private.lock_administrator_guard();
    v_native := ocais_private.privileged_native_session(p_actor_hash);
    v_actor := ocais_private.privileged_actor(v_native,NULL,'appoint_request',true);
    IF v_actor IS NULL OR p_evidence IS NULL OR NOT EXISTS (
        SELECT 1 FROM ocais_private.ready_platform_people(v_actor[4])
    ) THEN RETURN NULL; END IF;
    SELECT * INTO v_nominee FROM ocais_private.platform_nominees WHERE id=p_nominee AND revoked_at IS NULL;
    IF NOT FOUND OR v_actor[1]=v_nominee.person_id THEN RETURN NULL; END IF;
    INSERT INTO ocais_private.platform_appointments(operator_id,person_id,nominee_version,evidence_ref,
        review_until,sponsor_session,sponsor_proof)
    VALUES (p_nominee,v_nominee.person_id,v_nominee.version,p_evidence,clock_timestamp()+interval '72 hours',v_native,v_actor)
    RETURNING * INTO v_case;
    IF NOT ocais_private.nominee_current(v_case) THEN
        DELETE FROM ocais_private.platform_appointments WHERE id=v_case.id;
        RETURN NULL;
    END IF;
    PERFORM ocais_private.audit_platform_appointment(v_case,'requested',v_actor[4]);
    RETURN v_case.id;
END;
$$;

CREATE FUNCTION public.review_platform_appointment(p_actor_hash text,p_case uuid,p_revision integer,p_approve boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_native uuid;
    v_actor uuid[];
    v_case ocais_private.platform_appointments;
    v_time timestamptz;
BEGIN
    PERFORM ocais_private.lock_administrator_guard();
    SELECT * INTO v_case FROM ocais_private.platform_appointments WHERE id=p_case AND action='appoint' AND incident IS NULL FOR UPDATE;
    IF NOT FOUND OR v_case.state <> 'pending' OR p_revision IS DISTINCT FROM v_case.revision OR p_approve IS NULL THEN RETURN false; END IF;
    v_native := ocais_private.privileged_native_session(p_actor_hash);
    v_actor := ocais_private.privileged_actor(v_native,NULL,'appoint_review',true);
    v_time := clock_timestamp();
    IF v_actor IS NULL OR v_actor[1] IN (v_case.person_id,v_case.sponsor_proof[1])
       OR NOT EXISTS (SELECT 1 FROM ocais_private.ready_platform_people(v_actor[4]))
       OR NOT EXISTS (SELECT 1 FROM ocais_private.ready_platform_people(v_case.sponsor_proof[4]))
       OR ocais_private.privileged_actor(v_case.sponsor_session,NULL,'appoint_request',false) IS DISTINCT FROM v_case.sponsor_proof
       OR NOT ocais_private.nominee_current(v_case) OR v_case.review_until <= v_time THEN RETURN false; END IF;
    UPDATE ocais_private.platform_appointments SET reviewer_session=v_native,reviewer_proof=v_actor,
        state=CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
        approved_until=CASE WHEN p_approve THEN least(review_until,v_time+interval '15 minutes') END
    WHERE id=p_case RETURNING * INTO v_case;
    PERFORM ocais_private.audit_platform_appointment(v_case,CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,v_actor[4]);
    RETURN true;
END;
$$;

CREATE FUNCTION public.revise_platform_appointment(p_actor_hash text,p_case uuid,p_evidence uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_native uuid;
    v_actor uuid[];
    v_case ocais_private.platform_appointments;
BEGIN
    PERFORM ocais_private.lock_administrator_guard();
    SELECT * INTO v_case FROM ocais_private.platform_appointments WHERE id=p_case AND action='appoint' FOR UPDATE;
    IF NOT FOUND OR v_case.state NOT IN ('pending','approved','prepared') OR v_case.review_until <= clock_timestamp()
       OR (v_case.incident IS NOT NULL AND p_evidence IS NOT NULL) THEN RETURN false; END IF;
    v_native := ocais_private.privileged_native_session(p_actor_hash);
    v_actor := ocais_private.privileged_actor(v_native,NULL,'appoint_request',true);
    IF v_actor IS NULL OR v_native IS DISTINCT FROM v_case.sponsor_session OR v_actor IS DISTINCT FROM v_case.sponsor_proof THEN RETURN false; END IF;
    UPDATE ocais_private.platform_appointments SET evidence_ref=coalesce(p_evidence,evidence_ref),revision=revision+1,
        state=CASE WHEN p_evidence IS NULL THEN 'revoked' ELSE 'pending' END,reviewer_proof=NULL,reviewer_session=NULL,
        approved_until=NULL,invitation_until=NULL,invitation_hash=NULL,enrollment_hash=NULL,staged_password=NULL,
        staged_factor=NULL,factor_id=NULL,reconciliation_at=NULL
    WHERE id=p_case RETURNING * INTO v_case;
    PERFORM ocais_private.audit_platform_appointment(v_case,CASE WHEN p_evidence IS NULL THEN 'revoked' ELSE 'revised' END,v_actor[4]);
    RETURN true;
END;
$$;

CREATE FUNCTION ocais_private.write_platform_invitation(p ocais_private.platform_appointments,p_digest text,p_actor uuid)
RETURNS boolean LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    IF p_digest IS NULL OR p_digest !~ '^[a-f0-9]{64}$' OR p_digest=ANY(p.issued_hashes)
       OR p.issue_count >= 4 OR p.attempts >= 5
       OR NOT ocais_private.platform_approval_current(p) THEN RETURN false; END IF;
    UPDATE ocais_private.platform_appointments SET state='approved',issue_count=issue_count+1,
        issued_hashes=array_append(issued_hashes,p_digest),
        invitation_hash=p_digest,invitation_until=least(approved_until,clock_timestamp()+interval '10 minutes'),
        enrollment_hash=NULL,staged_password=NULL,staged_factor=NULL,factor_id=NULL,reconciliation_at=NULL
    WHERE id=p.id RETURNING * INTO p;
    PERFORM ocais_private.audit_platform_appointment(p,'invitation_issued',p_actor);
    RETURN true;
END;
$$;

CREATE FUNCTION public.issue_platform_invitation(p_actor_hash text,p_case uuid,p_invitation_hash text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_native uuid;
    v_actor uuid[];
    v_case ocais_private.platform_appointments;
BEGIN
    PERFORM ocais_private.lock_administrator_guard();
    SELECT * INTO v_case FROM ocais_private.platform_appointments WHERE id=p_case AND action='appoint' AND incident IS NULL FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    v_native := ocais_private.privileged_native_session(p_actor_hash);
    v_actor := ocais_private.privileged_actor(v_native,NULL,'appoint_request',true);
    IF v_actor IS NULL OR v_native IS DISTINCT FROM v_case.sponsor_session OR v_actor IS DISTINCT FROM v_case.sponsor_proof
       OR NOT ocais_private.write_platform_invitation(v_case,p_invitation_hash,v_actor[4]) THEN RETURN NULL; END IF;
    RETURN (SELECT official_email FROM ocais_private.platform_nominees WHERE id=v_case.operator_id);
END;
$$;

CREATE FUNCTION public.prepare_platform_enrollment(p_case uuid,p_operator uuid,p_invitation_hash text,p_contact_hash text,
    p_enrollment_hash text,p_password text,p_factor uuid,p_encrypted_factor text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_case ocais_private.platform_appointments;
BEGIN
    PERFORM ocais_private.lock_administrator_guard();
    SELECT * INTO v_case FROM ocais_private.platform_appointments WHERE id=p_case FOR UPDATE;
    IF NOT FOUND OR v_case.operator_id IS DISTINCT FROM p_operator OR v_case.state <> 'approved'
       OR v_case.invitation_hash IS NULL OR v_case.invitation_hash IS DISTINCT FROM p_invitation_hash
       OR v_case.invitation_until <= clock_timestamp() OR v_case.attempts >= 5
       OR NOT ocais_private.platform_approval_current(v_case) THEN RETURN false; END IF;
    UPDATE ocais_private.platform_appointments SET attempts=attempts+1 WHERE id=p_case;
    IF NOT EXISTS (SELECT 1 FROM ocais_private.platform_nominees WHERE id=p_operator AND contact_hash=p_contact_hash)
       OR p_enrollment_hash IS NULL OR p_enrollment_hash !~ '^[a-f0-9]{64}$'
       OR p_password IS NULL OR p_password !~ '^scrypt\$v2\$131072\$8\$1\$[a-f0-9]{32}\$[a-f0-9]{64}$'
       OR p_factor IS NULL OR p_encrypted_factor IS NULL
       OR p_encrypted_factor !~ '^v1\.[a-zA-Z0-9_-]{1,32}\.[a-f0-9]{24}\.[a-f0-9]{40}\.[a-f0-9]{32}$' THEN RETURN false; END IF;
    UPDATE ocais_private.platform_appointments SET state='prepared',invitation_hash=NULL,enrollment_hash=p_enrollment_hash,
        staged_password=p_password,staged_factor=p_encrypted_factor,factor_id=p_factor
    WHERE id=p_case RETURNING * INTO v_case;
    PERFORM ocais_private.audit_platform_appointment(v_case,'enrollment_prepared',NULL);
    RETURN true;
END;
$$;

CREATE FUNCTION public.take_platform_confirmation(p_case uuid,p_enrollment_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_case ocais_private.platform_appointments;
    v_user uuid;
BEGIN
    PERFORM ocais_private.lock_administrator_guard();
    SELECT * INTO v_case FROM ocais_private.platform_appointments WHERE id=p_case FOR UPDATE;
    IF NOT FOUND OR v_case.state <> 'prepared' OR v_case.enrollment_hash IS DISTINCT FROM p_enrollment_hash
       OR v_case.invitation_until <= clock_timestamp() OR v_case.attempts >= 5
       OR NOT ocais_private.platform_approval_current(v_case) THEN RETURN NULL; END IF;
    UPDATE ocais_private.platform_appointments SET attempts=attempts+1 WHERE id=p_case RETURNING * INTO v_case;
    SELECT u.id INTO v_user FROM auth.users u
    WHERE u.email='admin-'||v_case.operator_id||'@staff.ocais.invalid'
      AND u.raw_app_meta_data->>'ocais_reserved'='v1' AND u.deleted_at IS NULL AND NOT u.is_anonymous
      AND (CASE WHEN v_case.action='recover' THEN EXISTS (
        SELECT 1 FROM public.platform_operators o WHERE o.id=v_case.operator_id AND o.auth_user_id=u.id
      ) ELSE u.raw_app_meta_data->>'ocais_appointment'=v_case.id::text END);
    RETURN jsonb_build_object('account',v_case.operator_id,'action',v_case.action,'factor',v_case.factor_id,
        'encrypted',v_case.staged_factor,'attempt',v_case.attempts,'user',v_user);
END;
$$;

CREATE FUNCTION public.note_platform_reconciliation(p_case uuid,p_enrollment_hash text,p_attempt integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_case ocais_private.platform_appointments;
BEGIN
    UPDATE ocais_private.platform_appointments SET reconciliation_at=clock_timestamp()
    WHERE id=p_case AND state='prepared' AND enrollment_hash=p_enrollment_hash AND attempts=p_attempt
        AND reconciliation_at IS NULL
    RETURNING * INTO v_case;
    IF FOUND THEN PERFORM ocais_private.audit_platform_appointment(v_case,'reconciliation_required',NULL); END IF;
END;
$$;

CREATE FUNCTION public.finish_platform_enrollment(p_case uuid,p_enrollment_hash text,p_attempt integer,
    p_user uuid,p_factor uuid,p_step bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_case ocais_private.platform_appointments;
    v_step bigint;
BEGIN
    PERFORM ocais_private.lock_administrator_guard();
    SELECT * INTO v_case FROM ocais_private.platform_appointments WHERE id=p_case FOR UPDATE;
    v_step := floor(extract(epoch FROM clock_timestamp())/30);
    IF NOT FOUND OR v_case.state <> 'prepared' OR v_case.enrollment_hash IS DISTINCT FROM p_enrollment_hash
       OR v_case.invitation_until <= clock_timestamp() OR v_case.factor_id IS DISTINCT FROM p_factor
       OR v_case.attempts < 2 OR v_case.attempts IS DISTINCT FROM p_attempt
       OR p_step IS NULL OR p_step NOT BETWEEN v_step-1 AND v_step+1
       OR NOT ocais_private.platform_approval_current(v_case) THEN RETURN false; END IF;
    PERFORM 1 FROM auth.users u WHERE u.id=p_user AND u.email='admin-'||v_case.operator_id||'@staff.ocais.invalid'
        AND u.raw_app_meta_data->>'ocais_reserved'='v1' AND u.deleted_at IS NULL AND u.banned_until IS NULL
        AND NOT u.is_anonymous AND (v_case.action='recover' OR u.raw_app_meta_data->>'ocais_appointment'=v_case.id::text)
        FOR SHARE;
    IF NOT FOUND THEN RETURN false; END IF;

    IF v_case.action='appoint' THEN
        INSERT INTO public.platform_operators(id,auth_user_id,password_hash) VALUES (v_case.operator_id,p_user,v_case.staged_password);
    ELSE
        PERFORM 1 FROM public.platform_operators WHERE id=v_case.operator_id AND auth_user_id=p_user
            AND disabled_at IS NOT NULL AND epoch=v_case.target_epoch FOR UPDATE;
        IF NOT FOUND THEN RETURN false; END IF;
        PERFORM public.invalidate_operator_sessions(v_case.operator_id,'admin',false);
        DELETE FROM public.auth_factors WHERE portal='admin' AND account_id=v_case.operator_id;
        UPDATE public.platform_operators SET password_hash=v_case.staged_password,disabled_at=NULL WHERE id=v_case.operator_id;
    END IF;
    INSERT INTO public.auth_factors(id,portal,account_id,encrypted_secret,last_step)
    VALUES (p_factor,'admin',v_case.operator_id,v_case.staged_factor,p_step);
    IF v_case.action='appoint' THEN
        INSERT INTO ocais_private.verified_operators(person_id,operator_id,ready_at)
        VALUES (v_case.person_id,v_case.operator_id,clock_timestamp());
    ELSE
        UPDATE ocais_private.verified_operators SET ready_at=clock_timestamp() WHERE operator_id=v_case.operator_id;
    END IF;
    DELETE FROM public.auth_operator_invitations WHERE portal='admin' AND account_id=v_case.operator_id;
    UPDATE ocais_private.platform_appointments SET state='consumed',completed_at=clock_timestamp(),
        invitation_hash=NULL,enrollment_hash=NULL,staged_password=NULL,staged_factor=NULL,reconciliation_at=NULL
    WHERE id=p_case RETURNING * INTO v_case;
    PERFORM ocais_private.audit_platform_appointment(v_case,'activated',v_case.sponsor_proof[4]);
    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION ocais_private.ready_platform_people(uuid),ocais_private.version_platform_nominee(),
    ocais_private.nominee_current(ocais_private.platform_appointments),
    ocais_private.platform_approval_current(ocais_private.platform_appointments),
    ocais_private.audit_platform_appointment(ocais_private.platform_appointments,text,uuid),
    ocais_private.write_platform_invitation(ocais_private.platform_appointments,text,uuid)
    FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.request_platform_appointment(text,uuid,uuid),
    public.review_platform_appointment(text,uuid,integer,boolean),public.revise_platform_appointment(text,uuid,uuid),
    public.issue_platform_invitation(text,uuid,text),public.prepare_platform_enrollment(uuid,uuid,text,text,text,text,uuid,text),
    public.take_platform_confirmation(uuid,text),public.note_platform_reconciliation(uuid,text,integer),
    public.finish_platform_enrollment(uuid,text,integer,uuid,uuid,bigint)
    FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.request_platform_appointment(text,uuid,uuid),
    public.review_platform_appointment(text,uuid,integer,boolean),public.revise_platform_appointment(text,uuid,uuid),
    public.issue_platform_invitation(text,uuid,text),public.prepare_platform_enrollment(uuid,uuid,text,text,text,text,uuid,text),
    public.take_platform_confirmation(uuid,text),public.note_platform_reconciliation(uuid,text,integer),
    public.finish_platform_enrollment(uuid,text,integer,uuid,uuid,bigint)
    TO service_role;
