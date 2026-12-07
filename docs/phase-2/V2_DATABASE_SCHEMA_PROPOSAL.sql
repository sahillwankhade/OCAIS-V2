-- V2 Database Schema Proposal
-- Complete SQL DDL for OCAIS V2 PostgreSQL database
-- All tables, indexes, constraints, enums, functions, and RLS policies
-- DO NOT EXECUTE - This is a proposal document only

-- ============================================================================
-- PHASE 1: ENUMS
-- ============================================================================

CREATE TYPE appointment_state AS ENUM (
    'BOOKED', 'CHECKED_IN', 'IN_CONSULT', 'COMPLETED',
    'CANCELLED', 'NO_SHOW', 'SKIPPED'
);

CREATE TYPE staff_role AS ENUM (
    'doctor', 'receptionist', 'admin', 'superadmin'
);

CREATE TYPE patient_role AS ENUM ('patient');

CREATE TYPE gender_type AS ENUM (
    'MALE', 'FEMALE', 'OTHER'
);

CREATE TYPE relationship_type AS ENUM (
    'SPOUSE', 'CHILD', 'PARENT', 'SIBLING', 'OTHER'
);

CREATE TYPE payment_status AS ENUM (
    'PENDING', 'PAID', 'REFUNDED', 'FAILED'
);

CREATE TYPE payment_method AS ENUM (
    'CASH', 'UPI', 'CARD', 'RAZORPAY', 'ONLINE_MOCK'
);

CREATE TYPE device_type AS ENUM (
    'SCAN', 'DISPLAY'
);

CREATE TYPE notification_type AS ENUM (
    'BOOKING_CONFIRMATION', 'QUEUE_UPDATE', 'DELAY_ALERT',
    'FOLLOW_UP_REMINDER', 'PAYMENT_RECEIPT', 'WALKIN_RECEIPT'
);

CREATE TYPE notification_status AS ENUM (
    'PENDING', 'SENT', 'DELIVERED', 'FAILED', 'CANCELLED'
);

CREATE TYPE delivery_channel AS ENUM (
    'SMS', 'WHATSAPP', 'PUSH', 'EMAIL'
);

CREATE TYPE delivery_status AS ENUM (
    'QUEUED', 'SENT', 'DELIVERED', 'FAILED', 'BOUNCED'
);

-- ============================================================================
-- PHASE 2: HELPER FUNCTIONS (for RLS)
-- ============================================================================

CREATE OR REPLACE FUNCTION current_user_hospital_id()
RETURNS TEXT
LANGUAGE plpgsql STABLE AS $$
BEGIN
    RETURN NULLIF(current_setting('request.jwt.claim.hospital_id', true), '');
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
RETURNS TEXT
LANGUAGE plpgsql STABLE AS $$
BEGIN
    RETURN NULLIF(current_setting('request.jwt.claim.subject_id', true), '');
END;
$$;

CREATE OR REPLACE FUNCTION current_user_staff_id()
RETURNS TEXT
LANGUAGE plpgsql STABLE AS $$
BEGIN
    RETURN NULLIF(current_setting('request.jwt.claim.staff_id', true), '');
END;
$$;

-- ============================================================================
-- PHASE 3: CORE TABLES
-- ============================================================================

-- Hospitals (Tenant Root)
CREATE TABLE hospitals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    address TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    pincode TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    opening_time TEXT NOT NULL DEFAULT '08:00',
    closing_time TEXT NOT NULL DEFAULT '20:00',
    departments TEXT[] NOT NULL DEFAULT '{}',
    timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    settings JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_hospitals_city_state ON hospitals (city, state) WHERE deleted_at IS NULL;
CREATE INDEX idx_hospitals_name ON hospitals (name) WHERE deleted_at IS NULL;

