# V2 Foundation Decisions

## Overview
This document records all foundation-level architectural decisions made during Phase 3 of OCAIS V2 development.

---

## 1. Portal Architecture

### Decision: 5 Portal Builds from Single Codebase
**Status:** ✅ Approved

**Decision:** Single Next.js codebase with 5 portal builds controlled by `NEXT_PUBLIC_APP_PORTAL` environment variable.

| Portal | Path | Port | Build Env Var |
|--------|------|------|---------------|
| Patient Portal | `/patient` | 3000 | `patient` |
| Hospital Staff Portal | `/dashboard` | 3001 | `hospital` |
| Admin Portal | `/admin` | 3002 | `admin` |
| Display Kiosk | `/display/[doctorId]` | 3003 | `display` |
| Scan Kiosk | `/scan/[doctorId]` | 3004 | `scan` |

**Rationale:**
- Single codebase, shared business logic
- Separate origins for cookie isolation (CSP, CORS)
- V1 proven pattern with 3 builds; extended to 5
- Each portal builds as independent Next.js app with unique origin

**Shared Code:**
- `packages/shared` - Types, constants, utilities
- `packages/ui` - Design system components
- `packages/shared` (apps/shared) - Next.js shared config

---

## 2. Repository Structure

### Decision: pnpm Workspaces Monorepo
**Status:** ✅ Approved

**Structure:**
```
ocaise-v2/
├── packages/
│   ├── shared/          # Types, constants, utils
│   ├── database/        # DB client, repositories
│   ├── auth/            # Session, credentials, middleware
│   ├── ui/              # Design system components
│   ├── api/             # API route handlers
│   ├── notifications/   # Notification adapters
│   ├── payments/        # Payment adapters
│   └── realtime/        # Realtime client utilities
├── apps/
│   ├── patient/         # Patient portal (port 3000)
│   ├── hospital/        # Hospital portal (port 3001)
│   ├── admin/           # Admin portal (port 3002)
│   ├── display/         # Display kiosk (port 3003)
│   ├── scan/            # Scan kiosk (port 3004)
│   └── shared/          # Shared Next.js config
```

**Rationale:**
- Single Git history, shared dependencies via pnpm workspaces
- TypeScript path aliases resolve from root (`@ocaise/*`)
- Independent portal builds with shared dependencies
- Independent origins and deployable portal builds; [HOST-001](../phase-2/HOST_001_ARCHITECTURE_AMENDMENT.md) selects Hostinger and proposes separate private application containers, not separate hosting projects per portal.

---

## 3. Technology Stack Versions

### Decision: Approved Versions
**Status:** ✅ Approved

| Technology | Version | Status |
|------------|---------|--------|
| Node.js | 20.x LTS | ✅ Approved |
| pnpm | 9.x | ✅ Approved |
| Next.js | 15.x (App Router) | ✅ Approved |
| React | 19.x | ✅ Approved |
| TypeScript | 5.5.x (strict) | ✅ Approved |
| Tailwind CSS | 3.4.x | ✅ Approved |
| Supabase | 2.x (managed) | ✅ Approved |
| Zod | 3.22+ | ✅ Approved |
| Vitest | 2.x | ✅ Approved |
| Playwright | 1.45+ | ✅ Approved |
| Turbo | 2.x | ✅ Approved |

**Rationale:**
- V1 successfully used this stack (Next.js 15.1.7, React 19, TS 5.7.3)
- All versions are current stable LTS as of Dec 2024
- Compatible with Supabase CLI 3.5.0
- Turbo 2.x for fast monorepo builds

---

## 4. Authentication Architecture

### Decision: Custom Session Auth + PIN/TOTP MFA
**Status:** ✅ Approved (User Decision)

**Approved MFA Requirements:**
- **Doctors:** Mandatory PIN (8-16 digits) + TOTP
- **Receptionists:** Mandatory PIN (8-16 digits) + TOTP
- **Hospital Admins:** Mandatory PIN (8-16 digits) + TOTP
- **Super Admins:** Mandatory PIN (12+ digits) + TOTP
- **Patients:** Optional MFA (OTP via SMS)
- **Scan/Display Devices:** Restricted device sessions via `exchange_station_session` RPC

**Architecture:**
- Custom session cookies (`ocais_session`) with HMAC-SHA256
- JWT claims for RLS: `hospital_id`, `role`, `subject_id`, `staff_id`
- Station sessions via `exchange_station_session` RPC (derives from staff session)
- PIN hashing: scrypt (N=16384, r=8, p=1, 64-byte output)
- Rate limiting via `auth_attempts` table + `allow_auth_attempt` RPC

