-- Recovery is a fixed, case-bound operation. There is no provider contact writer or records-link RPC.
CREATE TABLE ocais_private.patient_recovery_people (
    patient_id uuid PRIMARY KEY REFERENCES public.patients(id),
    person_id uuid NOT NULL,
    verification_ref uuid NOT NULL,
    version uuid NOT NULL DEFAULT gen_random_uuid(),
    revoked_at timestamptz
);

CREATE TABLE ocais_private.patient_recovery_cases (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    intake_hash text UNIQUE NOT NULL CHECK (intake_hash ~ '^[a-f0-9]{64}$'),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    review_until timestamptz NOT NULL DEFAULT (clock_timestamp() + interval '72 hours'),
    state text NOT NULL DEFAULT 'intake' CHECK (state IN
        ('intake','review','approved','held','prepared','completed','rejected','disputed','revoked')),
    action text CHECK (action IN ('contain','replace_factor','historical_disposition')),
    patient_id uuid REFERENCES public.patients(id),
    person_id uuid,
    person_version uuid,
    auth_user_id uuid,
    contact_version bytea,
    prior_factor uuid,
    hospital_id uuid REFERENCES public.hospitals(id),
    appointment_id uuid REFERENCES public.appointments(id),
    source_patient_id uuid REFERENCES public.patients(id),
    evidence_method text CHECK (evidence_method IN ('attended','remote')),
    evidence_ref uuid,
    corroboration_ref uuid,
    revision integer NOT NULL DEFAULT 0,
    requester_session uuid,
    requester_proof uuid[],
    reviewer_session uuid,
    reviewer_proof uuid[],
    decided_at timestamptz,
    approved_until timestamptz,
    appealed_at timestamptz,
    execution_id uuid UNIQUE,
    holds boolean NOT NULL DEFAULT false,
    revoked_sessions_at timestamptz,
    completed_at timestamptz,
    invitation_hash text UNIQUE CHECK (invitation_hash ~ '^[a-f0-9]{64}$'),
    issued_hashes text[] NOT NULL DEFAULT '{}',
    invitation_until timestamptz,
    issued_at timestamptz,
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
    enrollment_hash text UNIQUE CHECK (enrollment_hash ~ '^[a-f0-9]{64}$'),
    factor_id uuid,
    encrypted_factor text,
    CHECK (cardinality(issued_hashes) <= 4),
    CHECK (evidence_ref IS NULL OR (corroboration_ref IS NOT NULL AND evidence_ref <> corroboration_ref)),
    CHECK ((action IS NULL) = (patient_id IS NULL)),
    CHECK ((action = 'historical_disposition') IS NOT DISTINCT FROM
        (CASE WHEN action IS NOT NULL THEN num_nonnulls(hospital_id,appointment_id,source_patient_id)=3 END)),
    CHECK (action = 'historical_disposition' OR num_nonnulls(hospital_id,appointment_id,source_patient_id)=0),
    CHECK (NOT holds OR (action='replace_factor' AND revoked_sessions_at IS NOT NULL
        AND state IN ('held','prepared','revoked'))),
    CHECK (approved_until IS NULL OR approved_until <= review_until),
    CHECK (invitation_until IS NULL OR invitation_until <= approved_until),
    CHECK (state <> 'prepared' OR num_nonnulls(enrollment_hash,factor_id,encrypted_factor)=3),
    CHECK (state <> 'completed' OR completed_at IS NOT NULL)
);

CREATE UNIQUE INDEX one_held_patient_recovery ON ocais_private.patient_recovery_cases(patient_id) WHERE holds;
CREATE INDEX patient_recovery_access_cutoff ON ocais_private.patient_recovery_cases(patient_id,completed_at)
    WHERE revoked_sessions_at IS NOT NULL AND completed_at IS NOT NULL;
CREATE UNIQUE INDEX one_historical_disposition ON ocais_private.patient_recovery_cases(appointment_id)
    WHERE action='historical_disposition' AND state='completed';

