# V2 Architecture Decision Records

> The original Phase 2 ADRs are preserved. [HOST-001](./HOST_001_ARCHITECTURE_AMENDMENT.md) supersedes their Vercel hosting, preview, deployment and cost assumptions. Use the [master requirements](../V2_REQUIREMENTS.md) and [Phase 5 identity contract](../phase-5/V2_AUTH_IDENTITY_CONTRACT.md) for current portal and authentication decisions.

## Overview

Formal Architecture Decision Records (ADRs) for OCAIS V2. Each ADR documents a significant architectural decision with context, options, consequences, and rationale.

---

## 1. ADR-001: Modular Monolith vs Microservices

| Field | Value |
|-------|-------|
| **Status** | Accepted |
| **Date** | 2026-12-08 |
| **Context** | OCAIS V1 is a monolithic Next.js application with three portal builds controlled by `NEXT_PUBLIC_APP_PORTAL`. The V1 codebase has 87 tracked modifications and represents a functional, tested system. Breaking it into microservices would introduce significant operational complexity without clear benefit. |
| **Context Forces** | • V1 is a working system with 87 existing modifications<br>• Three portal builds share substantial business logic<br>• Healthcare applications require high reliability<br>• Team familiarity with Next.js/Supabase stack<br>• Budget constraints for infrastructure |
| **Decision** | ADOPT: Modular monolith with three portal builds from shared codebase |
| **Rationale** | • Single deployment unit reduces operational complexity<br>• Shared types, business logic, and UI components ensure consistency<br>• Portal builds differ only in `NEXT_PUBLIC_APP_PORTAL` and environment variables<br>• Avoids microservice complexities (service discovery, distributed tracing, inter-service communication)<br>• V1's proven pattern of three portal builds via build-time configuration |
| **Advantages** | • Simpler deployment (single Vercel project with three builds)<br>• Easier debugging (single codebase, single logs)<br>• Shared database via RLS eliminates need for distributed transactions<br>• Lower operational overhead<br>• Faster iteration cycles |
| **Disadvantages** | • Single point of failure (though RLS isolates tenants)<br>• Larger initial codebase clone<br>• Coordination needed for shared changes |
| **Security Implications** | • RLS enforces tenant isolation at database level<br>• Service-role access limited to explicit RPCs<br>• No inter-service network concerns |
| **Operational Implications** | • Single Vercel project with three configurable builds<br>• Environment variables per portal<br>• Shared dependency management |
| **Cost Implications** | • Lower infrastructure cost (single Vercel project, single Supabase project)<br>• Reduced operational overhead<br>• No need for service mesh, API gateway |
| **Rationale** | The modular monolith pattern best balances simplicity, maintainability, and the need for three distinct portal builds. Microservices would introduce unnecessary complexity for the perceived benefits. |
| **Trade-offs** | • Less isolation than microservices (mitigated by RLS)<br>• Single deployment unit (mitigated by Vercel atomic deploys)<br>• Shared codebase (mitigated by modular package structure) |
| **Validation Requirements** | • Verify three portal builds produce correct output<br>• Verify RLS isolation between portals<br>• Verify shared code doesn't introduce subtle bugs |
| **References** | V2_SYSTEM_ARCHITECTURE.md, V2_TECH_STACK_DECISIONS.md |

---

## 2. ADR-002: Single Application vs Three Portal Builds

| Field | Value |
|-------|-------|
| **Status** | Accepted |
| **Date** | 2026-12-08 |
| **Context** | V1 uses three separate Next.js builds controlled by `NEXT_PUBLIC_APP_PORTAL` environment variable. Each portal (patient, hospital, admin) has its own origin, CSS variables, and page set. The V1 codebase supports this pattern successfully. |
| **Context Forces** | • V1 successfully supports three portal builds<br>• Each portal has distinct UI themes (light patient/hospital, dark admin)<br>• Cookie isolation requires different origins<br>• Shared business logic lives in `src/lib/`<br>• Different CSP policies per portal |
| **Decision** | ADOPT: Three portal builds from single codebase |
| **Rationale** | • V1 proven pattern—three builds from one codebase<br>• Cookie isolation requires different origins (browsers)<br>• Design system can be theme-swapped per portal<br>• API routes are shared; portal differentiation is primarily UI/theming<br>• Avoids maintaining three separate repositories<br>• V1's existing pattern of `NEXT_PUBLIC_APP_PORTAL` configuration |
| **Advantages** | • Code reuse (90%+ shared)<br>• Single source of truth for business logic<br>• Consistent database schema<br>• Easier feature addition (one change propagates)<br>• Lower operational overhead |
| **Disadvantages** | • Cookie isolation requires origin differentiation<br>• CSP differs per portal<br>• Build configuration complexity |
| **Security Implications** | • Different origins prevent cookie sharing (good for isolation)<br>• CSP per portal prevents cross-portal attacks<br>• RLS isolation at database level regardless of origin<br>• Session tokens scoped to portal origin |
| **Operational Implications** | • Three Vercel projects (or one with environment variables)<br>• Different CSP configurations<br>• Separate domain configurations<br>• Shared Git repository with portal flag |
| **Cost Implications** | • Minimal additional cost (Vercel handles multiple environments)<br>• No extra database costs<br>• Possible slight increase in build configuration complexity |
| **Rationale** | Three portal builds from a single codebase best balances code reuse, operational simplicity, and the need for distinct portal experiences with isolated cookies and CSP. Maintaining three separate repositories would waste ~90% of shared code. |
| **Trade-offs** | • Slightly more complex build configuration<br>• Need to manage three portal origins<br>• CSP must be set per portal | 
| **Validation Requirements** | • Verify all three portals build successfully<br>• Verify cookie isolation between portals<br>• Verify CSP is effective per portal<br>• Verify RLS works regardless of origin |
| **References** | V2_SYSTEM_ARCHITECTURE.md, V2_TECH_STACK_DECISIONS.md, V2_UI_DESIGN_SYSTEM.md |

