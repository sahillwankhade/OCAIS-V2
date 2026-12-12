# V2 Scalability Plan

> Historical estimates, not measured capacity. [HOST-001](./HOST_001_ARCHITECTURE_AMENDMENT.md) supersedes the Vercel edge, cache and capacity assumptions. Use Phase 9B measurements and Phase 10A review to size the selected Hostinger infrastructure; the tables below are not commitments or an implementation checklist.

## Overview

Scalability design for OCAIS V2 to support growth from thousands to millions of users.

---

## 1. Architecture Scaling Limits

| Metric | Current (1K users) | 10K users | 100K users | 1M users | Notes |
|--------|------------------|-----------|-----------|----------|-------|
| Daily appointments | 500 | 5,000 | 50,000 | 500,000 | Via `reserve_checkout` RPC |
| Concurrent realtime | 50 | 500 | 5,000 | 50,000 | Supabase channels |
| API req/min | 100 | 1,000 | 10,000 | 100,000 | Vercel edge |
| DB connections | 20 | 50 | 100 | 200 | PgBouncer pool |
| Storage | 1 GB | 10 GB | 100 GB | 1 TB | PostgreSQL + Supabase |

---

## 2. Database Scaling

### 2.1 Connection Pooling

| Component | Current | 10K | 100K | 1M | Action |
|-----------|---------|-------|--------|-----|--------|
| PgBouncer | 100 conn pool | 200 pool | 500 pool | 1000 pool | Configure via `supabase db reset` |
| Max connections | 1000 | 200 | 500 | 1000 | Supabase setting |
| Read replicas | 0 | 1 | 2 | 3 | Streaming replicas |

### 2.2 Partitioning Strategies

| Table | Partition Key | Rationale |
|-------|--------------|-----------|
| `appointments` | `hospital_id, slot_date` | Hospital isolation, time-based pruning |
| `audit_logs` | `created_at` | Retention management, query performance |
| `appointments` | `hospital_id, deleted_at` | Soft-delete queries excluded |

### 2.3 Index Strategy for Scale

```sql
-- Partition appointments by hospital + date
CREATE TABLE appointments_partitioned PARTITION OF appointments
    FOR VALUES FROM (DEFAULT) -- Use partitioning function

-- GIN index for JSONB queries
CREATE INDEX idx_prescriptions_medications 
    ON prescriptions USING GIN (medications);

-- Full-text search on notes
CREATE INDEX idx_appointments_notes 
    ON appointments USING GIN (to_tsvector('english', notes));
```

---

## 3. API Scaling

### 3.1 Rate Limiting by Volume

| Endpoint | 1K users | 10K users | 100K users | Implementation |
|----------|----------|-----------|------------|----------------|
| `/api/patient/auth` (SEND_OTP) | 4/10min | 12/10min | 40/10min | per-phone, bucket per hash |
| `/api/hospital/auth` | 8/10min | 24/10min | 80/10min | per-staffId |
| `/api/appointments` (POST) | 10/min | 30/min | 100/min | per-patient token bucket |
| `/api/dashboard/doctor/queue-action` | 30/min | 60/min | 120/min | per-doctor advisory lock |

### 3.2 Caching Strategy

| Data | TTL | Strategy | Tools |
|--------|-----|----------|-------|
| Hospital list | 5 min | CDN edge | Vercel Edge Config |
| Doctor list per hospital | 2 min | Redis cache | Vercel KV |
| Queue estimates | 30s | In-memory + Realtime | Supabase + Redis |
| Appointment details | 1 min | React Query cache | SWR |
| User session | 8h | HttpOnly cookie | N/A |

---

## 4. Realtime Scaling

### 3.1 Channel Limits per Supabase Plan

| Plan | Max channels | Max connections | Notes |
|------|-------------|----------------|-------|
| **Free** | 10 | 100 | Development only |
| **Pro** | 100 | 1000 | Small projects |
| **Scale** | 1000 | 5000 | Production growth |
| **Enterprise** | 10000 | 10000+ | Large deployments |

### 3.2 Channel Design for Scale

```typescript
// Subscribe only to relevant doctor
supabase.channel(`clinic_queue:doctor_id=${doctorId}`)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments', filter: `doctor_id=eq.${doctorId}` })
  .subscribe()

// Avoid broadcasting to all patients
// Only publish changes, not state reads
```

