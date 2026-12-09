-- 002_remaining_tables_and_rls.sql
-- Remaining tables, RLS, functions, and triggers for OCAIS V2

-- ============================================================================
-- REMAINING TABLES
-- ============================================================================

-- Payments
CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID NOT NULL REFERENCES appointments(id) ON DELETE RESTRICT,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    razorpay_order_id TEXT,
    razorpay_payment_id TEXT,
    razorpay_signature TEXT,
    amount INT NOT NULL,
    status payment_status NOT NULL DEFAULT 'PENDING',
    method payment_method NOT NULL DEFAULT 'ONLINE_MOCK',
    webhook_payload JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_payments_appointment ON payments (appointment_id);
CREATE INDEX idx_payments_patient ON payments (patient_id, created_at DESC);
CREATE INDEX idx_payments_razorpay_order ON payments (razorpay_order_id) WHERE razorpay_order_id IS NOT NULL;
CREATE INDEX idx_payments_status ON payments (status) WHERE status IN ('PENDING', 'PAID');

-- Audit Logs (Immutable)
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID REFERENCES hospitals(id) ON DELETE SET NULL,
    user_id UUID,
    role TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id UUID NOT NULL,
    old_state TEXT,
    new_state TEXT,
    metadata JSONB,
    ip_address INET,
    user_agent TEXT,
    request_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_hospital_time ON audit_logs (hospital_id, created_at DESC);
CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_type, entity_id);
CREATE INDEX idx_audit_logs_user ON audit_logs (user_id, created_at DESC);
CREATE INDEX idx_audit_logs_request ON audit_logs (request_id);

-- App Sessions (RLS-Protected)
CREATE TABLE app_sessions (
    token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
    identity JSONB NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    staff_id UUID REFERENCES staff_accounts(id) ON DELETE CASCADE,
    staff_version UUID,
    operator_epoch TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_app_sessions_expiry ON app_sessions (expires_at);
CREATE INDEX idx_app_sessions_staff ON app_sessions (staff_id) WHERE staff_id IS NOT NULL;

-- Auth Attempts (Rate Limiting)
CREATE TABLE auth_attempts (
    bucket TEXT PRIMARY KEY,
    attempts INT NOT NULL DEFAULT 1,
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_auth_attempts_expiry ON auth_attempts (expires_at);

-- Queue Positions (Real-time)
CREATE TABLE queue_positions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID NOT NULL REFERENCES appointments(id) ON DELETE RESTRICT,
    position INT NOT NULL,
    estimated_wait_minutes INT,
    calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_queue_positions_appointment ON queue_positions (appointment_id);
CREATE INDEX idx_queue_positions_calculated ON queue_positions (calculated_at DESC);

-- Notifications
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
    patient_id UUID REFERENCES patients(id) ON DELETE SET NULL,
    type notification_type NOT NULL,
    template_id TEXT NOT NULL,
    variables JSONB NOT NULL DEFAULT '{}',
    status notification_status NOT NULL DEFAULT 'PENDING',
    scheduled_at TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_hospital ON notifications (hospital_id, created_at DESC);
CREATE INDEX idx_notifications_patient ON notifications (patient_id, created_at DESC);
CREATE INDEX idx_notifications_status ON notifications (status) WHERE status IN ('PENDING', 'SENT');

-- Notification Deliveries
CREATE TABLE notification_deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE RESTRICT,
    channel delivery_channel NOT NULL,
    provider_message_id TEXT,
    status delivery_status NOT NULL DEFAULT 'QUEUED',
    error_message TEXT,
    attempted_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ
);

CREATE INDEX idx_notification_deliveries_notification ON notification_deliveries (notification_id);
CREATE INDEX idx_notification_deliveries_status ON notification_deliveries (status) WHERE status IN ('QUEUED', 'SENT');

-- Webhook Events
CREATE TABLE webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id UUID REFERENCES payments(id) ON DELETE SET NULL,
    provider TEXT NOT NULL,
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL,
    processed BOOLEAN NOT NULL DEFAULT FALSE,
    error_message TEXT,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ
);