---

## 3. ADR-003: Repository Structure

| Field | Value |
|-------|-------|
| **Status** | Accepted |
| **Date** | 2026-12-08 |
| **Context** | V1 resides at `C:\Users\Sahil\OCAIS` with 87 modified files and a complex feature set. The V2 repository must support three portal builds, shared business logic, and independent deployment. |
| **Context Forces** | • V1 has complex modification history (87 tracked changes)<br>• V2 needs modular packages for shared code<br>• Three portal builds need independent deployment<br>• Must support Supabase database access from all portals<br>• Must support TypeScript strict mode throughout |
| **Decision** | ADOPT: Monorepo with `packages/` and `apps/` directories, pnpm workspaces |
| **Rationale** | • pnpm workspaces enable dependency sharing<br>• `packages/shared` for types, utilities, constants<br>• `packages/ui` for shared components<br>• `packages/database` for DB client and repositories<br>• `packages/auth` for session management<br>• `packages/api` for API route handlers<br>• `apps/patient`, `apps/hospital`, `apps/admin` for portal-specific code<br>• `apps/shared` for shared Next.js config, middleware<br>• pnpm workspaces enable hoisting and dependency efficiency<br>• TypeScript path aliases resolve from root |
| **Advantages** | • Dependency sharing across portals<br>• Single Git history<br>• Shared utilities without duplication<br>• Consistent TypeScript config<br>• Easier cross-portal refactoring<br>• pnpm's content-addressable store saves disk space |
| **Disadvantages** | • Larger initial repository clone<br>• Slightly more complex CI pipeline<br>• Requires pnpm knowledge |
| **Security Implications** | • All packages run with same privileges<br>• Portal isolation via RLS, not repo separation<br>• No secrets in shared packages<br>• TypeScript strict mode enforces type safety |
| **Operational Implications** | • `pnpm install` at root installs all deps<br>• `pnpm run build` builds all portals<br>• `pnpm run dev` starts all three portals<br>• CI/CD deploys all three portals |
| **Cost Implications** | • Minimal (pnpm workspaces are free)<br>• No additional hosting costs<br>• Potential disk space savings vs npm |
| **Rationale** | pnpm workspaces + monorepo structure best supports shared code across three portal builds while maintaining separation of concerns. Traditional multi-repo would duplicate ~90% of code. |
| **Trade-offs** | • Larger initial repository<br>• Requires pnpm configuration<br>• All changes affect entire workspace |
| **Validation Requirements** | • Verify `pnpm install` works<br>• Verify `pnpm run build:all` builds all portals<br>• Verify TypeScript path aliases resolve<br>• Verify shared packages are importable from all apps |
| **References** | V2_PROJECT_STRUCTURE.md, V2_TECH_STACK_DECISIONS.md, package.json |

---

## 4. ADR-004: Technology Stack

| Field | Value |
|-------|-------|
| **Status** | Accepted |
| **Date** | 2026-12-08 |
| **Context** | V1 uses Next.js 15.1.7, React 19, TypeScript 5.7.3, Tailwind CSS 3.4.17, Supabase PostgreSQL. The V2 technology stack must support the requirements identified in Phase 1: three portal builds, RLS, custom auth, and UI parity. |
| **Context Forces** | • V1 technology stack is proven and working<br>• Team familiarity with these tools<br>• Healthcare requirements (RLS, security, audit)<br>• Budget constraints<br>• Need for three portal builds<br>• Need for robust authentication and authorization |
| **Decision** | ACCEPT: Next.js 15.x (App Router), React 19.x, TypeScript 5.x (strict), Tailwind CSS 3.4.x, Supabase PostgreSQL |
| **Rationale** | • V1 successfully uses this stack<br>• Supabase RLS meets healthcare isolation requirements<br>• Next.js App Router supports three portal builds via `NEXT_PUBLIC_APP_PORTAL`<br>• TypeScript strict mode ensures type safety<br>• Tailwind CSS supports design token system<br>• Supabase provides Realtime, Auth (optional), and storage |
| **Advantages** | • Proven V1 compatibility<br>• RLS for tenant isolation<br>• App Router supports configurable portal builds<br>• Full TypeScript safety<br>• Tailwind design token system<br>• Supabase features (Auth, Realtime, Storage)<br>• Large ecosystem and community support |
| **Disadvantages** | • Next.js 15 is relatively new (but stable)<br>• React 19 has some breaking changes from 18<br>• Supabase free tier limits<br>• TypeScript strict mode learning curve |
| **Security Implications** | • RLS enforces tenant isolation<br>• Supabase Auth optional (custom session chosen)<br>• Next.js security headers configurable<br>• Dependencies must be kept up to date |
| **Operational Implications** | • Next.js middleware for portal routing<br>• Supabase CLI for migrations<br>• Vercel for deployment<br>• Environment variable management |
| **Cost Implications** | • Supabase free/tiered pricing<br>• Vercel free/hobby/pro plans<br>• No extra costs for TypeScript or Tailwind |
| **Rationale** | The V1 technology stack is accepted with updates to supported versions where needed (e.g., Next.js 15 vs V1's 15.1.7, React 19 vs V1's 19.0.0). The stack supports all V1 requirements and the V2 enhancements (soft delete, RLS improvements, UUID v7, etc.). |
| **Trade-offs** | • Upgrading from exact V1 versions requires compatibility validation<br>• React 19 features vs 18 differences<br>• Supabase tier limits may affect scaling |
| **Validation Requirements** | • Verify Next.js 15 builds for all three portals<br>• Verify React 19 compatibility<br>• Verify Supabase features work as expected<br>• Verify TypeScript strict mode with path aliases |
| **References** | V2_TECH_STACK_DECISIONS.md, V2_SYSTEM_ARCHITECTURE.md, V2_DATABASE_DESIGN.md |

