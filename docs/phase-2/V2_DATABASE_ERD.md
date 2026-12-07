# V2 Database Entity Relationship Diagram

## Overview

Complete ER diagram for OCAIS V2 PostgreSQL database. All entities derived from Phase 1 feature inventory and workflow documentation.

---

## 1. Entity Relationship Diagram (Mermaid)

```mermaid
erDiagram
    %% Core Entities
    HOSPITALS ||--o{ DOCTORS : "has"
    HOSPITALS ||--o{ STAFF_ACCOUNTS : "employs"
    HOSPITALS ||--o{ APPOINTMENTS : "hosts"
    HOSPITALS ||--o{ CLINIC_HOLIDAYS : "observes"
    HOSPITALS ||--o{ HOSPITAL_DEVICES : "manages"
    HOSPITALS ||--o{ DIGITAL_FORMS : "provides"
    HOSPITALS ||--o{ AUDIT_LOGS : "generates"
    HOSPITALS ||--o{ NOTIFICATIONS : "sends"
    
    DOCTORS ||--o{ APPOINTMENTS : "conducts"
    DOCTORS ||--o{ DOCTOR_SCHEDULES : "follows"
    DOCTORS ||--|| STAFF_ACCOUNTS : "staff_record"
    DOCTORS ||--o{ HOSPITAL_DEVICES : "assigned_to"
    
    PATIENTS ||--o{ APPOINTMENTS : "books"
    PATIENTS ||--o{ FAMILY_MEMBERS : "has"
    PATIENTS ||--o{ NOTIFICATIONS : "receives"
    PATIENTS ||--o{ PAYMENTS : "makes"
    
    FAMILY_MEMBERS ||--o{ APPOINTMENTS : "books_for"
    
    APPOINTMENTS ||--o| PRESCRIPTIONS : "has"
    APPOINTMENTS ||--o{ PAYMENTS : "pays_for"
    APPOINTMENTS ||--o{ AUDIT_LOGS : "audited"
    APPOINTMENTS }|--o{ QUEUE_POSITIONS : "tracks"
    
    STAFF_ACCOUNTS ||--o{ APP_SESSIONS : "has"
    STAFF_ACCOUNTS ||--o{ AUTH_ATTEMPTS : "tracks"
    STAFF_ACCOUNTS ||--o{ AUDIT_LOGS : "performs"
    
    APP_SESSIONS ||--o{ AUTH_ATTEMPTS : "validates"
    
    PAYMENTS ||--o{ WEBHOOK_EVENTS : "triggers"
    
    NOTIFICATIONS ||--o{ NOTIFICATION_DELIVERIES : "delivered_via"

    %% Entity Definitions
    HOSPITALS {
        uuid id PK
        text name
        text address
        text city
        text state
        text pincode
        text phone
        text email
        text opening_time
        text closing_time
        text[] departments
        text timezone
        jsonb settings
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }
    
    DOCTORS {
        uuid id PK
        uuid hospital_id FK
        text full_name
        text specialization
        text qualifications
        int experience_years
        text cabin_number
        int consultation_fee
        int avg_consult_duration_minutes
        boolean is_available
        boolean is_paused
        int delay_minutes
        text avatar_url
        text bio
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }
    
    PATIENTS {
        uuid id PK
        uuid user_id UK
        text phone UK
        text prn UK
        text full_name
        int age
        gender_type gender
        text blood_group
        text address
        text emergency_contact
        text email
        jsonb communication_prefs
        timestamptz privacy_accepted_at
        text privacy_notice_version
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }
    
    FAMILY_MEMBERS {
        uuid id PK
        uuid primary_patient_id FK
        text full_name
        relationship_type relationship
        int age
        gender_type gender
        text phone
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }
    
    STAFF_ACCOUNTS {
        uuid id PK
        uuid hospital_id FK
        uuid doctor_id FK
        text full_name
        staff_role role
        text pin_hash
        uuid credential_version
        boolean present_today
        timestamptz last_attendance_at
        timestamptz disabled_at
        text email
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }
    
    APPOINTMENTS {
        uuid id PK
        uuid hospital_id FK
        uuid doctor_id FK
        uuid patient_id FK
        uuid family_member_id FK
        int token_number
        date slot_date
        text slot_start_time
        text slot_end_time
        appointment_state state
        boolean is_walk_in
        text source
        text checkin_method
        payment_status payment_status
        payment_method payment_method
        int amount_paid
        timestamptz consultation_start_time
        timestamptz consultation_end_time
        int actual_duration_minutes
        text qr_payload
        text notes
        jsonb prescription
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }
    
    DOCTOR_SCHEDULES {
        uuid id PK
        uuid doctor_id FK
        int day_of_week
        text shift_start
        text shift_end
        int slot_duration_minutes
        date effective_from
        date effective_to
        timestamptz created_at
        timestamptz updated_at
    }
    
    CLINIC_HOLIDAYS {
        uuid id PK
        uuid hospital_id FK
        date holiday_date
        text reason
        boolean recurring
        text recurring_rule
        timestamptz created_at
    }
    
    HOSPITAL_DEVICES {
        uuid device_id PK
        uuid hospital_id FK
        uuid doctor_id FK
        device_type device_type
        timestamptz last_seen_at
        timestamptz created_at
    }
    
    DIGITAL_FORMS {
        uuid id PK
        uuid hospital_id FK
        text name
        text description
        boolean required
        boolean active
        timestamptz created_at
        timestamptz updated_at
    }
    
    PRESCRIPTIONS {
        uuid id PK
        uuid appointment_id FK
        text[] diagnosis
        jsonb medications
        text advice
        date next_follow_up_date
        timestamptz created_at
        timestamptz updated_at
    }
    
    PAYMENTS {
        uuid id PK
        uuid appointment_id FK
        uuid patient_id FK
        text razorpay_order_id
        text razorpay_payment_id
        text razorpay_signature
        int amount
        payment_status status
        payment_method method
        jsonb webhook_payload
        timestamptz created_at
        timestamptz updated_at
    }
    
    AUDIT_LOGS {
        uuid id PK
        uuid hospital_id FK
        uuid user_id
        text role
        text action
        text entity_type
        uuid entity_id
        text old_state
        text new_state
        jsonb metadata
        inet ip_address
        text user_agent
        uuid request_id
        timestamptz created_at
    }
    
    APP_SESSIONS {
        text token_hash PK
        jsonb identity
        timestamptz expires_at
        uuid staff_id FK
        uuid staff_version
        text operator_epoch
        timestamptz created_at
    }
    
    AUTH_ATTEMPTS {
        text bucket PK
        int attempts
        timestamptz expires_at
    }
    
    QUEUE_POSITIONS {
        uuid id PK
        uuid appointment_id FK
        int position
        int estimated_wait_minutes
        timestamptz calculated_at
    }
    
    NOTIFICATIONS {
        uuid id PK
        uuid hospital_id FK
        uuid patient_id FK
        notification_type type
        text template_id
        jsonb variables
        notification_status status
        timestamptz scheduled_at
        timestamptz sent_at
        timestamptz created_at
    }
    
    NOTIFICATION_DELIVERIES {
        uuid id PK
        uuid notification_id FK
        delivery_channel channel
        text provider_message_id
        delivery_status status
        text error_message
        timestamptz attempted_at
        timestamptz delivered_at
    }
    
    WEBHOOK_EVENTS {
        uuid id PK
        uuid payment_id FK
        text provider
        text event_type
        jsonb payload
        boolean processed
        text error_message
        timestamptz received_at
        timestamptz processed_at
    }
```

