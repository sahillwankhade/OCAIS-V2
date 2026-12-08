# V2 CI and Testing Setup Report

## Overview
This document describes the CI/CD pipeline and testing infrastructure configured for OCAIS V2.

**Date:** 2026-12-08
**Project:** OCAIS V2

---

## 1. CI/CD Pipeline (GitHub Actions)

### Workflow: CI (`.github/workflows/ci.yml`)

#### Triggers
- Push to `main` branch
- Pull requests to `main`

#### Jobs

| Job | Dependencies | Runs On | Purpose |
|-----|--------------|---------|---------|
| `lint-and-typecheck` | - | ubuntu-latest | Lint + TypeScript check |
| `unit-tests` | - | ubuntu-latest | Vitest unit tests |
| `build` | lint-and-typecheck, unit-tests | ubuntu-latest | Build all 5 portals |
| `security` | - | ubuntu-latest | Audit, secret scan |
| `dependency-review` | PR only | ubuntu-latest | Dependency review |

### Job Details

#### lint-and-typecheck
```yaml
steps:
  - Checkout
  - Setup pnpm 9.0.0
  - Setup Node.js 20.x
  - Install deps (frozen lockfile)
  - Run lint (pnpm run lint)
  - Run typecheck (pnpm run typecheck)
```

#### unit-tests
```yaml
steps:
  - Checkout
  - Setup pnpm 9.0.0
  - Setup Node.js 20.x
  - Install deps (frozen lockfile)
  - Run unit tests (pnpm run test:unit)
```

#### build
- **Depends on:** lint-and-typecheck, unit-tests
- Builds all 5 portals:
  - `pnpm run build:patient`
  - `pnpm run build:hospital`
  - `pnpm run build:admin`
  - `pnpm run build:display`
  - `pnpm run build:scan`

#### security
- Runs on every push/PR
- `pnpm audit --audit-level=high`
- TruffleHog secret scan (base: main, head: HEAD)

#### dependency-review
- Runs on PR only
- Uses `actions/dependency-review-action@v3`
- Config: `.github/dependency-review-config.yml`

---

## 2. Testing Infrastructure

### Test Pyramid

| Level | Tool | Coverage Target | Location |
|-------|------|-----------------|----------|
| **Unit** | Vitest | ≥80% | `**/*.test.ts` |
| **Integration** | Vitest + Test DB | 100% API | `**/*.test.ts` |
| **RLS Policy** | Custom SQL + pgTAP | 100% | `tests/rls/` |
| **API Authorization** | Vitest + Supertest | All roles | `tests/api/` |
| **E2E** | Playwright | 15 critical flows | `tests/e2e/` |
| **Load** | k6 | Concurrent users | `k6-test/` |
| **Accessibility** | axe-core + Playwright | WCAG 2.2 AA | `tests/a11y/` |
| **Visual Regression** | Playwright + pixelmatch | Key pages | `tests/visual/` |
| **Performance** | Lighthouse CI | Scores ≥ 80 | `.lighthousecirc.json` |
| **Security** | OWASP ZAP + custom | OWASP Top 10 | `tests/security/` |
| **Backup/Restore** | Custom scripts | DR procedures | `scripts/dr/` |

### Unit Tests (Vitest)

#### Configuration
```typescript
// vitest.config.ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['**/*.test.ts', '**/*.test.tsx'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
    globals: true,
    setupFiles: ['./test/setup.ts'],
  },
});
```

