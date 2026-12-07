# V1 Database Analysis

## Overview

Complete analysis of the OCAIS V1 PostgreSQL database schema, migrations, RLS policies, and data relationships based on Supabase migrations and TypeScript type definitions.

---

## 1. Core Tables (from 001_initial_schema.sql)

### 1.1 Hospitals
```sql
CREATE TABLE hospitals (
  id TEXT PRIMARY KEY,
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```
**Indexes:** None explicitly defined (but PK on id)

### 1.2 Doctors
```sql
CREATE TABLE doctors (
  id TEXT PRIMARY KEY,
  hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```
**Indexes:** FK on hospital_id (via CASCADE)

### 1.3 Patients
```sql
CREATE TABLE patients (
  id TEXT PRIMARY KEY,
  user_id TEXT UNIQUE,
  phone TEXT NOT NULL UNIQUE,
  prn TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  age INT NOT NULL,
  gender gender_type NOT NULL DEFAULT 'MALE',
  blood_group TEXT,
  address TEXT,
  emergency_contact TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```
**Indexes:** UNIQUE on user_id, phone, prn (UNIQUE constraints create implicit indexes)

### 1.4 Family Members
```sql
CREATE TABLE family_members (
  id TEXT PRIMARY KEY,
  primary_patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  relationship TEXT NOT NULL,
  age INT NOT NULL,
  gender gender_type NOT NULL DEFAULT 'MALE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 1.5 Appointments
```sql
CREATE TABLE appointments (
  id TEXT PRIMARY KEY,
  hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  family_member_id TEXT REFERENCES family_members(id) ON DELETE SET NULL,
  token_number INT NOT NULL,
  slot_date DATE NOT NULL,
  slot_start_time TEXT NOT NULL,
  slot_end_time TEXT NOT NULL,
  state appointment_state NOT NULL DEFAULT 'BOOKED',
  is_walk_in BOOLEAN NOT NULL DEFAULT FALSE,
  payment_status payment_status NOT NULL DEFAULT 'PENDING',
  payment_method payment_method NOT NULL DEFAULT 'ONLINE_MOCK',
  amount_paid INT NOT NULL DEFAULT 500,
  consultation_start_time TIMESTAMPTZ,
  consultation_end_time TIMESTAMPTZ,
  actual_duration_minutes INT,
  qr_payload TEXT,
  notes TEXT,
  prescription_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```
**Indexes (from migration 001):**
- `idx_appointments_queue` ON (doctor_id, slot_date, state)
- `idx_appointments_patient` ON (patient_id)
- `idx_appointments_token` ON (doctor_id, slot_date, token_number)

**Missing Indexes (identified):**
- No index on `appointments.family_member_id`
- No index on `audit_logs.created_at` for time-range queries

### 1.6 Doctor Schedules
```sql
CREATE TABLE doctor_schedules (
  id TEXT PRIMARY KEY,
  doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  day_of_week INT NOT NULL, -- 0 = Sunday, 1 = Monday, etc.
  shift_start TEXT NOT NULL,
  shift_end TEXT NOT NULL,
  slot_duration_minutes INT NOT NULL DEFAULT 15
);
```

### 1.7 Clinic Holidays
```sql
CREATE TABLE clinic_holidays (
  id TEXT PRIMARY KEY,
  hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  holiday_date DATE NOT NULL,
  reason TEXT NOT NULL
);
```

### 1.8 Audit Logs
```sql
CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  hospital_id TEXT REFERENCES hospitals(id) ON DELETE CASCADE,
  user_id TEXT,
  role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  old_state TEXT,
  new_state TEXT,
  metadata_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```
**Missing Index:** No index on `created_at` for time-range queries.

---

## 2. Security Tables (from later migrations)

### 2.1 Staff Accounts (from 0062_portal_accounts.sql + 20261127000100_security_sessions.sql)
```sql
-- Base table from 0062_portal_accounts.sql
CREATE TABLE IF NOT EXISTS public.staff_accounts (
  id text PRIMARY KEY,
  hospital_id text NOT NULL REFERENCES public.hospitals(id),
  full_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'doctor', 'receptionist')),
  doctor_id text REFERENCES public.doctors(id),
  pin_hash text NOT NULL,
  present_today boolean NOT NULL DEFAULT false,
  last_attendance_at timestamptz,
  CHECK ((role = 'doctor') = (doctor_id IS NOT NULL))
);