---

## 2. Table Groups by Domain

### 2.1 Tenant & Organization
| Table | Purpose | RLS |
|-------|---------|-----|
| `hospitals` | Tenant root entity | Public read; Admin update own |
| `staff_accounts` | Hospital staff (doctors, receptionists, admins) | Service role only |
| `clinic_holidays` | Hospital-level holidays | Staff read/write own hospital |

### 2.2 Clinical Providers
| Table | Purpose | RLS |
|-------|---------|-----|
| `doctors` | Clinical providers | Public read; Staff update own hospital |
| `doctor_schedules` | Doctor availability | Public read; Staff manage own hospital |
| `hospital_devices` | Scan/Display kiosks | Staff manage own hospital |

### 2.3 Patients & Relationships
| Table | Purpose | RLS |
|-------|---------|-----|
| `patients` | Patient records | Patient own; Staff with hospital appointment |
| `family_members` | Dependents | Patient own; Staff with appointment |
| `digital_forms` | Consent/History forms | Patient own; Staff with hospital appointment |

### 2.4 Clinical Operations
| Table | Purpose | RLS |
|-------|---------|-----|
| `appointments` | Core clinical workflow | Patient own; Staff hospital |
| `prescriptions` | Clinical notes | Patient own; Staff hospital |
| `queue_positions` | Real-time queue state | Staff hospital; Patient own |

### 2.5 Security & Sessions
| Table | Purpose | RLS |
|-------|---------|-----|
| `staff_accounts` | Staff credentials | Service role only |
| `app_sessions` | Active sessions | Service role + staff self-service |
| `auth_attempts` | Rate limiting | Service role only |

### 2.6 Payments & Billing
| Table | Purpose | RLS |
|-------|---------|-----|
| `payments` | Payment records | Patient own; Staff hospital |
| `webhook_events` | Provider webhooks | Service role only |

