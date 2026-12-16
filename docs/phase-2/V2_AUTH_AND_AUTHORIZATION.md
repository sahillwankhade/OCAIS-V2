# V2 Authentication and Authorization Design

## Overview

Complete authentication and authorization design for OCAIS V2, addressing all V1 security issues while preserving intended user workflows.

---

## 1. Authentication Architecture

### 1.1 Authentication Methods by Role

| Role           | Primary Auth                   | MFA          | Session Duration                |
| -------------- | ------------------------------ | ------------ | ------------------------------- |
| Patient        | Phone + OTP (SMS)              | Optional     | 30 days (remember me) / 8 hours |
| Doctor         | PIN (8-16 digits) + TOTP       | **Required** | 8 hours                         |
| Receptionist   | PIN (8-16 digits)              | Optional     | 8 hours                         |
| Hospital Admin | PIN (8-16 digits)              | Optional     | 8 hours                         |
| Super Admin    | Private login UUID + strong password + mandatory TOTP (business email for contact only, per SA-SPEC-001 and Phase 5) | **Required** | 8 hours                         |
| Scan Kiosk     | Station session (derived)      | N/A          | Inherits staff session          |
| Display Board  | Station session (derived)      | N/A          | Inherits staff session          |

### 1.2 Why PIN + TOTP for Doctors?

**V1 Issue**: Hardcoded default PIN "123456" for all new doctors.

**V2 Solution**:

- Admin sets unique PIN during doctor creation (8-16 digits)
- Doctor must enable TOTP on first login (QR code setup)
- PIN + TOTP required for all subsequent logins
- TOTP secret stored encrypted in `staff_accounts.totp_secret`

---

## 2. Session Management

### 2.1 Session Cookie

```
Name: ocais_session
Value: 64-byte hex token (HMAC-SHA256 of random bytes)
Attributes: HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800 (8h)
```

### 2.2 Session Storage (Database)

```sql
CREATE TABLE app_sessions (
    token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
    identity JSONB NOT NULL,           -- {subjectId, role, hospitalId, staffId, doctorId, stationType, expiresAt}
    expires_at TIMESTAMPTZ NOT NULL,
    staff_id UUID REFERENCES staff_accounts(id) ON DELETE CASCADE,
    staff_version UUID,                -- For credential rotation
    operator_epoch TEXT,               -- Superadmin epoch
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 2.3 Session Identity Claims

```json
{
  "subjectId": "uuid",
  "role": "doctor|receptionist|admin|superadmin|patient|station",
  "hospitalId": "uuid",
  "staffId": "uuid",
  "doctorId": "uuid",
  "stationType": "SCAN|DISPLAY",
  "expiresAt": 1234567890000
}
```

### 2.4 Credential Rotation

```sql
-- Trigger on staff_accounts UPDATE
CREATE TRIGGER revoke_staff_sessions BEFORE UPDATE ON staff_accounts
    FOR EACH ROW EXECUTE FUNCTION rotate_staff_sessions();

-- Rotate function generates new credential_version and deletes all sessions
```

---

## 3. Station Sessions (Scan/Display)

### 3.1 Station Enrollment Flow

```
1. Staff logged in on hospital portal
2. Opens /dashboard/stations → "Enroll Scan Station"
3. POST /api/device/enroll {deviceId, doctorId, deviceType}
4. Server:
   a. Validates staff session
   b. Calls exchange_station_session RPC:
      - Revokes staff session
      - Creates station session with same expiry
      - Links to staff_version for rotation
