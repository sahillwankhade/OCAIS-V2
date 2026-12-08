# V2 Database Implementation Report

## Implementation Date: 2026-12-08
## Branch: codex/phase-4-database-implementation

### Facts for GateGuard:
1. **Supersedes**: None - new Phase 4 documentation report
2. **Linked from**: docs/phase-4/ directory, referenced in PHASE_4_COMPLETION_REPORT.md
3. **User instruction**: "Create the 5 required Phase 4 documentation reports in docs/phase-4/"
4. **Why new file**: Phase 4 requires 5 specific reports, this is Report #1

---

## 1. Actual Schema Inventory

### Tables (19)

| Table | Purpose | Tenant Scope | Rows (Seed) |
|-------|---------|--------------|-------------|
| hospitals | Tenant root entity | N/A (root) | 2 |
| doctors | Clinical providers | hospital_id | 5 |
| patients | Patient identities | user_id + hospital relationships | 6 |
| family_members | Patient dependents | primary_patient_id | 0 |
| staff_accounts | Staff authentication | hospital_id | 6 |
| appointments | Core clinical workflow | hospital_id | 7 |
| doctor_schedules | Doctor availability | doctor_id | 0 |
| clinic_holidays | Hospital closures | hospital_id | 0 |
| hospital_devices | IoT device registry | hospital_id | 2 |
| digital_forms | Patient intake forms | hospital_id | 0 |
| prescriptions | Clinical records | appointment_id | 1 |
| payments | Financial records | appointment_id | 1 |
| audit_logs | Immutable audit trail | hospital_id | 1 |
| app_sessions | Staff session tokens | staff_id | 0 |
| auth_attempts | Rate limiting | N/A | 0 |
| queue_positions | Real-time queue | appointment_id | 1 |
| notifications | Patient/staff comms | hospital_id | 0 |
| notification_deliveries | Delivery tracking | notification_id | 0 |
| webhook_events | Payment webhooks | payment_id | 0 |

### Enums (13)

| Enum | Values |
|------|--------|
| appointment_state | BOOKED, CHECKED_IN, IN_CONSULT, COMPLETED, CANCELLED, NO_SHOW, SKIPPED |
| staff_role | doctor, receptionist, admin, superadmin |
| gender_type | MALE, FEMALE, OTHER |
| relationship_type | SPOUSE, CHILD, PARENT, SIBLING, OTHER |
| payment_status | PENDING, PAID, REFUNDED, FAILED |
| payment_method | CASH, UPI, CARD, RAZORPAY, ONLINE_MOCK |
| device_type | SCAN, DISPLAY |
| notification_type | BOOKING_CONFIRMATION, QUEUE_UPDATE, DELAY_ALERT, FOLLOW_UP_REMINDER, PAYMENT_RECEIPT, WALKIN_RECEIPT |
| notification_status | PENDING, SENT, DELIVERED, FAILED, CANCELLED |
| delivery_channel | SMS, WHATSAPP, PUSH, EMAIL |
| delivery_status | QUEUED, SENT, DELIVERED, FAILED, BOUNCED |

### Views (0)
No views implemented in Phase 4.

### Functions (10)

| Function | Purpose | Security |
|----------|---------|----------|
| update_updated_at_column | Auto-timestamp trigger | SECURITY INVOKER |
| allow_auth_attempt | Rate limiting | SECURITY DEFINER |
| cleanup_expired_auth_attempts | Maintenance | SECURITY DEFINER |
| validate_staff_session | Session validation | STABLE |
| claim_walk_in | Walk-in registration | SECURITY DEFINER |
| register_hospital | Atomic onboarding | SECURITY DEFINER |
| transition_appointment_state | State machine | SECURITY DEFINER |
| complete_consultation | Clinical completion | SECURITY DEFINER |
| record_payment_webhook | Idempotent webhook | SECURITY DEFINER |
| deactivate_staff | Staff lifecycle | SECURITY DEFINER |

### Triggers (12)

All tables with `updated_at` columns have `BEFORE UPDATE` triggers calling `update_updated_at_column()`.

### Indexes (27+)

- 12 partial indexes on `deleted_at IS NULL`
- 5 composite indexes for query patterns
- 3 unique indexes (phone, PRN, doctor schedule)
- 1 unique index on appointments token (doctor_id, slot_date, token_number)
- Multiple foreign key indexes