### 3.2 Realtime Scaling Limits

| Users | Connections | Channels per user | Action |
|-------|-------------|-----------------|--------|
| 1K | 100 | 5 | Supabase Free |
| 10K | 500 | 20 | Supabase Pro |
| 100K | 1000 | 50 | Supabase Scale |
| 1M | 5000 | 100+ | Supabase Enterprise + self-hosted Postgres |

---

## 5. Frontend Scaling

### 5.1 Bundle Optimization

| Technique | Impact | Current | Target |
|-----------|--------|---------|--------|
| Code splitting | Reduces initial load | Already used | Maintain |
| Tree-shaking | Removes unused code | Enabled | Maintain |
| Image optimization | Reduces bandwidth | Next/Image | Enhanced |
| Bundle size target | < 200KB gzipped | ~150KB | Maintain |
| Font loading | Prevents FOIT/FOUT | `font-display: swap` | Maintain |

### 5.2 State Management

| State | Storage | TTL | Sync |
|-------|---------|-----|------|
| Session | HttpOnly cookie | 8h | N/A |
| Queue estimate | Redis + Realtime | 30s | Realtime + polling |
| Form data | IndexedDB (offline) | Session end | Auto-sync |
| User preferences | Vercel KV | 365 days | Persistent |

### 5.3 Image Optimization

| Asset | Format | Size | CDN |
|-------|--------|------|-----|
| Icons (SVG) | SVG | < 10KB | Vercel Edge |
| Illustrations (WebP) | WebP | 50-100KB | Vercel Edge |
| Hero images | WebP/AVIF | 200-500KB | Vercel Edge |
| Prescription scans | PDF/PNG | 1-5MB | Compressed on upload |

---

## 6. Load Testing

### 6.1 Test Scenarios

| Scenario | Tool | Target | Success Criteria |
|----------|--------|--------|------------------|
| Concurrent booking | k6 | 100 users | 95% success, < 2s response |
| Queue poll flood | k6 | 200 users | < 5% errors, < 500ms |
| Realtime spike | k6 + Supabase | 500 connections | < 1% disconnects |
| SMS flood | k6 | 50 OTP/min | Rate limit holds |
| Webhook flood | k6 | 100 webhooks/min | Idempotent, no duplicates |

### 6.2 k6 Test Script (Example)

```javascript
import k6 from 'k6';
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  stages: [
    { duration: '2m', target: 100 }, // ramp up
    { duration: '5m', target: 100 }, // stay
    { duration: '2m', target: 0 },   // ramp down
  ],
  thresholds: {
    http_req_failed: ['rate<1%'], // 99% success
    http_req_duration: ['p(95)<1000'], // 95th < 1s
  },
};

export default function () {
  const res = http.get('https://patient.ocais.in/api/appointments?patientId=uuid');
  check(res, { status: 200 });
}
```

---

## 7. Migration Path

| Phase | Users | DB Changes | API Changes | Infrastructure |
|-------|-------|------------|-------------|----------------|
| **Phase 1** | 0 (dev) | Schema v1 | API v1 | Local |
| **Phase 2** | 0 (beta) | Schema v2 | API v2 | Local/Preview |
| **Phase 3** | 1K | Schema v2 + indexes | API v2 + rate limits | Local + Preview |
| **Phase 4** | 10K | Partitioning + read replica | API v2 + caching | Staging + Vercel |
| **Phase 5** | 100K | Read replicas + sharding | API v2 + rate limits + queue | Production |
| **Phase 6** | 1M+ | Multi-region + multi-master | API v2 + all optimizations | Multi-region |

---

## 7. Scaling Checklist

- [ ] PgBouncer configured for connection pooling
- [ ] Read replica configured for reporting
- [ ] Rate limits calibrated for target user count
- [ ] Realtime channels optimized per doctor/hospital
- [ ] CDN caching for static assets
- [ ] Vercel edge config for API rate limiting
- [ ] Monitoring alerts for scaling thresholds
- [ ] Disaster recovery tested
- [ ] Cost per user calculated

---

*Scalability plan complete. Ready for Phase 3 upon approval.*