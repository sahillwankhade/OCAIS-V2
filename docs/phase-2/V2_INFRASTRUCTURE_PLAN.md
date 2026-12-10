# V2 Infrastructure Plan

## Current hosting direction (HOST-001)

Hostinger is selected for application hosting. [HOST-001](./HOST_001_ARCHITECTURE_AMENDMENT.md) is the current topology, operating model and budget baseline. The candidate is an India KVM 4 VPS with Ubuntu 24.04 LTS, Docker Compose, Nginx and Let's Encrypt. Exact sizing, region, OS and deployment tooling are not approved. [HOST-002](../phase-3/HOST_002_INFRASTRUCTURE_COMPATIBILITY_AUDIT.md) classifies current runtime fit and gaps; neither report represents a deployment.

| Environment | Application runtime | Data and credentials | Release boundary |
| --- | --- | --- | --- |
| Local development | Five separate pnpm development processes | Docker-backed local Supabase or separately authorized development target; synthetic fixtures and local server secrets | No live integration by default |
| PR validation | Current GitHub Actions jobs; no preview deployment | Isolated synthetic Auth/database and no production credentials | Validate code, migrations, types and builds only |
| Staging | Future isolated VPS/ingress with five staging HTTPS origins | Separate managed Supabase project and provider sandbox credentials; no production patient data | Exercise image, proxy, login, streaming, restore and rollback gates |
| Production | Future separately authorized Hostinger target, five exact public origins, private portal listeners and a future worker with no ingress | Separate managed Supabase PostgreSQL/Auth/Storage and restricted server secrets | Digests, environment approval, deployment lock and separately controlled migrations |

Use one non-public process/container per portal and exact host-based Nginx routing. Verify DNS control and certificate renewal. Only Nginx publishes application ingress. Use the [environment configuration](../phase-3/V2_ENVIRONMENT_CONFIGURATION.md) for current build and runtime boundaries. Supabase remains the sole human token issuer; [5D.4V messaging decisions](../phase-5/V2_MSG91_CONFIGURATION_AND_LIVE_VALIDATION_CHECKLIST.md) remain in force. Plan a durable notification worker on the existing roadmap; do not treat it as running. Keep Razorpay, MSG91 and Web Push behind reviewed integration boundaries.

Assign owners for patching, firewall/SSH, TLS, secret custody, monitoring and incidents. Price staging, domain, managed services, operator time, monitoring and encrypted off-site backup along with VPS renewal, not a promotion alone. A shared host and ingress are single failure domains. Measure mixed portal/stream/worker load before choosing capacity; prove independent database and Storage recovery before production approval. Map work to 5E, 9B/9D/9E and 10A/10D/10E in the [roadmap](./V2_IMPLEMENTATION_ROADMAP.md).

## Archived Phase 2 infrastructure examples — not operating instructions

The original Phase 2 examples below are retained for traceability only. This includes the earlier Vercel/preview design, deployment and CI YAML, Supabase versions and quotas, custom JWT or bootstrap secret instructions, key rotation schedules, monitoring, backup/restore estimates and prices. They are not current configuration, verified controls or release authority. Use the plan above and accepted Phase 5 contracts instead.

---

## 1. Environment Strategy

### 1.1 Environment Matrix

| Environment | Purpose | Database | Deployment | Access |
|-------------|---------|----------|------------|--------|
| **Local** | Developer workstation | Supabase Local (Docker) | `pnpm dev` | Developer |
| **Preview** | PR validation | Supabase Preview Branch | Vercel Preview | Team |
| **Staging** | Integration testing | Supabase Staging Project | Vercel Staging | QA, PM |
| **Production** | Live service | Supabase Production Project | Vercel Production | Users |

### 1.2 Environment Isolation

| Resource | Local | Preview | Staging | Production |
|----------|-------|---------|---------|------------|
| Supabase Project | Local Docker | Branch-linked | Separate project | Separate project |
| Vercel Project | N/A | Auto-created | Separate project | Separate project |
| Domain | localhost | `pr-XXX.ocais.dev` | `staging.ocais.in` | `ocais.in` |
| Secrets | `.env.local` | Vercel Preview Env | Vercel Staging Env | Vercel Prod Env |
| External APIs | Mock/Dev keys | Mock/Dev keys | Staging keys | Production keys |

---

## 2. Supabase Infrastructure

### 2.1 Project Structure

```
Supabase Organization: ocaise
├── ocaise-local (Docker)
├── ocaise-preview (auto-created per PR)
├── ocaise-staging (dedicated project)
└── ocaise-production (dedicated project)
```

### 2.2 Database Configuration

| Setting | Value |
|---------|-------|
| Region | Mumbai (ap-south-1) |
| PostgreSQL Version | 16 |
| Extensions | pgcrypto, uuid-ossp, pg_trgm, btree_gin |
| Connection Pooler | PgBouncer (transaction mode) |
| Max Connections | 100 (pooled) |
| Backup | Daily + PITR (7 days) |
| Read Replicas | 1 (staging), 2 (production) |

### 2.3 Supabase Services Used