### 2.7 Notifications & Audit
| Table | Purpose | RLS |
|-------|---------|-----|
| `audit_logs` | Clinical audit trail | Staff hospital |
| `notifications` | Outbound notifications | Staff hospital |
| `notification_deliveries` | Delivery tracking | Staff hospital |

---

## 3. Key Relationships & Constraints

### 3.1 Critical Foreign Keys
```sql
-- Hospital isolation enforced at every level
ALTER TABLE doctors ADD CONSTRAINT fk_doctors_hospital 
    FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE RESTRICT;

ALTER TABLE appointments ADD CONSTRAINT fk_appointments_hospital 
    FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE RESTRICT;

ALTER TABLE appointments ADD CONSTRAINT fk_appointments_doctor 
    FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE RESTRICT;

ALTER TABLE appointments ADD CONSTRAINT fk_appointments_patient 
    FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE RESTRICT;

-- Staff accounts linked to hospital AND optionally to doctor
ALTER TABLE staff_accounts ADD CONSTRAINT fk_staff_hospital 
    FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE RESTRICT;

ALTER TABLE staff_accounts ADD CONSTRAINT fk_staff_doctor 
    FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE SET NULL;

-- Unique constraint: one staff record per doctor
CREATE UNIQUE INDEX uq_staff_doctor ON staff_accounts(doctor_id) 
    WHERE doctor_id IS NOT NULL;
```

### 3.2 Check Constraints
```sql
-- Staff role consistency
ALTER TABLE staff_accounts ADD CONSTRAINT chk_staff_doctor_consistency
    CHECK ((role = 'doctor') = (doctor_id IS NOT NULL));

-- Appointment state machine
ALTER TABLE appointments ADD CONSTRAINT chk_appointment_state
    CHECK (state IN ('BOOKED','CHECKED_IN','IN_CONSULT','COMPLETED','CANCELLED','NO_SHOW','SKIPPED'));

-- Payment status
ALTER TABLE payments ADD CONSTRAINT chk_payment_status
    CHECK (status IN ('PENDING','PAID','REFUNDED','FAILED'));
```

---

## 4. Index Strategy

### 4.1 Primary Access Patterns
```sql
-- Queue lookups (highest frequency)
CREATE INDEX idx_appointments_queue 
    ON appointments (doctor_id, slot_date, state) 
    WHERE deleted_at IS NULL;

-- Patient appointment history
CREATE INDEX idx_appointments_patient 
    ON appointments (patient_id, slot_date DESC) 
    WHERE deleted_at IS NULL;

-- Token-based operations
CREATE INDEX idx_appointments_token 
    ON appointments (doctor_id, slot_date, token_number) 
    WHERE deleted_at IS NULL;

-- Staff session validation
CREATE INDEX idx_app_sessions_staff 
    ON app_sessions (staff_id) 
    WHERE staff_id IS NOT NULL AND expires_at > now();

-- Audit log time-range queries
CREATE INDEX idx_audit_logs_hospital_time 
    ON audit_logs (hospital_id, created_at DESC) 
    WHERE deleted_at IS NULL;

-- Payment reconciliation
CREATE INDEX idx_payments_razorpay_order 
    ON payments (razorpay_order_id) 
    WHERE deleted_at IS NULL;

-- Device heartbeat
CREATE INDEX idx_hospital_devices_doctor 
    ON hospital_devices (doctor_id, last_seen_at DESC);
```

### 4.2 Partial Indexes for Soft Delete
```sql
-- All indexes include WHERE deleted_at IS NULL
-- This avoids scanning deleted rows and keeps indexes smaller
```

---

## 5. Soft Delete Strategy

| Table | Delete Strategy | Rationale |
|-------|----------------|-----------|
| `hospitals` | Soft (`deleted_at`) | Preserve all clinical history |
| `doctors` | Soft | Preserve appointments, prescriptions |
| `patients` | Soft | Legal retention, audit trail |
| `family_members` | Soft | Part of patient record |
| `staff_accounts` | Soft (`disabled_at`) | Audit trail, reactivation |
| `appointments` | Soft | Clinical history, legal requirement |
| `prescriptions` | Soft | Part of appointment record |
| `payments` | Soft | Financial audit |
| `audit_logs` | NEVER | Immutable audit trail |
| `app_sessions` | Hard (expiry) | Ephemeral by nature |
| `auth_attempts` | Hard (expiry) | Ephemeral by nature |
| `digital_forms` | Soft | Historical reference |
| `hospital_devices` | Soft | Re-enrollment history |

---

## 6. Enums