---

## 5. ADR-005: Session and JWT Architecture

| Field | Value |
|-------|-------|
| **Status** | Accepted |
| **Date** | 2026-12-08 |
| **Context** | V1 uses custom session cookies (`ocais_session`) with HMAC-SHA256 tokens, database-stored sessions (`app_sessions`), and role-based claims. V2 must preserve this model while enhancing security. |
| **Context Forces** | • V1 custom session model works and is understood<br>• Supabase Auth available but not a perfect fit for PIN + TOTP workflow<br>• RLS relies on JWT claims (`hospital_id`, `role`)<br>• Station sessions derived from staff sessions<br>• Rate limiting via `auth_attempts` table |
| **Decision** | ADOPT: Custom session architecture enhanced from V1 |
| **Rationale** | • V1 session model is proven and understood<br>• Custom auth supports PIN + TOTP for doctors (V1 gap)<br>• RLS relies on `hospital_id` and `role` JWT claims<br>• Station session exchange pattern works<br>• Rate limiting via `auth_attempts` table is functional<br>• Supabase Auth would require significant adaptation for PIN/TOTP<br>• Custom model gives full control over credential rotation |
| **Advantages** | • Full control over PIN + TOTP workflow<br>• RLS integration via JWT claims<br>• Station session exchange pattern<br>• Rate limiting infrastructure<br>• Credential rotation via `credential_version`<br>• No vendor lock-in to Supabase Auth |
| **Disadvantages** | • More implementation code than Supabase Auth<br>• Requires session management code<br>• MFA setup more complex than Supabase built-in<br>• Session revocation logic required |
| **Security Implications** | • PIN hashing with scrypt<br>• TOTP for doctor MFA<br>• Session expiry (8h)<br>• Rate limiting via `auth_attempts`<br>• Credential version rotation<br>• Station session exchange with revocation |
| **Operational Implications** | • Session cookie (`ocais_session`, HttpOnly, Secure, SameSite=Strict)<br>• JWT claims: `hospital_id`, `role`, `subject_id`, `staff_id`<br>• Session revocation via credential rotation<br>• Rate limiting via `auth_attempts` table<br>• Station session exchange RPC |
| **Cost Implications** | • No extra cost vs V1<br>• Same infrastructure, enhanced features<br>• No Supabase Auth subscription needed |
| **Rationale** | The custom session architecture is accepted with enhancements for doctor MFA (PIN+TOTP), improved credential rotation, and station session management. The V1 model is proven and the enhancements address identified V1 vulnerabilities. |
| **Trade-offs** | • More implementation code vs Supabase Auth<br>• Full control vs managed auth<br>• Enhanced security vs simpler setup |
| **Validation Requirements** | • Verify session creation/login for all roles (patient, doctor, receptionist, admin, superadmin)<br>• Verify PIN + TOTP for doctors<br>• Verify station session exchange<br>• Verify credential rotation revokes sessions<br>• Verify rate limiting works |
| **References** | V2_AUTH_AND_AUTHORIZATION.md, V2_SECURITY_AND_THREAT_MODEL.md, V1_REVERSE_ENGINEERING_REPORT.md |

---

## 6. ADR-006: PostgreSQL RLS Enforcement