| Service | Purpose | Config |
|---------|---------|--------|
| Database | Primary storage | RLS enabled |
| Auth | Optional (patient auth) | Email + phone |
| Realtime | Live queue updates | 5-min JWT tokens |
| Storage | File uploads (future) | Private buckets |
| Edge Functions | Webhook handlers | Razorpay, Meta |

---

## 3. Vercel Deployment

### 3.1 Project Configuration

| Portal | Vercel Project | Build Command | Output |
|--------|----------------|---------------|--------|
| Patient | `ocaise-patient` | `pnpm run build:patient` | `.next` |
| Hospital | `ocaise-hospital` | `pnpm run build:hospital` | `.next` |
| Admin | `ocaise-admin` | `pnpm run build:admin` | `.next` |

### 3.2 Build Configuration

```json
// next.config.ts per portal
{
  "env": {
    "NEXT_PUBLIC_USE_MOCK_SERVICES": "false",
    "NEXT_PUBLIC_APP_PORTAL": "patient|hospital|admin"
  },
  "headers": "securityHeaders()",
  "images": {
    "domains": ["*.supabase.co", "lh3.googleusercontent.com"]
  }
}
```

### 3.3 Domain Configuration

| Portal | Production Domain | Preview Domain |
|--------|-------------------|----------------|
| Patient | `https://patient.ocais.in` | `https://pr-XXX-patient.ocais.dev` |
| Hospital | `https://hospital.ocais.in` | `https://pr-XXX-hospital.ocais.dev` |
| Admin | `https://admin.ocais.in` | `https://pr-XXX-admin.ocais.dev` |

### 3.4 Edge Middleware

- Runs on Vercel Edge Network
- Validates session cookie
- Attaches JWT claims to request headers
- Redirects unauthenticated users to login

---

## 4. CI/CD Pipeline

### 4.1 GitHub Actions Workflows

```yaml
# .github/workflows/ci.yml
name: CI
on: [push, pull_request]
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v2
      - run: pnpm install --frozen-lockfile
      - run: pnpm run lint
      - run: pnpm run typecheck

  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: supabase/postgres:16
        env:
          POSTGRES_PASSWORD: postgres
        ports: [5432:5432]
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v2
      - run: pnpm install --frozen-lockfile
      - run: pnpm run test
      - run: pnpm run test:e2e

  build:
    needs: [lint, test]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v2
      - run: pnpm install --frozen-lockfile
      - run: pnpm run build:all
      - uses: actions/upload-artifact@v4
        with:
          name: build-artifacts
          path: apps/**/.next

  security:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: github/codeql-action/init@v2
      - uses: github/codeql-action/analyze@v2
      - run: npm audit --audit-level=high
      - uses: trufflesecurity/trufflehog@v3
```

### 4.2 Deployment Workflow

```yaml
# .github/workflows/deploy.yml
name: Deploy
on:
  push:
    branches: [main]
  workflow_dispatch:
    inputs:
      environment:
        type: choice
        options: [staging, production]
jobs:
  deploy-staging:
    if: github.event.inputs.environment == 'staging' || github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment: staging
    steps:
      - uses: actions/checkout@v4
      - uses: amondnet/vercel-action@v2
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_PROJECT_ID_STAGING }}
          working-directory: ./apps/patient
      - uses: amondnet/vercel-action@v2
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_HOSPITAL_PROJECT_ID_STAGING }}
          working-directory: ./apps/hospital
      - uses: amondnet/vercel-action@v2
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_ADMIN_PROJECT_ID_STAGING }}
          working-directory: ./apps/admin

  deploy-production:
    if: github.event.inputs.environment == 'production'
    runs-on: ubuntu-latest
    environment: production
    steps:
      - uses: actions/checkout@v4
      - uses: amondnet/vercel-action@v2
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_PROJECT_ID_PROD }}
          vercel-args: '--prod'
          working-directory: ./apps/patient
      # Repeat for hospital and admin
```

---

## 5. Secrets Management

### 5.1 Secret Categories

| Category | Examples | Storage | Rotation |
|----------|----------|---------|----------|
| **Database** | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET` | Vercel Env | 90 days |
| **Auth** | `HMAC_SECRET_KEY`, `QR_SIGNING_KEY` | Vercel Env | 90 days |
| **External APIs** | Restricted MSG91 server credentials for approved WhatsApp/SMS/Widget uses; `RAZORPAY_KEY_SECRET` | Vercel Env | Per provider |
| **Supabase** | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel Env | 90 days |
| **Monitoring** | `SENTRY_DSN`, `DATADOG_API_KEY` | Vercel Env | 90 days |

### 5.2 Secret Management Rules

1. **Never** commit secrets to git
2. **Never** log secrets in CI/CD logs
3. **Always** use Vercel Environment Variables
4. **Rotate** every 90 days or on compromise
4. **Use** different values per environment
5. **Audit** access quarterly

### 5.3 Local Development

```bash
# .env.local (gitignored)
cp .env.example .env.local
# Fill in local values
# Supabase local: supabase start
# Uses local keys from supabase/status
```

---

## 6. Monitoring & Observability

### 6.1 Metrics Collection

| Tool | Metrics | Retention |
|------|---------|-----------|
| **Vercel Analytics** | Page views, Core Web Vitals | 90 days |
| **Supabase Dashboard** | DB CPU, connections, queries | 30 days |
| **Custom Metrics** | Business KPIs (bookings, queue times) | 1 year |
| **Sentry** | Errors, performance | 90 days |

### 6.2 Alerting Rules

| Alert | Condition | Severity | Channel |
|-------|-----------|----------|---------|
| High error rate | > 1% 5xx in 5 min | Critical | PagerDuty + Slack |
| Database CPU | > 80% for 10 min | High | Slack |
| Connection pool | > 90% utilized | High | Slack |
| Realtime connections | > 80% limit | Medium | Slack |
| Payment webhook failures | > 5 in 5 min | Critical | PagerDuty + Slack |
| SMS delivery failures | > 10% in 10 min | High | Slack |
| SSL cert expiry | < 30 days | Medium | Email |

### 6.3 Logging

```typescript
// Structured logging with Pino
const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.cookies.ocais_session',
      '*.password',
      '*.pin',
      '*.token',
      '*.secret',
      '*.key'
    ],
    censor: '[REDACTED]'
  }
});