#### Test Structure
```
tests/
├── unit/
│   ├── auth/
│   │   ├── pin-hashing.test.ts
│   │   ├── session-validation.test.ts
│   │   └── rate-limiting.test.ts
│   ├── database/
│   │   ├── appointments.test.ts
│   │   ├── queue.test.ts
│   │   └── prescriptions.test.ts
│   ├── ui/
│   │   ├── components.test.tsx
│   │   └── hooks.test.ts
│   └── utils/
│       ├── date.test.ts
│       ├── validation.test.ts
│       └── crypto.test.ts
├── integration/
│   ├── api/
│   │   ├── appointments.test.ts
│   │   ├── auth.test.ts
│   │   └── payments.test.ts
│   └── rls/
│       ├── patient-isolation.test.ts
│       └── staff-authorization.test.ts
├── e2e/
│   ├── patient-registration.spec.ts
│   ├── appointment-booking.spec.ts
│   ├── doctor-console.spec.ts
│   ├── walk-in.spec.ts
│   └── qr-scan.spec.ts
├── load/
│   └── concurrent-booking.k6.js
├── a11y/
│   └── pages.test.ts
└── visual/
    └── pages.test.ts
```

---

## 3. Test Commands

### Package.json Scripts
```json
{
  "scripts": {
    "test": "turbo run test",
    "test:unit": "turbo run test:unit",
    "test:watch": "turbo run test:watch",
    "test:e2e": "turbo run test:e2e",
    "test:coverage": "turbo run test:coverage",
    "lint": "turbo run lint",
    "typecheck": "turbo run typecheck"
  }
}
```

### Running Tests
```bash
# All tests
pnpm run test

# Unit tests only
pnpm run test:unit

# Watch mode
pnpm run test:watch

# E2E tests (requires running servers)
pnpm run test:e2e

# Coverage report
pnpm run test:coverage

# Specific package
pnpm --filter @ocaise/auth test
pnpm --filter @ocaise/ui test

# Watch mode
pnpm --filter @ocaise/auth test:watch
```

### E2E Tests (Playwright)
```bash
# Run all E2E
pnpm run test:e2e

# Headed mode
pnpm run test:e2e --headed

# Specific project
pnpm --filter @ocaise/patient test:e2e

# Update snapshots
pnpm run test:e2e --update-snapshots
```

### Coverage Reports
```bash
# Generate coverage
pnpm run test:coverage

# View HTML report
open coverage/index.html
```

---

## 4. Test Environment Requirements

### Required Tools
| Tool | Version | Purpose |
|------|---------|---------|
| Node.js | >=20.0.0 | Runtime |
| pnpm | >=9.0.0 | Package manager |
| Docker | Latest | Supabase local |
| Supabase CLI | 3.5+ | Local DB |
| Playwright | 1.45+ | E2E testing |
| k6 | Latest | Load testing |
| Lighthouse | Latest | Performance |

### Test Database
| Environment | Database | Setup |
|-------------|----------|-------|
| Local | Supabase Docker | `supabase start` |
| CI | Supabase Preview Branch | Auto-created |
| Staging | Staging Project | Manual |
| Production | Prod Project | N/A |

### Test Data
- **Synthetic Only:** Never use real patient data
- **Seed Scripts:** `supabase/seed.sql` (development only)
- **Factories:** `test/factories/` for synthetic data generation

---

## 4. CI/CD Pipeline Details

### Pipeline Stages
```
┌─────────────┐
│   Push/PR   │
└──────┬──────┘
       │
       ▼
┌──────────────────┐
│ lint-and-typecheck│
│   (parallel)     │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│   unit-tests     │
│   (parallel)     │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│      build       │
│  (5 portals)     │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│     security     │
│   (parallel)     │
└────────┬─────────┘
         │
         ▼
    (on PR only)
         │
         ▼
┌──────────────────┐
│ dependency-review │
└──────────────────┘
```

### Required Status Checks
| Check | Required | Branch |
|-------|----------|--------|
| lint-and-typecheck | ✅ | main |
| unit-tests | ✅ | main |
| build | ✅ | main |
| security | ✅ | main |

---

## 5. Quality Gates

### Pre-Merge Requirements
| Gate | Tool | Threshold |
|------|------|-----------|
| Lint | ESLint | 0 errors |
| TypeCheck | TypeScript | 0 errors |
| Unit Tests | Vitest | ≥80% coverage |
| Integration | Vitest | 100% API |
| Build | Next.js | Success all 5 |
| Security Audit | pnpm audit | 0 high/critical |
| Secret Scan | TruffleHog | 0 findings |
| Dependency Review | GitHub Action | No high/critical |