```sql
CREATE TYPE appointment_state AS ENUM (
    'BOOKED', 'CHECKED_IN', 'IN_CONSULT', 'COMPLETED',
    'CANCELLED', 'NO_SHOW', 'SKIPPED'
);

CREATE TYPE staff_role AS ENUM (
    'doctor', 'receptionist', 'admin', 'superadmin'
);

CREATE TYPE patient_role AS ENUM ('patient');

CREATE TYPE gender_type AS ENUM ('MALE', 'FEMALE', 'OTHER');

CREATE TYPE relationship_type AS ENUM (
    'SPOUSE', 'CHILD', 'PARENT', 'SIBLING', 'OTHER'
);

CREATE TYPE payment_status AS ENUM (
    'PENDING', 'PAID', 'REFUNDED', 'FAILED'
);

CREATE TYPE payment_method AS ENUM (
    'CASH', 'UPI', 'CARD', 'RAZORPAY', 'ONLINE_MOCK'
);

CREATE TYPE device_type AS ENUM ('SCAN', 'DISPLAY');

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
```

---

## 7. Database Functions (Specifications)

| Function | Purpose | Returns |
|----------|---------|---------|
| `validate_new_session()` | Trigger: validate session before insert | trigger |
| `rotate_staff_sessions()` | Trigger: revoke sessions on credential change | trigger |
| `exchange_station_session()` | RPC: station token exchange | boolean |
| `allow_auth_attempt()` | RPC: rate limiting | boolean |
| `advance_clinic_queue()` | RPC: doctor queue advancement | appointment |
| `scan_appointment_with_token()` | RPC: cabin QR scan processing | token_number |
| `register_clinic_intake_once()` | RPC: idempotent walk-in | patient, appointment |
| `claim_clinic_intake()` | RPC: link walk-in to patient | boolean |
| `transition_clinic_visit()` | RPC: appointment state transitions | appointment |
| `move_clinic_visit()` | RPC: reschedule appointment | appointment |
| `reserve_checkout()` | RPC: atomic booking + payment | checkout |
| `clinical_patient_page()` | RPC: paginated patient list | setof patient |
| `clinical_patient_visible()` | RPC: check patient visibility | boolean |
| `clinic_dashboard_summary()` | RPC: aggregated dashboard metrics | jsonb |
| `get_booked_slot_times()` | RPC: booked times for doctor/date | text[] |
| `save_clinic_settings()` | RPC: hospital settings update | hospital |
| `replace_clinic_schedule()` | RPC: doctor schedule replacement | schedule |

---

## 8. Migration Sequence

```sql
-- Phase 1: Core Schema
001_initial_schema.sql          -- Enums, hospitals, doctors, patients, family_members, appointments, schedules, holidays, audit_logs
002_row_level_security.sql      -- RLS policies on core tables

-- Phase 2: Security & Auth
003_staff_accounts.sql          -- Staff accounts with security columns
004_auth_attempts.sql           -- Rate limiting table
005_app_sessions.sql            -- Session table with RLS

-- Phase 3: Clinical Workflows
006_digital_forms.sql           -- Digital forms
007_hospital_devices.sql        -- Scan/Display devices
008_clinic_workflows.sql        -- Clinical RPCs

-- Phase 4: Payments & Notifications
009_payments.sql                -- Payment tables
010_notifications.sql           -- Notification tables
011_webhook_events.sql          -- Webhook audit

-- Phase 5: Advanced Features
012_prescriptions.sql           -- Structured prescriptions
013_queue_positions.sql         -- Real-time queue tracking
014_soft_delete_indexes.sql     -- Partial indexes for soft delete
```

---

## 9. RLS Policy Summary

```sql
-- All tables enable RLS
-- Helper functions for JWT claims
CREATE OR REPLACE FUNCTION current_user_hospital_id() RETURNS TEXT
    LANGUAGE plpgsql STABLE AS $$
    BEGIN RETURN NULLIF(current_setting('request.jwt.claim.hospital_id', true), ''); END; $$;

CREATE OR REPLACE FUNCTION current_user_role() RETURNS TEXT
    LANGUAGE plpgsql STABLE AS $$
    BEGIN RETURN NULLIF(current_setting('request.jwt.claim.role', true), ''); END; $$;

-- Example: Appointments
CREATE POLICY "Patient own appointments" ON appointments FOR SELECT
    USING (patient_id IN (SELECT id FROM patients WHERE user_id = auth.uid()::text));

CREATE POLICY "Staff hospital appointments" ON appointments FOR ALL
    USING (hospital_id = current_user_hospital_id());

-- Example: Patients
CREATE POLICY "Patient own record" ON patients FOR SELECT
    USING (user_id = auth.uid()::text);

CREATE POLICY "Staff hospital patients" ON patients FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM appointments 
        WHERE appointments.patient_id = patients.id 
        AND appointments.hospital_id = current_user_hospital_id()
    ));
```

---

*ERD derived from Phase 1 feature inventory and workflow documentation. Ready for schema proposal.*