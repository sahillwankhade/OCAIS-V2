# V1 Known Issues

## Overview

Documentation of confirmed defects, suspected defects, security concerns, and unverified issues discovered during the reverse engineering audit of OCAIS V1.

---

## 1. Confirmed Security Vulnerabilities

### 1.1 Hardcoded Default Doctor PIN (HIGH)
**Location:** `src/app/api/doctors/route.ts:40`
```typescript
const pin = '123456'; // Default PIN, can be changed later
```
**Impact:** All newly created doctor accounts get the same default PIN "123456". If an admin creates a doctor account but doesn't immediately change the PIN, the account is trivially guessable.

**Evidence:** Line 40 in `src/app/api/doctors/route.ts` shows hardcoded PIN used when creating staff account for new doctor.

**Verification:** CONFIRMED - Line 40 explicitly sets `const pin = '123456'` before hashing and inserting into `staff_accounts`. The comment "can be changed later" acknowledges this is a default.

**Recommendation:** Require admin to set unique PIN during doctor creation, or generate secure random PIN and display once.

---

### 1.2 Staff PIN Hash Returned in Admin API Response (MEDIUM)
**Location:** `src/lib/data/clinic-workspace.ts:10-12`
```typescript
type StaffRow = { id: string; hospital_id: string; full_name: string; role: StaffMember['role']; present_today: boolean; last_attendance_at: string | null; email?: string | null; pin_hash?: string | null; disabled_at?: string | null };
function staffMember(row: StaffRow): StaffMember {
  return { id: row.id, hospitalId: row.hospital_id, fullName: row.full_name, role: row.role, phone: '', email: row.email || undefined,
    presentToday: row.present_today && !!row.last_attendance_at && clinicDate(new Date(row.last_attendance_at)) === clinicDate(),
    lastAttendanceAt: row.last_attendance_at || undefined, pinHash: row.pin_hash || undefined, disabledAt: row.disabled_at || undefined };
}
```
**Impact:** The `pinHash` field is included in the `StaffMember` type returned by `clinicStaff()` function, which is used by `/api/hospital/auth` GET endpoint to list staff for login dropdown. PIN hashes should never be exposed to the client.

**Evidence:** 
- `staffMember()` function maps `row.pin_hash` to `pinHash` in returned object (line 12)
- `/api/hospital/auth` GET endpoint (line 12-14 in `hospital/auth/route.ts`) calls `clinicStaff()` and returns `{ staff: members.map(({ id, fullName, role }) => ({ id, fullName, role })) }` - **BUT** it only selects `id, fullName, role` from the mapped objects, so the `pinHash` is **NOT** actually exposed in the API response.

**Verification:** PARTIALLY CONFIRMED - The `StaffMember` type includes `pinHash`, and `clinicStaff()` returns it, BUT the `/api/hospital/auth` GET endpoint explicitly destructures only `{ id, fullName, role }`, so the PIN hash is NOT exposed in the actual API response. However, the type definition and internal function still contain the sensitive field, which is a code smell and potential future bug if the endpoint is modified.

**Correction:** Downgraded from HIGH to MEDIUM - the actual API response does not expose PIN hashes due to explicit field selection, but the internal type should not include sensitive data.

**Recommendation:** Create separate `StaffListItem` type without `pinHash` for the listing endpoint, or remove `pinHash` from `StaffMember` type entirely.

---

### 1.3 Missing `await` in Hospital Authorization Check (HIGH)
**Location:** `src/app/api/hospitals/route.ts:19`
```typescript
const session = getSession(req); // Missing await!
```
**Impact:** `getSession()` returns a `Promise<AuthSession | null>`. Without `await`, `session` is a Promise object (truthy), causing the authorization check to always pass the truthiness check but fail the property access (`session.role` would be `undefined` on a Promise), potentially allowing cross-hospital data access.

**Evidence:** Line 19 calls `getSession(req)` without await. Line 20 accesses `session.role` which would be `undefined` on a Promise.

