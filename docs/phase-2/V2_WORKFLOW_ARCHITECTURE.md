# V2 Workflow Architecture

## Current smart operations state contract

[Phase 6D.2.1](../phase-6/PHASE_6D_2_1_SMART_OPERATIONS.md) governs conflicting legacy flows below. [6D.2.3](../phase-6/PHASE_6D_2_3_QUEUE_LIFECYCLE_CLOSURE.md) adds QUEUE-002, the consolidated queue projection and missed-patient recovery. Confirmed online, regular walk-in, paid walk-in and assisted bookings enter ordinary token order immediately with no arrival evidence. Optional authorized arrival recording leaves order and consultation unchanged. Confirm Entry verifies physical cabin entry and records any missing actual arrival in the same write as the handover. Keep hospital, attendance, booking eligibility, consultation admission, break, leave, appointment, arrival, hold, queue position, payment, tracking and documentation independent. Derive decisions centrally from the full assignment queue. Only a verified intentional entry can atomically finish the preceding operational interval and start another. Manual finish starts no new interval. Emit a versioned event once. A five-minute default checkout, missed-call grace and thirty-minute hold use separate clocks and guards. A verified recall preserves the original visit and receives authoritative return order. Invalidate stale decisions and reconcile delayed verified returns before cancellation.

### HOLD-001 · direct hold and return

[6D.2.2](../phase-6/PHASE_6D_2_2_HOLD_UNHOLD_VERIFICATION.md) and [6D.2.3](../phase-6/PHASE_6D_2_3_QUEUE_LIFECYCLE_CLOSURE.md) supersede a mandatory miss before manual Hold. An eligible waiting appointment can enter held state with actor, confirmed reason, start, immutable deadline and version. It remains valid and allocated outside the active queue. A timely verified Unhold restores waiting with an authoritative return sequence. Repeated Hold/Unhold within the same episode keeps the original deadline; historical metadata never blocks a later eligible action. A verified missed recall restores the same visit without a new appointment or payment. Maintain a single outstanding call. Called means invited with an unresolved claim on the next turn. Admitted means accepted for entry and protected from displacement. Consulting means the operational timer and occupancy are active. The sample commits admission and consultation start together on Confirm entry.

Priority is existing consultation and admitted entry, valid unresolved call, verified returns in event order, then ordinary eligible patients. Neither Hold nor Unhold ends a consultation. Reject concurrent stale writes. At deadline reconcile earlier verified evidence before once-only cancellation or protected review. Preserve ordinary call grace separately.

## Overview

Complete workflow architecture for OCAIS V2, documenting all business processes with state machines, transaction boundaries, and failure handling.

---

## 1. Patient Registration & Authentication

### 1.1 New Patient Registration

```mermaid
stateDiagram-v2
    [*] --> PhoneEntry
    PhoneEntry --> OTPSent: POST /api/patient/auth {SEND_OTP}
    OTPSent --> OTPVerification: SMS delivered
    OTPVerification --> ProfileCreation: POST /api/patient/auth {VERIFY_OTP}
    ProfileCreation --> SessionCreated: POST /api/patient/auth {CREATE_PROFILE}
    SessionCreated --> WorkspaceAccess: Redirect to /patient
```

**Transaction Boundaries:**

- OTP send: Independent (idempotent)
- OTP verify: Independent
- Profile creation: Single transaction (patient + session)

**Failure Handling:**

| Step           | Failure                 | Recovery                       |
| -------------- | ----------------------- | ------------------------------ |
| SEND_OTP       | SMS provider down       | Retry with exponential backoff |
| VERIFY_OTP     | Invalid/expired OTP     | Resend OTP (rate limited)      |
| CREATE_PROFILE | DB constraint violation | Return 409, user retries       |

---

### 1.2 Returning Patient Login

