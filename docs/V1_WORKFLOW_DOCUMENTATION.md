# V1 Workflow Documentation

## Overview

Complete documentation of user workflows and system processes in OCAIS V1 based on static code analysis of API endpoints, page components, and database functions.

---

## 1. Patient Workflows

### 1.1 New Patient Registration & First Booking
```
1. Patient visits /patient/login
2. Enters 10-digit mobile number → POST /api/patient/auth (SEND_OTP)
3. Receives 6-digit OTP via SMS (MSG91)
4. Enters OTP → POST /api/patient/auth (VERIFY_OTP)
5. If new user (no patient record):
   a. Redirected to profile completion
   b. Enters: full name, age, gender, blood group
   c. Accepts DPDP privacy consent
   d. POST /api/patient/auth (CREATE_PROFILE)
   e. Patient record created in Supabase/mock DB
   f. Session cookie set (8-hour expiry)
6. Redirected to /patient (workspace)
7. Navigate to /patient/search → find doctor
8. Click "Book" → /patient/book/[doctorId]
9. Select date, optional family member, notes
10. POST /api/appointments (booking)
11. Payment flow:
    a. Production: Razorpay hosted checkout
    b. Development: Mock auto-verified payment
12. Appointment created with token number
13. WhatsApp/SMS confirmation sent
14. QR code generated for check-in
```

### 1.2 Returning Patient Booking
```
1. Patient visits /patient/login
2. Enters mobile → OTP sent
3. Enters OTP → VERIFY_OTP
4. Existing patient found → session created
4. Redirected to /patient
5. Same booking flow from step 7 above
```

### 1.3 Patient Queue Tracking
```
1. Patient visits /patient/queue/[appointmentId]
2. Page polls /api/queue/[doctorId] every 30s
3. Shows:
   - Current token being served
   - Patient's token number
   - Tokens ahead
   - Estimated wait time
   - Leave-home-by time (with travel estimate)
4. QR code displayed for cabin scan
```

### 1.4 Appointment History
```
1. Patient visits /patient/appointments
2. Tabs: Upcoming, Past, Cancelled
3. Fetches /api/appointments with view parameter
4. Shows enriched data (doctor, hospital details)
```

### 1.5 Walk-in Claiming
```
1. Patient visits /patient/profile
2. Enters walk-in receipt (WIxxxxxx format)
3. POST /api/patient/profile (CLAIM_WALK_IN)
4. Links walk-in appointment to patient account
```

---

## 2. Hospital Staff Workflows

### 2.1 Staff Login
```
1. Staff visits /hospital/login
2. Hospital directory loads (/api/hospitals)
3. Selects hospital (or pre-selected via URL)
4. Staff list loads (/api/hospital/auth?hospitalId=)
5. Selects role: Doctor / Receptionist / Admin
6. Selects staff account from dropdown
7. Enters 6-16 digit PIN
8. POST /api/hospital/auth
9. Server verifies PIN hash (scrypt)
10. Rate limit checked (8 attempts/10min)
11. Session created with:
    - subjectId (doctorId for doctors, staffId for others)
    - staffId
    - role
    - hospitalId
    - 8-hour expiry
12. Redirected to /dashboard
```

### 2.2 Doctor Daily Workflow
```
1. Doctor logs in → /dashboard
2. Opens /dashboard/consultation
3. Console shows:
   - Current patient (IN_CONSULT)
   - Waiting queue (CHECKED_IN, BOOKED)
   - Token numbers, patient names, ages
4. Actions available:
   a. START CONSULTATION (BOOKED/CHECKED_IN → IN_CONSULT)
      - Records consultation_start_time
      - Auto-completes previous IN_CONSULT patient
   b. COMPLETE (IN_CONSULT → COMPLETED)
      - Records consultation_end_time
      - Calculates actual_duration_minutes
      - Opens prescription entry
   c. SKIP (CHECKED_IN/BOOKED → SKIPPED)
      - Patient missed call, can be recalled
   d. NO-SHOW (BOOKED → NO_SHOW)
      - After grace period
   e. PRESCRIPTION ENTRY
      - Diagnosis (array)
      - Medications (name, dosage, frequency, duration)
      - Advice, follow-up date
   f. PAUSE/DOCTOR DELAY
      - Toggle isPaused
      - Set delayMinutes
5. Real-time updates via Supabase Realtime (30s polling fallback)
```