### Coverage Thresholds
| Metric | Minimum |
|--------|---------|
| Lines | 80% |
| Functions | 80% |
| Branches | 80% |
| Statements | 80% |

---

## 5. Local Development

### Running Tests Locally
```bash
# Unit tests
pnpm run test:unit

# Watch mode
pnpm run test:watch

# E2E (requires running servers)
pnpm run dev &  # Start dev servers
pnpm run test:e2e

# Coverage
pnpm run test:coverage
open coverage/index.html
```

### Pre-Commit Hooks (Recommended)
```bash
# Install husky
pnpm add -D husky
pnpm exec husky install

# Pre-commit hook
npx husky add .husky/pre-commit "pnpm run lint && pnpm run typecheck"
```

---

## 6. CI/CD Configuration Files

### GitHub Actions Workflow
- **File:** `.github/workflows/ci.yml`
- **Status:** ✅ Created and pushed

### Dependency Review Config
```yaml
# .github/dependency-review-config.yml
fail-on-severity: high
allow-ghsas: []
```

### Turbo Config (Optional)
```json
// turbo.json
{
  "$schema": "https://turbo.build/schema.json",
  "pipeline": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": [".next/**", "dist/**"]
    },
    "lint": {},
    "typecheck": {},
    "test": {
      "outputs": ["coverage/**"]
    },
    "dev": {
      "cache": false,
      "persistent": true
    }
  }
}
```

---

## 6. Test Data Management

### Synthetic Data Only
- **Never** use real patient data
- **Generators:** `test/factories/` using `@faker-js/faker`
- **Seed Scripts:** `supabase/seed.sql` (dev only)

### Example Factory
```typescript
// test/factories/patient.ts
import { faker } from '@faker-js/faker';

export function createSyntheticPatient() {
  return {
    id: crypto.randomUUID(),
    phone: `98200${faker.string.numeric(5)}`,
    prn: `PRN-${new Date().getFullYear()}-${faker.string.numeric(4)}`,
    fullName: faker.person.fullName(),
    age: faker.number.int({ min: 1, max: 100 }),
    gender: faker.helpers.arrayElement(['MALE', 'FEMALE', 'OTHER']),
    bloodGroup: faker.helpers.arrayElement(['A+', 'B+', 'O+', 'AB+', 'A-', 'B-', 'O-', 'AB-']),
  };
}
```

---

## 6. Reporting & Metrics

### Coverage Reports
```bash
# Generate
pnpm run test:coverage

# View
open coverage/index.html
```

### CI Artifacts
| Artifact | Retention |
|----------|-----------|
| Coverage Report | 30 days |
| Test Results | 30 days |
| Build Artifacts | 7 days |
| Security Scan | 90 days |

---

## 6. Test Maintenance

### Adding New Tests
1. Place in appropriate `tests/` subdirectory
2. Follow naming: `*.test.ts` or `*.spec.ts`
2. Add to appropriate test suite
3. Ensure ≥80% coverage for new code
4. Run locally before push

### Updating Snapshots
```bash
# Update visual snapshots
pnpm run test:e2e --update-snapshots

# Update unit snapshots
pnpm run test:unit --update
```

---

## 7. Troubleshooting

### Common Issues
| Issue | Solution |
|-------|----------|
| Tests timeout | Increase timeout in vitest.config.ts |
| DB connection fails | Check Supabase local status |
| E2E flaky | Add retries, increase timeouts |
| Coverage low | Add tests for uncovered lines |
| Type errors | Run `pnpm run typecheck` |

### Debug Commands
```bash
# Run single test file
pnpm vitest run tests/unit/auth/pin-hashing.test.ts

# Verbose output
pnpm vitest run --reporter=verbose

# Debug mode
pnpm vitest run --inspect-brk
```

---

**Report Generated:** 2026-12-08
**Status:** CI/Testing Foundation Complete ✅
**Next:** Implement test suites per plan