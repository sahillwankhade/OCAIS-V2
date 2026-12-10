# V2 Technology Stack Decisions

[HOST-001](./HOST_001_ARCHITECTURE_AMENDMENT.md) supersedes the prior hosting proposal only. This document also retains earlier stack evaluations; the [master requirements](../V2_REQUIREMENTS.md) and [accepted Phase 5 identity contract](../phase-5/V2_AUTH_IDENTITY_CONTRACT.md) govern current scope and implemented authentication, respectively.

## Evaluation Criteria

| Criterion | Weight | Notes |
|-----------|--------|-------|
| Security | 30% | Healthcare data, OWASP compliance |
| Maintainability | 25% | Team size, long-term ownership |
| Performance | 20% | Real-time, concurrent bookings |
| Developer Experience | 15% | TypeScript, tooling, ecosystem |
| Cost | 10% | Infrastructure, licensing |

---

## 1. Frontend Framework

### Decision: Next.js 15 (App Router)

| Aspect | Evaluation |
|--------|------------|
| **Version** | 15.x (stable at implementation) |
| **Router** | App Router (stable, V1 uses this) |
| **React** | 19.x (concurrent features) |
| **TypeScript** | Strict mode, path aliases |

**Rationale:**
- V1 successfully uses Next.js 15 App Router
- Portal-based builds (`NEXT_PUBLIC_APP_PORTAL`) work natively
- Server Components reduce client bundle size
- Server-side Next.js route handlers for the existing portal authentication boundary
- Standard Node.js builds; Hostinger VPS is the recommended hosting direction, pending packaged-runtime verification

**Alternatives Considered:**
- Remix: Strong but less ecosystem for Supabase integration
- Astro: Not suited for real-time dashboard requirements
- Vite + React: Would lose portal build isolation, middleware

---

## 2. Language & Type Safety

### Decision: TypeScript 5.x (Strict Mode)

```json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true
  }
}
```

**Validation Libraries:**
- **Zod** - Schema validation for API inputs, env vars, database
- **Superstruct** - Alternative for lighter weight
- **Arktype** - Emerging, faster compilation

**Decision: Zod** - Mature, excellent TypeScript inference, V1 team familiarity

---

## 3. Styling & Design System

### Decision: Tailwind CSS 3.4+ with Design Tokens

| Aspect | Decision |
|--------|----------|
| **Approach** | Utility-first + CSS custom properties for tokens |
| **Design Tokens** | JSON + CSS variables (from V1 `design-tokens.ts`) |
| **Component Library** | Custom (V1 components ported) - no external UI kit |
| **Icons** | Lucide React (V1 uses this) |
| **Dark Mode** | Class-based (admin portal only) |

**Rationale:**
- V1 design system already tokenized in `src/lib/design-tokens.ts`
- Tailwind JIT compiler - minimal production CSS
- No external UI kit dependency (Ponytail: avoid unnecessary deps)
- Lucide React - tree-shakeable, consistent

---

## 4. Database

### Decision: Supabase PostgreSQL (Managed)

| Aspect | Decision |
|--------|----------|
| **Provider** | Supabase (managed PostgreSQL) |
| **Version** | PostgreSQL 16+ |
| **Extensions** | `pgcrypto`, `uuid-ossp`, `pg_trgm`, `btree_gin` |
| **Connection** | Supabase connection pooler (PgBouncer) |
| **Local Dev** | Supabase CLI (`supabase start`) |

**Rationale:**
- V1 already on Supabase - team expertise
- Row Level Security native support
- Realtime engine built-in
- Auth integration available if needed
- Managed backups, PITR, read replicas

**Schema Strategy:**
- UUID v7 for all primary keys (time-ordered, better index locality)
- Soft-delete (`deleted_at`) for clinical data
- Explicit indexes for all query patterns
- RLS on ALL tables (no service-role-only tables)

---

## 5. Authentication

### Decision: Custom Session-Based Auth (Enhanced from V1)

| Component | Decision |
|-----------|----------|
| **Session Storage** | `app_sessions` table (RLS-protected) |
| **Session Cookie** | `ocais_session` - HttpOnly, Secure, SameSite=Strict |
| **Token Format** | 64-byte hex (HMAC-SHA256) |
| **Expiry** | 8 hours (staff), 30 days (patient "remember me") |
| **Credential Rotation** | `credential_version` UUID on PIN/role change |
| **Station Sessions** | Token exchange from staff session (short-lived) |
| **Realtime Tokens** | Short-lived JWT (5 min) with RLS claims |
| **Rate Limiting** | `auth_attempts` table + `allow_auth_attempt` RPC |

**PIN Security:**
- **Algorithm**: scrypt (N=16384, r=8, p=1) - 64-byte output
- **Salt**: 16 bytes random per PIN
- **Doctor PIN**: 8-16 digits + TOTP (MFA) - **requires approval**
- **Receptionist/Admin**: 8-16 digits + rate limiting
- **Super Admin**: Email + 12+ char PIN + MFA

**Alternatives Considered:**
- Supabase Auth: Good but adds complexity for staff PIN workflow
- NextAuth.js: Overkill for custom session model
- Clerk: External dependency, cost

---

## 6. Real-time

### Decision: Supabase Realtime (Enhanced from V1)

| Aspect | Decision |
|--------|----------|
| **Protocol** | WebSocket (Phoenix Channels) |
| **Auth** | Short-lived JWT (5 min) with `hospital_id`, `role`, `subject_id` |
| **Channels** | `clinic_queue:doctor_id={id}`, `appointments:doctor_id={id}` |
| **Broadcast** | Server publishes on state changes |
| **Fallback** | 30-second polling (V1 pattern) |
| **Token Refresh** | Client refreshes at 4 min; server validates |

