# V2 Database Design Document

## Overview

This document provides the detailed design rationale, patterns, and specifications for the OCAIS V2 PostgreSQL database. It complements the ERD and schema proposal with implementation guidance.

---

## 1. Design Principles

| Principle | Application |
|-----------|-------------|
| **Tenant Isolation First** | Every table includes `hospital_id` FK; RLS enforces isolation |
| **Clinical Data Integrity** | Soft delete, audit trail, no cascade deletes on clinical data |
| **Performance by Design** | Partial indexes for soft delete, composite indexes for query patterns |
| **Security by Default** | RLS on ALL tables; service-role only where absolutely necessary |
| **Idempotency** | Unique constraints + RPCs for critical operations (booking, walk-in) |
| **Time-Ordered IDs** | UUID v7 for all PKs - better index locality, natural ordering |

---

## 2. Identifier Strategy: UUID v7

### Why UUID v7?

| Aspect | UUID v4 | UUID v7 |
|--------|---------|---------|
| **Ordering** | Random | Time-ordered (48-bit timestamp + 74-bit random) |
| **Index Locality** | Poor (page splits) | Excellent (append-mostly) |
| **Collision Risk** | 122-bit random | 74-bit random + timestamp |
| **Debugging** | No temporal info | Embedded creation time |

### Implementation

```sql
-- Use gen_random_uuid() for v4 (compatibility) or uuid_generate_v7() if available
-- For now: gen_random_uuid() with application-layer time prefix
-- Migration to uuid_generate_v7() when pg_uuidv7 extension available
```

---

## 3. Soft Delete Pattern

### Implementation

```sql
-- Column on all clinical tables
deleted_at TIMESTAMPTZ

-- Partial indexes exclude deleted rows
CREATE INDEX idx_appointments_queue 
    ON appointments (doctor_id, slot_date, state) 
    WHERE deleted_at IS NULL;

-- Application queries automatically filter
-- Base repository adds: WHERE deleted_at IS NULL
```

### Delete Strategies by Table

| Table | Strategy | Rationale |
|-------|----------|-----------|
| `hospitals` | Soft | Preserve all clinical history |
| `doctors` | Soft | Preserve appointments, prescriptions |
| `patients` | Soft | Legal retention, audit trail |
| `staff_accounts` | Soft (`disabled_at`) | Audit trail, reactivation |
| `appointments` | Soft | Clinical history, legal requirement |
| `prescriptions` | Soft | Part of appointment record |
| `payments` | Soft | Financial audit |
| `audit_logs` | NEVER | Immutable audit trail |
| `app_sessions` | Hard (expiry) | Ephemeral by nature |
| `auth_attempts` | Hard (expiry) | Ephemeral by nature |

### Reactivation

```sql
-- Soft delete reactivation
UPDATE doctors SET deleted_at = NULL WHERE id = $1 AND deleted_at IS NOT NULL;

-- Staff account reactivation
UPDATE staff_accounts SET disabled_at = NULL WHERE id = $1 AND disabled_at IS NOT NULL;
```

---

## 4. RLS Architecture

### Defense in Depth

```
┌─────────────────────────────────────────────────────────────┐
│                    APPLICATION LAYER                        │
│  • Session validation (app_sessions table)                  │
│  • Role/hospital authorization checks                       │
│  • Input validation (Zod schemas)                           │
└──────────────────────────┬──────────────────────────────────┘
                           │ JWT claims in request context
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                      DATABASE LAYER                         │
│  • RLS policies enforce hospital_id = current_user_hospital_id() │
│  • RLS policies enforce role-based access                   │
│  • Triggers validate session integrity                      │
│  • Service role ONLY for:                                   │
│    - System operations (webhooks, cron)                     │
│    - Staff account management (via RPCs)                    │
│    - Rate limiting (auth_attempts)                          │
└─────────────────────────────────────────────────────────────┘
```

### RLS Policy Pattern

```sql
-- Standard hospital-scoped policy
CREATE POLICY "Staff hospital appointments" ON appointments FOR ALL
    USING (
        hospital_id = current_user_hospital_id()
        AND current_user_role() IN ('doctor', 'receptionist', 'admin')
    );

-- Patient-scoped policy
CREATE POLICY "Patient own appointments" ON appointments FOR SELECT
    USING (
        patient_id IN (
            SELECT id FROM patients WHERE user_id = current_user_subject_id()
        )
        AND current_user_role() = 'patient'
    );

-- Service role bypass (minimal, explicit)
REVOKE ALL ON staff_accounts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON staff_accounts TO service_role;
CREATE POLICY "Service role staff accounts" ON staff_accounts FOR ALL
    USING (current_user_role() = 'service_role');
```

