# V2 Testing Strategy

## Overview

Comprehensive testing strategy for OCAIS V2 covering all critical user workflows, security requirements, and V1 verified issues.

---

## 1. Test Pyramid

| Level | Count | Target | Tools |
|-------|-------|--------|-------|
| **Unit Tests** | ≥80% coverage | Business logic, type guards, utility functions | Vitest |
| **Integration Tests** | 100% API endpoints | All REST endpoints, RPC calls | Vitest + Test Supabase project |
| **RLS Policy Tests** | 100% coverage | All 27 tables, session isolation | Custom SQL, pgTAP |
| **API Authorization Tests** | All roles + cross-hospital | Role-based access, hospital isolation | Vitest + Supertest |
| **E2E Tests** | 15 critical user flows | Complete registration→booking→QR scan→payment | Playwright |
| **Load Tests** | Concurrent booking | 50 users, 100 users, 200 users | k6 |
| **Accessibility Tests** | WCAG 2.2 AA | All public pages | axe-core + Playwright |
| **Visual Regression** | Pixel-perfect diffs | Key UI pages | Playwright + pixelmatch |
| **Performance Tests** | Response time, concurrency | API endpoints, booking flow | k6, Lighthouse |
| **Security Regression** | OWASP Top 10 | All endpoints | OWASP ZAP, custom scripts |
| **Backup Restoration** | Data recovery | 1-table, 5-table, full DB | Custom scripts |

---

## 2. Unit Tests

### 2.1 Business Logic Tests

| Test Area | Test Count | Vitest Patterns |
|-----------|-----------|-----------------|
| Appointment state transitions | 12 tests | `describe('Appointment state machine', () => { ... })` |
| PIN hashing (scrypt) | 4 tests | `import { hashStaffPin, matchesStaffPin } from '@/lib/security/login-attempts'` |
| Queue estimate calculation | 6 tests | Parametrized with different token positions |
| Prescription structure validation | 4 tests | Zod schema validation |
| Payment validation | 4 tests | Razorpay order creation, mock verification |

### 2.2 Example Unit Test

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { hashStaffPin, matchesStaffPin } from '@/lib/security/login-attempts';

