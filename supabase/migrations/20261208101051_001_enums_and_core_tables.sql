-- 001_enums_and_core_tables.sql
-- Enums and core tables for OCAIS V2

-- ============================================================================
-- ENUMS
-- ============================================================================

CREATE TYPE appointment_state AS ENUM (
    'BOOKED', 'CHECKED_IN', 'IN_CONSULT', 'COMPLETED',
    'CANCELLED', 'NO_SHOW', 'SKIPPED'
);

CREATE TYPE staff_role AS ENUM (
    'doctor', 'receptionist', 'admin', 'superadmin'
);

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
-- CORE TABLES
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