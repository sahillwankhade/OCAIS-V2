-- Keep compatibility for signed borrowers of safe data, not for old table-wide
-- grants. No role (including an unmapped legacy staff anchor) is exempt.
DO $$
DECLARE item record;
BEGIN
    FOR item IN SELECT tablename, policyname FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename IN ('doctors','patients','family_members','appointments','doctor_schedules',
              'clinic_holidays','audit_logs','digital_forms','prescriptions','payments','notifications',
              'queue_positions','hospital_devices','notification_deliveries')
    LOOP
        EXECUTE format('DROP POLICY %I ON public.%I', item.policyname, item.tablename);
    END LOOP;
END;
$$;

REVOKE ALL ON public.doctors, public.patients, public.family_members, public.appointments,
    public.doctor_schedules, public.clinic_holidays, public.audit_logs, public.digital_forms,
    public.prescriptions, public.payments, public.notifications, public.queue_positions,
    public.hospital_devices, public.notification_deliveries, public.webhook_events,
    public.hospitals FROM PUBLIC, anon, authenticated;

-- The only existing directory consumed by the web app. Doctor publication
-- awaits verified profile data and an explicit publication state (7D).
DROP POLICY "Superadmin full access hospitals" ON public.hospitals;
GRANT SELECT (id, name, city, deleted_at) ON public.hospitals TO anon, authenticated;
GRANT UPDATE (opening_time, closing_time) ON public.hospitals TO authenticated;

-- These predicates resolve ownership from the exact current native/application
-- binding (including additional assurance), never from a supplied subject.
CREATE FUNCTION ocais_private.is_patient_owner(p_patient_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT coalesce(ocais_private.bound_identity()->>'patientId' = p_patient_id::text, false)
$$;

CREATE FUNCTION ocais_private.valid_booking_relationship(p_patient_id uuid, p_family_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT ocais_private.is_patient_owner(p_patient_id) AND (p_family_id IS NULL OR EXISTS (
        SELECT 1 FROM public.family_members f
        WHERE f.id = p_family_id AND f.primary_patient_id = p_patient_id AND f.deleted_at IS NULL))
$$;

CREATE FUNCTION ocais_private.owns_booking_payment(p_appointment_id uuid, p_patient_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT ocais_private.is_patient_owner(p_patient_id) AND EXISTS (
        SELECT 1 FROM public.appointments a
        WHERE a.id = p_appointment_id AND a.patient_id = p_patient_id AND a.deleted_at IS NULL
          AND ocais_private.valid_booking_relationship(a.patient_id, a.family_member_id))
$$;

REVOKE ALL ON FUNCTION ocais_private.is_patient_owner(uuid), ocais_private.valid_booking_relationship(uuid, uuid),
    ocais_private.owns_booking_payment(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION ocais_private.is_patient_owner(uuid), ocais_private.valid_booking_relationship(uuid, uuid),
    ocais_private.owns_booking_payment(uuid, uuid) TO authenticated;

CREATE POLICY patient_profile_read ON public.patients FOR SELECT TO authenticated
    USING (deleted_at IS NULL AND ocais_private.is_patient_owner(id));
CREATE POLICY patient_family_booker_read ON public.family_members FOR SELECT TO authenticated
    USING (deleted_at IS NULL AND ocais_private.is_patient_owner(primary_patient_id));
CREATE POLICY patient_appointment_read ON public.appointments FOR SELECT TO authenticated
    USING (deleted_at IS NULL AND ocais_private.is_patient_owner(patient_id)
        AND ocais_private.valid_booking_relationship(patient_id, family_member_id));
CREATE POLICY patient_payment_read ON public.payments FOR SELECT TO authenticated
    USING (deleted_at IS NULL AND ocais_private.owns_booking_payment(appointment_id, patient_id));

GRANT SELECT (id, phone, full_name, age, gender, blood_group, address, emergency_contact, email,
    communication_prefs, privacy_accepted_at, privacy_notice_version) ON public.patients TO authenticated;
GRANT SELECT (id, full_name, relationship, age, gender) ON public.family_members TO authenticated;
GRANT SELECT (id, hospital_id, doctor_id, family_member_id, token_number, slot_date, slot_start_time, slot_end_time,
    state, payment_status, amount_paid) ON public.appointments TO authenticated;
GRANT SELECT (id, appointment_id, amount, status, method, created_at) ON public.payments TO authenticated;

-- Staff operational read only: no notes, patient identity, family contact,
-- payment classification, queue priority writes or cross-doctor access.
CREATE FUNCTION public.read_appointment_operations(p_appointment_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT jsonb_build_object('id', a.id, 'tokenNumber', a.token_number, 'state', a.state,
        'slotDate', a.slot_date, 'doctorId', a.doctor_id,
        'manualArrivalEligible', actor.identity->>'role' = 'receptionist' AND a.state = 'BOOKED')
    FROM public.appointments a
    JOIN public.hospitals h ON h.id = a.hospital_id AND h.deleted_at IS NULL
    JOIN public.doctors d ON d.id = a.doctor_id AND d.hospital_id = h.id AND d.deleted_at IS NULL
    CROSS JOIN (SELECT ocais_private.bound_identity() AS identity) actor
    WHERE a.id = p_appointment_id AND a.deleted_at IS NULL
      AND h.id::text = actor.identity->>'hospitalId'
      AND a.slot_date = (now() AT TIME ZONE h.timezone)::date
      AND CASE actor.identity->>'role'
          WHEN 'admin' THEN true
          WHEN 'doctor' THEN a.doctor_id::text = actor.identity->>'doctorId'
              AND a.state IN ('BOOKED', 'CHECKED_IN', 'IN_CONSULT')
          WHEN 'receptionist' THEN a.state IN ('BOOKED', 'CHECKED_IN')
          ELSE false END
$$;

CREATE FUNCTION public.read_hospital_operations(p_hospital_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT jsonb_build_object('hospitalId', h.id, 'activeCount', count(a.id))
    FROM public.hospitals h LEFT JOIN public.appointments a ON a.hospital_id = h.id
        AND a.deleted_at IS NULL AND a.state IN ('BOOKED','CHECKED_IN','IN_CONSULT')
        AND a.slot_date = (now() AT TIME ZONE h.timezone)::date
    CROSS JOIN (SELECT ocais_private.bound_identity() AS identity) actor
    WHERE h.id = p_hospital_id AND h.deleted_at IS NULL
      AND (actor.identity->>'role' = 'superadmin'
        OR (actor.identity->>'role' = 'admin' AND actor.identity->>'hospitalId' = h.id::text))
    GROUP BY h.id
$$;

REVOKE ALL ON FUNCTION public.read_appointment_operations(uuid), public.read_hospital_operations(uuid)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.read_appointment_operations(uuid), public.read_hospital_operations(uuid) TO authenticated;