**Verification:** CONFIRMED - The code at line 19: `const session = getSession(req);` is missing `await`. The subsequent check at line 20: `session && ['doctor', 'receptionist', 'admin'].includes(session.role)` would evaluate `session` as a truthy Promise, but `session.role` would be `undefined`, so `['doctor', 'receptionist', 'admin'].includes(undefined)` is `false`, making the entire condition `false` and the authorization check **does not execute**. This means the hospital access check is **completely bypassed** in production.

**Impact:** In production, any authenticated doctor/receptionist/admin can access any hospital's data via the `/api/hospitals` endpoint by providing a `hospitalId` parameter, because the authorization check never triggers.

**Recommendation:** Add `await` before `getSession(req)`.

---

### 1.4 Mock Database Accessible in Production (HIGH)
**Location:** `src/lib/data/mock-db.ts:1053-1070` (Proxy) and multiple API routes
```typescript
export function isSupabaseDatabaseEnabled(): boolean {
  return process.env.USE_MOCK_SERVICES === 'false';
}
```
**Impact:** The mock database is used whenever `USE_MOCK_SERVICES !== 'false'`. The Proxy only throws in `NODE_ENV === 'production'`, but Next.js production builds still run with `NODE_ENV=production` only at runtime. During build time and if `USE_MOCK_SERVICES=true` is set in production, the mock database would be used.

**Evidence:** 
- `isSupabaseDatabaseEnabled()` returns `true` only when `USE_MOCK_SERVICES === 'false'`
- The mock DB Proxy throws only when `process.env.NODE_ENV === 'production'`
- Many API routes use conditional: `live ? await supabase... : mockDb...`
- If `USE_MOCK_SERVICES=true` in production environment, mock DB is used

**Verification:** CONFIRMED - The architecture allows mock database usage in production if `USE_MOCK_SERVICES` is not explicitly set to `'false'`. The Proxy guard only checks `NODE_ENV`, but the actual database selection logic uses `USE_MOCK_SERVICES`. These are independent environment variables.

**Recommendation:** 
1. Make mock DB completely unavailable when `USE_MOCK_SERVICES !== 'false'` regardless of NODE_ENV
2. Add runtime assertion in API routes that fail fast if mock DB is accessed in production
3. Consider separate build-time flags for mock vs production

---

## 2. Confirmed Architecture & Reliability Issues

### 2.1 Service-Role Client Bypasses RLS (HIGH)
**Location:** Multiple API routes using `createSupabaseAdminClient()`
**Impact:** Many API routes use service role client (`createSupabaseAdminClient()`) which bypasses RLS entirely. Authorization relies solely on application-level checks (session validation, hospitalId matching). If any check is missed, data isolation fails.

**Examples (verified):**
- `/api/appointments` GET uses admin client for listing (line 67)
- `/api/dashboard/overview` uses admin client for RPC (line 27)
- `/api/patient/directory` uses admin client for RPC `searchPatientDirectory`
- `/api/dashboard/patients` uses admin client
- `/api/dashboard/settings` uses admin client
- `/api/appointments/[id]` uses admin client

**Verification:** CONFIRMED - All listed routes use `createSupabaseAdminClient()` which creates a client with `SUPABASE_SERVICE_ROLE_KEY`. This client bypasses ALL RLS policies. The only protection is application-level authorization in the route handlers. This is a defense-in-depth gap - if any authorization check has a bug (like the missing await in 1.3), data isolation fails completely.

**Recommendation:** Use RLS-scoped clients where possible, or add middleware that enforces hospital isolation at the database level even for service role operations.

---

### 2.2 Non-Transactional Hospital Onboarding (MEDIUM)
**Location:** `src/lib/data/clinic-workspace.ts:136-182` (`registerHospital`)
```typescript
const { error: hospitalError } = await client.from('hospitals').insert({...});
if (hospitalError) { ... throw ... }
// Then create staff account
const { error: staffError } = await client.from('staff_accounts').insert({...});
if (staffError) {
  await client.from('hospitals').delete().eq('id', hospital.id); // Manual rollback
  throw ...
}
```
**Impact:** Hospital creation and admin staff creation are two separate operations with manual rollback. If the process crashes between them (network failure, timeout, power loss), orphaned hospital record remains. Not wrapped in a database transaction.