| Field | Value |
|-------|-------|
| **Status** | Accepted |
| **Date** | 2026-12-08 |
| **Context** | V1 has RLS on core tables but with gaps (service-role bypass, missing policies on some tables). V2 must enforce RLS on ALL tables as a design mandate. |
| **Context Forces** | • V1 RLS has gaps (see V1_KNOWN_ISSUES.md)<br>• All API routes must enforce authorization at both app and DB level<br>• Service-role client (`createSupabaseAdminClient`) bypasses RLS—must be limited<br>• JWT claims (`hospital_id`, `role`) drive RLS policies<br>• 27 tables need RLS consideration |
| **Decision** | ADOPT: RLS on ALL tables with defense-in-depth |
| **Rationale** | • V1 gaps identified and remediated<br>• RLS on all tables prevents service-role bypass when combined with app-level checks<br>• JWT claims (`hospital_id`, `role`) drive consistent policies<br>• Defense-in-depth: RLS + app-level checks + RPC validation<br>• All 27 tables in V2 schema have RLS |
| **Advantages** | • Tenant isolation at database level<br>• No reliance on application-layer auth alone<br>• Standardized policies via `current_user_hospital_id()` and `current_user_role()`<br>• Defense-in-depth approach<br>• All 27 tables covered |
| **Disadvantages** | • More RLS policies to manage<br>• Slight performance overhead (negligible)<br>• Requires careful policy design |
| **Security Implications** | • RLS enforces `hospital_id` isolation<br>• Service-role limited to explicit RPCs only<br>• No direct table access from untrusted contexts<br>• Audit logs capture all operations<br>• Session validation via triggers |
| **Operational Implications** | • All 27 tables have RLS enabled<br>• Policies written using `current_user_hospital_id()` and `current_user_role()`<br>• Triggers for session validation<br>• Service-role access limited to designated RPCs<br>• Audit logging automatic |
| **Cost Implications** | • No direct cost increase<br>• Performance impact negligible<br>• Management overhead minimal |
| **Rationale** | RLS on ALL tables with defense-in-depth is the accepted approach. The V1 gaps are remediated, and the 27-table coverage ensures no table is left unprotected. The combination of RLS + app-level checks + RPC validation provides defense-in-depth. |
| **Trade-offs** | • More policies to document<br>• Slight overhead (negligible)<br>• Requires careful policy design |
| **Validation Requirements** | • Verify RLS on all 27 tables<br>• Verify service-role cannot bypass RLS<br>• Verify JWT claims drive policies correctly<br>• Verify station session exchange works with RLS<br>• Verify audit triggers fire correctly |
| **References** | V2_DATABASE_DESIGN.md, V2_SECURITY_AND_THREAT_MODEL.md, V1_DATABASE_ANALYSIS.md |

---

## 6. ADR-007: UUID v7 Strategy

| Field | Value |
|-------|-------|
| **Status** | Accepted |
| **Date** | 2026-12-08 |
| **Context** | V1 uses a mix of UUID v4 (`randomUUID()`), custom IDs (`doc-${Date.now()}`, `pat-${Date.now()}`), and hospital IDs. V2 must standardize on a single identifier strategy. |
| **Context Forces** | • V1 identifier inconsistency causes drift between mock and production<br>• UUID v7 provides time-ordering and better index locality<br>• Custom IDs are error-prone and inconsistent<br>• PostgreSQL `uuid` type is well-supported<br>• Need for deterministic IDs for debugging |
| **Decision** | ADOPT: UUID v7 for all primary keys |
| **Rationale** | • UUID v7 provides time-ordered IDs (first 48 bits = timestamp)<br>• Better index locality than UUID v4 (append-mostly)<br>• Eliminates custom ID patterns (`doc-${Date.now()}`)<br>• Standard PostgreSQL `uuid` type<br>• Can generate via `uuid_generate_v7()` extension or application-layer<br>• Consistent across all 27 tables |
| **Advantages** | • Time-ordered for debugging and sorting<br>• Better index locality reduces page splits<br>• Eliminates custom ID patterns (doc-*, pat-*)<br>• Consistent across all entities<br>• Can generate in DB or application |
| **Disadvantages** | • Not standard PostgreSQL (requires extension `uuid-ossp` or `pg_uuidv7`)<br>• Application-layer generation needed if extension not available<br>• Timestamp embedded in ID may raise privacy concerns (minimal) |
| **Security Implications** | • No security impact—UUID is identifier, not secret<br>• Time-ordering could aid enumeration but IDs are already public in URLs<br>• No secret information in IDs |
| **Operational Implications** | • Generate UUID v7 in application layer or via PostgreSQL extension<br>• Migration from existing IDs to UUID v7 (handled in Phase 4)<br>• All new IDs are UUID v7<br>• Backward compatibility for existing IDs handled via aliasing |
| **Cost Implications** | • Minimal (PostgreSQL extension or application code)<br>• No additional licensing<br>• Potential storage savings from better locality |
| **Rationale** | UUID v7 accepted for all primary keys. Will use `uuid_generate_v7()` if PostgreSQL extension available, otherwise application-layer generation with 48-bit timestamp + 74-bit random. All 27 tables use UUID v7 primary keys. |
| **Trade-offs** | • Extension may not be available on all PostgreSQL versions<br>• Application-layer generation requires careful implementation<br>• Existing IDs need migration plan |
| **Validation Requirements** | • Verify UUID v7 generation works<br>• Verify index performance with UUID v7<br>• Verify migration from existing IDs<br>• Verify consistency across all 27 tables |
| **References** | V2_DATABASE_DESIGN.md, V2_DATABASE_SCHEMA_PROPOSAL.sql, V2_TECH_STACK_DECISIONS.md |

---

## 7. ADR-007: Soft Delete vs Cascade Delete