describe('PIN hashing', () => {
  it('should hash a PIN with scrypt', async () => {
    const hash = await hashStaffPin('123456');
    expect(hash).toMatch(/^[0-9a-f]{32}:[0-9a-f]{96}$/);
  });

  it('should match a valid PIN', async () => {
    const hash = await hashStaffPin('123456');
    const valid = await matchesStaffPin('123456', hash);
    expect(valid).toBe(true);
  });

  it('should reject an invalid PIN', async () => {
    const hash = await hashStaffPin('123456');
    const valid = await matchesStaffPin('999999', hash);
    expect(valid).toBe(false);
  });
```

---

## 3. Integration Tests

### 3.1 API Integration Tests

| Endpoint | Test Cases |
|----------|-----------|
| `POST /api/patient/auth (SEND_OTP)` | Valid phone, Invalid phone, Rate limited, Mock mode |
| `POST /api/patient/auth (VERIFY_OTP)` | Valid OTP, Invalid OTP, New user flow, Existing user flow |
| `POST /api/appointments` | Valid booking, Slot conflict, Pending limit exceeded, Payment flow |
| `POST /api/hospital/auth` | Valid PIN, Invalid PIN, Rate limiting, Doctor login |
| `POST /api/admin/auth` | Valid credentials, Invalid credentials |

### 3.2 Example Integration Test

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { supabaseTestClient } from '@/test/supabase-test-client';
import { request } from 'http';

describe('Appointment booking', () => {
  let patientToken: string;

  beforeEach(async () => {
    // Create test patient
    const { data: patient } = await supabaseTestClient
      .from('patients')
      .insert({ phone: '9820011111', full_name: 'Test User', gender: 'MALE' })
      .select();
    patientToken = await createSession(patient[0].id);
  });

  it('should successfully book an appointment', async () => {
    const res = await request(
      `${process.env.BASE_URL}/api/appointments`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hospitalId: 'hosp-sahyadri',
          doctorId: 'doc-sharma',
          slotDate: new Date().toISOString().split('T')[0],
          patientId: patient[0].id,
        }),
      }
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.appointment).toBeDefined();
  });
```

---

## 4. RLS Policy Tests

### 4.1 RLS Test Patterns

| Test Scenario | SQL Pattern |
|---------------|-------------|
| Patient accesses own appointments | `SELECT COUNT(*) FROM appointments WHERE patient_id = $1 AND hospital_id = current_user_hospital_id()` |
| Patient accesses another hospital's data | Should return 0 rows |
| Staff accesses own hospital's data | `SELECT COUNT(*) FROM appointments WHERE hospital_id = current_user_hospital_id()` |
| Super admin accesses all data | `SELECT COUNT(*) FROM appointments` (no hospital filter) |
| Service role bypasses RLS | Verify service_role client used only in RPCs |

### 4.2 Example RLS Test

```sql
-- Test: Patient cannot access another hospital's appointments
SELECT COUNT(*) FROM appointments 
WHERE patient_id = 'patient-uuid' 
  AND hospital_id != 'authorized-hospital-uuid';
-- Expected: 0 rows (RLS enforced)
```

---

## 5. API Authorization Tests

### 5.1 Role-Based Access Tests

| Role | Can Access | Test |
|-------------|------------|------|
| Patient | Own appointments, profile | `GET /api/patient/profile?patientId=uuid` |
| Doctor | Own hospital's appointments, dashboard | `GET /api/dashboard/overview?hospitalId=uuid` |
| Receptionist | Hospital appointments, staff management | `GET /api/dashboard/staff?hospitalId=uuid` |
| Admin | All hospital data, system stats | `GET /api/admin/directory` |
| Super Admin | All data, all hospitals | `GET /api/admin/directory` (all hospitals) |

### 5.2 Cross-Hospital Isolation Tests

```typescript
it('should prevent patient from accessing another hospital\'s data', async () => {
  const { data: anotherHospitalAppointments } = await supabase
    .from('appointments')
    .select()
    .eq('hospital_id', 'another-hospital-uuid')
    .eq('patient_id', patientId);
  
  // Should be blocked by RLS
  expect(anotherHospitalAppointments).toHaveLength(0);
});
```

---

## 6. End-to-End Tests (Playwright)

### 6.1 Critical User Flows

| Flow | Steps | Success Criteria |
|------|-------|-----------------|
| **New Patient Registration** | 1. Visit /patient/login 2. Enter phone 3. Receive OTP 4. Enter OTP 5. Complete profile 6. Book appointment | - Registration completes - Appointment created with token - QR code generated - WhatsApp/SMS confirmation sent |
| **Doctor Daily Workflow** | 1. Login as doctor 2. Open consultation console 3. See current patient 4. Complete consultation 5. Prescribe medication | - Current patient displayed - State transitions enforced - Prescription saved - Real-time update |
| **Walk-in Registration** | 1. Login as receptionist 2. Click New Walk-In 3. Enter patient details 4. Select doctor 5. Save | - CHECKED_IN appointment created - Walk-in linked to patient - Cash payment assumed |
| **Super Admin Onboarding** | 1. Login as super-admin 2. Click Onboard Hospital 3. Fill hospital form 4. Enter admin credentials 5. Access admin dashboard | - Hospital created - Admin account created - Login link generated |

### 6.2 E2E Test Examples

```javascript
// playwright-test/new-patient.js
import { test, expect } from '@playwright/test';

test('new patient registration flow', async ({ page }) => {
  // Step 1: Visit login page
  await page.goto('/patient/login');
  
  // Step 2: Enter phone
  await page.fill('input[placeholder="9820011111"]', '9820011111');
  await page.click('button:has-text("Send OTP")');
  
  // Step 3: Enter OTP (use mock)
  await page.fill('input[inputMode="numeric"]', '123456');
  await page.click('button:has-text("Verify OTP")');
  
  // Step 3: Complete profile
  await page.fill('input[name="fullName"]', 'Test User');
  await page.selectOption('select[name="gender"]', 'MALE');
  await page.check('input[name="dpdpConsent"]');
  await page.click('button:has-text("Complete Registration")');
  
  // Step 4: Verify redirected to workspace
  await expect(page).toHaveURL('/patient');
  
  // Step 5: Book appointment
  await page.click('text=Book');
  await page.selectOption('select[name="doctorId"]', 'doc-sharma');
  await page.fill('input[name="slotDate"]', new Date().toISOString().split('T')[0]);
  await page.click('button:has-text("Book Appointment")');
  
  // Step 5: Verify appointment created
  await expect(page.locator('.appointment-card')).toBeVisible();
});
```

---

## 7. Load Tests (k6)

### 7.1 Concurrent Booking Test

```javascript
// k6-test/concurrent-booking.js
import k6 from 'k6';
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '2m', target: 50 }, // ramp up to 50 users
    { duration: '5m', target: 50 }, // stay at 50
    { duration: '2m', target: 0 },  // ramp down
  ],
  thresholds: {
    http_req_failed: ['rate<1%'], // 99% success
    http_req_duration: ['p(95)<2000'], // 95th < 2s
  },
};

export default function () {
  const res = http.post(
    'https://patient.ocais.in/api/appointments',
    JSON.stringify({
      hospitalId: 'hosp-sahyadri',
      doctorId: 'doc-sharma',
      slotDate: new Date().toISOString().split('T')[0],
    }),
    { headers: { 'Content-Type': 'application/json', ocais_session: sessionCookie } }
  );
  
  check(res, {
    'status is 200': (r) => r.status === 200,
    'appointment created': (r) => r.json().success === true,
  });
  
  sleep(1);
}
```

---

## 8. Accessibility Tests

### 8.1 axe-core Tests

```javascript
// playwright-test/accessibility.js
import { test, expect } from '@playwright/test';
import { inject } from '@axe-core/playwright';

test('page accessibility', async ({ page }) => {
  await page.goto('/dashboard');
  
  const accessibility = inject(page);
  const results = await accessibility.analyze();
  
  expect(results violations).toHaveLength(0);
  expect(results.passed).toBeGreaterThan(0);
});
```

---

## 9. Performance Tests

### 9.1 Lighthouse CI

```json
// .lighthousecirc.json
{
  "urls": ["https://patient.ocais.in", "https://hospital.ocais.in", "https://admin.ocais.in"],
  "ci": {
    "collect": {
      "environment": "ci",
      "tmpFolder": "./lighthouse",
      "metrics": {
        "performance": true,
        "accessibility": true,
        "best-practices": true,
        "seo": true
      }
    },
    "assert": {
      "preset": "lighthouse:medium",
      "assertions": {
        "performance:score": [">=80"],
        "accessibility:score": [">=90"]
      }
    }
  }
}
```

---

## 10. Security Regression Tests

### 10.1 OWASP Top 10 Tests

| Test | Tool | Frequency |
|------|--------|-----------|
| SQL Injection | Custom payloads | Every CI run |
| XSS | DOM-based payloads | Every CI run |
| CSRF | Token validation | Every CI run |
| Rate limiting | Response codes | Every CI run |
| Security headers | Header check | Every CI run |

### 9.2 Regression Test Suites

| Suite | Tests | Run Frequency |
|-------|-------|-------------|
| Critical Path | 15 tests (registration→booking→QR) | Every PR |
| Security | 8 tests (auth, authorization, injection) | Every PR |
| Workflow | 12 tests (all major user flows) | Every PR |
| Performance | 5 tests (response times) | Nightly |
| Accessibility | 10 tests (axe-core) | Weekly |

---

## 11. Migration Tests

### 11.1 Migration Verification

```bash
# Test up and down migrations
supabase migration up
# Verify schema
supabase migration down
# Restore previous state
```

### 11.2 Seed Data Tests

```bash
# Run seed and verify
supabase db reset
# Verify seed data integrity
# Run all integration tests
```

---

## 11. CI Quality Gates

```yaml
# .github/workflows/quality.yml
name: Quality Gates
on: [push, pull_request]

jobs:
  quality:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: pnpm install --frozen-lockfile
      - run: pnpm run typecheck
      - run: pnpm run test:unit
      - run: pnpm run test:e2e:unit
      - run: pnpm run lint
      - run: pnpm run format:check
```

---

## 11. Test Environment Requirements

| Requirement | Specification |
|-------------|---------------|
| Node.js | >=20.0.0 |
| pnpm | >=9.0.0 |
| Test Database | Supabase local project |
| Playwright Browsers | chromium, firefox, webkit |
| k6 | Latest version |
| Lighthouse | Latest version |
| axe-core | Latest version |

---

## 12. Acceptance Criteria Matrix

| Critical V1 Issue | Test Type | Acceptance Criteria |
|-------------------|-----------|---------------------|
| Hardcoded doctor PIN | Unit + Integration | PIN '123456' rejected; new PINs required |
| Missing await in auth | Integration | `await getSession(req)` present in all routes |
| Mock DB in production | Integration | Test with `USE_MOCK_SERVICES=false` |
| Service-role RLS bypass | RLS test | All 27 tables have RLS policies |
| PIN hash exposure | Integration | `pinHash` not in API response |
| Cascading delete risk | Integration | Soft-delete (`deleted_at`) on all clinical tables |
| CSP headers missing | Integration | CSP header present in all responses |

---

## 11. Test Data Management

### 11.1 Synthetic Data Only

- ✅ **Never** use real patient data in tests
- ✅ Use synthetic data generators
- ✅ Seed data limited to test environments
- ✅ Database snapshots restored after each test suite

### 11.2 Synthetic Data Generator

```typescript
// test/utils/synthetic-data.ts
import { faker } from '@faker-js/faker';

export function generateSyntheticPatient(): SyntheticPatient {
  return {
    id: faker.string.uuid(),
    phone: faker.string.p('98200#######'),
    prn: `PRN-${faker.date.year()}-${faker.string.padStart(faker.string.numeric(4), '0')}`,
    fullName: faker.person.fullName(),
    age: faker.number.int({ min: 1, max: 120 }),
    gender: faker.helpers.arrayElement(['MALE', 'FEMALE', 'OTHER']),
    bloodGroup: faker.helpers.arrayElement(['A+', 'B+', 'O+', 'AB+', 'A-', 'B-', 'O-', 'AB-']),
  };
}
```

---

## 12. Summary

| Test Level | Target | Status |
|------------|--------|----------|
| Unit Tests | ≥80% coverage | ✅ Defined |
| Integration Tests | 100% API endpoints | ✅ Defined |
| RLS Policy Tests | 100% coverage | ✅ Defined |
| API Authorization | All roles + cross-hospital | ✅ Defined |
| E2E Tests | 15 critical flows | ✅ Defined |
| Load Tests | Concurrent users | ✅ Defined |
| Accessibility | WCAG 2.2 AA | ✅ Defined |
| Performance | Lighthouse scores | ✅ Defined |
| Security | OWASP Top 10 | ✅ Defined |
| Backup Restoration | DR procedures | ✅ Defined |
| Migration Tests | Up/Down cycles | ✅ Defined |

---

*Testing strategy complete. All critical V1 issues mapped to test coverage.*