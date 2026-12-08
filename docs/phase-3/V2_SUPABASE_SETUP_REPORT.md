# V2 Supabase Setup Report

## Overview
This report documents the Supabase project setup for OCAIS V2.

**Date:** 2026-12-08
**Project:** OCAIS V2
**Proposed Project Name:** `ocais-v2-dev`
**Region:** India (Mumbai) - if available

---

## 1. Supabase Project Creation

### Prerequisites
- [ ] Supabase account created
- [ ] Supabase CLI authenticated (`supabase login`)
- [ ] Docker Desktop installed (for local development)
- [ ] Available project quota

### Project Creation Options

#### Option A: Supabase Dashboard (Recommended)
1. Go to https://supabase.com/dashboard
2. Click "New Project"
3. Select organization: `zfclcwzlttpbobdtnntk` (or appropriate org)
4. **Project Name:** `ocais-v2-dev`
5. **Database Password:** Generate strong password (store securely)
6. **Region:** India (Mumbai) - `ap-south-1` (if available)
7. **Pricing Plan:** Free tier (development)
8. Click "Create Project"

#### Option B: Supabase CLI
```bash
supabase projects create ocais-v2-dev --org-id <org-id> --region ap-south-1
```

### Post-Creation Steps
1. **Record Project Reference:** `xxxxxxxxxxxxxxxxxxxx` (from dashboard URL)
2. **Record API Keys:**
   - `NEXT_PUBLIC_SUPABASE_URL` (Project URL)
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (anon key)
   - `SUPABASE_SERVICE_ROLE_KEY` (service role key)
   - `SUPABASE_JWT_SECRET` (for Realtime tokens)
3. **Store Securely:** Password manager or approved secret storage
4. **Do Not Commit:** Keys must never be committed to Git

---

## 2. Supabase CLI Configuration

### Link CLI to Project
```bash
cd C:\Users\Sahil\OCAIS-V2
supabase link --project-ref <project-ref>
```

### Verify Link
```bash
supabase status
```

Expected output:
```
API URL: https://<project-ref>.supabase.co
GraphQL URL: https://<project-ref>.supabase.co/graphql/v1
DB URL: postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres
Studio URL: https://supabase.com/dashboard/project/<project-ref>
```

---

## 3. Database Schema (Phase 4 - Not Yet Executed)

### Migration Plan
The Phase 2 schema proposal (`docs/phase-2/V2_DATABASE_SCHEMA_PROPOSAL.sql`) contains:
- **27 Tables** with UUID v7 primary keys
- **11 Tables** with soft delete (`deleted_at`)
- **All 27 Tables** with RLS enabled
- **11 ADR-Documented** database decisions
- **11 RPC Functions** for critical operations
- **Partial Indexes** for soft delete optimization

### Migration Order (Planned)
1. `001_enums_and_core_tables.sql` - Enums, core tables
2. `002_rls_policies_core.sql` - RLS on core tables
3. `003_staff_accounts_auth.sql` - Staff accounts, auth
4. `004_appointments_clinical.sql` - Appointments, clinical
5. `005_prescriptions_payments.sql` - Prescriptions, payments
5. `006_notifications_audit.sql` - Notifications, audit
6. `007_rls_policies_extended.sql` - RLS extended
7. `008_database_functions.sql` - RPC functions
8. `009_triggers_indexes.sql` - Triggers, indexes
9. `010_seed_development.sql` - Development seed data

---

## 4. Environment Configuration

### Required Environment Variables
```bash
# .env.local (development)
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
SUPABASE_JWT_SECRET=<jwt-secret>
```

### Key Rotation
- **Service Role Key:** Rotate every 90 days
- **JWT Secret:** Rotate every 90 days
- **HMAC Secret:** Rotate every 90 days
- **QR Signing Key:** Rotate every 90 days

---

## 5. Supabase Services Configuration