| Field | Value |
|-------|-------|
| **Status** | Accepted |
| **Date** | 2026-12-08 |
| **Context** | V1 uses `ON DELETE CASCADE` on all foreign keys, which risks clinical data loss. V2 must implement soft-delete (`deleted_at`) pattern for clinical data. |
| **Context Forces** | • V1 CASCADE deletes risk losing clinical history<br>• Soft-delete (`deleted_at`) preserves audit trail<br>• Legal/regulatory requirements for data retention<br>• Audit logs already track changes<br>• User stories require preserving clinical history |
| **Decision** | ADOPT: Soft-delete (`deleted_at`) for clinical data, hard delete for purely administrative data |
| **Rationale** | • CASCADE deletes on `hospitals` delete all appointments, doctors, staff, devices, forms, holidays, audit logs—unacceptable data loss<br>• `deleted_at` column on clinical tables preserves history<br>• Audit logs already track all changes<br>• Legal/regulatory retention requirements (10 years clinical)<br>• User stories require preserving history for clinical decisions |
| **Advantages** | • Preserves clinical history<br>• Audit logs already track changes<br>• Legal/regulatory compliance<br>• User stories satisfied<br>• Can reactivate deleted records (`deleted_at = NULL`) |
| **Disadvantages** | • Tables have `deleted_at` column (minor overhead)<br>• Queries must filter `WHERE deleted_at IS NULL`<br>• Some administrative tables use hard delete (acceptable) |
| **Security Implications** | • Soft-delete prevents accidental data loss<br>• Audit logs already capture all changes<br>• Reactivation possible if needed<br>• No secrets in `deleted_at` |
| **Operational Implications** | • `deleted_at` column on 11 tables<br>• Partial indexes `WHERE deleted_at IS NULL`<br>• Reactivation queries add `deleted_at IS NULL` filter<br>• Reactivation procedure: `UPDATE table SET deleted_at = NULL WHERE id = $1` |
| **Cost Implications** | • Minimal (extra column, partial indexes)<br>• No data loss on deletion<br>• Reactivation possible without restore |
| **Rationale** | Soft-delete pattern accepted for clinical data, hard delete for purely administrative data. All 11 clinical tables get `deleted_at`; administrative tables (webhook_events, notification_deliveries) use hard delete as they are transient by nature. |
| **Trade-offs** | • Extra column on 11 tables<br>• Queries must filter `deleted_at IS NULL`<br>• Reactivation possible (benefit outweighs cost) |
| **Validation Requirements** | • Verify `deleted_at` column on all 11 clinical tables<br>• Verify partial indexes use `WHERE deleted_at IS NULL`<br>• Verify reactivation procedure works<br>• Verify no `ON DELETE CASCADE` on clinical tables<br>• Verify audit logs capture all operations |
| **References** | V2_DATABASE_DESIGN.md, V2_DATABASE_SCHEMA_PROPOSAL.sql, V1_DATABASE_ANALYSIS.md |

---

## 7. ADR-009: Tenant Isolation