// Log format: JSON with request_id for correlation
logger.info({ request_id, user_id, action: 'appointment_booked' }, 'Appointment created');
```

---

## 7. Backup & Disaster Recovery

### 7.1 Backup Strategy

| Tier | Frequency | Retention | RPO | RTO |
|------|-----------|-----------|-----|-----|
| **PITR** | Continuous (WAL) | 7 days | < 5 min | < 1 hour |
| **Daily Snapshot** | Daily 02:00 UTC | 30 days | 24 hours | < 4 hours |
| **Weekly Full** | Weekly Sunday | 12 weeks | 1 week | < 8 hours |
| **Monthly Archive** | Monthly 1st | 1 year | 1 month | < 24 hours |

### 7.2 Recovery Procedures

| Scenario | Procedure | Validation |
|----------|-----------|------------|
| **Table corruption** | `supabase db restore --pitr <timestamp>` | Row count, checksum |
| **Database loss** | Full PITR restore to new project | App health checks |
| **Region failure** | Promote read replica | DNS failover test |
| **Accidental delete** | `UPDATE ... SET deleted_at = NULL` | Row count, audit log |
| **Ransomware** | Isolate, restore from clean PITR | Integrity scan |

### 7.3 Backup Validation

```bash
# Monthly restore test (automated)
# 1. Create test project from latest backup
# 2. Run integrity checks
# 3. Verify critical queries
# 4. Document results
```

---

## 8. Security Operations

### 8.1 Incident Response

| Phase | Action | Owner | Timeline |
|-------|--------|-------|----------|
| **Detect** | Alert triggers | Monitoring | Immediate |
| **Triage** | Assess severity | On-call engineer | < 15 min |
| **Contain** | Isolate, revoke keys | On-call + Security | < 1 hour |
| **Eradicate** | Root cause fix | Engineering | < 4 hours |
| **Recover** | Restore, validate | Engineering | < 8 hours |
| **Lessons** | Postmortem, docs | Team | < 1 week |

### 8.2 Key Rotation Schedule

| Key | Frequency | Process |
|-----|-----------|---------|
| `SUPABASE_SERVICE_ROLE_KEY` | 90 days | Supabase dashboard → Regenerate → Update Vercel |
| `HMAC_SECRET_KEY` | 90 days | Generate new → Update Vercel → Deploy |
| `QR_SIGNING_KEY` | 90 days | Generate new → Update Vercel → Deploy |
| `SUPABASE_JWT_SECRET` | 90 days | Supabase dashboard → Regenerate → Update Vercel |
| External API keys | Per provider | Provider dashboard → Update Vercel |

---

## 9. Capacity Planning

### 9.1 Current Estimates

| Metric | Current | 1K Users | 10K Users | 100K Users |
|--------|---------|----------|-----------|------------|
| Daily appointments | 500 | 5,000 | 50,000 | 500,000 |
| Concurrent realtime | 50 | 500 | 5,000 | 50,000 |
| API req/min | 100 | 1,000 | 10,000 | 100,000 |
| DB connections | 20 | 50 | 100 | 200 |
| Storage | 1 GB | 10 GB | 100 GB | 1 TB |

### 9.2 Scaling Triggers

| Resource | Threshold | Action |
|----------|-----------|--------|
| DB CPU | > 70% | Upgrade compute |
| Connections | > 80% pooled | Increase pool size |
| Realtime | > 70% limit | Add replica |
| Vercel functions | > 80% duration | Optimize/upgrade |
| Storage | > 70% | Enable archiving |

---

## 10. Cost Estimation (Monthly)

| Component | Staging | Production (10K users) |
|-----------|---------|------------------------|
| Supabase | $25 | $200-500 |
| Vercel | $20 | $150-300 |
| External APIs | $10 | $500-1,000 |
| Monitoring | $15 | $100 |
| **Total** | **~$70** | **~$950-1,900** |

---

*Infrastructure plan complete. Ready for implementation upon Phase 2 approval.*