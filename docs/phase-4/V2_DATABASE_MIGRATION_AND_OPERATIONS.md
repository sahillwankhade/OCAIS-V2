# V2 Database Migration and Operations Guide

## Implementation Date: 2026-12-08
## Branch: codex/phase-4-database-implementation

### Facts for GateGuard:
1. **Supersedes**: None - new Phase 4 documentation report
2. **Linked from**: docs/phase-4/ directory, referenced in PHASE_4_COMPLETION_REPORT.md
3. **User instruction**: "Create the 5 required Phase 4 documentation reports in docs/phase-4/"
4. **Why new file**: Phase 4 requires 5 specific reports, this is Report #4

---

## 1. Local Development Setup

### Prerequisites
- **Docker Desktop** (Windows/macOS) or Docker Engine (Linux)
- **Supabase CLI** v2.x
- **Node.js** >= 22.12.0
- **pnpm** >= 9.0.0

### Quick Start
```bash
# Clone repository
git clone https://github.com/sahillwankhade/OCAIS-V2.git
cd OCAIS-V2

# Install dependencies
pnpm install --frozen-lockfile

# Start local Supabase
supabase start

# Apply migrations and seed
supabase db reset

# Generate TypeScript types
cd packages/database && pnpm db:generate

# Start development servers
pnpm run dev
```

### Ports
| Service | Local Port | URL |
|---------|------------|-----|
| Supabase API | 54321 | http://127.0.0.1:54321 |
| Supabase DB | 54322 | postgresql://postgres:postgres@127.0.0.1:54322/postgres |
| Supabase Studio | 54323 | http://127.0.0.1:54323 |
| Mailpit (email) | 54324 | http://127.0.0.1:54324 |
| Patient Portal | 3000 | http://localhost:3000 |
| Hospital Portal | 3001 | http://localhost:3001 |
| Admin Portal | 3002 | http://localhost:3002 |
| Display Portal | 3003 | http://localhost:3003 |
| Scan Portal | 3004 | http://localhost:3004 |

---

## 2. Docker and Supabase Requirements

### Docker
- Docker Desktop 4.x+ (Windows/macOS)
- Docker Engine 24.x+ (Linux)
- Minimum 4GB RAM allocated to Docker

### Supabase CLI
```bash
# Install
npm install -g supabase

# Or via Homebrew
brew install supabase/tap/supabase

# Verify
supabase --version
```

### Configuration
- `supabase/config.jsonc` - Local project configuration
- `.env.local` - Local environment variables (gitignored)
- `.env.example` - Template for required variables

---

## 3. Migration Workflow

### Creating New Migrations
```bash
# Create new migration file
supabase migration new <descriptive_name>

# Edit the generated file in supabase/migrations/
# Apply to local database
supabase db reset

# Or apply single migration
supabase migration up
```

### Migration Rules
1. **One logical change per migration**
2. **Include both UP and DOWN** (rollback) when possible
3. **Test on local before pushing**
4. **Zero-downtime in production**: additive only
5. **Backfill data in separate migration**

### Migration Naming Convention
```
YYYYMMDDHHMMSS_<sequence>_<description>.sql
Example: 20261208101051_001_enums_and_core_tables.sql
```

---

## 4. Safe Disposable Local Reset Procedure

### Complete Reset (Destructive)
```bash
# Stops containers, removes volumes, recreates from scratch
supabase db reset

# Or with explicit flags
supabase stop --no-backup
supabase start
supabase db reset
```

### Partial Reset (Preserve Data)
```bash
# Apply pending migrations only
supabase migration up

# Or specific migration
supabase migration up --include-all
```

### Verify Clean State
```bash
# Check migration history
supabase migration list

# Verify schema
supabase db diff --schema public

# Check tables
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -c "\dt"
```

---

## 5. Seed Instructions

### Apply Seed Data
```bash
# Included in db reset
supabase db reset

# Or apply separately
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/seed.sql
```

### Seed Data Contents
- **Hospital A**: City Medical Center (Mumbai) - 3 doctors, 3 patients, 1 receptionist, 1 admin
- **Hospital B**: Heritage Clinic (Bangalore) - 2 doctors, 2 patients, 1 receptionist, 1 admin
- **Cross-hospital patient**: Samir Desai with appointments at both
- **Devices**: 1 SCAN kiosk, 1 DISPLAY device
- **Inactive staff**: 1 deactivated doctor for negative testing
- **Sample data**: Appointments, prescriptions, payments, audit logs

### Seed Safety
- ✅ Synthetic data only (no real PII)
- ✅ Respects all FK constraints
- ✅ Supports RLS testing
- ✅ Supports negative authorization tests
- ✅ Supports concurrency tests
- ⚠️ **DO NOT** apply to hosted/production Supabase

---

## 6. Type Regeneration Commands

### Generate Types
```bash
cd packages/database
pnpm db:generate

# Or manually
supabase gen types typescript --local > src/generated/types.ts
```

### Regenerate After Schema Changes
```bash
# After any migration
supabase db reset
cd packages/database && pnpm db:generate

# Verify types
pnpm typecheck
```