5. Station device receives new session cookie
```

### 3.2 Station Session Identity

```json
{
  "subjectId": "station-uuid",
  "role": "station",
  "hospitalId": "hospital-uuid",
  "staffId": "staff-uuid",
  "doctorId": "doctor-uuid",
  "stationType": "SCAN|DISPLAY",
  "expiresAt": 1234567890000
}
```

### 3.3 Station Authorization

- **Scan Station**: Can only POST to `/api/scan` for assigned doctor
- **Display Station**: Can only GET `/api/queue/{doctorId}` for assigned doctor
- Cannot access any other endpoints

---

## 4. Realtime Authentication

### 4.1 Token Generation

```
GET /api/realtime/token
→ Validates session
→ Generates short-lived JWT (5 min expiry)
→ Claims: hospital_id, role, subject_id, staff_id, doctor_id
```

### 4.2 JWT Claims for Realtime

```json
{
  "hospital_id": "uuid",
  "role": "patient|doctor|receptionist|admin",
  "subject_id": "uuid",
  "staff_id": "uuid",
  "doctor_id": "uuid",
  "exp": 1234567890
}
```

### 4.3 Channel Subscription

```
Patient: clinic_queue:doctor_id={id}
Doctor:  appointments:doctor_id={id}
Staff:   clinic_queue:doctor_id={id}
```

---

## 5. Authorization Model (RBAC)

### 5.1 Role Permissions Matrix

### Multi-role clinic scope in 6D.4.1

[Clinic verification](../phase-6/PHASE_6D_4_1_MULTI_ROLE_CLINIC_VERIFICATION.md) applies the existing staff identity, membership, grant and active session model. One staff ID can hold independent memberships. Within a branch, one employee ID belongs to the membership and survives role changes. Association requires explicit verified identity selection. No contact or name matching. A Doctor grant additionally requires a verified professional assignment in that branch.

| Operation                               | Effective authority                                                                                                                                                                     |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Request a role                          | Preserve other approved grants. A request never authorizes access. Require independent review, including platform approval for every additional Administrator. No self-grants.          |
| Switch active context                   | Select an approved role only. Rotate the session context and invalidate old cookies, streams and scoped caches without extending expiry. Keep only the active role’s authority.         |
| Revoke a role                           | Remove that grant alone, protect active work and retain history. Administrator revocation requires platform review and last-operator protection.                                        |
| Deactivate membership or end employment | Stop all access through that membership. Retain grant and employment history. Reactivation cannot restore expired or revoked grants.                                                    |
| Suspend identity                        | Identity-wide restriction requires separate authority. The sample simulates its effect. A branch Administrator cannot suspend other hospitals’ memberships or reset shared credentials. |
| Review own work                         | Match the person across roles and branches. Changing context never enables own formal leave, attendance correction, cash authorization or financial exception approval.                 |

### Administrator scope in Phase 6D.4

The [configuration contract](../phase-6/PHASE_6D_4_CONFIGURATION_CONTRACT.md) narrows any broader historical permission below. Revalidate active tenant, identity, role, grants, session, revocation and MFA on each request.

| Capability                          | Authorized scope                                                                                                                                        | Excluded                                                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Branch configuration and membership | Authorized Administrator may configure schedules, defaults, cabin assignments and staff in this branch, submit material changes and request role review | Self-grants, additional Administrator approval, shared credential reset, professional verification by draft entry |
| Attendance and leave                | Independently authorized reviewer with evidence and restricted history                                                                                  | Own correction or formal leave across any membership. Permitted routine schedule approval grants neither          |
| Operational monitoring              | Doctor assignments, token numbers, queue totals, exceptions and permitted operational reports                                                           | Patient details, notes, entry, Hold, Finish, doctor controls or station authority through Administrator status    |
| Finance                             | Separate tenant financial reporting grant and permitted reconciliation request                                                                          | Cash collection without independent grants, exception approval, settlement, clinical billing                      |
| Stations                            | Authorized configuration and status inspection                                                                                                          | Implicit lease, token generation, scan or display access                                                          |

### Smart operations authority

The [6D.2.1 amendment](../phase-6/PHASE_6D_2_1_SMART_OPERATIONS.md) and [6D.2.3 queue closure](../phase-6/PHASE_6D_2_3_QUEUE_LIFECYCLE_CLOSURE.md) supersede broad transition permissions in the historical table below. Require server-validated active tenant, role, assignment scope and applicable grants on every command. No privilege union. Preserve mandatory staff MFA and revocation.

| Action                                                                                                                                                                                      | Permitted scope                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Verified attendance and manual evidence                                                                                                                                                     | Authorized attendance staff under hospital policy. Login alone never suffices                                                                                                                                                                                                                 |
| Persistent hours, limits, reserve, schedules, cutoff and overrides                                                                                                                          | Authorized Hospital Administrator                                                                                                                                                                                                                                                             |
| Stop or resume booking, break and future leave request                                                                                                                                      | Verified Doctor on own assignment                                                                                                                                                                                                                                                             |
| Formal leave decision                                                                                                                                                                       | Independent authorized approver. Reject the requester across identities and role switches. Restrict leave reasons                                                                                                                                                                             |
| Optionally record physical arrival, verify and recall a missed original visit, direct Hold with confirmed reason, verified Unhold, intentional eligible entry and manual operational finish | Assigned Doctor or scoped Receptionist within the authorized hospital and assignment. Confirm Entry verifies the correct patient entering the cabin and records any missing actual arrival in the same operation. Optional QR recording has station scope and confers no admission authority. |
| Confirm booking and admit to ordinary queue under QUEUE-002                                                                                                                                 | Patient for an authorized booking subject, or scoped Receptionist with assisted booking grants. Authoritative fulfilment validates booking, entitlement and payment rules and assigns the token once without asserting arrival.                                                               |
| Held/missed/call outcome and reason                                                                                                                                                         | Only authorized operational staff in that scope. Reject cross-tenant, unassigned, held, consulting, final, duplicate and stale transitions. Historical hold metadata does not authorize or suppress a new transition. No implied financial authority                                          |
| Clinical note completion                                                                                                                                                                    | Treating Doctor only under existing clinical policy                                                                                                                                                                                                                                           |
| Deadline expiry, capacity and no-show transaction                                                                                                                                           | Authoritative service after safeguards. No implied refund, financial approval or cash grant                                                                                                                                                                                                   |
| Entitled private guidance                                                                                                                                                                   | Verified owner or authorized beneficiary context under applicable consent                                                                                                                                                                                                                     |

### BREAK-002 and OFFLINE-001 authority

The [6D.5 cross-role contract](../phase-6/PHASE_6D_5_CROSS_ROLE_CONTRACT.md) narrows break authority:

| Action                                                                     | Authorized actor and scope                                                                                        | Explicit exclusion                                                                 |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Start/end own break; stop/resume own bookings                              | Verified Doctor on the active assignment                                                                          | No selected-doctor or hospital-wide authority                                      |
| Start/end selected doctor break; stop/resume selected doctor bookings      | Authorized Receptionist or Administrator in the active hospital, selecting an applicable same-hospital assignment | No other hospital, unrelated clinical record, payment approval or staff grant      |
| Start/end hospital-wide break; stop/resume hospital-wide booking admission | Authorized Receptionist or Administrator in the active hospital                                                   | No cross-hospital effect; no clinical, financial or administrative privilege union |

Hospital break, hospital stop, doctor break, doctor stop, attendance, leave, capacity, schedule, cutoff and disruption are independent authorization records. Ending one proves authority only for that record. Offline, stale, duplicate, revoked and cross-scope actions fail closed. Server actions validate active tenant, identity, role, grant, assignment, expected revision, idempotency key and authoritative state.

OFFLINE-001 permits last-known queue display with truthful stale/offline status but no independent official token allocation and no assumption that a disconnected browser proves hospital failure. Reconnection requires session revalidation and current authoritative retrieval. Duplicate-safe reconciliation preserves centrally confirmed appointment/order identity. Authorized manual review is limited to unresolved conflicts or unverifiable offline activity; release requires the 7A/7E/7F–7J/7L/7M/8/9 evidence in MASTER-SPEC-001.

### Historical resource matrix

| Resource                                   | Patient | Doctor        | Receptionist   | Hospital Admin | Super Admin |
| ------------------------------------------ | ------- | ------------- | -------------- | -------------- | ----------- |
| **Appointments**                           |         |               |                |                |             |
| View own                                   | ✅      | ✅ (hospital) | ✅ (hospital)  | ✅ (hospital)  | ✅ (all)    |
| Create (book)                              | ✅      | ❌            | ❌             | ❌             | ❌          |
| Cancel own                                 | ✅      | ❌            | ❌             | ❌             | ❌          |
| Operational handover, finish, hold, return | ❌      | Assigned      | Scoped         | ❌             | ❌          |
| **Patients**                               |         |               |                |                |             |
| View own profile                           | ✅      | ❌            | ✅ (with appt) | ✅ (hospital)  | ✅ (all)    |
| Update own profile                         | ✅      | ❌            | ❌             | ❌             | ❌          |
| Manage family                              | ✅      | ❌            | ❌             | ❌             | ❌          |
| **Staff**                                  |         |               |                |                |             |
| View staff                                 | ❌      | ❌            | ❌             | ✅ (hospital)  | ✅ (all)    |
| Add staff                                  | ❌      | ❌            | ❌             | ✅ (hospital)  | ✅ (all)    |
| Remove staff                               | ❌      | ❌            | ❌             | ✅ (hospital)  | ✅ (all)    |
| Reset PIN                                  | ❌      | ❌            | ❌             | ✅ (hospital)  | ✅ (all)    |
| **Hospital**                               |         |               |                |                |             |
| View settings                              | ❌      | ❌            | ❌             | ✅ (own)       | ✅ (all)    |
| Update settings                            | ❌      | ❌            | ❌             | ✅ (own)       | ✅ (all)    |
| **System**                                 |         |               |                |                |             |
| Hospital onboarding                        | ❌      | ❌            | ❌             | ❌             | ✅          |
| Network stats                              | ❌      | ❌            | ❌             | ❌             | ✅          |

### 5.2 Authorization Enforcement Points

| Layer            | Mechanism                                         |
| ---------------- | ------------------------------------------------- |
| **Middleware**   | Route-level role/hospital validation              |
| **API Handlers** | `requireSession()`, `requireClinic()` checks      |
| **Database**     | RLS policies on ALL tables                        |
| **RPCs**         | `SECURITY INVOKER` functions with explicit checks |

---

## 6. Rate Limiting

### 6.1 Limits by Endpoint

| Endpoint                             | Limit | Window | Scope       |
| ------------------------------------ | ----- | ------ | ----------- |
| `/api/patient/auth` (SEND_OTP)       | 4     | 10 min | per phone   |
| `/api/patient/auth` (VERIFY_OTP)     | 8     | 10 min | per phone   |
| `/api/hospital/auth`                 | 8     | 10 min | per staffId |
| `/api/admin/auth`                    | 8     | 10 min | per email   |
| `/api/appointments` (POST)           | 10    | 1 min  | per patient |
| `/api/dashboard/doctor/queue-action` | 30    | 1 min  | per doctor  |
| `/api/scan`                          | 60    | 1 min  | per station |
| Global ingress                       | 1200  | 1 min  | per IP      |

### 6.2 Implementation

```sql
-- allow_auth_attempt RPC
CREATE OR REPLACE FUNCTION allow_auth_attempt(
    p_bucket TEXT, p_limit INT, p_window_seconds INT
) RETURNS BOOLEAN;
```

---

## 7. PIN Security

### 7.1 Hashing Algorithm

```
Algorithm: scrypt
Parameters: N=16384, r=8, p=1 (64-byte output)
Salt: 16 bytes random per PIN
Format: salt:hash (hex encoded)
```

### 7.2 PIN Requirements

| Role           | Min Length | Max Length | Complexity         |
| -------------- | ---------- | ---------- | ------------------ |
| Doctor         | 8          | 16         | Digits only + TOTP |
| Receptionist   | 8          | 16         | Digits only        |
| Hospital Admin | 8          | 16         | Digits only        |
| Super Admin    | 12         | 16         | Digits only + TOTP |

### 7.3 PIN Rotation

```sql
-- Admin resets staff PIN
UPDATE staff_accounts
SET pin_hash = new_hash, credential_version = gen_random_uuid()
WHERE id = $1;