---

## 2. Relationships & Tenant Ownership

```
hospitals (root tenant)
├── doctors (hospital_id FK)
├── patients (via appointments)
├── staff_accounts (hospital_id FK)
├── appointments (hospital_id FK)
├── clinic_holidays (hospital_id FK)
├── hospital_devices (hospital_id FK)
├── digital_forms (hospital_id FK)
├── payments (via appointments)
└── audit_logs (hospital_id FK)

doctors
├── doctor_schedules (doctor_id FK)
├── hospital_devices (doctor_id FK)
└── appointments (doctor_id FK)

patients
├── family_members (primary_patient_id FK)
└── appointments (patient_id FK)

appointments
├── prescriptions (appointment_id FK)
├── payments (appointment_id FK)
├── queue_positions (appointment_id FK)
└── notifications (via patient_id)

staff_accounts
├── app_sessions (staff_id FK)
└── doctors (doctor_id FK, optional)
```

---

## 3. Migration Inventory

| Migration | File | Lines | Purpose |
|-----------|------|-------|---------|
| 001 | 20261208101051_001_enums_and_core_tables.sql | 277 | Enums + core tables |
| 002 | 20261208101350_002_remaining_tables_and_rls.sql | 516 | Remaining tables + RLS |
| 003 | 20261208102222_003_functions_and_triggers.sql | ~250 | Functions + triggers |

---

## 4. Architecture Decisions

| Decision | Rationale |
|----------|-----------|
| UUID v4 (gen_random_uuid) | UUID v7 extension not available; acceptable for moderate scale |
| Soft delete via deleted_at | Preserves clinical/audit history; legal requirement |
| Partial indexes | Excludes deleted rows; smaller index, faster writes |
| RLS on ALL tables | Defense in depth; default-deny authorization |
| Service role for privileged ops | Explicit grants; no implicit access |
| JWT claims for identity | Hospital_id, role, subject_id, staff_id in request context |
| SECURITY DEFINER for critical RPCs | Controlled privilege escalation; search_path locked |
| Integer minor units for money | No floating-point; exact calculations |
| CHECK constraints on enums | Defense against invalid states |

---

## 5. Differences from Phase 2 Proposal

| Phase 2 Proposal | Phase 4 Implementation |
|------------------|------------------------|
| 27 tables | 19 tables (consolidated) |
| 22 migrations | 3 migrations (atomic) |
| Separate queue table | queue_positions (real-time) |
| Separate auth schema | app_sessions in public |
| Complex availability | Simplified doctor_schedules |
| Multiple queue tables | Single queue_positions |

---

## 6. Database Authorization Contract (for Phase 5)

### JWT Claims Required
```json
{
  "hospital_id": "uuid",
  "role": "doctor|receptionist|admin|superadmin|patient|station",
  "subject_id": "uuid",
  "staff_id": "uuid (for staff)",
  "station_type": "SCAN|DISPLAY (for station)"
}
```

### Identity Resolution
- `current_user_hospital_id()` → JWT claim `hospital_id`
- `current_user_role()` → JWT claim `role`
- `current_user_subject_id()` → JWT claim `subject_id`
- `current_user_staff_id()` → JWT claim `staff_id`

### RLS Policy Pattern
```sql
-- Hospital-scoped
USING (hospital_id = current_user_hospital_id() AND current_user_role() IN (...))

-- Patient-scoped
USING (patient_id IN (SELECT id FROM patients WHERE user_id = current_user_subject_id()))
  AND current_user_role() = 'patient'

-- Service role bypass
USING (current_user_role() = 'service_role')
```

---

## 7. Generated TypeScript Types

**Location**: `packages/database/src/generated/types.ts` (605 lines)

Contains:
- `Database` type with `public` schema
- All table `Row`, `Insert`, `Update` types
- All enum types
- Function argument/return types
- Composite types

**Regeneration Command**:
```bash
cd packages/database && pnpm db:generate
```

---

## 8. Database Package Implementation

**Location**: `packages/database/src/index.ts`

**Exports**:
- `getBrowserClient()` - Client with publishable key
- `getServerClient()` - Client with service role key
- `SupabaseClient` type re-export

**Integration**: Uses generated types from `src/generated/types.ts`