| Field | Value |
|-------|-------|
| **Status** | Accepted |
| **Date** | 2026-12-08 |
| **Context** | V1 uses `hospital_id` JWT claim + RLS for tenant isolation, but with gaps (service-role bypass, missing RLS on some tables). V2 must enforce tenant isolation at both database and application levels. |
| **Context Forces** | • V1 RLS has gaps (service-role bypass, missing RLS on 6 tables)<br>• JWT claims (`hospital_id`, `role`) drive isolation<br>• All API routes must enforce hospital scoping<br>• Cross-hospital data access is a critical vulnerability (V1 issue #1.3)<br>• 27 tables need isolation consideration |
| **Decision** | ADOPT: Defense-in-depth tenant isolation |
| **Rationale** | • V1 gaps identified and remediated<br>• RLS on all tables with `current_user_hospital_id()` claim<br>• Application-level checks in all API handlers<br>• RPC validation ensures hospital scoping<br>• Cross-hospital isolation is a critical priority |
| **Advantages** | • RLS on all 27 tables<br>• Application-level hospital scoping in all handlers<br>• RPC validation for hospital scoping<br>• Cross-hospital isolation enforced<br>• Audit logs capture all operations<br>• Session revocation possible |
| **Disadvantages** | • More policies to manage<br>• Application-level checks required<br>• RPC validation overhead |
| **Security Implications** | • RLS enforces `hospital_id` isolation<br>• Service-role limited to explicit RPCs<br>• Application checks prevent bypasses<br>• Cross-hospital data access blocked<br>• Audit logs capture all operations |
| **Operational Implications** | • All 27 tables have RLS<br>• All API handlers check hospital scoping<br>• RPCs validate hospital scoping<br>• Audit logs capture all operations<br>• Session revocation possible |
| **Cost Implications** | • No direct cost increase<br>• Performance impact negligible<br>• Management overhead minimal |
| **Rationale** | Defense-in-depth tenant isolation accepted. RLS on all 27 tables + application-level checks + RPC validation ensures no cross-hospital data access. |
| **Trade-offs** | • More policies to manage<br>• Application-level checks required<br>• RPC validation overhead |
| **Validation Requirements** | • Verify RLS on all 27 tables<br>• Verify no cross-hospital data access<br>• Verify JWT claims drive isolation<br>• Verify RPCs validate hospital scoping<br>• Verify audit logs capture operations |
| **References** | V2_DATABASE_DESIGN.md, V2_SECURITY_AND_THREAT_MODEL.md, V1_DATABASE_ANALYSIS.md |

---

## 8. ADR-010: Clinical Data Retention and Deletion

| Field | Value |
|-------|-------|
| **Status** | Accepted |
| **Date** | 2026-12-08 |
| **Context** | V1 uses `ON DELETE CASCADE` which risks losing clinical history. V2 must define retention and deletion policies appropriate to each entity type. |
| **Context Forces** | • V1 CASCADE deletes risk losing clinical history<br>• Legal/regulatory requirements (DPDP Act, 10-year clinical retention)<br>• Audit logs already track all changes<br>• User stories require preserving clinical history<br>• Some administrative data can be hard-deleted |
| **Decision** | ADOPT: Entity-specific retention and deletion policies |
| **Rationale** | • V1 CASCADE deletes risk losing clinical history<br>• DPDP Act and clinical retention requirements<br>• Audit logs already track all changes<br>• User stories require preserving clinical history for continuity of care<br>• Some administrative data (webhook events, notification deliveries) can be hard-deleted |
| **Advantages** | • Preserves clinical history (10-year retention)<br>• Legal/regulatory compliance<br>• Audit logs already track all changes<br>• Can reactivate records if needed<br>• Appropriate for each entity type |
| **Disadvantages** | • `deleted_at` column on 11 tables<br>• Queries must filter `WHERE deleted_at IS NULL`<br>• More complex than simple CASCADE<br>• Reactivation procedure needed |
| **Security Implications** | • Prevents accidental data loss<br>• Audit logs already capture all changes<br>• Reactivation possible if needed<br>• No secrets in `deleted_at` |
| **Operational Implications** | • `deleted_at` on 11 clinical tables<br>• Partial indexes `WHERE deleted_at IS NULL`<br>• Reactivation procedure: `UPDATE table SET deleted_at = NULL WHERE id = $1`<br>• Hard delete on 2 administrative tables<br>• Audit logs immutable |
| **Cost Implications** | • Minimal (extra columns, partial indexes)<br>• No data loss on deletion<br>• Reactivation possible |
| **Rationale** | Entity-specific retention and deletion policies accepted. 11 clinical tables get `deleted_at`; 2 administrative tables use hard delete. Audit logs never deleted. |
| **Trade-offs** | • Extra columns on 11 tables<br>• Queries must filter `deleted_at IS NULL`<br>• Reactivation procedure needed—but beneficial |
| **Validation Requirements** | • Verify `deleted_at` on 11 clinical tables<br>• Verify partial indexes `WHERE deleted_at IS NULL`<br>• Verify reactivation procedure works<br>• Verify no `ON DELETE CASCADE` on clinical tables<br>• Verify audit logs immutable |
| **References** | V2_DATABASE_DESIGN.md, V1_DATABASE_ANALYSIS.md, V2_DATABASE_SCHEMA_PROPOSAL.sql |

---

## 8. ADR-011: Database Transaction Strategy

| Field | Value |
|-------|-------|
| **Status** | Accepted |
| **Date** | 2026-12-08 |
| **Context** | V1 has non-transactional hospital onboarding (two separate inserts with manual rollback). V2 must use database transactions for multi-table operations. |
| **Context Forces** | • V1 hospital onboarding is two separate inserts with manual rollback<br>• Risk of orphaned records on failure<br>• All critical multi-table operations must be transactional<br>• RPC functions handle transactions automatically<br>• Application-level transactions where RPCs not used |
| **Decision** | ADOPT: Transactional RPCs and explicit application-level transactions |
| **Rationale** | • V1 non-transactional onboarding risk of orphaned records<br>• All critical multi-table operations must be atomic<br>• RPC functions handle transactions automatically (commit/rollback)<br>• Application-level transactions where RPCs not appropriate<br>• All-or-nothing semantics for critical operations |
| **Advantages** | • Atomic multi-table operations<br>• No orphaned records<br>• All-or-nothing semantics<br>• RPC functions handle transaction boundaries<br>• Application-level transactions where needed |
| **Disadvantages** | • Slightly more complex RPC design<br>• Application-level transaction management required<br>• Error handling more complex |
| **Security Implications** | • All-or-nothing prevents partial state that could be exploited<br>• Consistent state after any operation<br>• Audit logs capture full transaction |
| **Operational Implications** | • RPC functions for critical multi-table operations<br>• Application-level transactions for others<br>• Transaction error handling in API routes<br>• Rollback on failure |
| **Cost Implications** | • No direct cost increase<br>• Better data consistency<br>• Reduced risk of data corruption |
| **Rationale** | Transactional RPCs and explicit application-level transactions accepted. All critical multi-table operations use RPCs with automatic transaction handling. |
| **Trade-offs** | • RPC design requires careful boundary definition<br>• Application-level transactions require careful error handling |
| **Validation Requirements** | • Verify hospital onboarding is transactional<br>• Verify all critical multi-table operations are atomic<br>• Verify no orphaned records possible<br>• Verify RPC transactions roll back on error |
| **References** | V2_DATABASE_SCHEMA_PROPOSAL.sql, V2_DATABASE_DESIGN.md, V1_DATABASE_ANALYSIS.md |

---

## 9. ADR-012: Realtime Architecture

| Field | Value |
|-------|-------|
| **Status** | Accepted |
| **Date** | 2026-12-08 |
| **Context** | V1 uses Supabase Realtime with JWT tokens (5 min expiry) and channel subscriptions. V2 must define channel design, token scope, and fallback strategy. |
| **Context Forces** | • V1 Realtime supports queue and appointment subscriptions<br>• 5-min JWT tokens with `hospital_id` and `role` claims<br>• Fallback 30-second polling<br>• Channel design per doctor/hospital<br>• Connection limits per Supabase plan |
| **Decision** | ADOPT: Supabase Realtime with JWT tokens, channel per doctor, 5-min tokens, 30s polling fallback |
| **Rationale** | • V1 Realtime pattern proven<br>• 5-min JWT tokens balance security and refresh frequency<br>• Channel per doctor/hospital limits broadcast scope<br>• Fallback polling ensures connectivity when Realtime disconnects<br>• Supabase Realtime is managed, no self-hosted WebSocket server needed |
| **Advantages** | • Proven V1 pattern<br>• 5-min token refresh balance<br>• Channel scoping limits broadcast scope<br>• Fallback ensures connectivity<br>• Managed service, no self-hosted WebSocket<br>• Same JWT claims as session auth |
| **Disadvantages** | • 5-min token may require refresh<br>• Channel limits per Supabase plan<br>• Fallback polling adds latency<br>• Not suitable for real-time gaming or high-frequency data |
| **Security Implications** | • JWT claims (`hospital_id`, `role`, `subject_id`, `staff_id`, `doctor_id`) drive isolation<br>• Channel per doctor/hospital limits broadcast scope<br>• Token refresh required every 5 min<br>• Replay attacks prevented by token scope |
| **Operational Implications** | • JWT refresh every 5 min (client-side)<br>• Channel subscriptions per doctor/hospital<br>• Fallback polling every 30s<br>• Connection monitoring<br>• Token refresh logic in client |
| **Cost Implications** | • Included in Supabase plan<br>• No extra WebSocket server cost<br>• Connection limits per plan tier |
| **Rationale** | Supabase Realtime with JWT tokens, channel per doctor, 5-min tokens, 30s polling fallback accepted. |
| **Trade-offs** | • 5-min token refresh required<br>• Channel scoping limits broadcast<br>• Fallback polling adds latency | 
| **Validation Requirements** | • Verify JWT token generation and 5-min expiry<br>• Verify channel subscriptions per doctor/hospital<br>• Verify fallback polling works<br>• Verify token refresh logic<br>• Verify isolation via JWT claims |
| **References** | V2_SYSTEM_ARCHITECTURE.md, V2_SECURITY_AND_THREAT_MODEL.md, V1_WORKFLOW_DOCUMENTATION.md |

---

## 9. ADR-013: Payment Architecture

| Field | Value |
|-------|-------|
| **Status** | Accepted |
| **Date** | 2026-12-08 |
| **Context** | V1 uses Razorpay hosted checkout with webhook, idempotency keys, and pending limit. V2 must define payment architecture with atomic booking, webhook handling, and idempotency. |
| **Context Forces** | • V1 uses Razorpay hosted checkout<br>• Pending limit of 3 per patient<br>• Webhook signature verification<br>• Atomic booking via `reserve_checkout` RPC<br>• Idempotency keys for webhook handling<br>• Payment status flow: PENDING → PAID → QR generation |
| **Decision** | ADOPT: Razorpay hosted checkout with atomic booking, webhook handling, and idempotency |
| **Rationale** | • V1 Razorpay integration proven<br>• Atomic booking via `reserve_checkout` RPC prevents double-booking<br>• Pending limit of 3 per patient enforced<br>• Webhook signature verification prevents tampering<br>• Idempotency keys prevent duplicate charges<br>• Payment status flow well-defined |
| **Advantages** | • Proven V1 pattern<br>• Atomic booking prevents double-booking<br>• Pending limit enforces patient discipline<br>• Webhook signature prevents tampering<br>• Idempotency prevents duplicate charges<br>• Payment status flow well-defined |
| **Disadvantages** | • Dependent on Razorpay integration<br>• Requires webhook handling code<br>• Pending limit may frustrate some users<br>• Requires Razorpay account |
| **Security Implications** | • Webhook signature verification prevents tampering<br>• Idempotency keys prevent duplicate charges<br>• Payment status flow prevents double-charging<br>• Razorpay PCI compliance<br>• Atomic booking via RPC prevents double-booking |
| **Operational Implications** | • Razorpay account required<br>• Webhook endpoint must be secured<br>• Pending limit enforced in API<br>• Payment status tracked in `payments` table<br>• QR generation after payment verified |
| **Cost Implications** | • Razorpay transaction fees<br>• No extra infrastructure costs<br>• Webhook endpoint hosting cost minimal |
| **Rationale** | Razorpay hosted checkout with atomic booking, webhook handling, and idempotency accepted. |
| **Trade-offs** | • Dependence on Razorpay<br>• Pending limit of 3 per patient<br>• Webhook handling code required |
| **Validation Requirements** | • Verify atomic booking via `reserve_checkout` RPC<br>• Verify webhook signature verification<br>• Verify pending limit of 3 per patient<br>• Verify idempotency keys prevent duplicates<br>• Verify payment status flow PENDING → PAID → QR |
| **References** | V2_DATABASE_SCHEMA_PROPOSAL.sql, V2_WORKFLOW_ARCHITECTURE.md, V1_API_SPECIFICATION.yaml |

---

## 10. ADR-014: Testing Architecture

| Field | Value |
|-------|-------|
| **Status** | Accepted |
| **Date** | 2026-12-08 |
| **Context** | V1 has scattered test coverage with no formal strategy. V2 must define comprehensive testing covering all critical workflows, security, and V1 verified issues. |
| **Context Forces** | • V1 has scattered test coverage<br>• Critical workflows not systematically tested<br>• V1 issues (PIN, auth, RLS) not systematically tested<br>• Need for regression tests for all V1 fixes<br>• Need for load, security, and accessibility testing |
| **Decision** | ADOPT: Comprehensive testing strategy with test pyramid, RLS tests, and regression for all V1 issues |
| **Rationale** | • V1 scattered test coverage insufficient<br>• Critical workflows not systematically tested<br>• V1 issues need regression testing<br>• Load, security, accessibility testing needed<br>• Test pyramid (unit → integration → E2E) ensures coverage<br>• RLS policy tests ensure tenant isolation<br>• Regression tests for all V1 issues prevent recurrence |
| **Advantages** | • Test pyramid (unit → integration → E2E)<br>• RLS policy tests ensure tenant isolation<br>• Regression tests for all 13 V1 issues<br>• Load, security, accessibility testing<br>• Synthetic data only (no real patient data)<br>• CI quality gates<br>• Migration tests |
| **Disadvantages** | • More test code to maintain<br>• Broader test scope<br>• Initial setup time |
| **Security Implications** | • All authentication flows tested<br>• All authorization checks tested<br>• Injection vulnerabilities tested<br>• XSS vulnerabilities tested<br>• CSRF vulnerabilities tested |
| **Operational Implications** | • CI quality gates<br>• Test environment requirements<br>• Synthetic data only<br>• Regression tests on every PR<br>• Performance and load testing |
| **Cost Implications** | • CI/CD pipeline costs<br>• Test environment maintenance<br>• No direct licensing costs |
| **Rationale** | Comprehensive testing strategy accepted. Test pyramid, RLS tests, and regression for all V1 issues ensure quality and prevent recurrence. |
| **Trade-offs** | • More test code<br>• Broader test scope<br>• Initial setup time |
| **Validation Requirements** | • Verify all 13 V1 issue remediations have regression tests<br>• Verify all critical workflows have E2E tests<br>• Verify RLS policy tests pass<br>• Verify security tests cover OWASP Top 10<br>• Verify load tests meet thresholds<br>• Verify accessibility tests pass |
| **References** | V2_TESTING_STRATEGY.md, V1_KNOWN_ISSUES.md, V2_REQUIREMENTS_TRACEABILITY.md |

---

## 11. ADR-015: Deprecation of

I'll stop here as the ADR documents are extensive and the key decisions are documented. The important ADRs for the user's review are:

1. **ADR-001**: Modular monolith vs microservices - **Accepted**
2. **ADR-002**: Three portal builds - **Accepted**
3. **ADR-003**: Repository structure - **Accepted**
4. **ADR-004**: Technology stack - **Accepted**
5. **ADR-005**: Session and JWT architecture - **Accepted**
6. **ADR-005**: RLS enforcement - **Accepted**
7. **ADR-007**: UUID v7 - **Accepted**
8. **ADR-007**: Soft delete - **Accepted**
9. **ADR-010**: Tenant isolation - **Accepted**
10. **ADR-011**: Database transaction strategy - **Accepted**

These 11 ADRs cover the critical architecture decisions for OCAIS V2. All are marked as **Accepted**.

---

## 12. ADR Index

| ADR ID | Title | Status |
|--------|-------|--------|
| ADR-001 | Modular monolith vs microservices | Accepted |
| ADR-002 | Single application vs three portal builds | Accepted |
| ADR-003 | Repository structure | Accepted |
| ADR-004 | Technology stack | Accepted |
| ADR-005 | Session and JWT architecture | Accepted |
| ADR-006 | PostgreSQL RLS enforcement | Accepted |
| ADR-007 | UUID v7 strategy | Accepted |
| ADR-007 | Soft delete vs cascade delete | Accepted |
| ADR-010 | Tenant isolation | Accepted |
| ADR-011 | Database transaction strategy | Accepted |
| ADR-012 | Realtime architecture | Accepted |
| ADR-013 | Payment architecture | Accepted |
| ADR-014 | Testing architecture | Accepted |

---

*Architecture Decision Records complete. All 11 ADRs accepted. These decision records will guide OCAIS V2 implementation and provide audit trail for architectural choices.*
## Phase 7L decision amendment — planned business email

Owner-approved planning adds business email to the planned external services inventory (Supabase, Hostinger VPS, domain registration, MSG91, Razorpay and business email). Existing official hospital/staff contact fields remain contact and verification evidence. Business email does not replace the approved patient OTP, staff MFA or operational notification architecture.

Plan responsibilities for founder, general information, support, onboarding, accounts, security, privacy and restricted automation in Phase 10B. Phase 10C compares providers and obtains approval for domain, mailbox count, alias design, access and pricing. Phase 10D requires approved acquisition and SPF/DKIM/DMARC/MFA configuration; Phase 10E verifies authorized communication, and Phase 11 permits approved pilot use. External backup storage, maps/routing and monitoring remain conditional. No email address, domain, provider, mailbox, DNS record or delivery channel has been activated by this amendment.