### 2.3 Reception Workflow
```
1. Receptionist logs in → /dashboard
2. Clicks "New Walk-In" → /dashboard/reception
3. Walk-in registration:
   a. Patient details: name, age, gender, blood group, phone
   b. Select doctor
   c. Optional notes
   d. POST /api/dashboard/reception/walk-in
4. Creates CHECKED_IN appointment (token 1+)
5. Cash payment assumed
6. Can link to existing patient via /dashboard/patients
```

### 2.4 Admin Workflow
```
1. Admin logs in → /dashboard
2. Staff management (/dashboard/staff):
   a. View all staff with roles, attendance
   b. Add staff: name, role, PIN (8-16 digits)
   c. Remove staff (soft disable)
   d. Reactivate staff
   e. Reset PIN
   f. Update profile (name, email, role)
   g. Toggle attendance
3. Settings (/dashboard/settings):
   a. Hospital hours, contact info
   b. Holidays management
   c. Digital forms (consent, medical history)
4. Calendar (/dashboard/calendar) - Doctor schedules
5. Reports (/dashboard/reports) - Basic metrics
6. Stations (/dashboard/stations) - Device enrollment
```

### 2.5 Cabin QR Scan Workflow
```
1. Patient arrives at doctor cabin
2. Opens /scan/[doctorId] on kiosk/tablet
3. Scans QR code from patient phone
   OR enters token manually
4. POST /api/scan with QR payload
5. Server verifies:
   a. HMAC signature (QR_SIGNING_KEY)
   b. Doctor ID matches cabin
   c. Slot date matches today
   d. Not expired
6. If valid & appointment BOOKED/CHECKED_IN:
   a. Auto-complete any IN_CONSULT patient for this doctor
   b. If BOOKED → CHECKED_IN
   c. CHECKED_IN → IN_CONSULT
   d. Records consultation_start_time
7. Returns welcome message with token number
8. Display board updates automatically
```

---

## 3. Super-Admin Workflows

### 3.1 Hospital Onboarding
```
1. Super-admin logs in → /admin
2. Clicks "Onboard New Hospital"
3. Fills wizard:
   a. Hospital: name, city, state, phone
   b. Admin: name, email, PIN (6-16 digits)
4. POST /api/hospitals
5. Server:
   a. Validates input
   b. Creates hospital record
   c. Creates admin staff account with PIN hash
   d. Returns hospital + adminStaffId
6. Shows success with admin login link:
   /hospital/login?hospitalId=X&role=admin&staffId=Y
```

### 3.2 Staff Account Management (Super-admin)
```
1. Super-admin visits /admin → "Staff Sign-in" section
2. POST /api/admin/staff:
   a. hospitalId, doctorId (for doctors), name, PIN, role
   b. PIN must be 8-16 digits
   c. Creates staff_accounts record
   d. For doctors: links to doctor record
```

### 3.3 System Monitoring
```
1. /admin shows:
   - Registered hospitals count
   - Active specialists count
   - Total consultations (static)
   - Platform health % (static)
```

---

## 4. Real-time & Notification Workflows

### 4.1 Real-time Token Generation
```
1. Client needs realtime access (patient queue, dashboard)
2. GET /api/realtime/token
3. Server:
   a. Validates session
   b. Generates short-lived JWT (5 min)
   c. Claims: hospital_id, role, subject_id, staff_id, doctor_id
4. Client connects to Supabase Realtime with token
5. Subscribes to channels:
   - appointments:doctor_id=X
   - clinic_queue:doctor_id=X
```