```mermaid
stateDiagram-v2
    [*] --> PhoneEntry
    PhoneEntry --> OTPSent: POST /api/patient/auth {SEND_OTP}
    OTPSent --> OTPVerification: SMS delivered
    OTPVerification --> SessionCreated: POST /api/patient/auth {VERIFY_OTP}
    SessionCreated --> WorkspaceAccess: Redirect to /patient
```

---

## 2. Appointment Booking

### 2.1 Live Queue Booking Flow

```mermaid
stateDiagram-v2
    [*] --> DoctorSearch
    DoctorSearch --> DoctorSelected: GET /api/patient/directory
    DoctorSelected --> BookingInitiated: POST /api/appointments
    BookingInitiated --> PaymentInitiated: reserve_checkout RPC
    PaymentInitiated --> RazorpayCheckout: Create order
    RazorpayCheckout --> PaymentCompleted: Webhook /api/payments/webhook
    PaymentCompleted --> AppointmentConfirmed: Update status PAID
    AppointmentConfirmed --> QRGenerated: Generate HMAC QR
    QRGenerated --> ConfirmationSent: WhatsApp/SMS
    ConfirmationSent --> [*]
```

**Critical Transaction: `reserve_checkout` RPC**

```sql
-- Atomic operations in single transaction:
-- 1. Check doctor availability
-- 2. Check patient pending limit
-- 3. Generate token_number (MAX + 1)
-- 4. Create appointment (state=BOOKED, payment_status=PENDING)
-- 5. Create checkout record
-- 6. Return checkout details for Razorpay
```

**Concurrency Control:**

- Advisory lock on `(doctor_id, slot_date)`
- Unique constraint on `(doctor_id, slot_date, token_number)`
- Serializable isolation level

**Failure Handling:**

| Step              | Failure                      | Recovery                 |
| ----------------- | ---------------------------- | ------------------------ |
| reserve_checkout  | Slot taken (409)             | Retry with new search    |
| Razorpay order    | Payment provider down        | Return 503, user retries |
| Webhook timeout   | Signature verification fails | Idempotent retry         |
| Webhook duplicate | Already processed            | Idempotency key check    |

---

### 2.2 Walk-in Registration

```mermaid
stateDiagram-v2
    [*] --> ReceptionistLogin
    ReceptionistLogin --> WalkInForm: POST /api/dashboard/reception/walk-in
    WalkInForm --> PatientCreated: register_clinic_intake_once RPC
    PatientCreated --> AppointmentCreated: CHECKED_IN state
    AppointmentCreated --> CashPayment: Manual
    CashPayment --> QRGenerated: Optional
    QRGenerated --> [*]
```

**Idempotency:**

- `requestId` (UUID) passed by client
- `register_clinic_intake_once` RPC checks for existing `requestId`
- Returns existing if replayed

---

## 3. Queue Management

### 3.1 Patient Queue Tracking

```mermaid
stateDiagram-v2
    [*] --> Polling: GET /api/queue/{doctorId} every 30s
    Polling --> RealTimeSub: GET /api/realtime/token
    RealTimeSub --> Updates: Supabase Realtime
    Updates --> UIUpdate: Queue estimate
```

**Queue Estimate Calculation:**

```
1. Find IN_CONSULT appointment for doctor
2. Get waiting tokens (CHECKED_IN, BOOKED)
3. Calculate:
   - patients_ahead = waiting_tokens < patient_token
   - estimated_wait = patients_ahead * avg_duration + doctor_delay
   - leave_home_by = estimated_call_time - travel_time - buffer
```

---

### 3.2 Doctor Console Workflow