-- Trigger automatically revokes all sessions
```

---

## 8. Password/PIN Reset

### 8.1 Patient (OTP-based)

```
1. Patient clicks "Forgot PIN" → enters phone
2. SEND_OTP → receives 6-digit code
3. VERIFY_OTP → code validated
4. CREATE_PROFILE → new profile/PIN created
5. Old session revoked, new session created
```

### 8.2 Staff (Admin-initiated)

```
1. Hospital Admin → Staff Management
2. Select staff → "Reset PIN"
3. Enter new PIN (8-16 digits)
4. Server hashes PIN, updates staff_accounts
5. Trigger revokes all sessions for that staff
6. Staff logs in with new PIN
```

### 8.3 Super Admin (Email + TOTP)

```
1. Super Admin → "Forgot PIN"
2. Enter email → receives reset link
3. Link contains secure token (1-hour expiry)
4. Set new PIN (12+ digits)
5. Enable TOTP if not already
```

---

## 9. Security Headers

```typescript
// next.config.ts
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Content-Security-Policy",
    value: `
    default-src 'self';
    base-uri 'self';
    object-src 'none';
    frame-ancestors 'none';
    script-src 'self';
    style-src 'self' 'unsafe-inline';
    img-src 'self' data: https:;
    font-src 'self';
    connect-src 'self' https://*.supabase.co wss://*.supabase.co;
  `
      .replace(/\s{2,}/g, " ")
      .trim(),
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];
```

---

## 10. CORS Configuration

```typescript
// Separate origins per portal (required for cookie isolation)
const origins = {
  patient: "https://patient.ocais.in",
  hospital: "https://hospital.ocais.in",
  admin: "https://admin.ocais.in",
};