**Camera Permissions:**
- Default: `camera=(), microphone=(), geolocation=()`
- Scan kiosk pages: Allow camera via `Permissions-Policy: camera=(self)`

---

## 5. Database Decisions

### Decision: UUID v7 for All Primary Keys
**Status:** ✅ Approved

**Rationale:**
- Time-ordered (48-bit timestamp + 74-bit random)
- Better index locality than UUID v4
- Eliminates custom ID patterns (`doc-${Date.now()}`)
- Use `uuid_generate_v7()` if extension available, else application-layer generation

### Decision: Soft Delete (`deleted_at`) for Clinical Data
**Status:** ✅ Approved

**Tables with soft delete (11 tables):**
`hospitals`, `doctors`, `patients`, `family_members`, `staff_accounts`, `appointments`, `prescriptions`, `payments`, `digital_forms`, `clinic_holidays`, `hospital_devices`

**Rationale:**
- V1 CASCADE deletes risked clinical history loss
- Legal/regulatory requirements (10-year clinical retention)
- Audit logs already track all changes
- Reactivation possible: `UPDATE table SET deleted_at = NULL WHERE id = $1`

**Hard delete (2 tables):**
`auth_attempts`, `webhook_events`, `notification_deliveries` (ephemeral by nature)

---

## 6. Authentication Architecture

### Decision: Custom Sessions + Supabase Realtime JWT
**Status:** ✅ Approved

**Session Model:**
- Cookie: `ocais_session` (HttpOnly, Secure, SameSite=Strict, 8h expiry)
- Token: 64-byte hex (HMAC-SHA256)
- Database: `app_sessions` table with credential version rotation
- Station sessions: Derived via `exchange_station_session` RPC

**Realtime Auth:**
- Short-lived JWT (5 min expiry) with claims: `hospital_id`, `role`, `subject_id`, `staff_id`, `doctor_id`
- Channel per doctor/hospital: `clinic_queue:doctor_id={id}`
- Fallback: 30-second polling

---

## 7. Technology Stack Final Selections

| Layer | Technology | Version | Rationale |
|-------|------------|---------|-----------|
| Runtime | Node.js | 20.x LTS | LTS, Supabase compatible |
| Package Manager | pnpm | 9.x | Workspaces, fast installs |
| Framework | Next.js | 15.x | App Router, portal builds |
| Language | TypeScript | 5.5.x strict | Type safety |
| UI Framework | React | 19.x | Latest stable |
| Styling | Tailwind CSS | 3.4.x | Design tokens, dark mode |
| Database | Supabase PostgreSQL | 2.x managed | RLS, Realtime, Auth |
| Validation | Zod | 3.22+ | Schema validation |
| Testing | Vitest + Playwright | Latest | Unit + E2E |
| Build | Turbo | 2.x | Monorepo builds |
| CI/CD | GitHub Actions | Latest | Native integration |

---

## 8. Security Decisions

| Decision | Implementation |
|----------|----------------|
| PIN Hashing | scrypt (N=16384, r=8, p=1, 64-byte) |
| Session Expiry | 8 hours (staff), 30 days (patients "remember me") |
| Rate Limiting | `auth_attempts` table + RPC |
| CSP | Comprehensive header in next.config.ts |
| RLS | Enabled on ALL 27 tables |
| Service Role | Limited to explicit RPCs only |
| PIN + TOTP | Mandatory for all staff/admin |
| CSP | `default-src 'self'; script-src 'self'; ...` |

---

## 9. Pending User Decisions

| Decision | Options | Recommended |
|----------|---------|-------------|
| MFA Scope | Doctors only vs All staff | **All staff** (approved) |
| Camera Permission | Restricted to scan kiosk | Approved |
| Multi-hospital Doctor | Phase 4 | Deferred |

---

## 10. Approval Status

| Decision Area | Status | Approved By |
|---------------|--------|-------------|
| Portal Architecture | ✅ | User |
| Repository Structure | ✅ | User |
| Technology Stack | ✅ | User |
| Authentication (MFA) | ✅ | User |
| Database Strategy | ✅ | User |
| Security Model | ✅ | User |
| Technology Stack | ✅ | User |

---

**Document Version:** 1.0
**Date:** 2026-12-08
**Next Review:** Phase 4 start