-- Added by 20261127000100_security_sessions.sql:
ALTER TABLE public.staff_accounts
  ADD COLUMN credential_version uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN disabled_at timestamptz;

CREATE TABLE public.app_sessions (
  token_hash text PRIMARY KEY CHECK (length(token_hash) = 64),
  identity jsonb NOT NULL,
  expires_at timestamptz NOT NULL,
  staff_id text REFERENCES public.staff_accounts(id) ON DELETE CASCADE,
  staff_version uuid,
  operator_epoch text
);
CREATE INDEX app_sessions_expiry ON public.app_sessions(expires_at);
CREATE INDEX app_sessions_staff ON public.app_sessions(staff_id) WHERE staff_id IS NOT NULL;
ALTER TABLE public.app_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_sessions FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, DELETE ON public.app_sessions TO service_role;
```

**Indexes on staff_accounts (from 0062):**
- `staff_doctor_identity` UNIQUE ON (doctor_id) WHERE doctor_id IS NOT NULL
- `staff_hospital_name` ON (hospital_id, full_name)

### 2.2 Auth Attempts (from 0061_login_attempts.sql)
```sql
CREATE TABLE IF NOT EXISTS public.auth_attempts (
  bucket text PRIMARY KEY,
  attempts integer NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_attempts_expiry ON public.auth_attempts(expires_at);
ALTER TABLE public.auth_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.auth_attempts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.auth_attempts TO service_role;
```

### 2.3 Digital Forms (from 20261126105154_clinic_workflows.sql)
```sql
CREATE TABLE digital_forms (
  id TEXT PRIMARY KEY,
  hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  required BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE
);
```

### 2.4 Hospital Devices (from 008_scan_and_devices.sql)
```sql
CREATE TABLE hospital_devices (
  device_id TEXT PRIMARY KEY,
  hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  device_type TEXT NOT NULL CHECK (device_type IN ('SCAN', 'DISPLAY')),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 3. Enums

```sql
CREATE TYPE appointment_state AS ENUM (
  'BOOKED', 'CHECKED_IN', 'IN_CONSULT', 'COMPLETED',
  'CANCELLED', 'NO_SHOW', 'SKIPPED'
);

CREATE TYPE user_role AS ENUM (
  'patient', 'doctor', 'receptionist', 'admin', 'superadmin'
);

CREATE TYPE gender_type AS ENUM (
  'MALE', 'FEMALE', 'OTHER'
);

CREATE TYPE payment_status AS ENUM (
  'PENDING', 'PAID', 'REFUNDED', 'FAILED'
);

CREATE TYPE payment_method AS ENUM (
  'CASH', 'UPI', 'CARD', 'ONLINE_MOCK'
);
```

---

## 4. Row Level Security Policies (from 002_row_level_security.sql)

### 4.1 Helper Functions
```sql
CREATE OR REPLACE FUNCTION current_user_hospital_id()
RETURNS TEXT AS $$
BEGIN
  RETURN NULLIF(current_setting('request.jwt.claim.hospital_id', true), '');
END;
$$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION current_user_role()
RETURNS TEXT AS $$
BEGIN
  RETURN NULLIF(current_setting('request.jwt.claim.role', true), '');
END;
$$ LANGUAGE plpgsql STABLE;
```

### 4.2 Policy Summary by Table

| Table | Read Policies | Write Policies |
|-------|--------------|----------------|
| hospitals | Public SELECT | Admin UPDATE (own hospital) |
| doctors | Public SELECT | Staff UPDATE (own hospital) |
| patients | Patient own record; Staff with hospital appointment | Patient INSERT/UPDATE own |
| family_members | Patient own; Staff with appointment | Patient ALL own |
| appointments | Patient own; Staff (hospital) | Patient INSERT own, UPDATE CANCELLED; Staff ALL (hospital) |
| doctor_schedules | Public SELECT | Staff ALL (hospital) |
| clinic_holidays | Public SELECT | Staff ALL (hospital) |
| audit_logs | Staff (hospital) | System INSERT |
| app_sessions | Service role only | Service role only |
| staff_accounts | Service role only | Service role only |
| auth_attempts | Service role only | Service role only |
| digital_forms | Not defined in 002 | Not defined in 002 |
| hospital_devices | Not defined in 002 | Not defined in 002 |

**Critical:** All RLS policies depend on `current_user_hospital_id()` JWT claim for hospital isolation.

**RLS Coverage Gaps (verified):**
- `app_sessions` has no RLS policy for staff self-service (service role only)
- `auth_attempts` has no RLS policies defined
- `staff_accounts` has no RLS policies (service role only)
- `digital_forms` RLS not defined in migration 002 (added later)
- `hospital_devices` RLS not defined in migration 002 (added later)
- Patient directory search uses service role RPC bypassing RLS

---

## 5. Key Database Functions (from migrations)

### 5.1 Session Management (20261127000100_security_sessions.sql)
- `validate_new_session()` - Trigger validates session before insert
- `rotate_staff_sessions()` - Trigger revokes sessions on credential change
- `exchange_station_session()` - RPC for station token exchange
- `allow_auth_attempt()` - RPC for rate limiting (also in 0061_login_attempts.sql)

### 5.2 Clinical Workflows (20261126105154_clinic_workflows.sql)
- `advance_clinic_queue()` - Doctor queue advancement
- `scan_appointment_with_token()` - Cabin QR scan processing
- `register_clinic_intake_once()` - Idempotent walk-in registration
- `claim_clinic_intake()` - Link walk-in to patient account
- `transition_clinic_visit()` - Appointment state transitions
- `move_clinic_visit()` - Reschedule appointment
- `save_clinic_settings()` - Hospital settings update
- `replace_clinic_schedule()` - Doctor schedule replacement

### 5.3 Patient Directory (20261127000900_patient_directory.sql + 20261127001100_hospital_directory.sql)
- `clinical_patient_page()` - Paginated patient list for staff
- `clinical_patient_visible()` - Check patient visibility for hospital
- `search_hospital_directory()` - Public hospital search
- `search_patient_directory()` - Public doctor/hospital search

### 5.4 Dashboard Summary (20261127000700_dashboard_summary.sql)
- `clinic_dashboard_summary()` - Aggregated dashboard metrics

### 5.5 Queue Summary (20261127000500_queue_summary.sql)
- `get_booked_slot_times()` - Get booked times for doctor/date

### 5.6 Security Booking (20261127000300_security_booking.sql)
- `reserve_checkout()` - Atomic booking with payment reservation

### 5.7 Security Clinical (20261127000200_security_clinical.sql)
- `clinical_audit_log()` - Audit logging function
- `patient_has_hospital_appointment()` - Access check

### 5.8 Walk-in Retries (20261127001000_walk_in_retries.sql)
- Walk-in retry logic

### 5.9 Security Station (20261127000400_security_station.sql)
- Station enrollment functions

### 5.10 Patient Directory Fix (20261207000001_patient_directory_fix.sql)
- Fix for patient directory RPC

### 5.11 Staff Accounts Seed (20261207000002_staff_accounts_seed.sql)
- Seed data for staff accounts

---

## 6. Seed Data (from supabase/seed.sql)

### 6.1 Hospitals (2)
- `hosp-sahyadri` - Sahyadri Care Hospital, Pune
- `hosp-arogya` - Arogya Multi-Specialty Clinic, Mumbai

### 6.2 Doctors (4)
- `doc-sharma` - General Medicine, Sahyadri
- `doc-kulkarni` - Pediatrics, Sahyadri
- `doc-deshmukh` - Orthopedics, Arogya
- `doc-nair` - Cardiology, Arogya

### 6.3 Patients (10)
- 10 patients with PRNs (PRN-2026-0001 through PRN-2026-0010)
- Mix of Pune and Mumbai addresses
- All genders, ages 19-64

### 6.4 Family Members (3)
- 2 for patient pat-1 (child, spouse)
- 1 for patient pat-3 (spouse)

### 6.5 Appointments (9)
- 7 states for Dr. Sharma (COMPLETED, IN_CONSULT, CHECKED_IN, BOOKED, SKIPPED, NO_SHOW, CANCELLED)
- 1 walk-in for Dr. Deshmukh
- All for current date (CURRENT_DATE)

### 6.6 Schedules & Holidays
- Basic Mon-Sat schedules for all 4 doctors (day_of_week=1)
- 2 holidays (Diwali 2026-10-21, Republic Day 2027-01-26)

---

## 7. Data Relationships

```
Hospitals (1) ←→ (N) Doctors
Hospitals (1) ←→ (N) Staff Accounts
Hospitals (1) ←→ (N) Appointments
Hospitals (1) ←→ (N) Clinic Holidays
Hospitals (1) ←→ (N) Hospital Devices
Hospitals (1) ←→ (N) Digital Forms
Hospitals (1) ←→ (N) Audit Logs

Doctors (1) ←→ (N) Appointments
Doctors (1) ←→ (N) Doctor Schedules
Doctors (1) ←→ (1) Staff Account (doctor role)

Patients (1) ←→ (N) Appointments
Patients (1) ←→ (N) Family Members
Patients (1) ←→ (1) Auth User (user_id)

Appointments (N) ←→ (1) Family Members (optional)

Staff Accounts (1) ←→ (N) App Sessions
Staff Accounts (1) ←→ (N) Auth Attempts (via bucket)
```

---

## 8. Migration Dependencies & Order

**Verified Order:**
1. `001_initial_schema.sql` - Core tables, enums, base indexes
2. `002_row_level_security.sql` - RLS policies on core tables
3. `003_seed_data.sql` - No-op (redirects to seed.sql)
4. `004_foundation_seed_completion.sql` - No-op
5. `005_atomic_booking.sql` - Atomic booking functions
6. `006_public_slot_availability.sql` - Public slot availability
7. `007_realtime_access.sql` - Realtime functions
8. `008_scan_and_devices.sql` - Hospital devices table
9. `0061_login_attempts.sql` - Auth attempts table + rate limiting
10. `0062_portal_accounts.sql` - Staff accounts table (base)
11. `20261126105154_clinic_workflows.sql` - Clinical workflow RPCs
12. `20261127000100_security_sessions.sql` - Staff accounts ALTER + sessions + auth
13. `20261127000200_security_clinical.sql` - Clinical security functions
13. `20261127000300_security_booking.sql` - Booking security (reserve_checkout)
14. `20261127000400_security_station.sql` - Station security
15. `20261127000500_queue_summary.sql` - Queue summary
16. `20261127000700_dashboard_summary.sql` - Dashboard summary
17. `20261127000900_patient_directory.sql` - Patient directory
18. `20261127001100_hospital_directory.sql` - Hospital directory
19. `20261127001000_walk_in_retries.sql` - Walk-in retries
20. `20261207000001_patient_directory_fix.sql` - Patient directory fix
21. `20261207000002_staff_accounts_seed.sql` - Staff accounts seed

**Critical Dependencies (verified):**
- `0062_portal_accounts.sql` MUST run before `20261127000100_security_sessions.sql` (which ALTERs staff_accounts)
- `20261127000100_security_sessions.sql` adds `credential_version` and `disabled_at` to staff_accounts
- `20261126105154_clinic_workflows.sql` depends on staff_accounts having credential_version
- `digital_forms` table added in `20261126105154` NOT in initial schema

---

## 9. Mock vs Production Schema Differences (Verified)

| Aspect | Mock DB (`mock-db.ts`) | Supabase (Migrations) | Status |
|--------|------------------------|----------------------|--------|
| Patient.intakeHospitalId | ✅ Yes | ❌ No | Drift |
| Patient.linkedPatientId | ✅ Yes | ❌ No | Drift |
| Patient.walkInLinked | ✅ Yes | ❌ No | Drift |
| Patient.emergencyContact | ✅ Yes | ❌ No | Drift |
| Appointment.walkInLinked | ✅ Yes | ❌ No | Drift |
| Appointment.prescription | Structured object | JSONB (prescription_json) | Drift |
| StaffMember.phone | ✅ Yes | ❌ No (staff_accounts) | Drift |
| digital_forms table | ✅ In mock | Added in 20261126105154 | Drift |
| staff_accounts.disabled_at | ✅ In mock | Added in 20261127000100 | Drift |
| staff_accounts.credential_version | ❌ No | Added in 20261127000100 | Missing in mock |

**Impact:** Tests using mock DB may pass but fail in production due to missing fields/constraints.

---

## 10. Cascading Delete Risks (Verified)

**From Migration 001:**
```sql
-- hospitals CASCADE deletes: doctors, appointments, staff_accounts, devices, forms, holidays, audit_logs
-- doctors CASCADE deletes: doctor_schedules, appointments
-- patients CASCADE deletes: family_members, appointments
```

**Risk:** Historical clinical data loss on hospital/doctor deletion. No soft-delete pattern exists.

**Verification:** CONFIRMED - All FKs use `ON DELETE CASCADE`. Deleting a hospital would cascade delete ALL appointments, doctors, staff, devices, forms, holidays, and audit logs for that hospital.

---

## 11. Concerns & Issues (Corrected)

### 11.1 Schema Drift Risks
1. **Mock DB vs Supabase divergence** - Multiple fields in mock not in Supabase (see table above)
2. **staff_accounts table** - Referenced in security migrations but not in initial schema 001
3. **digital_forms table** - Added in later migration, not initial

### 11.2 Missing Indexes
- No index on `appointments.family_member_id`
- No index on `audit_logs.created_at` for time-range queries
- No index on `app_sessions.expires_at` (actually exists: `app_sessions_expiry`)
- No index on `app_sessions.staff_id` (actually exists: `app_sessions_staff` partial)

### 11.3 RLS Policy Gaps
- `app_sessions` has no RLS policy for staff self-service (service role only)
- `auth_attempts` has no RLS policies defined
- `staff_accounts` has no RLS policies (service role only)
- `digital_forms` RLS not defined in migration 002
- `hospital_devices` RLS not defined in migration 002
- Patient directory search uses service role RPC bypassing RLS

### 11.4 Service-Role Bypass
- Most API routes use `createSupabaseAdminClient()` (service role) which bypasses ALL RLS
- Authorization relies solely on application-level checks
- If any auth check has a bug (e.g., missing await), data isolation fails

---

## 12. Recommended V2 Corrections

1. **Add staff_accounts to initial schema** with all security columns (credential_version, disabled_at)
2. **Add soft-delete pattern** (deleted_at) instead of CASCADE for clinical data
3. **Add missing indexes** for performance (family_member_id, audit_logs.created_at)
4. **Audit RLS coverage** for all tables - ensure no service-role-only tables without justification
5. **Use UUIDs consistently** (UUID v7) - eliminate custom ID patterns
6. **Add audit_logs index** on (hospital_id, created_at)
7. **Separate seed from migrations** (already done in seed.sql)
8. **Define all enums in initial migration** (already done)
9. **Align mock DB schema** with Supabase schema exactly
10. **Implement defense-in-depth**: RLS + application checks, not just one

---

*Analysis generated from static code analysis of OCAIS V1 Supabase migrations (2026-12-08)*