**Verification:** CONFIRMED - The code explicitly does two separate `.insert()` calls with manual rollback logic. No PostgreSQL transaction (`BEGIN`/`COMMIT`) is used.

**Recommendation:** Wrap in a transaction using Supabase's transaction support or a database function.

---

### 2.3 Schema Drift: Mock DB vs Supabase (MEDIUM)
**Files:** `src/lib/data/mock-db.ts` vs Supabase migrations

**Verified Differences:**
1. **Patient type** - Mock has `intakeHospitalId`, `linkedPatientId`, `walkInLinked`, `emergencyContact` - NOT in Supabase schema
2. **Appointment type** - Mock has `walkInLinked`, `prescription` (structured) vs Supabase `prescription_json` (JSONB)
3. **StaffMember type** - Mock has `phone` field - NOT in Supabase `staff_accounts`
4. **digital_forms table** - Added in migration 20261126105154 but not in initial schema 001

**Impact:** Tests using mock DB may pass but fail in production due to missing fields/constraints.

---

### 2.4 Inconsistent ID Generation (LOW)
**Pattern:** Mix of UUID (`randomUUID()`) and custom IDs (`doc-${Date.now()}`, `pat-${Date.now()}`)
**Locations:**
- Mock DB: `doc-${Date.now()}`, `pat-${Date.now()}`, `apt-${Date.now()}-${random()}`
- Supabase: `randomUUID()` for most, but seed uses custom IDs (`doc-sharma`, `hosp-sahyadri`)

**Impact:** Potential collision risks, inconsistent patterns, debugging difficulty.

---

### 2.5 Missing Database Indexes (LOW)
**From Migration Analysis:**
- No index on `appointments.family_member_id`
- No index on `audit_logs.created_at` for time-range queries
- `patients.phone` has UNIQUE but no explicit index (UNIQUE creates index implicitly)

---

### 2.6 Cascading Delete Risk (MEDIUM)
**From Migration 001:**
```sql
-- hospitals CASCADE deletes doctors, appointments, staff, devices, forms, holidays
-- doctors CASCADE deletes schedules, appointments
-- patients CASCADE deletes family_members, appointments
```
**Impact:** Historical clinical data loss on hospital/doctor deletion. No soft-delete pattern.

**Verification:** CONFIRMED - All FKs use `ON DELETE CASCADE`. Deleting a hospital would cascade delete all appointments, doctors, staff, devices, forms, holidays, and audit logs for that hospital.

---

## 3. Suspected Issues (Require Runtime Verification)

### 3.1 Patient Directory RPC Permissions
**Location:** `src/lib/data/supabase-repository.ts:250-256`
```typescript
export async function searchPatientDirectory(query: string, specialty: string, offset: number, limit: number) {
  const { data, error } = await createSupabasePublicClient().rpc('search_patient_directory', {...});
  // Uses PUBLIC client (anon key) but searches patient directory
}
```
**Concern:** Uses public Supabase client (anon key) to call RPC that searches patient directory. If RLS is not properly configured on the RPC or underlying tables, this could leak patient data across hospitals.

**Status:** UNVERIFIED - requires live Supabase testing with RLS policies. The RPC `search_patient_directory` is defined in migration 20261127001100_hospital_directory.sql.

---

### 3.2 Invalid Booking Slot Times in Live Queue
**Location:** `src/app/api/appointments/route.ts:159-162`
```typescript
const { data, error } = await db.rpc('reserve_checkout', {
  p_id: randomUUID(), p_hospital: hospitalId, p_doctor: doctorId, p_patient: patientId, p_family: familyMemberId || null,
  p_day: slotDate, p_start: '00:00', p_end: '00:00', p_fee: APP_BOOKING_FEE_INR, p_notes: notes || null, p_pending_limit: limit,
});
```
**Concern:** Live queue booking uses hardcoded `'00:00'` for `p_start` and `p_end`. The RPC `reserve_checkout` may expect valid slot times for conflict checking.