CREATE INDEX idx_webhook_events_payment ON webhook_events (payment_id);
CREATE INDEX idx_webhook_events_processed ON webhook_events (processed, received_at) WHERE processed = FALSE;

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================

-- Enable RLS on ALL tables
ALTER TABLE hospitals ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctor_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinic_holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospital_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE digital_forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE prescriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE queue_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_events ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- RLS HELPER FUNCTIONS
-- ============================================================================

CREATE OR REPLACE FUNCTION current_user_hospital_id()
RETURNS UUID
LANGUAGE plpgsql STABLE AS $$
BEGIN
    RETURN NULLIF(current_setting('request.jwt.claim.hospital_id', true), '')::UUID;
END;
$$;

CREATE OR REPLACE FUNCTION current_user_role()
RETURNS TEXT
LANGUAGE plpgsql STABLE AS $$
BEGIN
    RETURN NULLIF(current_setting('request.jwt.claim.role', true), '');
END;
$$;

CREATE OR REPLACE FUNCTION current_user_subject_id()
RETURNS UUID
LANGUAGE plpgsql STABLE AS $$
BEGIN
    RETURN NULLIF(current_setting('request.jwt.claim.subject_id', true), '')::UUID;
END;
$$;

CREATE OR REPLACE FUNCTION current_user_staff_id()
RETURNS UUID
LANGUAGE plpgsql STABLE AS $$
BEGIN
    RETURN NULLIF(current_setting('request.jwt.claim.staff_id', true), '')::UUID;
END;
$$;

-- ============================================================================
-- RLS POLICIES: Hospitals
-- ============================================================================

CREATE POLICY "Public read hospitals" ON hospitals FOR SELECT
    USING (deleted_at IS NULL);

CREATE POLICY "Admin update own hospital" ON hospitals FOR UPDATE
    USING (id = current_user_hospital_id() AND current_user_role() = 'admin')
    WITH CHECK (id = current_user_hospital_id() AND current_user_role() = 'admin');

CREATE POLICY "Superadmin full access hospitals" ON hospitals FOR ALL
    USING (current_user_role() = 'superadmin');

-- ============================================================================
-- RLS POLICIES: Doctors
-- ============================================================================

CREATE POLICY "Public read doctors" ON doctors FOR SELECT
    USING (deleted_at IS NULL);

CREATE POLICY "Staff update hospital doctors" ON doctors FOR UPDATE
    USING (hospital_id = current_user_hospital_id() AND current_user_role() IN ('admin', 'doctor'))
    WITH CHECK (hospital_id = current_user_hospital_id() AND current_user_role() IN ('admin', 'doctor'));

CREATE POLICY "Admin insert doctors" ON doctors FOR INSERT
    WITH CHECK (hospital_id = current_user_hospital_id() AND current_user_role() = 'admin');

CREATE POLICY "Superadmin full access doctors" ON doctors FOR ALL
    USING (current_user_role() = 'superadmin');

-- ============================================================================
-- RLS POLICIES: Patients
-- ============================================================================

CREATE POLICY "Patient own record" ON patients FOR SELECT
    USING (user_id = current_user_subject_id() AND current_user_role() = 'patient');

CREATE POLICY "Patient insert own record" ON patients FOR INSERT
    WITH CHECK (user_id = current_user_subject_id() AND current_user_role() = 'patient');

CREATE POLICY "Patient update own record" ON patients FOR UPDATE
    USING (user_id = current_user_subject_id() AND current_user_role() = 'patient')
    WITH CHECK (user_id = current_user_subject_id() AND current_user_role() = 'patient');

CREATE POLICY "Staff hospital patients" ON patients FOR SELECT
    USING (
        current_user_role() IN ('doctor', 'receptionist', 'admin')
        AND EXISTS (
            SELECT 1 FROM appointments
            WHERE appointments.patient_id = patients.id
            AND appointments.hospital_id = current_user_hospital_id()
        )
    );

CREATE POLICY "Superadmin full access patients" ON patients FOR ALL
    USING (current_user_role() = 'superadmin');

-- ============================================================================
-- RLS POLICIES: Family Members
-- ============================================================================

CREATE POLICY "Patient own family members" ON family_members FOR ALL
    USING (
        primary_patient_id IN (
            SELECT id FROM patients WHERE user_id = current_user_subject_id()
        )
        AND current_user_role() = 'patient'
    );