### 4.2 Notification Dispatch
```
1. Trigger events:
   - Appointment booked (patient)
   - Appointment delayed (doctor)
   - Follow-up due (post-consultation)
2. POST /api/notifications/follow-up
3. Dispatches via:
   - WhatsApp (Meta Graph API) - templates
   - SMS (MSG91) - fallback
   - Push (Web Push API) - if subscribed
```

---

## 5. Payment & Booking Workflows

### 5.1 Live Queue Booking with Payment
```
1. Patient books → POST /api/appointments
2. Server:
   a. Validates doctor, hospital, patient
   b. Checks doctor isAvailable
   c. Checks checkout pending limit (default 3)
   d. Calls Supabase RPC reserve_checkout:
      - Atomic: creates appointment + checkout record
      - Returns checkout details
   e. syncCheckout creates Razorpay order
3. Client redirects to Razorpay hosted checkout
4. On payment:
   a. Razorpay webhook → /api/payments/webhook
   b. Verifies signature
   c. Updates appointment payment_status=PAID
   d. Generates QR payload
   e. Sends WhatsApp/SMS confirmation
```

### 5.2 Mock Payment (Development)
```
1. Uses adapters.payment.createOrder (mock)
2. Auto-verified with mock signature
3. Appointment created directly with PAID status
```

---

## 6. Data Synchronization Workflows

### 6.1 Device Heartbeat
```
1. Scan/Display device starts
2. POST /api/device/heartbeat every 30s
   - deviceId, doctorId, deviceType (SCAN/DISPLAY)
3. Server upserts hospital_devices record
4. Dashboard polls /api/dashboard/devices every 30s
5. Shows ONLINE if last_seen_at < 60s
```

### 6.2 Station Enrollment
```
1. Staff logged in on hospital portal
2. Opens station enrollment (scan/display)
3. POST /api/device/enroll
4. Server:
   a. Validates staff session
   b. Creates station session via exchange_station_session RPC
   c. Revokes staff session, creates station session
5. Station device uses new session cookie
```

---

## 7. Error Handling & Edge Cases

### 7.1 Booking Conflicts
- Atomic reservation via `reserve_checkout` RPC
- Unique constraint on (doctor_id, slot_date, token_number)
- Returns 409 if slot taken

### 7.2 Session Expiry
- 8-hour session expiry
- Credential version rotation on PIN/role change
- Station session tied to staff session expiry

### 7.3 Offline Support
- Scan queue in IndexedDB (`src/lib/offline/scan-queue.ts`)
- Syncs when online via service worker

### 7.4 Duplicate Prevention
- Walk-in idempotency via `requestId` in `register_clinic_intake_once`
- Checkout pending limit per patient

---

## 8. Workflow Gaps / Missing Flows

| Workflow | Status | Notes |
|----------|--------|-------|
| Appointment cancellation by patient | ✅ Implemented | PATCH /api/appointments/[id] with CANCELLED |
| Appointment rescheduling | ✅ Implemented | POST /api/appointments/[id] with new slot |
| Doctor schedule management | ✅ Implemented | Admin only, PATCH /api/doctors/[id]/schedule |
| Patient profile update | ✅ Implemented | /patient/profile |
| Family member management | ✅ Implemented | Add/view in patient portal |
| Multi-hospital doctor | ❌ Missing | Doctor tied to single hospital |
| Telemedicine/video consult | ❌ Missing | No video integration |
| Lab/pharmacy integration | ❌ Missing | No external integrations |
| Insurance/billing | ❌ Missing | Only booking fee tracked |
| Analytics/reports | ⚠️ Basic | Daily KPIs only |
| Data export (GDPR/DPDP) | ❌ Missing | No export functionality |
| Audit log viewing | ⚠️ Partial | Admin only via dashboard |
| Soft delete/archive | ❌ Missing | CASCADE deletes only |

---

## 9. Verification Notes

- **All workflows traced** from UI components through API routes to database functions
- **Role-specific access** verified at each step
- **Error handling paths** documented where visible in code
- **Missing workflows** identified by comparing feature inventory to implementation

*Documentation generated from static code analysis of OCAIS V1 (2026-12-08)*