```mermaid
stateDiagram-v2
    [*] --> ConsoleOpened
    ConsoleOpened --> QueueLoaded: GET /api/dashboard/overview
    QueueLoaded --> ActionSelected

    ActionSelected --> StartConsult: START_CONSULT
    StartConsult --> AutoCompletePrev: If IN_CONSULT exists
    AutoCompletePrev --> TransitionToInConsult: transition_clinic_visit RPC
    TransitionToInConsult --> RecordStartTime

    ActionSelected --> Complete: COMPLETE
    Complete --> RecordEndTime
    RecordEndTime --> CalculateDuration
    CalculateDuration --> PrescriptionEntry
    PrescriptionEntry --> SavePrescription

    ActionSelected --> Skip: SKIP
    ActionSelected --> NoShow: NO_SHOW
    ActionSelected --> PauseDoctor: PAUSE
    ActionSelected --> SetDelay: DELAY
```

**State Machine (Enforced by RPC):**

```
BOOKED → CHECKED_IN → IN_CONSULT → COMPLETED
                ↓
            SKIPPED
                ↓
            NO_SHOW
                ↓
            CANCELLED (from BOOKED/CHECKED_IN)
```

**Validation:**

- `transition_clinic_visit` RPC validates `expected_state`
- Auto-completes previous IN_CONSULT on next START_CONSULT

---

## 4. Cabin QR Scan

```mermaid
sequenceDiagram
    participant Patient
    participant ScanKiosk
    participant API
    participant DB
    participant Realtime

    Patient->>ScanKiosk: Scans QR / enters token
    ScanKiosk->>API: POST /api/scan {qrPayload}
    API->>API: Verify HMAC signature
    API->>API: Verify doctor_id matches cabin
    API->>API: Verify slot_date = today
    API->>API: Verify not expired
    API->>DB: scan_appointment_with_token RPC
    DB->>DB: Auto-complete prev IN_CONSULT
    DB->>DB: Transition to IN_CONSULT
    DB->>DB: Record consultation_start_time
    DB->>Realtime: Publish appointment change
    Realtime-->>ScanKiosk: Welcome message
    Realtime-->>DisplayBoard: Queue update
    Realtime-->>DoctorConsole: Queue update
```

**QR Payload Verification:**

```typescript
// HMAC-SHA256 verification
const payload = {
  appointmentId,
  doctorId,
  hospitalId,
  tokenNumber,
  slotDate,
  expiresAt,
};
const signature = HMAC_SHA256(payload, QR_SIGNING_KEY);
```

---

## 5. Prescription Management

```mermaid
stateDiagram-v2
    [*] --> PrescriptionForm
    PrescriptionForm --> DiagnosisEntry
    DiagnosisEntry --> MedicationEntry
    MedicationEntry --> AdviceEntry
    AdviceEntry --> FollowUpEntry
    FollowUpEntry --> SavePrescription
    SavePrescription --> UpdateAppointment: COMPLETE
    UpdateAppointment --> [*]
```

**Structured Prescription:**

```json
{
  "diagnosis": ["Hypertension", "Type 2 Diabetes"],
  "medications": [
    {
      "name": "Metformin",
      "dosage": "500mg",
      "frequency": "1-0-1 after food",
      "durationDays": 30
    }
  ],
  "advice": "Low salt diet, regular exercise",
  "nextFollowUpDate": "2026-01-15"
}
```

---

## 6. Hospital Onboarding

```mermaid
stateDiagram-v2
    [*] --> AdminLogin
    AdminLogin --> OnboardingWizard: POST /api/hospitals
    OnboardingWizard --> ValidateInput
    ValidateInput --> RegisterHospital: register_hospital RPC
    RegisterHospital --> HospitalCreated
    HospitalCreated --> AdminAccountCreated: staff_accounts insert
    AdminAccountCreated --> CredentialsReturned
    CredentialsReturned --> LoginLinkGenerated
    LoginLinkGenerated --> [*]
```

**Atomic Transaction (`register_hospital` RPC):**

```sql
BEGIN;
  INSERT INTO hospitals (...) VALUES (...);
  INSERT INTO staff_accounts (...) VALUES (...);
COMMIT;
-- Automatic rollback on any failure
```

---

## 7. Staff Management

### 7.1 Add Staff