CREATE POLICY "Staff family members for appointment" ON family_members FOR SELECT
    USING (
        current_user_role() IN ('doctor', 'receptionist', 'admin')
        AND EXISTS (
            SELECT 1 FROM appointments
            WHERE appointments.family_member_id = family_members.id
            AND appointments.hospital_id = current_user_hospital_id()
        )
    );

-- ============================================================================
-- RLS POLICIES: Appointments
-- ============================================================================

CREATE POLICY "Patient own appointments" ON appointments FOR SELECT
    USING (
        patient_id IN (
            SELECT id FROM patients WHERE user_id = current_user_subject_id()
        )
        AND current_user_role() = 'patient'
    );

CREATE POLICY "Patient insert appointment" ON appointments FOR INSERT
    WITH CHECK (
        patient_id IN (
            SELECT id FROM patients WHERE user_id = current_user_subject_id()
        )
        AND current_user_role() = 'patient'
    );

CREATE POLICY "Patient cancel own appointment" ON appointments FOR UPDATE
    USING (
        patient_id IN (
            SELECT id FROM patients WHERE user_id = current_user_subject_id()
        )
        AND current_user_role() = 'patient'
        AND state IN ('BOOKED', 'CHECKED_IN')
    )
    WITH CHECK (
        state = 'CANCELLED'
    );

CREATE POLICY "Staff hospital appointments" ON appointments FOR ALL
    USING (
        hospital_id = current_user_hospital_id()
        AND current_user_role() IN ('doctor', 'receptionist', 'admin')
    );

CREATE POLICY "Superadmin full access appointments" ON appointments FOR ALL
    USING (current_user_role() = 'superadmin');

-- ============================================================================
-- RLS POLICIES: Doctor Schedules
-- ============================================================================

CREATE POLICY "Public read doctor schedules" ON doctor_schedules FOR SELECT
    USING (TRUE);

CREATE POLICY "Staff manage hospital doctor schedules" ON doctor_schedules FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM doctors
            WHERE doctors.id = doctor_schedules.doctor_id
            AND doctors.hospital_id = current_user_hospital_id()
        )
        AND current_user_role() IN ('admin', 'doctor')
    );

CREATE POLICY "Superadmin full access doctor_schedules" ON doctor_schedules FOR ALL
    USING (current_user_role() = 'superadmin');

-- ============================================================================
-- RLS POLICIES: Clinic Holidays
-- ============================================================================

CREATE POLICY "Public read clinic holidays" ON clinic_holidays FOR SELECT
    USING (TRUE);

CREATE POLICY "Staff manage own clinic holidays" ON clinic_holidays FOR ALL
    USING (hospital_id = current_user_hospital_id() AND current_user_role() IN ('admin', 'doctor'));

CREATE POLICY "Superadmin full access clinic_holidays" ON clinic_holidays FOR ALL
    USING (current_user_role() = 'superadmin');

-- ============================================================================
-- RLS POLICIES: Staff Accounts (Service Role Only)
-- ============================================================================

REVOKE ALL ON staff_accounts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON staff_accounts TO service_role;

CREATE POLICY "Service role staff accounts" ON staff_accounts FOR ALL
    USING (current_user_role() = 'service_role');

-- ============================================================================
-- RLS POLICIES: App Sessions
-- ============================================================================

REVOKE ALL ON app_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON app_sessions TO service_role;

CREATE POLICY "Staff delete own sessions" ON app_sessions FOR DELETE
    USING (staff_id = current_user_staff_id() AND current_user_role() IN ('doctor', 'receptionist', 'admin'));

CREATE POLICY "Service role app sessions" ON app_sessions FOR ALL
    USING (current_user_role() = 'service_role');

-- ============================================================================
-- RLS POLICIES: Auth Attempts
-- ============================================================================

REVOKE ALL ON auth_attempts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth_attempts TO service_role;

-- ============================================================================
-- RLS POLICIES: Audit Logs
-- ============================================================================

CREATE POLICY "Staff hospital audit logs" ON audit_logs FOR SELECT
    USING (hospital_id = current_user_hospital_id() AND current_user_role() IN ('admin', 'doctor', 'receptionist'));