CREATE TABLE ocais_private.patient_recovery_audit (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    case_id uuid NOT NULL REFERENCES ocais_private.patient_recovery_cases(id),
    event text NOT NULL,
    actor_id uuid,
    revision integer NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX patient_recovery_audit_case ON ocais_private.patient_recovery_audit(case_id,id);

ALTER TABLE ocais_private.patient_recovery_people ENABLE ROW LEVEL SECURITY;
ALTER TABLE ocais_private.patient_recovery_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE ocais_private.patient_recovery_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ocais_private.patient_recovery_people, ocais_private.patient_recovery_cases,
    ocais_private.patient_recovery_audit FROM PUBLIC,anon,authenticated,service_role;

CREATE TRIGGER lock_patient_recovery_roster BEFORE INSERT OR UPDATE OR DELETE ON ocais_private.patient_recovery_people
    FOR EACH STATEMENT EXECUTE FUNCTION ocais_private.guard_administrators();
CREATE TRIGGER version_patient_recovery_roster BEFORE UPDATE ON ocais_private.patient_recovery_people
    FOR EACH ROW EXECUTE FUNCTION ocais_private.version_privileged_roster();

ALTER TABLE ocais_private.privileged_delegations DROP CONSTRAINT privileged_delegations_capability_check;
ALTER TABLE ocais_private.privileged_delegations ADD CONSTRAINT privileged_delegations_capability_check CHECK (
    capability IN ('request','review','execute','contain','appoint_request','appoint_review',
        'patient_recovery_request','patient_recovery_review','patient_history_request','patient_history_review'));

CREATE OR REPLACE FUNCTION ocais_private.privileged_actor(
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
        IF p_capability NOT IN ('request','patient_history_request','patient_history_review') OR p_hospital IS NULL OR v_identity->>'role' IS DISTINCT FROM 'admin'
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

CREATE FUNCTION ocais_private.patient_recovery_actor(
    p_native uuid,p_hospital uuid,p_approve boolean,p_recent boolean
)
RETURNS uuid[] LANGUAGE sql SET search_path = '' AS $$
    SELECT ocais_private.privileged_actor(p_native,p_hospital,
        CASE WHEN p_hospital IS NULL THEN
            CASE WHEN p_approve THEN 'patient_recovery_review' ELSE 'patient_recovery_request' END
        ELSE
            CASE WHEN p_approve THEN 'patient_history_review' ELSE 'patient_history_request' END
        END,p_recent)
    FROM public.app_sessions s
    WHERE s.auth_session_id=p_native AND s.portal=CASE WHEN p_hospital IS NULL THEN 'admin' ELSE 'hospital' END
$$;

CREATE FUNCTION ocais_private.audit_patient_recovery(p_case ocais_private.patient_recovery_cases,p_event text,p_actor uuid)
RETURNS void LANGUAGE sql SET search_path = '' AS $$
    INSERT INTO ocais_private.patient_recovery_audit(case_id,event,actor_id,revision)
    VALUES (p_case.id,p_event,p_actor,p_case.revision)
$$;

-- The regular binding uses both the existing provider proof and the patient recovery fence.
-- The provider-only half is used by the held, one-use enrollment path, never to bind a session.
ALTER FUNCTION ocais_private.patient_assurance(uuid,uuid,boolean) RENAME TO patient_native_otp_assurance;
CREATE FUNCTION ocais_private.patient_assurance(p_native_id uuid,p_user_id uuid,p_fresh boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT ocais_private.patient_native_otp_assurance(p_native_id,p_user_id,p_fresh)
      AND NOT EXISTS (
        SELECT 1 FROM public.patients p
        JOIN ocais_private.patient_recovery_cases c ON c.patient_id=p.id
        JOIN auth.sessions n ON n.id=p_native_id
        WHERE p.user_id=p_user_id AND (c.holds OR
          (c.revoked_sessions_at IS NOT NULL AND n.created_at<=c.completed_at))
      )
$$;

CREATE FUNCTION ocais_private.lock_patient_recovery_subject(p_user uuid)
RETURNS void LANGUAGE sql SET search_path = '' AS $$
    SELECT p.id FROM public.patients p WHERE p.user_id=p_user AND p.deleted_at IS NULL FOR UPDATE
$$;

CREATE FUNCTION ocais_private.guard_patient_pending_recovery()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    PERFORM ocais_private.lock_patient_recovery_subject(NEW.auth_user_id);
    -- Ordinary OTP can still be provisional for a patient with native MFA.
    IF EXISTS (
        SELECT 1 FROM public.patients p
        JOIN ocais_private.patient_recovery_cases c ON c.patient_id=p.id
        JOIN auth.sessions n ON n.id=NEW.auth_session_id
        WHERE p.user_id=NEW.auth_user_id AND (c.holds OR
          (c.revoked_sessions_at IS NOT NULL AND n.created_at<=c.completed_at))
    ) THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Patient sign-in cannot be finalized'; END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER guard_patient_pending_recovery BEFORE INSERT ON public.auth_patient_pending
    FOR EACH ROW EXECUTE FUNCTION ocais_private.guard_patient_pending_recovery();

-- Lock the patient before any pending/challenge row, matching recovery revocation and factor updates.
ALTER FUNCTION public.open_patient_session(uuid,uuid,text,boolean) SET SCHEMA ocais_private;
ALTER FUNCTION public.complete_patient_onboarding(text,text,text,timestamptz,text,integer,public.gender_type) SET SCHEMA ocais_private;
ALTER FUNCTION public.create_patient_mfa_challenge(text) SET SCHEMA ocais_private;

CREATE FUNCTION public.open_patient_session(
    p_auth_session_id uuid,p_auth_user_id uuid,p_token_hash text,p_remember boolean
) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    PERFORM ocais_private.lock_patient_recovery_subject(p_auth_user_id);
    RETURN ocais_private.open_patient_session(p_auth_session_id,p_auth_user_id,p_token_hash,p_remember);
END;
$$;

CREATE FUNCTION public.complete_patient_onboarding(p_pending_hash text,p_session_hash text,p_encrypted_state text,
    p_access_expires timestamptz,p_full_name text DEFAULT NULL,p_age integer DEFAULT NULL,p_gender public.gender_type DEFAULT NULL)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    PERFORM ocais_private.lock_patient_recovery_subject(
        (SELECT auth_user_id FROM public.auth_patient_pending WHERE token_hash=p_pending_hash));
    RETURN ocais_private.complete_patient_onboarding(p_pending_hash,p_session_hash,p_encrypted_state,
        p_access_expires,p_full_name,p_age,p_gender);
END;
$$;

CREATE FUNCTION public.create_patient_mfa_challenge(p_pending_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    PERFORM ocais_private.lock_patient_recovery_subject(
        (SELECT auth_user_id FROM public.auth_patient_pending WHERE token_hash=p_pending_hash));
    RETURN ocais_private.create_patient_mfa_challenge(p_pending_hash);
END;
$$;

CREATE FUNCTION ocais_private.patient_recovery_phone(p_case ocais_private.patient_recovery_cases)
RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT ocais_private.canonical_auth_phone(p.phone)
    FROM public.patients p JOIN auth.users u ON u.id=p.user_id
    WHERE p.id=p_case.patient_id AND u.id=p_case.auth_user_id
      AND p.deleted_at IS NULL AND u.deleted_at IS NULL AND NOT u.is_anonymous
      AND u.email IS NULL AND u.phone_confirmed_at IS NOT NULL
      AND (u.banned_until IS NULL OR u.banned_until<=now())
      AND ocais_private.canonical_auth_phone(p.phone)='+'||ltrim(u.phone,'+')
      AND extensions.digest(p_case.id::text||':'||ocais_private.canonical_auth_phone(p.phone),'sha256')=p_case.contact_version
$$;

CREATE FUNCTION ocais_private.patient_recovery_subject_current(p_case ocais_private.patient_recovery_cases)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT EXISTS (
        SELECT 1 FROM ocais_private.patient_recovery_people p
        WHERE p.patient_id=p_case.patient_id AND p.person_id=p_case.person_id
            AND p.version=p_case.person_version AND p.revoked_at IS NULL
    ) AND ocais_private.patient_recovery_phone(p_case) IS NOT NULL
      AND (p_case.action<>'replace_factor' OR NOT EXISTS (
        SELECT 1 FROM auth.mfa_factors WHERE user_id=p_case.auth_user_id AND status='verified'
      ))
      AND (p_case.action='historical_disposition' OR p_case.prior_factor IS NOT DISTINCT FROM (
        SELECT id FROM public.auth_factors WHERE portal='patient' AND patient_id=p_case.patient_id
      ))
$$;

CREATE FUNCTION ocais_private.patient_recovery_current(p_case ocais_private.patient_recovery_cases)
RETURNS boolean LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    RETURN p_case.state IN ('approved','held','prepared') AND coalesce(p_case.approved_until>clock_timestamp(),false)
      AND p_case.requester_proof IS NOT NULL AND p_case.reviewer_proof IS NOT NULL
      AND ocais_private.patient_recovery_subject_current(p_case)
      AND ocais_private.patient_recovery_actor(p_case.requester_session,p_case.hospital_id,false,false)
          IS NOT DISTINCT FROM p_case.requester_proof
      AND ocais_private.patient_recovery_actor(p_case.reviewer_session,p_case.hospital_id,true,false)
          IS NOT DISTINCT FROM p_case.reviewer_proof;
END;
$$;

CREATE FUNCTION ocais_private.revoke_patient_recovery_sessions(p_case ocais_private.patient_recovery_cases)
RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    DELETE FROM public.auth_challenges WHERE portal='patient' AND patient_id=p_case.patient_id;
    DELETE FROM auth.sessions WHERE user_id=p_case.auth_user_id;
END;
$$;


CREATE FUNCTION public.intake_patient_recovery(p_intake_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_case ocais_private.patient_recovery_cases;
BEGIN
    IF p_intake_hash IS NULL OR p_intake_hash !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
    INSERT INTO ocais_private.patient_recovery_cases(intake_hash) VALUES (p_intake_hash)
    ON CONFLICT DO NOTHING RETURNING * INTO v_case;
    IF NOT FOUND THEN RETURN false; END IF;
    PERFORM ocais_private.audit_patient_recovery(v_case,'intake',NULL);
    RETURN true;
END;
$$;

CREATE FUNCTION public.appeal_patient_recovery(p_intake_hash text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_case ocais_private.patient_recovery_cases;
BEGIN
    UPDATE ocais_private.patient_recovery_cases SET appealed_at=clock_timestamp()
    WHERE intake_hash=p_intake_hash AND state IN ('rejected','disputed') AND appealed_at IS NULL
      AND decided_at>clock_timestamp()-interval '7 days'
    RETURNING * INTO v_case;
    IF FOUND THEN PERFORM ocais_private.audit_patient_recovery(v_case,'appeal_received',NULL); END IF;
END;
$$;

CREATE FUNCTION public.request_patient_recovery(p_actor_hash text,p_intake_hash text,p_patient uuid,p_action text,
    p_hospital uuid,p_appointment uuid,p_method text,p_evidence uuid,p_corroboration uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_actor uuid[];
    v_native uuid;
    v_case ocais_private.patient_recovery_cases;
    v_person ocais_private.patient_recovery_people;
    v_patient public.patients;
    v_source uuid;
    v_factor uuid;
    v_contact bytea;
BEGIN
    IF p_action IS NULL OR p_action NOT IN ('contain','replace_factor','historical_disposition')
       OR p_method IS NULL OR p_method NOT IN ('attended','remote')
       OR p_evidence IS NULL OR p_corroboration IS NULL OR p_evidence=p_corroboration
       OR (p_action='historical_disposition' AND num_nonnulls(p_hospital,p_appointment)<>2)
       OR (p_action<>'historical_disposition' AND num_nonnulls(p_hospital,p_appointment)<>0) THEN RETURN NULL; END IF;

    PERFORM ocais_private.lock_administrator_guard();
    v_native := ocais_private.privileged_native_session(p_actor_hash);
    v_actor := ocais_private.patient_recovery_actor(v_native,p_hospital,false,true);
    IF v_actor IS NULL THEN RETURN NULL; END IF;
    SELECT * INTO v_case FROM ocais_private.patient_recovery_cases WHERE intake_hash=p_intake_hash FOR UPDATE;
    IF NOT FOUND OR v_case.state NOT IN ('intake','review','approved') OR v_case.review_until<=clock_timestamp()
       OR (v_case.state<>'intake' AND (v_case.requester_proof IS DISTINCT FROM v_actor
          OR v_case.patient_id IS DISTINCT FROM p_patient OR v_case.action IS DISTINCT FROM p_action
          OR v_case.hospital_id IS DISTINCT FROM p_hospital OR v_case.appointment_id IS DISTINCT FROM p_appointment))
       THEN RETURN NULL; END IF;
    SELECT * INTO v_patient FROM public.patients WHERE id=p_patient AND deleted_at IS NULL FOR UPDATE;
    IF NOT FOUND OR v_patient.user_id IS NULL THEN RETURN NULL; END IF;
    SELECT * INTO v_person FROM ocais_private.patient_recovery_people WHERE patient_id=p_patient AND revoked_at IS NULL;
    IF NOT FOUND OR v_person.person_id=v_actor[1] THEN RETURN NULL; END IF;
    v_contact := extensions.digest(v_case.id::text||':'||ocais_private.canonical_auth_phone(v_patient.phone),'sha256');
    v_case.patient_id := p_patient;
    v_case.auth_user_id := v_patient.user_id;
    v_case.contact_version := v_contact;
    IF ocais_private.patient_recovery_phone(v_case) IS NULL THEN RETURN NULL; END IF;

    IF p_action='historical_disposition' THEN
        SELECT a.patient_id INTO v_source FROM public.appointments a
        JOIN public.patients source ON source.id=a.patient_id AND source.user_id IS NULL AND source.deleted_at IS NULL
        WHERE a.id=p_appointment AND a.hospital_id=p_hospital AND a.deleted_at IS NULL
            AND a.family_member_id IS NULL AND a.patient_id<>p_patient;
        IF NOT FOUND OR (v_case.source_patient_id IS NOT NULL AND v_case.source_patient_id<>v_source) THEN RETURN NULL; END IF;
    ELSE
        SELECT id INTO v_factor FROM public.auth_factors WHERE portal='patient' AND patient_id=p_patient;
        IF p_action='replace_factor' AND v_factor IS NULL THEN RETURN NULL; END IF;
    END IF;

    UPDATE ocais_private.patient_recovery_cases SET state='review',action=p_action,patient_id=p_patient,person_id=v_person.person_id,
        person_version=v_person.version,auth_user_id=v_patient.user_id,contact_version=v_contact,prior_factor=v_factor,
        hospital_id=p_hospital,appointment_id=p_appointment,source_patient_id=v_source,
        evidence_method=p_method,evidence_ref=p_evidence,corroboration_ref=p_corroboration,revision=revision+1,
        requester_session=v_native,requester_proof=v_actor,reviewer_session=NULL,reviewer_proof=NULL,approved_until=NULL,decided_at=NULL
    WHERE id=v_case.id RETURNING * INTO v_case;
    PERFORM ocais_private.audit_patient_recovery(v_case,CASE WHEN v_case.revision=1 THEN 'requested' ELSE 'evidence_revised' END,v_actor[4]);
    RETURN v_case.id;
END;
$$;

CREATE FUNCTION public.review_patient_recovery(p_actor_hash text,p_case uuid,p_revision integer,p_decision text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_actor uuid[];
    v_native uuid;
    v_case ocais_private.patient_recovery_cases;
    v_time timestamptz;
BEGIN
    IF p_decision IS NULL OR p_decision NOT IN ('approve','reject','dispute') THEN RETURN false; END IF;
    PERFORM ocais_private.lock_administrator_guard();
    SELECT * INTO v_case FROM ocais_private.patient_recovery_cases WHERE id=p_case FOR UPDATE;
    IF NOT FOUND OR v_case.state<>'review' OR v_case.revision IS DISTINCT FROM p_revision THEN RETURN false; END IF;
    v_native := ocais_private.privileged_native_session(p_actor_hash);
    v_actor := ocais_private.patient_recovery_actor(v_native,v_case.hospital_id,true,true);
    v_time := clock_timestamp();
    IF v_actor IS NULL OR v_actor[1] IN (v_case.person_id,v_case.requester_proof[1])
       OR v_case.review_until<=v_time OR NOT ocais_private.patient_recovery_subject_current(v_case)
       OR ocais_private.patient_recovery_actor(v_case.requester_session,v_case.hospital_id,false,false)
           IS DISTINCT FROM v_case.requester_proof THEN RETURN false; END IF;

    UPDATE ocais_private.patient_recovery_cases SET reviewer_session=v_native,reviewer_proof=v_actor,decided_at=v_time,
        state=CASE p_decision WHEN 'approve' THEN 'approved' WHEN 'reject' THEN 'rejected' ELSE 'disputed' END,
        approved_until=CASE WHEN p_decision='approve' THEN least(v_time+interval '15 minutes',review_until) END
    WHERE id=p_case RETURNING * INTO v_case;
    PERFORM ocais_private.audit_patient_recovery(v_case,v_case.state,v_actor[4]);
    RETURN true;
END;
$$;

CREATE FUNCTION public.revoke_patient_recovery(p_actor_hash text,p_case uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_actor uuid[];
    v_native uuid;
    v_case ocais_private.patient_recovery_cases;
BEGIN
    PERFORM ocais_private.lock_administrator_guard();
    SELECT * INTO v_case FROM ocais_private.patient_recovery_cases WHERE id=p_case FOR UPDATE;
    IF NOT FOUND OR v_case.state NOT IN ('review','approved','held','prepared') THEN RETURN false; END IF;
    v_native := ocais_private.privileged_native_session(p_actor_hash);
    v_actor := ocais_private.patient_recovery_actor(v_native,v_case.hospital_id,false,true);
    IF v_actor IS NULL OR v_actor IS DISTINCT FROM v_case.requester_proof THEN RETURN false; END IF;
    UPDATE ocais_private.patient_recovery_cases SET state='revoked', invitation_hash=NULL,enrollment_hash=NULL,
        encrypted_factor=NULL,factor_id=NULL
    WHERE id=p_case RETURNING * INTO v_case;
    PERFORM ocais_private.audit_patient_recovery(v_case,'revoked',v_actor[4]);
    RETURN true;
END;
$$;

CREATE FUNCTION public.execute_patient_recovery(p_actor_hash text,p_case uuid,p_execution uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_actor uuid[];
    v_native uuid;
    v_case ocais_private.patient_recovery_cases;
    v_prior ocais_private.patient_recovery_cases;
    v_cutoff timestamptz;
BEGIN
    IF p_execution IS NULL THEN RETURN false; END IF;
    PERFORM ocais_private.lock_administrator_guard();
    SELECT * INTO v_case FROM ocais_private.patient_recovery_cases WHERE id=p_case FOR UPDATE;
    IF NOT FOUND OR v_case.requester_proof IS NULL THEN RETURN false; END IF;
    v_native := ocais_private.privileged_native_session(p_actor_hash);
    v_actor := ocais_private.patient_recovery_actor(v_native,v_case.hospital_id,false,true);
    IF v_actor IS NULL OR v_actor IS DISTINCT FROM v_case.requester_proof OR v_native IS DISTINCT FROM v_case.requester_session
       THEN RETURN false; END IF;
    IF v_case.execution_id IS NOT NULL THEN
        RETURN v_case.execution_id=p_execution AND v_case.state IN ('held','prepared','completed');
    END IF;
    IF v_case.state<>'approved' THEN RETURN false; END IF;
    PERFORM ocais_private.lock_patient_recovery_subject(v_case.auth_user_id);
    PERFORM 1 FROM auth.users WHERE id=v_case.auth_user_id FOR SHARE;
    IF NOT ocais_private.patient_recovery_current(v_case) THEN RETURN false; END IF;

    IF v_case.action='historical_disposition' THEN
        PERFORM 1 FROM public.appointments a
        JOIN public.patients source ON source.id=a.patient_id AND source.user_id IS NULL AND source.deleted_at IS NULL
        WHERE a.id=v_case.appointment_id AND a.hospital_id=v_case.hospital_id AND a.patient_id=v_case.source_patient_id
          AND a.deleted_at IS NULL AND a.family_member_id IS NULL FOR UPDATE OF a FOR SHARE OF source;
        IF NOT FOUND THEN RETURN false; END IF;
        IF EXISTS (SELECT 1 FROM ocais_private.patient_recovery_cases c
                   WHERE c.appointment_id=v_case.appointment_id AND c.action=v_case.action AND c.state='completed') THEN
            UPDATE ocais_private.patient_recovery_cases SET state='disputed',execution_id=p_execution,decided_at=clock_timestamp()
            WHERE id=p_case RETURNING * INTO v_case;
            PERFORM ocais_private.audit_patient_recovery(v_case,'conflict',v_actor[4]);
            RETURN false;
        END IF;
        UPDATE ocais_private.patient_recovery_cases SET state='completed',execution_id=p_execution,completed_at=clock_timestamp()
        WHERE id=p_case RETURNING * INTO v_case;
        PERFORM ocais_private.audit_patient_recovery(v_case,'disposition_recorded',v_actor[4]);
        RETURN true;
    END IF;

    SELECT * INTO v_prior FROM ocais_private.patient_recovery_cases WHERE patient_id=v_case.patient_id AND holds FOR UPDATE;
    IF FOUND THEN
        -- A fresh independent case may replace a dead authorization, never release its hold by itself.
        IF v_case.action<>'replace_factor' OR (v_prior.attempts<5 AND ocais_private.patient_recovery_current(v_prior))
           THEN RETURN false; END IF;
        UPDATE ocais_private.patient_recovery_cases SET holds=false,state='revoked',
            invitation_hash=NULL,enrollment_hash=NULL,encrypted_factor=NULL,factor_id=NULL
        WHERE id=v_prior.id;
        PERFORM ocais_private.audit_patient_recovery(v_prior,'hold_superseded',v_actor[4]);
    END IF;

    PERFORM ocais_private.revoke_patient_recovery_sessions(v_case);
    v_cutoff := clock_timestamp();
    UPDATE ocais_private.patient_recovery_cases SET execution_id=p_execution,revoked_sessions_at=v_cutoff,
        state=CASE WHEN action='replace_factor' THEN 'held' ELSE 'completed' END,
        holds=(action='replace_factor'),completed_at=CASE WHEN action='contain' THEN v_cutoff END
    WHERE id=p_case RETURNING * INTO v_case;
    PERFORM ocais_private.audit_patient_recovery(v_case,CASE WHEN v_case.holds THEN 'hold_applied' ELSE 'sessions_contained' END,v_actor[4]);
    RETURN true;
END;
$$;


CREATE FUNCTION public.issue_patient_recovery_invitation(p_actor_hash text,p_case uuid,p_invitation_hash text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_actor uuid[];
    v_native uuid;
    v_case ocais_private.patient_recovery_cases;
BEGIN
    IF p_invitation_hash IS NULL OR p_invitation_hash !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
    PERFORM ocais_private.lock_administrator_guard();
    SELECT * INTO v_case FROM ocais_private.patient_recovery_cases WHERE id=p_case AND holds FOR UPDATE;
    IF NOT FOUND OR v_case.attempts>=5 OR cardinality(v_case.issued_hashes)>=4 OR p_invitation_hash=ANY(v_case.issued_hashes)
       THEN RETURN NULL; END IF;
    v_native := ocais_private.privileged_native_session(p_actor_hash);
    v_actor := ocais_private.patient_recovery_actor(v_native,NULL,false,true);
    IF v_actor IS NULL OR v_actor IS DISTINCT FROM v_case.requester_proof OR v_native IS DISTINCT FROM v_case.requester_session
       THEN RETURN NULL; END IF;
    PERFORM ocais_private.lock_patient_recovery_subject(v_case.auth_user_id);
    PERFORM 1 FROM auth.users WHERE id=v_case.auth_user_id FOR SHARE;
    IF NOT ocais_private.patient_recovery_current(v_case) THEN RETURN NULL; END IF;
    UPDATE ocais_private.patient_recovery_cases SET state='held',invitation_hash=p_invitation_hash,
        issued_hashes=array_append(issued_hashes,p_invitation_hash),issued_at=clock_timestamp(),
        invitation_until=least(approved_until,clock_timestamp()+interval '10 minutes'),
        enrollment_hash=NULL,encrypted_factor=NULL,factor_id=NULL
    WHERE id=p_case RETURNING * INTO v_case;
    PERFORM ocais_private.audit_patient_recovery(v_case,'invitation_issued',v_actor[4]);
    RETURN ocais_private.patient_recovery_phone(v_case);
END;
$$;

CREATE FUNCTION ocais_private.patient_recovery_exchange(p_intake_hash text,p_proof_hash text,p_prepared boolean)
RETURNS ocais_private.patient_recovery_cases LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE v_case ocais_private.patient_recovery_cases;
BEGIN
    IF p_proof_hash IS NULL THEN RETURN NULL; END IF;
    PERFORM ocais_private.lock_administrator_guard();
    SELECT * INTO v_case FROM ocais_private.patient_recovery_cases WHERE intake_hash=p_intake_hash AND holds
      AND ((p_prepared AND state='prepared' AND enrollment_hash=p_proof_hash)
          OR (NOT p_prepared AND state='held' AND invitation_hash=p_proof_hash)) FOR UPDATE;
    IF NOT FOUND OR v_case.invitation_until IS NULL OR v_case.invitation_until<=clock_timestamp() THEN RETURN NULL; END IF;
    PERFORM ocais_private.lock_patient_recovery_subject(v_case.auth_user_id);
    PERFORM 1 FROM auth.users WHERE id=v_case.auth_user_id FOR SHARE;
    IF NOT ocais_private.patient_recovery_current(v_case) THEN RETURN NULL; END IF;
    RETURN v_case;
END;
$$;

CREATE FUNCTION public.patient_recovery_otp_destination(p_intake_hash text,p_invitation_hash text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_case ocais_private.patient_recovery_cases;
BEGIN
    v_case := ocais_private.patient_recovery_exchange(p_intake_hash,p_invitation_hash,false);
    IF v_case.id IS NULL OR v_case.attempts>=5 THEN RETURN NULL; END IF;
    RETURN ocais_private.patient_recovery_phone(v_case);
END;
$$;

CREATE FUNCTION public.take_patient_recovery_attempt(p_intake_hash text,p_proof_hash text,p_prepared boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_case ocais_private.patient_recovery_cases;
BEGIN
    v_case := ocais_private.patient_recovery_exchange(p_intake_hash,p_proof_hash,p_prepared);
    IF v_case.id IS NULL OR v_case.attempts>=5 THEN RETURN NULL; END IF;
    UPDATE ocais_private.patient_recovery_cases SET attempts=attempts+1
    WHERE id=v_case.id RETURNING * INTO v_case;
    RETURN CASE WHEN p_prepared THEN jsonb_build_object('attempt',v_case.attempts,'factor',v_case.factor_id,'encrypted',v_case.encrypted_factor)
        ELSE jsonb_build_object('attempt',v_case.attempts,'phone',ocais_private.patient_recovery_phone(v_case),'subject',v_case.auth_user_id) END;
END;
$$;

CREATE FUNCTION public.prepare_patient_recovery_enrollment(p_intake_hash text,p_invitation_hash text,p_attempt integer,
    p_native uuid,p_enrollment_hash text,p_factor uuid,p_encrypted_factor text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_case ocais_private.patient_recovery_cases;
BEGIN
    v_case := ocais_private.patient_recovery_exchange(p_intake_hash,p_invitation_hash,false);
    IF v_case.id IS NULL OR v_case.attempts=0 OR v_case.attempts IS DISTINCT FROM p_attempt
       OR p_enrollment_hash IS NULL OR p_enrollment_hash !~ '^[a-f0-9]{64}$' OR p_factor IS NULL
       OR p_encrypted_factor IS NULL OR p_encrypted_factor !~ '^v1\.[A-Za-z0-9_-]{1,32}\.[a-f0-9]{24}\.[a-f0-9]{40}\.[a-f0-9]{32}$'
       OR NOT ocais_private.patient_native_otp_assurance(p_native,v_case.auth_user_id,true)
       OR EXISTS (SELECT 1 FROM public.app_sessions WHERE auth_session_id=p_native)
       OR EXISTS (SELECT 1 FROM public.auth_patient_pending WHERE auth_session_id=p_native)
       THEN RETURN false; END IF;
    DELETE FROM auth.sessions WHERE id=p_native AND user_id=v_case.auth_user_id AND created_at>=v_case.issued_at;
    IF NOT FOUND THEN RETURN false; END IF;
    UPDATE ocais_private.patient_recovery_cases SET state='prepared',invitation_hash=NULL,
        enrollment_hash=p_enrollment_hash,factor_id=p_factor,encrypted_factor=p_encrypted_factor
    WHERE id=v_case.id RETURNING * INTO v_case;
    PERFORM ocais_private.audit_patient_recovery(v_case,'contact_proved_enrollment_prepared',NULL);
    RETURN true;
END;
$$;

CREATE FUNCTION public.finish_patient_recovery_enrollment(p_intake_hash text,p_enrollment_hash text,p_attempt integer,
    p_factor uuid,p_step bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_case ocais_private.patient_recovery_cases;
    v_step bigint := floor(extract(epoch FROM clock_timestamp())/30);
BEGIN
    v_case := ocais_private.patient_recovery_exchange(p_intake_hash,p_enrollment_hash,true);
    IF v_case.id IS NULL OR v_case.attempts < 2 OR v_case.attempts IS DISTINCT FROM p_attempt
       OR v_case.factor_id IS DISTINCT FROM p_factor OR p_step IS NULL OR p_step NOT BETWEEN v_step-1 AND v_step+1
       THEN RETURN false; END IF;
    DELETE FROM public.auth_factors WHERE portal='patient' AND patient_id=v_case.patient_id AND id=v_case.prior_factor;
    IF NOT FOUND THEN RETURN false; END IF;
    INSERT INTO public.auth_factors(id,portal,patient_id,encrypted_secret,last_step)
    VALUES (p_factor,'patient',v_case.patient_id,v_case.encrypted_factor,p_step);
    PERFORM ocais_private.revoke_patient_recovery_sessions(v_case);
    UPDATE ocais_private.patient_recovery_cases SET state='completed',holds=false,completed_at=clock_timestamp(),
        enrollment_hash=NULL,encrypted_factor=NULL
    WHERE id=v_case.id RETURNING * INTO v_case;
    PERFORM ocais_private.audit_patient_recovery(v_case,'factor_replaced',NULL);
    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION ocais_private.patient_recovery_actor(uuid,uuid,boolean,boolean),
    ocais_private.audit_patient_recovery(ocais_private.patient_recovery_cases,text,uuid),
    ocais_private.patient_native_otp_assurance(uuid,uuid,boolean),ocais_private.patient_assurance(uuid,uuid,boolean),
    ocais_private.lock_patient_recovery_subject(uuid),ocais_private.guard_patient_pending_recovery(),
    ocais_private.open_patient_session(uuid,uuid,text,boolean),
    ocais_private.complete_patient_onboarding(text,text,text,timestamptz,text,integer,public.gender_type),
    ocais_private.create_patient_mfa_challenge(text),
    ocais_private.patient_recovery_phone(ocais_private.patient_recovery_cases),
    ocais_private.patient_recovery_subject_current(ocais_private.patient_recovery_cases),
    ocais_private.patient_recovery_current(ocais_private.patient_recovery_cases),
    ocais_private.revoke_patient_recovery_sessions(ocais_private.patient_recovery_cases),
    ocais_private.patient_recovery_exchange(text,text,boolean)
    FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION
    public.open_patient_session(uuid,uuid,text,boolean),
    public.complete_patient_onboarding(text,text,text,timestamptz,text,integer,public.gender_type),
    public.create_patient_mfa_challenge(text),
    public.intake_patient_recovery(text),public.appeal_patient_recovery(text),
    public.request_patient_recovery(text,text,uuid,text,uuid,uuid,text,uuid,uuid),
    public.review_patient_recovery(text,uuid,integer,text),public.revoke_patient_recovery(text,uuid),
    public.execute_patient_recovery(text,uuid,uuid),public.issue_patient_recovery_invitation(text,uuid,text),
    public.patient_recovery_otp_destination(text,text),public.take_patient_recovery_attempt(text,text,boolean),
    public.prepare_patient_recovery_enrollment(text,text,integer,uuid,text,uuid,text),
    public.finish_patient_recovery_enrollment(text,text,integer,uuid,bigint)
    FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION
    public.open_patient_session(uuid,uuid,text,boolean),
    public.complete_patient_onboarding(text,text,text,timestamptz,text,integer,public.gender_type),
    public.create_patient_mfa_challenge(text),
    public.intake_patient_recovery(text),public.appeal_patient_recovery(text),
    public.request_patient_recovery(text,text,uuid,text,uuid,uuid,text,uuid,uuid),
    public.review_patient_recovery(text,uuid,integer,text),public.revoke_patient_recovery(text,uuid),
    public.execute_patient_recovery(text,uuid,uuid),public.issue_patient_recovery_invitation(text,uuid,text),
    public.patient_recovery_otp_destination(text,text),public.take_patient_recovery_attempt(text,text,boolean),
    public.prepare_patient_recovery_enrollment(text,text,integer,uuid,text,uuid,text),
    public.finish_patient_recovery_enrollment(text,text,integer,uuid,bigint)
    TO service_role;