### JWT Claims Required

| Claim | Source | Used By |
|-------|--------|---------|
| `hospital_id` | Session identity | `current_user_hospital_id()` |
| `role` | Session identity | `current_user_role()` |
| `subject_id` | Session identity | `current_user_subject_id()` |
| `staff_id` | Session identity | `current_user_staff_id()` |

---

## 5. Concurrency Control

### Appointment Booking (Atomic)

```sql
-- reserve_checkout RPC uses:
-- 1. Advisory lock on (doctor_id, slot_date)
-- 2. Unique constraint on (doctor_id, slot_date, token_number)
-- 3. Serializable transaction isolation

CREATE OR REPLACE FUNCTION reserve_checkout(...) RETURNS jsonb AS $$
DECLARE
    lock_result boolean;
BEGIN
    -- Acquire advisory lock
    lock_result := pg_try_advisory_xact_lock(hashtext($1.doctor_id || $1.slot_date));
    IF NOT lock_result THEN
        RAISE EXCEPTION 'Could not acquire booking lock';
    END IF;

    -- Check availability + insert atomically
    -- Unique constraint prevents duplicates
    INSERT INTO appointments (...) VALUES (...) 
    ON CONFLICT (doctor_id, slot_date, token_number) DO NOTHING
    RETURNING *;
END;
$$ LANGUAGE plpgsql;
```

### Optimistic Locking for Updates

```sql
-- Appointments use state machine transitions
-- transition_clinic_visit RPC validates expected state
CREATE OR REPLACE FUNCTION transition_clinic_visit(
    p_id UUID, p_expected appointment_state, p_next appointment_state, ...
) RETURNS appointments AS $$
BEGIN
    UPDATE appointments 
    SET state = p_next, updated_at = NOW(), ...
    WHERE id = p_id AND state = p_expected AND deleted_at IS NULL
    RETURNING *;
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'State transition failed: % -> %', p_expected, p_next;
    END IF;
END;
$$ LANGUAGE plpgsql;
```

### Rate Limiting (Token Bucket)

```sql
-- auth_attempts table with allow_auth_attempt RPC
-- Atomic increment with window expiry
INSERT INTO auth_attempts (bucket, attempts, expires_at)
VALUES ($1, 1, NOW() + INTERVAL '1 second' * $3)
ON CONFLICT (bucket) DO UPDATE SET
    attempts = CASE 
        WHEN auth_attempts.expires_at <= NOW() THEN 1 
        ELSE LEAST(auth_attempts.attempts + 1, $2 + 1)
    END,
    expires_at = CASE
        WHEN auth_attempts.expires_at <= NOW() THEN EXCLUDED.expires_at
        ELSE auth_attempts.expires_at
    END
RETURNING attempts;
```

---

## 6. Query Patterns & Indexes

### High-Frequency Queries

| Query | Index | Frequency |
|-------|-------|-----------|
| Doctor queue for today | `(doctor_id, slot_date, state)` | Very High |
| Patient appointment history | `(patient_id, slot_date DESC)` | High |
| Token-based operations | `(doctor_id, slot_date, token_number)` | High |
| Staff session validation | `(staff_id) WHERE expires_at > NOW()` | High |
| Audit log time-range | `(hospital_id, created_at DESC)` | Medium |
| Payment reconciliation | `(razorpay_order_id)` | Medium |

### Partial Index Strategy

```sql
-- All indexes include WHERE deleted_at IS NULL
-- Benefits:
-- 1. Smaller index size (excludes deleted rows)
-- 2. Faster writes (fewer index entries)
-- 3. Query planner prefers partial indexes

CREATE INDEX idx_appointments_queue 
    ON appointments (doctor_id, slot_date, state) 
    WHERE deleted_at IS NULL;
```

---

## 7. Transaction Boundaries

### RPC-Based Transactions

All multi-table operations wrapped in RPC functions:

```sql
-- registerHospital: hospital + staff_account in single transaction
CREATE OR REPLACE FUNCTION register_hospital(...) RETURNS record AS $$
BEGIN
    -- Implicit transaction
    INSERT INTO hospitals (...) VALUES (...);
    INSERT INTO staff_accounts (...) VALUES (...);
    RETURN ...;
EXCEPTION WHEN OTHERS THEN
    -- Automatic rollback
    RAISE;
END;
$$ LANGUAGE plpgsql;
```