// Each portal build sets NEXT_PUBLIC_APP_PORTAL
// Cookies scoped to portal origin
```

---

## 11. V1 Issue Remediation

| V1 Issue                      | V2 Fix                                                  |
| ----------------------------- | ------------------------------------------------------- |
| Hardcoded doctor PIN "123456" | Admin sets unique PIN + TOTP required                   |
| PIN hash in StaffMember type  | Separate `StaffListItem` type without sensitive fields  |
| Missing `await` in auth check | Lint rule + code review; `requireSession()` helper      |
| Mock DB in production         | Build-time flag; runtime assertion in API routes        |
| Service-role bypasses RLS     | RLS on ALL tables; service-role only for specific RPCs  |
| Non-transactional onboarding  | Database transaction in `register_hospital` RPC         |
| Schema drift mock vs prod     | Single source of truth; mock implements same interface  |
| Cascading deletes             | Soft delete (`deleted_at`); no CASCADE on clinical data |
| No CSP headers                | Comprehensive CSP in next.config.ts                     |
| Env validation not enforced   | `assertProductionConfiguration()` called at startup     |

---

## 12. Open Decisions Requiring Approval

| Decision                  | Options                        | Recommendation                                        |
| ------------------------- | ------------------------------ | ----------------------------------------------------- |
| Doctor MFA                | PIN only / PIN+TOTP / Passkey  | **PIN + TOTP**                                        |
| Patient MFA               | None / Optional TOTP / Passkey | **Optional TOTP**                                     |
| Supabase Auth integration | Full / Hybrid / None           | **Hybrid** (patients via Supabase Auth, staff custom) |
| Session duration          | 8h / 12h / 24h                 | **8 hours** (clinical shift)                          |
| Remember me (patient)     | 30 days / 90 days              | **30 days**                                           |

---

_Authentication and authorization design complete. Ready for implementation upon Phase 2 approval._