-- Doctors
CREATE TABLE doctors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
    full_name TEXT NOT NULL,
    specialization TEXT NOT NULL,
    qualifications TEXT NOT NULL,
    experience_years INT NOT NULL DEFAULT 5,
    cabin_number TEXT NOT NULL,
    consultation_fee INT NOT NULL DEFAULT 500,
    avg_consult_duration_minutes INT NOT NULL DEFAULT 8,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    is_paused BOOLEAN NOT NULL DEFAULT FALSE,
    delay_minutes INT NOT NULL DEFAULT 0,
    avatar_url TEXT,
    bio TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_doctors_hospital ON doctors (hospital_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_doctors_specialization ON doctors (specialization) WHERE deleted_at IS NULL;
CREATE INDEX idx_doctors_available ON doctors (hospital_id, is_available) WHERE deleted_at IS NULL AND is_available = TRUE;

-- Patients
CREATE TABLE patients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE,
    phone TEXT NOT NULL UNIQUE,
    prn TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    age INT NOT NULL,
    gender gender_type NOT NULL DEFAULT 'MALE',
    blood_group TEXT,
    address TEXT,
    emergency_contact TEXT,
    email TEXT,
    communication_prefs JSONB NOT NULL DEFAULT '{}',
    privacy_accepted_at TIMESTAMPTZ,
    privacy_notice_version TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_patients_phone ON patients (phone) WHERE deleted_at IS NULL;
CREATE INDEX idx_patients_prn ON patients (prn) WHERE deleted_at IS NULL;
CREATE INDEX idx_patients_user_id ON patients (user_id) WHERE deleted_at IS NULL;

-- Family Members
CREATE TABLE family_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    primary_patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    full_name TEXT NOT NULL,
    relationship relationship_type NOT NULL,
    age INT NOT NULL,
    gender gender_type NOT NULL DEFAULT 'MALE',
    phone TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_family_members_patient ON family_members (primary_patient_id) WHERE deleted_at IS NULL;

-- Staff Accounts (Security-Critical)
CREATE TABLE staff_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
    doctor_id UUID REFERENCES doctors(id) ON DELETE SET NULL,
    full_name TEXT NOT NULL,
    role staff_role NOT NULL,
    pin_hash TEXT NOT NULL,
    credential_version UUID NOT NULL DEFAULT gen_random_uuid(),
    present_today BOOLEAN NOT NULL DEFAULT FALSE,
    last_attendance_at TIMESTAMPTZ,
    disabled_at TIMESTAMPTZ,
    email TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT chk_staff_doctor_consistency CHECK ((role = 'doctor') = (doctor_id IS NOT NULL))
);

CREATE UNIQUE INDEX uq_staff_doctor ON staff_accounts (doctor_id) WHERE doctor_id IS NOT NULL;
CREATE INDEX idx_staff_hospital ON staff_accounts (hospital_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_staff_hospital_role ON staff_accounts (hospital_id, role) WHERE deleted_at IS NULL;
CREATE INDEX idx_staff_email ON staff_accounts (email) WHERE deleted_at IS NULL AND email IS NOT NULL;

-- Appointments (Core Clinical Workflow)
CREATE TABLE appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
    doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    family_member_id UUID REFERENCES family_members(id) ON DELETE SET NULL,
    token_number INT NOT NULL,
    slot_date DATE NOT NULL,
    slot_start_time TEXT NOT NULL,
    slot_end_time TEXT NOT NULL,
    state appointment_state NOT NULL DEFAULT 'BOOKED',
    is_walk_in BOOLEAN NOT NULL DEFAULT FALSE,
    source TEXT NOT NULL DEFAULT 'booking',
    checkin_method TEXT,
    payment_status payment_status NOT NULL DEFAULT 'PENDING',
    payment_method payment_method NOT NULL DEFAULT 'ONLINE_MOCK',
    amount_paid INT NOT NULL DEFAULT 0,
    consultation_start_time TIMESTAMPTZ,
    consultation_end_time TIMESTAMPTZ,
    actual_duration_minutes INT,
    qr_payload TEXT,
    notes TEXT,
    prescription JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT chk_appointment_state CHECK (state IN ('BOOKED','CHECKED_IN','IN_CONSULT','COMPLETED','CANCELLED','NO_SHOW','SKIPPED'))
);