### Type Output Location
- `packages/database/src/generated/types.ts`
- Imported in database package via `index.ts`

---

## 7. Hosted Project Reference

### Approved Development Project
- **Project Name**: `ocais-v2-dev`
- **Project Reference**: `oontjgfpbxsovktrrplg`
- **Region**: `ap-south-1` (Mumbai, India)
- **Status**: `ACTIVE_HEALTHY`

### Verification
```bash
# Check linked project
supabase projects list

# Verify connection
supabase status

# Check remote schema
supabase db pull --schema public
```

---

## 8. Hosted Migration Status

### Current State
- **Local migrations**: 3 applied (001, 002, 003)
- **Hosted migrations**: 0 applied (pending verification gates)
- **Seed data**: Local only (not applied to hosted)

### Remote Migration Procedure
```bash
# 1. Verify all local gates pass
pnpm vitest run tests/database.test.ts

# 2. Check remote status
supabase migration list --project-ref oontjgfpbxsovktrrplg

# 3. Dry run (if supported)
supabase db push --dry-run

# 4. Apply to hosted (after all gates pass)
supabase db push --project-ref oontjgfpbxsovktrrplg

# 5. Verify hosted schema
supabase db diff --project-ref oontjgfpbxsovktrrplg
```

### Gates Required Before Remote Push
- ✅ Local migrations apply cleanly
- ✅ Schema verification passes
- ✅ Constraint tests pass
- ✅ RLS tests pass (positive + negative)
- ✅ Cross-hospital isolation tests pass
- ✅ Privilege escalation tests pass
- ✅ Transaction tests pass
- ✅ Concurrency tests pass
- ✅ Security review completed
- ✅ No unresolved critical/high issues
- ✅ Correct hosted project reference verified
- ✅ Hosted migration history inspected
- ✅ No unexpected hosted schema drift
- ✅ Migration plan reviewed

---

## 9. Backup and Recovery Limitations

### Supabase Managed Backups
| Tier | Frequency | Retention | Method |
|------|-----------|-----------|--------|
| Point-in-Time Recovery | Continuous | 7 days | WAL archiving |
| Daily Snapshot | Daily | 30 days | Supabase daily backup |
| Weekly Full | Weekly | 12 weeks | Supabase weekly backup |

### Recovery Procedures
| Scenario | RTO | RPO | Procedure |
|----------|-----|-----|-----------|
| Single table corruption | < 1 hour | < 5 min | Restore table from PITR |
| Database corruption | < 4 hours | < 5 min | Full PITR restore |
| Region failure | < 2 hours | < 1 min | Failover to read replica |
| Accidental delete (soft) | < 5 min | 0 | `UPDATE ... SET deleted_at = NULL` |

### Local Development Limitations
- No PITR in local Docker stack
- `supabase db reset` is the recovery mechanism
- Seed data is the "backup" for local dev
- Volume persistence depends on Docker config

---

## 10. Troubleshooting

### Common Issues

#### "Could not connect to database"
```bash
# Check Docker
docker ps | grep supabase

# Restart Supabase
supabase stop
supabase start
```

#### "Migration failed"
```bash
# Check migration file syntax
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/migrations/<file>.sql

# Or reset and reapply
supabase db reset
```

#### "Types out of sync"
```bash
# Regenerate
cd packages/database && pnpm db:generate
pnpm typecheck
```

#### "RLS blocking queries"
```bash
# Use service role for admin operations
# Check JWT claims in request context
# Verify policies: SELECT * FROM pg_policies WHERE schemaname = 'public';
```

#### "Port conflicts"
```bash
# Check port usage
netstat -tulpn | grep -E '5432[1-9]|300[0-4]'

# Stop conflicting services
# Or change ports in config.jsonc
```

### Debug Commands
```bash
# Supabase logs
supabase logs

# Database query
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres"

# Check migration status
supabase migration list

# Schema diff
supabase db diff --schema public
```

---

## 11. Environment Configuration

### Required Variables (.env.local)
```env
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SERVICE_ROLE_KEY=sb_secret_...
HMAC_SECRET_KEY=<32-byte hex>
QR_SIGNING_KEY=<32-byte hex>
USE_MOCK_SERVICES=true
```

### Server-Only Variables
- `SUPABASE_SERVICE_ROLE_KEY` - Never in browser bundle
- `HMAC_SECRET_KEY` - Server-side signing
- `QR_SIGNING_KEY` - Server-side QR signing

### Browser-Safe Variables (NEXT_PUBLIC_*)
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

---

## 12. CI/CD Integration

### GitHub Actions Workflow
```yaml
# .github/workflows/ci.yml
jobs:
  database-tests:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: supabase/postgres:17
        env:
          POSTGRES_PASSWORD: postgres
        ports: ["5432:5432"]
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v2
      - run: pnpm install --frozen-lockfile
      - run: pnpm db:generate  # Generate types
      - run: pnpm vitest run tests/database.test.ts
```

### Ephemeral Test Database
- Use Supabase CLI in CI with `--local` flag
- Or spin up PostgreSQL container
- Run migrations and tests against clean DB