**Channel Design:**
```typescript
// Patient queue tracking
supabase.channel(`clinic_queue:doctor_id=${doctorId}`)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments', filter: `doctor_id=eq.${doctorId}` }, handleChange)
  .subscribe()

// Doctor console
supabase.channel(`appointments:doctor_id=${doctorId}`)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments', filter: `doctor_id=eq.${doctorId}` }, handleChange)
  .subscribe()
```

---

## 7. External Service Adapters

| Service | Provider | Adapter Pattern |
|---------|----------|-----------------|
| **Delivery: WhatsApp and SMS** | MSG91 | Provider-independent delivery of Supabase-issued OTPs and policy-approved essential notifications; no vendor verification for login. |
| **Replacement-contact verification** | MSG91 OTP Widget candidate | Separate case-bound proof interface; no human token issuer or recovery execution. See the [approved boundary](../phase-5/V2_MSG91_CONTACT_VERIFICATION_CONTRACT.md). |
| **Push** | Web Push (VAPID) | `IPushNotificationService` - send |
| **Payments** | Razorpay | `IPaymentService` - createOrder, verifyPayment |
| **Maps** | Google Maps Distance Matrix | `IMapService` - getTravelEstimate |

**Mock Implementations:**
- All adapters have mock implementations for dev/test
- `USE_MOCK_SERVICES=true` enables mocks
- Mock OTP: `123456` (configurable)
- Mock payment: Auto-verified

**Security:**
- Webhook signature verification (Razorpay, WhatsApp)
- Idempotency keys for all external calls
- Request/response logging (redacted)

---

## 8. Testing Stack

| Layer | Tool | Rationale |
|-------|------|-----------|
| **Unit** | Vitest | Fast, TypeScript-native, V1 uses |
| **Integration** | Vitest + Test DB | Supabase local instance |
| **RLS** | Custom SQL + pgTAP | Policy verification |
| **API** | Supertest + Vitest | Route handler testing |
| **E2E** | Playwright | Multi-browser, V1 uses |
| **Visual** | Playwright + pixelmatch | Regression detection |
| **Load** | k6 | Concurrent booking simulation |
| **Accessibility** | axe-core + Playwright | WCAG 2.2 AA |
| **Security** | OWASP ZAP | Automated scanning |

---

## 9. Observability

| Aspect | Tool | Notes |
|--------|------|-------|
| **Logging** | Pino (structured JSON) | Redacted sensitive fields |
| **Metrics** | Prometheus + Grafana | Custom business metrics |
| **Tracing (candidate)** | OpenTelemetry | Evaluate redacted instrumentation across VPS ingress, Node and Supabase in 9D |
| **Errors** | Sentry | Source maps uploaded |
| **Uptime** | Better Uptime / Pingdom | API health checks |
| **Audit** | `audit_logs` table + SIEM export | Clinical operations |

---

## 10. CI/CD & DevOps

| Stage | Tool | Configuration |
|-------|------|---------------|
| **Source control and CI** | GitHub and GitHub Actions | Preserve six mandatory validation jobs; PRs do not deploy. |
| **Staging and production hosting** | Hostinger selected; VPS, Ubuntu 24.04 LTS, Docker Compose, Nginx and Let's Encrypt are candidates | Separate targets, origin sets and Supabase projects. Verify package/runtime compatibility before deployment. |
| **Images and release** | Candidate immutable image registry and separate GitHub Actions release authorization | Registry, trusted access, health gates and rollback design belong to 10D; 10E requires explicit deployment approval. |
| **Database migrations** | Supabase CLI | Existing CI checks an isolated database. Hosted migrations require separately scoped approval, confirmed target, compatibility and a restore plan; never from portal startup. |
| **Secrets** | Provider-/environment-scoped runtime injection; separate release credentials | No secrets in code, images, client artifacts or PR jobs. Custody and rotation design are release prerequisites. |

See [HOST-002](../phase-3/HOST_002_INFRASTRUCTURE_COMPATIBILITY_AUDIT.md) for present runtime dependencies and future release gates.

---

## 11. Package Manager

### Decision: pnpm

| Reason | Detail |
|--------|--------|
| **Performance** | Fast, disk-efficient (content-addressable store) |
| **Monorepo Ready** | Workspaces support if needed |
| **Strictness** | Prevents phantom dependencies |
| **Compatibility** | Works with all tools above |

---

## 12. Version Pinning Strategy

| Category | Strategy |
|----------|----------|
| **Framework (Next.js)** | Minor version pin (`^15.1.0`) - patch auto-update |
| **Runtime (React)** | Minor version pin (`^19.0.0`) |
| **Database Driver** | Exact version (`2.119.0`) - breaking changes rare |
| **Security-critical** | Exact version - audit before update |
| **Dev Dependencies** | Minor pin - auto-update in CI with tests |

---

## 13. Architecture Decision Records

All decisions documented as ADRs in `V2_ARCHITECTURE_DECISION_RECORDS.md`

| ADR | Title | Status |
|-----|-------|--------|
| ADR-001 | Modular Monolith Architecture | Accepted |
| ADR-002 | Custom Session Authentication | Accepted |
| ADR-003 | RLS + Application Defense in Depth | Accepted |
| ADR-004 | UUID v7 for Primary Keys | Accepted |
| ADR-005 | Soft Delete for Clinical Data | Accepted |
| ADR-006 | Three Portal Builds | Accepted |
| ADR-007 | Supabase Realtime | Accepted |
| ADR-008 | Adapter Pattern for Externals | Accepted |
| ADR-009 | PIN + TOTP for Doctors | Pending Approval |
| ADR-010 | Hybrid Supabase Auth | Pending Approval |

---

*Technology stack evaluated against V1 requirements and Phase 1 findings. Ready for implementation upon Phase 2 approval.*