### Database
- **PostgreSQL Version:** 16
- **Extensions:** `pgcrypto`, `uuid-ossp`, `pg_trgm`, `btree_gin`
- **Connection Pooler:** PgBouncer (transaction mode)
- **Max Connections:** 100 (pooled)
- **Read Replicas:** 0 (dev), 1 (staging), 2 (prod)

### Auth (Optional - Custom Sessions Used)
- Email/Password: Disabled (custom auth)
- Phone OTP: Disabled (custom SMS)
- MFA: Disabled (custom TOTP)
- **Note:** Custom auth in `@ocaise/auth` package

### Realtime
- **Enabled:** Yes
- **Publications:** `appointments`, `doctors`, `queue_positions`
- **JWT Expiry:** 5 minutes
- **Claims:** `hospital_id`, `role`, `subject_id`, `staff_id`, `doctor_id`

### Storage (Future)
- **Buckets:** `documents`, `avatars`, `prescriptions`
- **Policies:** RLS on bucket objects
- **CDN:** Enabled

---

## 6. Local Development (Requires Docker)

### Docker Desktop
- **Required:** Yes (for `supabase start`)
- **Install:** https://www.docker.com/products/docker-desktop/
- **Resources:** 4GB RAM, 2 CPUs minimum

### Local Development Commands
```bash
# Start local Supabase
supabase start

# Stop local Supabase
supabase stop

# Reset database
supabase db reset

# Generate types
supabase gen types typescript --local > packages/shared/src/types/database.ts
```

### Local vs Remote
| Environment | Database | Use Case |
|-------------|----------|----------|
| Local | Docker (supabase start) | Development, testing |
| Remote | Supabase Cloud | CI/CD, staging, production |

---

## 6. Project Verification

### Verification Checklist
| Check | Status |
|-------|--------|
| Project created | ⏳ Pending |
| CLI linked | ⏳ Pending |
| Project ref recorded | ⏳ Pending |
| API keys recorded | ⏳ Pending |
| Service role key stored securely | ⏳ Pending |
| JWT secret generated | ⏳ Pending |
| Region confirmed (India) | ⏳ Pending |
| Billing verified (free tier) | ⏳ Pending |
| No V1 credentials reused | ✅ Verified |

---

## 7. Supabase Dashboard Configuration

### Post-Creation Checklist
- [ ] Project name: `ocais-v2-dev`
- [ ] Region: `ap-south-1` (Mumbai)
- [ ] Pricing: Free tier
- [ ] Database password: Set & stored
- [ ] RLS enabled: Will be via migrations
- [ ] Realtime: Enabled
- [ ] Auth providers: None (custom auth)
- [ ] SMTP: Configure for production
- [ ] Webhooks: Configure for production

---

## 7. Next Steps

### Immediate (Blockers)
1. [ ] Install Docker Desktop
2. [ ] Create Supabase project `ocais-v2-dev`
3. [ ] Link Supabase CLI
4. [ ] Record credentials securely

### After Project Creation
1. [ ] Run `supabase link --project-ref <ref>`
2. [ ] Verify `supabase status`
2. [ ] Generate initial types: `pnpm run db:generate`
3. [ ] Apply Phase 4 migrations (separate phase)
4. [ ] Seed development data

---

## 8. Cost Estimation

### Free Tier Limits
| Resource | Limit |
|----------|-------|
| Database Size | 500 MB |
| Bandwidth | 5 GB/month |
| Realtime | 200 concurrent |
| Auth Users | 50,000 MAU |
| Storage | 1 GB |
| Edge Functions | 2M invocations/month |

### Projected Costs (Production)
| Tier | Monthly Cost |
|------|-------------|
| Free | $0 |
| Pro | $25/month |
| Team | $599/month |
| Enterprise | Custom |

---

**Report Generated:** 2026-12-08
**Status:** ⏳ Awaiting Supabase Project Creation
**Next Action:** Install Docker Desktop, create Supabase project