CREATE POLICY "Allow audit log inserts" ON audit_logs FOR INSERT
    WITH CHECK (TRUE);

CREATE POLICY "Superadmin full access audit_logs" ON audit_logs FOR ALL
    USING (current_user_role() = 'superadmin');

-- ============================================================================
-- RLS POLICIES: Digital Forms
-- ============================================================================

CREATE POLICY "Public read active forms" ON digital_forms FOR SELECT
    USING (active = TRUE);

CREATE POLICY "Staff hospital forms" ON digital_forms FOR ALL
    USING (hospital_id = current_user_hospital_id() AND current_user_role() IN ('admin', 'doctor', 'receptionist'));

-- ============================================================================
-- RLS POLICIES: Prescriptions
-- ============================================================================

CREATE POLICY "Patient own prescriptions" ON prescriptions FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM appointments
            WHERE appointments.id = prescriptions.appointment_id
            AND appointments.patient_id IN (
                SELECT id FROM patients WHERE user_id = current_user_subject_id()
            )
        )
        AND current_user_role() = 'patient'
    );

CREATE POLICY "Staff hospital prescriptions" ON prescriptions FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM appointments
            WHERE appointments.id = prescriptions.appointment_id
            AND appointments.hospital_id = current_user_hospital_id()
        )
        AND current_user_role() IN ('doctor', 'receptionist', 'admin')
    );

-- ============================================================================
-- RLS POLICIES: Payments
-- ============================================================================

CREATE POLICY "Patient own payments" ON payments FOR SELECT
    USING (
        patient_id IN (
            SELECT id FROM patients WHERE user_id = current_user_subject_id()
        )
        AND current_user_role() = 'patient'
    );

CREATE POLICY "Staff hospital payments" ON payments FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM appointments
            WHERE appointments.id = payments.appointment_id
            AND appointments.hospital_id = current_user_hospital_id()
        )
        AND current_user_role() IN ('admin', 'doctor', 'receptionist')
    );

-- ============================================================================
-- RLS POLICIES: Notifications
-- ============================================================================

CREATE POLICY "Patient own notifications" ON notifications FOR SELECT
    USING (patient_id IN (
        SELECT id FROM patients WHERE user_id = current_user_subject_id()
    ) AND current_user_role() = 'patient');

CREATE POLICY "Staff hospital notifications" ON notifications FOR ALL
    USING (hospital_id = current_user_hospital_id() AND current_user_role() IN ('admin', 'doctor', 'receptionist'));

-- ============================================================================
-- RLS POLICIES: Queue Positions
-- ============================================================================

CREATE POLICY "Patient own queue position" ON queue_positions FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM appointments
            WHERE appointments.id = queue_positions.appointment_id
            AND appointments.patient_id IN (
                SELECT id FROM patients WHERE user_id = current_user_subject_id()
            )
        )
        AND current_user_role() = 'patient'
    );

CREATE POLICY "Staff hospital queue positions" ON queue_positions FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM appointments
            WHERE appointments.id = queue_positions.appointment_id
            AND appointments.hospital_id = current_user_hospital_id()
        )
        AND current_user_role() IN ('doctor', 'receptionist', 'admin')
    );

-- ============================================================================
-- RLS POLICIES: Hospital Devices
-- ============================================================================

CREATE POLICY "Staff hospital devices" ON hospital_devices FOR ALL
    USING (hospital_id = current_user_hospital_id() AND current_user_role() IN ('admin', 'doctor'));

-- ============================================================================
-- RLS POLICIES: Notification Deliveries
-- ============================================================================

CREATE POLICY "Staff hospital notification deliveries" ON notification_deliveries FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM notifications
            WHERE notifications.id = notification_deliveries.notification_id
            AND notifications.hospital_id = current_user_hospital_id()
        )
        AND current_user_role() IN ('admin', 'doctor', 'receptionist')
    );

-- ============================================================================
-- RLS POLICIES: Webhook Events
-- ============================================================================

CREATE POLICY "Service role webhook events" ON webhook_events FOR ALL
    USING (current_user_role() = 'service_role');