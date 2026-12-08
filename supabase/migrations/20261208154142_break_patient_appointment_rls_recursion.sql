CREATE SCHEMA IF NOT EXISTS ocais_private;
REVOKE ALL ON SCHEMA ocais_private FROM PUBLIC;
GRANT USAGE ON SCHEMA ocais_private TO authenticated;

-- The appointments policies also consult patients. Read only the appointment
-- relationship here to avoid applying both tables' policies recursively.
CREATE FUNCTION ocais_private.staff_has_hospital_appointment(p_patient_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT public.current_user_role() IN ('doctor', 'receptionist', 'admin')
        AND EXISTS (
            SELECT 1 FROM public.appointments
            WHERE patient_id = p_patient_id
              AND hospital_id = public.current_user_hospital_id()
        );
$$;

REVOKE ALL ON FUNCTION ocais_private.staff_has_hospital_appointment(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ocais_private.staff_has_hospital_appointment(UUID) TO authenticated;

ALTER POLICY "Staff hospital patients" ON public.patients
    TO authenticated
    USING (ocais_private.staff_has_hospital_appointment(id));