CREATE INDEX idx_appointments_queue ON appointments (doctor_id, slot_date, state) WHERE deleted_at IS NULL;
CREATE INDEX idx_appointments_patient ON appointments (patient_id, slot_date DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_appointments_token ON appointments (doctor_id, slot_date, token_number) WHERE deleted_at IS NULL;
CREATE INDEX idx_appointments_family ON appointments (family_member_id) WHERE deleted_at IS NULL AND family_member_id IS NOT NULL;
CREATE INDEX idx_appointments_hospital_date ON appointments (hospital_id, slot_date) WHERE deleted_at IS NULL;
CREATE INDEX idx_appointments_payment ON appointments (payment_status) WHERE deleted_at IS NULL AND payment_status = 'PENDING';

-- Doctor Schedules
CREATE TABLE doctor_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
    shift_start TEXT NOT NULL,
    shift_end TEXT NOT NULL,
    slot_duration_minutes INT NOT NULL DEFAULT 15,
    effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
    effective_to DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_doctor_schedules_doctor ON doctor_schedules (doctor_id);
CREATE UNIQUE INDEX uq_doctor_schedule_day ON doctor_schedules (doctor_id, day_of_week, shift_start, shift_end);

-- Clinic Holidays
CREATE TABLE clinic_holidays (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
    holiday_date DATE NOT NULL,
    reason TEXT NOT NULL,
    recurring BOOLEAN NOT NULL DEFAULT FALSE,
    recurring_rule TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_clinic_holidays_hospital ON clinic_holidays (hospital_id);
CREATE UNIQUE INDEX uq_clinic_holiday ON clinic_holidays (hospital_id, holiday_date);

-- Hospital Devices
CREATE TABLE hospital_devices (
    device_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
    doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    device_type device_type NOT NULL,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_hospital_devices_doctor ON hospital_devices (doctor_id, last_seen_at DESC);
CREATE INDEX idx_hospital_devices_hospital ON hospital_devices (hospital_id);

-- Digital Forms
CREATE TABLE digital_forms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    description TEXT,
    required BOOLEAN NOT NULL DEFAULT FALSE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_digital_forms_hospital ON digital_forms (hospital_id) WHERE active = TRUE;

-- Prescriptions (Structured)
CREATE TABLE prescriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID NOT NULL REFERENCES appointments(id) ON DELETE RESTRICT,
    diagnosis TEXT[] NOT NULL DEFAULT '{}',
    medications JSONB NOT NULL DEFAULT '[]',
    advice TEXT,
    next_follow_up_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_prescriptions_appointment ON prescriptions (appointment_id);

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
-- PHASE 4: ROW LEVEL SECURITY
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

CREATE POLICY "Patient insert/update own record" ON patients FOR INSERT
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

-- ============================================================================
-- RLS POLICIES: Clinic Holidays
-- ============================================================================

CREATE POLICY "Public read clinic holidays" ON clinic_holidays FOR SELECT
    USING (TRUE);

CREATE POLICY "Staff manage own clinic holidays" ON clinic_holidays FOR ALL
    USING (hospital_id = current_user_hospital_id() AND current_user_role() IN ('admin', 'doctor'));

-- ============================================================================
-- RLS POLICIES: Staff Accounts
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
-- RLS POLICIES: Doctor Schedules (Additional)
-- ============================================================================

CREATE POLICY "Superadmin full access doctor_schedules" ON doctor_schedules FOR ALL
    USING (current_user_role() = 'superadmin');

-- ============================================================================
-- RLS POLICIES: Clinic Holidays (Additional)
-- ============================================================================

CREATE POLICY "Superadmin full access clinic_holidays" ON clinic_holidays FOR ALL
    USING (current_user_role() = 'superadmin');

-- ============================================================================
-- PHASE 5: DATABASE FUNCTIONS (RPCs)
-- ============================================================================

-- Rate Limiting
CREATE OR REPLACE FUNCTION allow_auth_attempt(p_bucket TEXT, p_limit INT, p_window_seconds INT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE
    used INT;
BEGIN
    DELETE FROM auth_attempts WHERE expires_at <= NOW();

    INSERT INTO auth_attempts (bucket, attempts, expires_at)
    VALUES (p_bucket, 1, NOW() + make_interval(secs => p_window_seconds))
    ON CONFLICT (bucket) DO UPDATE SET
        attempts = CASE
            WHEN auth_attempts.expires_at <= NOW() THEN 1
            ELSE LEAST(auth_attempts.attempts + 1, p_limit + 1)
        END,
        expires_at = CASE
            WHEN auth_attempts.expires_at <= NOW() THEN EXCLUDED.expires_at
            ELSE auth_attempts.expires_at
        END
    RETURNING attempts INTO used;

    RETURN used <= p_limit;
END;
$$;

REVOKE ALL ON FUNCTION allow_auth_attempt(TEXT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION allow_auth_attempt(TEXT, INT, INT) TO service_role;

-- Session Validation Trigger
CREATE OR REPLACE FUNCTION validate_new_session()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE
    member staff_accounts;
BEGIN
    IF NEW.expires_at <= NOW() OR NEW.expires_at > NOW() + INTERVAL '31 days' THEN
        RAISE EXCEPTION 'Invalid session lifetime';
    END IF;

    IF NEW.identity->>'role' IN ('doctor','admin','receptionist','station') THEN
        SELECT * INTO member FROM staff_accounts WHERE id = NEW.staff_id FOR SHARE;
        IF NOT FOUND OR member.disabled_at IS NOT NULL OR NEW.staff_version IS DISTINCT FROM member.credential_version
           OR member.hospital_id IS DISTINCT FROM NEW.identity->>'hospitalId'
           OR member.id IS DISTINCT FROM NEW.identity->>'staffId'
           OR (NEW.identity->>'role' <> 'station' AND (member.role IS DISTINCT FROM NEW.identity->>'role'
               OR COALESCE(member.doctor_id, member.id) IS DISTINCT FROM NEW.identity->>'subjectId'))
           OR (NEW.identity->>'role' = 'station' AND member.role = 'doctor'
               AND member.doctor_id IS DISTINCT FROM NEW.identity->>'doctorId') THEN
            RAISE EXCEPTION 'Staff account changed';
        END IF;
    END IF;

    DELETE FROM app_sessions WHERE token_hash IN (
        SELECT token_hash FROM app_sessions WHERE expires_at <= NOW() ORDER BY expires_at LIMIT 64
    );

    RETURN NEW;
END;
$$;

CREATE TRIGGER validate_session_before_insert BEFORE INSERT ON app_sessions
    FOR EACH ROW EXECUTE FUNCTION validate_new_session();

-- Staff Session Rotation Trigger
CREATE OR REPLACE FUNCTION rotate_staff_sessions()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
    IF (OLD.pin_hash, OLD.role, OLD.hospital_id, OLD.doctor_id, OLD.disabled_at, OLD.credential_version) IS DISTINCT FROM
       (NEW.pin_hash, NEW.role, NEW.hospital_id, NEW.doctor_id, NEW.disabled_at, NEW.credential_version) THEN
        NEW.credential_version := gen_random_uuid();
        DELETE FROM app_sessions WHERE staff_id = OLD.id;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER revoke_staff_sessions BEFORE UPDATE ON staff_accounts
    FOR EACH ROW EXECUTE FUNCTION rotate_staff_sessions();

-- Station Session Exchange
CREATE OR REPLACE FUNCTION exchange_station_session(p_prior TEXT, p_hash TEXT, p_identity JSONB)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE
    prior app_sessions;
    ends_at TIMESTAMPTZ;
BEGIN
    ends_at := to_timestamp((p_identity->>'expiresAt')::numeric / 1000);

    DELETE FROM app_sessions WHERE token_hash = p_prior AND expires_at > NOW()
        AND expires_at >= ends_at AND identity->>'role' IN ('admin','receptionist','doctor')
        AND staff_id = p_identity->>'staffId' AND identity->>'hospitalId' = p_identity->>'hospitalId'
        RETURNING * INTO prior;

    IF NOT FOUND THEN RETURN FALSE; END IF;

    IF p_identity->>'role' IS DISTINCT FROM 'station' OR COALESCE(p_identity->>'stationType','') NOT IN ('SCAN','DISPLAY')
       OR NOT EXISTS (SELECT 1 FROM doctors WHERE id = p_identity->>'doctorId' AND hospital_id = p_identity->>'hospitalId') THEN
        RAISE EXCEPTION 'Invalid station scope';
    END IF;

    INSERT INTO app_sessions(token_hash, identity, expires_at, staff_id, staff_version)
        VALUES (p_hash, p_identity, ends_at, prior.staff_id, prior.staff_version);

    RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION exchange_station_session(TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION exchange_station_session(TEXT, TEXT, JSONB) TO service_role;

-- Clinical Workflow RPCs (specifications only)

-- Atomic Booking with Payment Reservation
-- CREATE OR REPLACE FUNCTION reserve_checkout(...) RETURNS jsonb ...

-- Queue Advancement
-- CREATE OR REPLACE FUNCTION advance_clinic_queue(...) RETURNS appointment ...

-- QR Scan Processing
-- CREATE OR REPLACE FUNCTION scan_appointment_with_token(...) RETURNS integer ...

-- Walk-in Registration (Idempotent)
-- CREATE OR REPLACE FUNCTION register_clinic_intake_once(...) RETURNS record ...

-- Walk-in Claiming
-- CREATE OR REPLACE FUNCTION claim_clinic_intake(...) RETURNS boolean ...

-- Appointment State Transitions
-- CREATE OR REPLACE FUNCTION transition_clinic_visit(...) RETURNS appointment ...

-- Reschedule Appointment
-- CREATE OR REPLACE FUNCTION move_clinic_visit(...) RETURNS appointment ...

-- Dashboard Summary
-- CREATE OR REPLACE FUNCTION clinic_dashboard_summary(...) RETURNS jsonb ...

-- Patient Directory
-- CREATE OR REPLACE FUNCTION clinical_patient_page(...) RETURNS SETOF patients ...
-- CREATE OR REPLACE FUNCTION clinical_patient_visible(...) RETURNS boolean ...

-- Hospital Settings
-- CREATE OR REPLACE FUNCTION save_clinic_settings(...) RETURNS hospital ...

-- Doctor Schedule
-- CREATE OR REPLACE FUNCTION replace_clinic_schedule(...) RETURNS doctor_schedule ...

-- ============================================================================
-- PHASE 6: TRIGGERS FOR UPDATED_AT
-- ============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

CREATE TRIGGER update_hospitals_updated_at BEFORE UPDATE ON hospitals
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_doctors_updated_at BEFORE UPDATE ON doctors
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_patients_updated_at BEFORE UPDATE ON patients
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_staff_accounts_updated_at BEFORE UPDATE ON staff_accounts
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_appointments_updated_at BEFORE UPDATE ON appointments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_doctor_schedules_updated_at BEFORE UPDATE ON doctor_schedules
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_digital_forms_updated_at BEFORE UPDATE ON digital_forms
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_payments_updated_at BEFORE UPDATE ON payments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_prescriptions_updated_at BEFORE UPDATE ON prescriptions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- END OF SCHEMA PROPOSAL
-- ============================================================================

-- This file is a complete schema proposal for review.
-- DO NOT EXECUTE directly.
-- Implementation will be split into numbered migration files.