```mermaid
stateDiagram-v2
    [*] --> AdminDashboard
    AdminDashboard --> StaffForm: POST /api/dashboard/staff
    StaffForm --> ValidatePin: 8-16 digits
    ValidatePin --> CreateAccount: INSERT staff_accounts
    CreateAccount --> ReturnSuccess
    ReturnSuccess --> [*]
```

### 7.2 Staff credential recovery

The former single-actor reset design is retired. The [D05-C contract](../phase-5/V2_STAFF_CREDENTIAL_RECOVERY_CONTRACT.md) requires independently verified scope and authority, exact-subject native invalidation, and claimant-controlled enrollment. PIN/TOTP replacement is not enabled in 5D.5; no direct staff-account update stands in for the governed action.

### 7.3 Staff Removal (Soft Disable)

```mermaid
stateDiagram-v2
    [*] --> AdminSelectsStaff
    AdminSelectsStaff --> ConfirmRemoval
    ConfirmRemoval --> SoftDisable: UPDATE staff_accounts SET disabled_at=NOW()
    SoftDisable --> TriggerRotation: revoke_staff_sessions
    TriggerRotation --> SessionsRevoked
    SessionsRevoked --> ReturnSuccess
    ReturnSuccess --> [*]
```

---

## 8. Payment & Reconciliation

### 8.1 Razorpay Webhook Flow

```mermaid
sequenceDiagram
    participant Razorpay
    participant Webhook
    participant DB
    participant Notification

    Razorpay->>Webhook: POST /api/payments/webhook {event, payload}
    Webhook->>Webhook: Verify signature (HMAC-SHA256)
    Webhook->>DB: Update payment status
    Webhook->>DB: Update appointment payment_status=PAID
    Webhook->>DB: Generate QR payload
    Webhook->>Notification: Queue booking confirmation
    Webhook-->>Razorpay: 200 OK
```

### 8.2 Reconciliation

```mermaid
stateDiagram-v2
    [*] --> ScheduledJob: Daily 02:00
    ScheduledJob --> FetchRazorpayOrders
    FetchRazorpayOrders --> CompareLocal
    CompareLocal --> ResolveDiscrepancies
    ResolveDiscrepancies --> UpdateStatus
    UpdateStatus --> LogAudit
    LogAudit --> [*]
```

---

## 9. Notifications

### 9.1 Trigger Events

| Event             | Channel         | Template             | Timing       |
| ----------------- | --------------- | -------------------- | ------------ |
| Booking confirmed | WhatsApp + SMS  | BOOKING_CONFIRMATION | Immediate    |
| Queue update      | WhatsApp        | QUEUE_UPDATE         | Real-time    |
| Doctor delay      | WhatsApp        | DELAY_ALERT          | On delay set |
| Follow-up due     | WhatsApp + Push | FOLLOW_UP_REMINDER   | 24h before   |
| Payment received  | WhatsApp + SMS  | PAYMENT_RECEIPT      | On webhook   |
| Walk-in receipt   | WhatsApp + SMS  | WALKIN_RECEIPT       | On creation  |

### 9.2 Delivery Tracking

```mermaid
stateDiagram-v2
    [*] --> Queued: INSERT notifications
    Queued --> Sent: Adapter.send()
    Sent --> Delivered: Provider callback
    Delivered --> [*]
    Sent --> Failed: Error
    Failed --> Retry: Exponential backoff (max 3)
    Retry --> Sent
    Failed --> DeadLetter: Max retries exceeded
    DeadLetter --> [*]
```

---

## 10. Device Management

### 10.1 Station Enrollment

```mermaid
sequenceDiagram
    participant Staff
    participant Dashboard
    participant API
    participant DB

    Staff->>Dashboard: Clicks "Enroll Scan Station"
    Dashboard->>API: POST /api/device/enroll {deviceId, doctorId, deviceType}
    API->>DB: exchange_station_session RPC
    DB->>DB: Revoke staff session
    DB->>DB: Create station session
    DB->>Dashboard: Station session cookie
    Dashboard-->>Staff: Station ready
```

