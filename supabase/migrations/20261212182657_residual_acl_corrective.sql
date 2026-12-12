-- Remove residual DDL privileges while retaining existing runtime DML and RLS.
REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
  ON TABLE
    public.app_sessions,
    public.appointments,
    public.audit_logs,
    public.auth_attempts,
    public.auth_patient_pending,
    public.auth_provider_state,
    public.clinic_holidays,
    public.digital_forms,
    public.doctor_schedules,
    public.doctors,
    public.family_members,
    public.hospital_devices,
    public.hospitals,
    public.notification_deliveries,
    public.notifications,
    public.patients,
    public.payments,
    public.prescriptions,
    public.qr_nonces,
    public.queue_positions,
    public.webhook_events
  FROM service_role;

REVOKE REFERENCES, TRIGGER, MAINTAIN
  ON TABLE
    public.auth_challenges,
    public.auth_factors,
    public.auth_operator_invitations,
    public.platform_operators,
    public.staff_accounts
  FROM service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLES
  FROM anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.current_user_role()
  FROM PUBLIC, anon, authenticated, authenticator, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;

REVOKE ALL ON FUNCTION public.current_user_hospital_id()
  FROM PUBLIC, anon, authenticated, authenticator, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_hospital_id()
  TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.current_user_staff_id()
  FROM PUBLIC, anon, authenticated, authenticator, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_staff_id() TO authenticated;

REVOKE ALL ON FUNCTION public.current_user_subject_id()
  FROM PUBLIC, anon, authenticated, authenticator, service_role;

REVOKE ALL ON FUNCTION public.update_updated_at_column()
  FROM PUBLIC, anon, authenticated, authenticator, service_role;