**Status:** UNVERIFIED - requires checking the `reserve_checkout` RPC implementation (in migration 20261127000300_security_booking.sql).

---

### 3.3 Role Constraint Violations in Seed Data
**Status:** UNVERIFIED - requires checking `staff_accounts` table definition. The mock DB seeds staff with `role: 'admin'` but the Supabase schema (migration 0062) has `CHECK (role IN ('admin', 'doctor', 'receptionist'))` which matches.

---

### 3.4 Doctor Deletion & Appointment History Cascades
**Location:** `src/lib/data/mock-db.ts:1030-1037` vs Migration 001
**Concern:** Mock DB `removeDoctor` deletes doctor, schedule, and staff account but **does not delete appointments**. The Supabase schema has `ON DELETE CASCADE` on `appointments.doctor_id`. This divergence means mock and production behavior differ.

**Verification:** CONFIRMED schema drift between mock and Supabase.

---

### 3.5 Real-time Token Expiry & Refresh
**Location:** `/api/realtime/token/route.ts` (not fully read)
**Concern:** Tokens are 5-minute expiry. Need to verify client handles refresh correctly and doesn't drop subscriptions.

**Status:** UNVERIFIED

---

### 3.6 QR Token Replay Attacks
**Location:** `scan_appointment_with_token` RPC uses `idempotency_key`
**Concern:** Need to verify idempotency key is properly validated and prevents replay.

**Status:** UNVERIFIED - RPC defined in migration 20261126105154_clinic_workflows.sql.

---

## 4. Configuration & Deployment Issues

### 4.1 Environment Variable Validation Gaps
**File:** `src/lib/security/production-guard.ts`
**Concern:** `getProductionConfigurationErrors` validates many vars but only throws in `assertProductionConfiguration` which may not be called at startup.

**Status:** VERIFIED - The function exists but is not called automatically at application startup.

---

### 4.2 Missing CSP Headers
**File:** `next.config.ts` headers()
**Concern:** Only basic security headers (X-Content-Type-Options, X-Frame-Options, Referrer-Policy). No Content-Security-Policy.

**Status:** CONFIRMED - `next.config.ts` only returns the three headers listed, no CSP.

---

### 4.3 Portal Build Configuration Complexity
**File:** `next.config.ts`
**Concern:** Three separate portal builds required with different origins. Complex deployment pipeline.

**Status:** CONFIRMED - Build scripts require `NEXT_PUBLIC_APP_PORTAL` and three distinct HTTPS origins.

---

## 5. Summary by Severity (Corrected)

| Severity | Count | Issues |
|----------|-------|--------|
| HIGH | 3 | Hardcoded doctor PIN, Missing await in auth, Mock DB in prod path, Service-role bypasses RLS |
| MEDIUM | 4 | PIN hash in type (not API), Non-transactional onboarding, Schema drift, Cascading delete risk |
| LOW | 3 | Inconsistent ID generation, Missing indexes, CSP headers |
| UNVERIFIED | 6 | RPC permissions, Slot times, Role constraints, Token refresh, Webhooks, Replay |

---

## 6. Recommended V2 Fixes Priority

1. **Immediate (Security):** Fix hardcoded PIN, add await, remove PIN hash from StaffMember type, hard-block mock DB in production
2. **Before V2 Implementation:** Align mock/prod schemas, add transactions to onboarding, implement soft-delete pattern
3. **V2 Architecture:** Service-role bypass mitigation (use RLS-scoped clients), CSP headers, unified ID strategy (UUID v7)
4. **Testing:** Load test booking concurrency, verify RLS with service role, penetration test

---

*Issues documented from static code analysis of OCAIS V1 (2026-12-08). Runtime verification required for unconfirmed items.*