### Application-Level Transactions

```typescript
// For operations not in RPCs
const client = createSupabaseAdminClient();
await client.rpc('begin_transaction'); // Custom RPC if needed
try {
    await client.from('table1').insert(...);
    await client.from('table2').insert(...);
    await client.rpc('commit_transaction');
} catch {
    await client.rpc('rollback_transaction');
    throw error;
}
```

---

## 8. Audit Trail Design

### Audit Log Structure

```sql
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID REFERENCES hospitals(id) ON DELETE SET NULL,
    user_id UUID,
    role TEXT NOT NULL,
    action TEXT NOT NULL,           -- 'CREATE', 'UPDATE', 'DELETE', 'STATE_TRANSITION'
    entity_type TEXT NOT NULL,      -- 'appointment', 'patient', 'staff_account', etc.
    entity_id UUID NOT NULL,
    old_state TEXT,                 -- JSON of old values
    new_state TEXT,                 -- JSON of new values
    metadata JSONB,                 -- Additional context
    ip_address INET,
    user_agent TEXT,
    request_id UUID,                -- Correlation ID
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### Audit Triggers

```sql
-- Automatic audit via trigger
CREATE OR REPLACE FUNCTION audit_trigger() RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO audit_logs (hospital_id, user_id, role, action, entity_type, entity_id, old_state, new_state, metadata)
    VALUES (
        COALESCE(NEW.hospital_id, OLD.hospital_id),
        current_user_subject_id(),
        current_user_role(),
        TG_OP,
        TG_TABLE_NAME,
        COALESCE(NEW.id, OLD.id),
        CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE NULL END,
        CASE WHEN TG_OP = 'INSERT' THEN to_jsonb(NEW) ELSE to_jsonb(NEW) END,
        jsonb_build_object('trigger', TG_OP)
    );
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Apply to clinical tables
CREATE TRIGGER audit_appointments AFTER INSERT OR UPDATE OR DELETE ON appointments
    FOR EACH ROW EXECUTE FUNCTION audit_trigger();
```

---

## 9. Backup & Recovery

### Backup Strategy

| Tier | Frequency | Retention | Method |
|------|-----------|-----------|--------|
| **Point-in-Time Recovery** | Continuous | 7 days | Supabase PITR (WAL archiving) |
| **Daily Snapshot** | Daily | 30 days | Supabase daily backup |
| **Weekly Full** | Weekly | 12 weeks | Supabase weekly backup |
| **Monthly Archive** | Monthly | 1 year | Manual export to cold storage |

### Recovery Procedures

| Scenario | RTO | RPO | Procedure |
|----------|-----|-----|-----------|
| Single table corruption | < 1 hour | < 5 min | Restore table from PITR |
| Database corruption | < 4 hours | < 5 min | Full PITR restore |
| Region failure | < 2 hours | < 1 min | Failover to read replica |
| Accidental delete (soft) | < 5 min | 0 | UPDATE ... SET deleted_at = NULL |

---

## 10. Data Retention Policy

| Data Category | Retention | Disposition |
|---------------|-----------|-------------|
| Clinical records (appointments, prescriptions) | 10 years | Archive to cold storage |
| Patient PII | 10 years post-last-visit | Anonymize |
| Audit logs | 7 years | Archive |
| Payment records | 7 years (tax) | Archive |
| Session tokens | 8 hours (auto-expiry) | Auto-delete |
| Auth attempts | 24 hours | Auto-delete |
| Realtime messages | Not persisted | N/A |

---

## 11. Migration Strategy

### Migration Files

```
supabase/migrations/
├── 001_enums_and_core_tables.sql
├── 002_rls_policies_core.sql
├── 003_staff_accounts_auth.sql
├── 004_appointments_clinical.sql
├── 005_prescriptions_payments.sql
├── 006_notifications_audit.sql
├── 007_rls_policies_extended.sql
├── 008_database_functions.sql
├── 009_triggers_indexes.sql
└── 010_seed_development.sql
```

### Migration Rules

1. **One logical change per migration**
2. **Up + Down (rollback) required**
3. **Test on staging before production**
4. **Zero-downtime: additive only in production**
5. **Backfill data in separate migration**

---

*Database design complete. Ready for implementation upon Phase 2 approval.*