### 10.2 Heartbeat Monitoring

```mermaid
stateDiagram-v2
    [*] --> DeviceStart
    DeviceStart --> HeartbeatLoop: POST /api/device/heartbeat every 30s
    HeartbeatLoop --> UpsertRecord: hospital_devices
    UpsertRecord --> DashboardPoll: GET /api/dashboard/devices
    DashboardPoll --> StatusUpdate: ONLINE/OFFLINE
    StatusUpdate --> HeartbeatLoop
```

---

## 11. Multi-Hospital Doctor (New V2 Feature)

```mermaid
stateDiagram-v2
    [*] --> PrimaryHospital
    PrimaryHospital --> SecondaryAffiliation: Doctor works at multiple hospitals
    SecondaryAffiliation --> SchedulePerHospital: Separate schedules
    SchedulePerHospital --> QueuePerHospital: Separate queues
    QueuePerHospital --> CredentialsPerHospital: Separate staff_accounts
```

**Implementation:**

- `staff_accounts` per hospital (doctor_id + hospital_id unique)
- Separate `doctor_schedules` per hospital
- Separate `appointments` per hospital
- Doctor sees unified view in console

---

## 12. Transaction Summary

| Workflow                             | Transaction Type                                    | Isolation                             | Rollback                                                              |
| ------------------------------------ | --------------------------------------------------- | ------------------------------------- | --------------------------------------------------------------------- |
| Patient registration                 | Single (patient + session)                          | Read Committed                        | Automatic                                                             |
| Appointment booking                  | `reserve_checkout` RPC                              | Serializable                          | Automatic                                                             |
| Walk-in registration                 | `register_clinic_intake_once` RPC                   | Read Committed                        | Idempotent                                                            |
| State transition                     | `transition_clinic_visit` RPC                       | Read Committed                        | Automatic                                                             |
| Hospital onboarding                  | `register_hospital` RPC                             | Read Committed                        | Automatic                                                             |
| Payment webhook                      | Single (payment + appointment)                      | Read Committed                        | Idempotent                                                            |
| Staff credential recovery (disabled) | Governed credential-wide hold and scoped transition | Subject/case/continuity serialization | Fail closed until native invalidation and reconciliation are verified |
| Prescription save                    | Single (prescription + appointment)                 | Read Committed                        | Automatic                                                             |

---

## 13. Failure Recovery Patterns

| Pattern                  | Implementation                                     |
| ------------------------ | -------------------------------------------------- |
| **Idempotency**          | `requestId` for walk-in, checkout idempotency keys |
| **Retry with backoff**   | SMS, WhatsApp, Push, Webhook delivery              |
| **Dead letter queue**    | Failed notifications after 3 retries               |
| **Circuit breaker**      | External API calls (Razorpay, MSG91, Meta)         |
| **Graceful degradation** | Polling fallback if Realtime fails                 |
| **Data consistency**     | Audit triggers + reconciliation jobs               |

---

## 14. Acceptance Criteria by Workflow

| Workflow             | Criteria                                                  |
| -------------------- | --------------------------------------------------------- |
| Patient registration | OTP sent < 10s, session created, redirect to workspace    |
| Appointment booking  | Atomic reservation, payment initiated, QR generated       |
| Walk-in              | Idempotent, CHECKED_IN state, cash assumed                |
| Doctor console       | Real-time updates < 2s, state machine enforced            |
| QR scan              | < 500ms response, auto-complete previous, welcome message |
| Hospital onboarding  | Atomic, credentials returned, login link works            |
| Staff management     | PIN hashed, sessions revoked on change                    |
| Payment              | Webhook verified, appointment PAID, notifications sent    |
| Notifications        | Delivered status tracked, retry on failure                |

---

_Workflow architecture complete. All V1 workflows preserved with V2 security enhancements._
