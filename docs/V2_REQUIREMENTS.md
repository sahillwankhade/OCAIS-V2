# V2 Requirements

## Overview

Requirements for OCAIS V2 based on the complete reverse engineering audit of V1. This document defines what must be preserved, what must be fixed, and what architecture decisions are needed for the rebuild.

---

## 1. Non-Functional Requirements

### 1.1 Independence Requirements (MANDATORY)
| Requirement | Description |
|-------------|-------------|
| REQ-NF-001 | Completely separate codebase in `C:\Users\Sahil\OCAIS-V2` |
| REQ-NF-002 | Independent Git repository with new history |
| REQ-NF-003 | New private GitHub repository `OCAIS-V2` |
| REQ-NF-004 | New Supabase project (separate from V1) |
| REQ-NF-005 | New PostgreSQL schema (no shared migrations) |
| REQ-NF-006 | New authentication implementation |
| REQ-NF-007 | New environment configuration (no shared secrets) |
| REQ-NF-008 | Independent deployment configuration |
| REQ-NF-009 | No V1 database credentials reused |
| REQ-NF-010 | No V1 authentication secrets reused |

### 1.2 Security Requirements (MANDATORY)
| Requirement | Description |
|-------------|-------------|
| REQ-SEC-001 | Secure authentication with session management |
| REQ-SEC-002 | Server-side authorization on every sensitive operation |
| REQ-SEC-003 | Role-based access control (RBAC) enforced server-side |
| REQ-SEC-004 | Hospital-level data isolation via RLS |
| REQ-SEC-005 | Database-level Row Level Security on all tables |
| REQ-SEC-006 | Secure session management with rotation |
| REQ-SEC-007 | PIN/password hashing with scrypt/Argon2 |
| REQ-SEC-008 | Input validation on all API endpoints |
| REQ-SEC-009 | Rate limiting on auth endpoints |
| REQ-SEC-010 | Audit logging for clinical operations |
| REQ-SEC-011 | Protection against IDOR and privilege escalation |
| REQ-SEC-012 | Protection against SQL injection (parameterized queries) |
| REQ-SEC-013 | Protection against XSS (CSP, sanitization) |
| REQ-SEC-014 | Safe error handling (no stack traces to client) |
| REQ-SEC-015 | Secure environment variable management |
| REQ-SEC-016 | No hardcoded production credentials |
| REQ-SEC-017 | No exposed credential hashes in API responses OR internal types |
| REQ-SEC-018 | All authorization checks use `await` |
| REQ-SEC-019 | Defense in depth: RLS + application checks (not service-role bypass) |
| REQ-SEC-020 | Content-Security-Policy headers |
| REQ-SEC-021 | Mock implementations completely unavailable in production |

### 1.3 Scalability & Performance Requirements
| Requirement | Description |
|-------------|-------------|
| REQ-PERF-001 | Database indexes for all query patterns |
| REQ-PERF-002 | Pagination on all list endpoints |
| REQ-PERF-003 | Connection pooling for database |
| REQ-PERF-004 | Caching strategy for reference data |
| REQ-PERF-005 | Background jobs for non-critical operations |
| REQ-PERF-006 | Efficient API design (avoid N+1 queries) |
| REQ-PERF-007 | Database transaction safety for multi-step ops |
| REQ-PERF-008 | Monitoring and logging infrastructure |
| REQ-PERF-009 | Horizontal scalability design |
| REQ-PERF-010 | Backup and recovery procedures |

### 1.4 Maintainability Requirements
| Requirement | Description |
|-------------|-------------|
| REQ-MAINT-001 | Modular architecture with clear boundaries |
| REQ-MAINT-002 | TypeScript strict mode throughout |
| REQ-MAINT-003 | Comprehensive test coverage (unit, integration, E2E) |
| REQ-MAINT-004 | Migration versioning with rollback capability |
| REQ-MAINT-005 | Documentation for all architectural decisions |
| REQ-MAINT-006 | Consistent code style and patterns |
| REQ-MAINT-007 | Single source of truth for schema (no mock/prod drift) |

---

## 2. Functional Requirements (Feature Parity)

### 2.1 Patient Portal (MUST Preserve)
| Req ID | Feature | V1 Reference | Notes |
|--------|---------|--------------|-------|
| REQ-F-PAT-001 | Phone/OTP authentication | `/patient/login` | SMS via adapter |
| REQ-F-PAT-002 | New patient registration | Profile creation step | DPDP consent required |
| REQ-F-PAT-003 | Doctor search & discovery | `/patient/search` | By name, specialty, city |
| REQ-F-PAT-004 | Live queue booking | `/patient/book/[doctorId]` | Next available token |
| REQ-F-PAT-005 | Family member booking | Family member selection | Spouse, child, parent |
| REQ-F-PAT-006 | Booking fee payment | Razorpay integration | ₹20 fee |
| REQ-F-PAT-007 | WhatsApp/SMS confirmation | Notification adapters | Token, QR link |
| REQ-F-PAT-008 | Live queue tracking | `/patient/queue/[id]` | 30s polling + realtime |
| REQ-F-PAT-009 | Leave-home-by time | Travel estimate + buffer | Google Maps adapter |
| REQ-F-PAT-010 | QR code for check-in | HMAC-signed payload | Cabin scan verification |
| REQ-F-PAT-011 | Appointment history | `/patient/appointments` | Upcoming/Past/Cancelled |
| REQ-F-PAT-012 | Profile management | `/patient/profile` | Name, age, gender, blood |
| REQ-F-PAT-013 | Family member management | Add/view dependents | |
| REQ-F-PAT-014 | Digital forms | Consent, medical history | |
| REQ-F-PAT-015 | Multi-language (EN/HI/MR) | i18n context | All patient-facing text |
| REQ-F-PAT-016 | Walk-in claiming | `/patient/profile` | Link receipt to account |

### 2.2 Hospital Portal (MUST Preserve)
| Req ID | Feature | V1 Reference | Notes |
|--------|---------|--------------|-------|
| REQ-F-HOS-001 | Staff login with hospital selection | `/hospital/login` | Search + dropdown |
| REQ-F-HOS-002 | Role-based access (Dr/Recep/Admin) | Session role claim | Server-enforced |
| REQ-F-HOS-003 | PIN authentication | 6-16 digits, scrypt | Rate limited |
| REQ-F-HOS-004 | Dashboard KPIs | `/dashboard` | Real-time metrics |
| REQ-F-HOS-005 | Doctor queue table | `/dashboard` | Current/next/waiting |
| REQ-F-HOS-006 | Device heartbeat monitoring | `/api/dashboard/devices` | Scan/Display status |
| REQ-F-HOS-007 | Walk-in registration | `/dashboard/reception` | Receptionist only |
| REQ-F-HOS-008 | Patient check-in | QR or manual | |
| REQ-F-HOS-009 | Walk-in linking | Link to existing patient | |
| REQ-F-HOS-010 | Doctor console | `/dashboard/consultation` | Doctor only |
| REQ-F-HOS-011 | State transitions | CHECKED_IN→IN_CONSULT→COMPLETED | Validated server-side |
| REQ-F-HOS-012 | Auto-complete on scan | Previous patient completes | |
| REQ-F-HOS-013 | Consultation timer | Actual duration tracking | |
| REQ-F-HOS-014 | Prescription entry | Diagnosis, meds, advice | Structured data |
| REQ-F-HOS-015 | Skip/No-show actions | Patient state management | |
| REQ-F-HOS-016 | Doctor pause/delay | Toggle pause, set delay | |
| REQ-F-HOS-017 | Staff management (Admin) | `/dashboard/staff` | Add/remove/reactivate |
| REQ-F-HOS-018 | PIN reset (Admin) | Admin can reset staff PIN | |
| REQ-F-HOS-019 | Hospital settings (Admin) | `/dashboard/settings` | Hours, contact, holidays |
| REQ-F-HOS-020 | Digital forms (Admin) | Consent, history forms | |
| REQ-F-HOS-021 | Cabin display board | `/display/[doctorId]` | Public, real-time |
| REQ-F-HOS-022 | Scan kiosk | `/scan/[doctorId]` | QR + manual entry |
| REQ-F-HOS-023 | Attendance tracking | Staff present today | |

### 2.3 Admin Portal (MUST Preserve)
| Req ID | Feature | V1 Reference | Notes |
|--------|---------|--------------|-------|
| REQ-F-ADM-001 | Super-admin authentication | `/admin/login` | Email + PIN |
| REQ-F-ADM-002 | Hospital onboarding | `/admin` wizard | Name, city, admin creds |
| REQ-F-ADM-003 | Hospital directory | `/admin` list | Active tenants |
| REQ-F-ADM-004 | System monitoring stats | `/admin` dashboard | Counts, health % |
| REQ-F-ADM-005 | Staff account creation | `/api/admin/staff` | Superadmin only |

### 2.4 Real-time & Notifications (MUST Preserve)
| Req ID | Feature | V1 Reference | Notes |
|--------|---------|--------------|-------|
| REQ-F-RT-001 | Supabase Realtime subscriptions | Queue, appointments | RLS-scoped tokens |
| REQ-F-RT-002 | Short-lived JWT tokens | `/api/realtime/token` | 5-min expiry |
| REQ-F-RT-003 | SMS notifications (MSG91) | OTP, confirmations | Adapter pattern |
| REQ-F-RT-004 | WhatsApp notifications | Token, delay, follow-up | Template-based |
| REQ-F-RT-005 | Push notifications | Web push | Adapter pattern |
| REQ-F-RT-006 | Follow-up reminders | Post-consultation | Scheduled |

### 2.5 Payment (MUST Preserve)
| Req ID | Feature | V1 Reference | Notes |
|--------|---------|--------------|-------|
| REQ-F-PAY-001 | Booking fee (₹20) | Razorpay hosted checkout | |
| REQ-F-PAY-002 | Atomic reservation | `reserve_checkout` RPC | Prevents double-booking |
| REQ-F-PAY-003 | Pending checkout limit | Max 3 per patient | Configurable |
| REQ-F-PAY-004 | Webhook handling | `/api/payments/webhook` | Signature verification |
| REQ-F-PAY-005 | Payment reconciliation | `/api/payments/reconcile` | |

---

## 3. Bug Fixes Required (from V1 Known Issues - Verified)

| Fix ID | Issue | V1 Location | V2 Requirement |
|--------|-------|-------------|----------------|
| FIX-001 | Hardcoded doctor PIN | `doctors/route.ts:40` | Require unique PIN at creation |
| FIX-002 | PIN hash in StaffMember type | `clinic-workspace.ts:12` | Separate StaffListItem type without sensitive fields |
| FIX-003 | Missing await in auth check | `hospitals/route.ts:19` | All async auth checks awaited; add lint rule |
| FIX-004 | Mock DB accessible in prod | `mock-db.ts` proxy + `isSupabaseDatabaseEnabled()` | Hard block mock when `USE_MOCK_SERVICES !== 'false'` |
| FIX-005 | Non-transactional onboarding | `clinic-workspace.ts:136` | Database transaction for multi-table ops |
| FIX-006 | Schema drift mock vs prod | `mock-db.ts` vs migrations | Single source of truth for schema |
| FIX-007 | Service-role bypasses RLS | Multiple API routes | Use RLS-scoped clients; defense in depth |
| FIX-008 | Inconsistent ID generation | Mixed UUID/custom | UUID v7 or ULID for all entities |
| FIX-009 | Missing database indexes | Migration analysis | Add all query indexes (family_member_id, audit_logs.created_at) |
| FIX-010 | Cascading delete risk | `ON DELETE CASCADE` | Soft delete pattern (deleted_at) |
| FIX-011 | No CSP headers | `next.config.ts` | Implement CSP |
| FIX-012 | Environment validation gaps | `production-guard.ts` | Startup validation with assert |
| FIX-013 | RLS coverage gaps | Multiple tables | All tables must have RLS policies |
| FIX-014 | Station/device RLS missing | `app_sessions`, `hospital_devices` | Add RLS policies for all tables |

---

## 4. Architecture Decisions Needed

### 4.1 Technology Stack Confirmation
| Decision | Options | Recommendation |
|----------|---------|----------------|
| Frontend Framework | Next.js 15 (App Router) | ✅ Keep - V1 uses this |
| Database | Supabase/PostgreSQL | ✅ Keep - V1 uses this |
| Auth | Custom sessions vs Supabase Auth | Custom (V1 pattern works) |
| Real-time | Supabase Realtime | ✅ Keep |
| Styling | Tailwind CSS | ✅ Keep |
| State Management | React Context + Hooks | ✅ Keep |
| Testing | Vitest + Playwright | ✅ Keep |

### 4.2 Key Architectural Decisions (For Evaluation in Phase 2)
| Decision | Description |
|----------|-------------|
| ARCH-001 | **Monorepo vs Multi-repo**: Single repo with portal-based builds (like V1) |
| ARCH-002 | **Auth Strategy**: Custom session cookies with DB storage (not Supabase Auth) |
| ARCH-003 | **RLS Enforcement**: All tables RLS + application-level checks (defense in depth) |
| ARCH-004 | **Transaction Boundaries**: Explicit transactions for multi-table operations |
| ARCH-005 | **ID Strategy**: UUID v7 (time-ordered) for all entities |
| ARCH-006 | **Soft Delete**: `deleted_at` timestamp instead of CASCADE deletes |
| ARCH-007 | **API Layer**: Next.js Route Handlers (App Router) with middleware auth |
| ARCH-008 | **Adapter Pattern**: Keep for SMS/WhatsApp/Push/Payment/Maps |
| ARCH-009 | **Mock Mode**: Complete separation - mock implementations only in dev |
| ARCH-010 | **Portal Builds**: Three separate builds with distinct origins |
| ARCH-011 | **Service Role Usage**: Minimize - prefer RLS-scoped clients for all operations |
| ARCH-012 | **Session Storage**: Database-backed with credential version rotation |

---

## 5. Database Schema Requirements (V2)

### 5.1 Core Tables (Enhanced from V1)
- `hospitals` - Add `deleted_at`, `timezone`, `settings_json`
- `doctors` - Add `deleted_at`, `avatar_url`, `bio`
- `patients` - Add `deleted_at`, `email`, `communication_prefs`
- `family_members` - Add `deleted_at`, `phone`
- `appointments` - Add `deleted_at`, `source` (booking/walkin/referral), `checkin_method`
- `doctor_schedules` - Add `effective_from`, `effective_to`
- `clinic_holidays` - Add `recurring_rule`
- `audit_logs` - Add `ip_address`, `user_agent`, `request_id`

### 5.2 Security Tables (First-Class in V2 Initial Migration)
- `staff_accounts` - In initial migration with all security columns (credential_version, disabled_at, pin_hash)
- `app_sessions` - With RLS policies for staff self-service
- `auth_attempts` - With RLS policies
- `api_keys` - For service-to-service communication

### 5.3 New Tables for V2
- `notifications` - Notification log with delivery status
- `webhook_events` - Incoming webhook audit trail
- `feature_flags` - Per-hospital feature toggles
- `system_settings` - Global configuration

---

## 6. API Specification Requirements

### 6.1 RESTful Conventions
- Consistent resource naming (plural nouns)
- Standard HTTP verbs (GET, POST, PATCH, DELETE)
- Proper status codes (200, 201, 400, 401, 403, 404, 409, 429, 500, 503)
- Cursor-based pagination for large lists
- Request/response validation with Zod schemas

### 6.2 Error Response Format
```typescript
interface ApiError {
  error: string;
  code?: string;
  details?: Record<string, unknown>;
}
```

---

## 7. Testing Requirements

| Test Type | Coverage Target | Tools |
|-----------|----------------|-------|
| Unit Tests | ≥80% for business logic | Vitest |
| Integration Tests | All API endpoints | Vitest + Test DB |
| RLS Tests | All policies verified | Custom SQL tests |
| Auth Tests | All roles, cross-hospital | Vitest |
| E2E Tests | Critical user flows | Playwright |
| Load Tests | Booking concurrency | k6 or similar |
| Security Tests | OWASP Top 10 | Manual + automated |

---

## 8. Deployment Requirements

| Requirement | Description |
|-------------|-------------|
| DEP-001 | Three portal deployments (patient, hospital, admin) |
| DEP-002 | Separate origins for each portal (CORS/cookies) |
| DEP-003 | HTTPS enforcement in production |
| DEP-004 | Environment-specific configs (dev/staging/prod) |
| DEP-005 | Database migration strategy (supabase db push) |
| DEP-006 | Rollback procedure for failed deployments |
| DEP-007 | Health check endpoints for each portal |
| DEP-008 | Log aggregation and alerting |
| DEP-009 | Backup schedule and recovery testing |

---

## 9. Documentation Requirements

| Document | Description |
|----------|-------------|
| DOC-001 | Architecture Decision Records (ADRs) |
| DOC-002 | API Specification (OpenAPI) |
| DOC-003 | Database Schema Documentation |
| DOC-004 | Deployment Runbooks |
| DOC-005 | Security Incident Response |
| DOC-006 | Developer Onboarding Guide |
| DOC-007 | User Manuals (Patient, Staff, Admin) |

---

## 10. Phase 2 Deliverables

Based on this requirements document, Phase 2 must produce:

1. **System Architecture Document** - Overall architecture with diagrams
2. **Database ER Diagram** - Visual entity relationships
3. **Database Schema Proposal** - Complete SQL DDL for V2
4. **API Specification** - OpenAPI 3.0 document
5. **Authentication & Authorization Design** - Session, RLS, RBAC details
6. **Folder Structure** - Monorepo layout with package boundaries
7. **Implementation Roadmap** - Phased implementation plan with dependencies

---

## 11. Approval Criteria for Phase 1

Phase 1 is complete when:
- [x] All 8 documentation files created in `C:\Users\Sahil\OCAIS-V2/docs/`
- [x] V1_REVERSE_ENGINEERING_REPORT.md
- [x] V1_FEATURE_INVENTORY.md
- [x] V1_PAGE_AND_ROUTE_INVENTORY.md
- [x] V1_UI_DESIGN_SPECIFICATION.md
- [x] V1_WORKFLOW_DOCUMENTATION.md
- [x] V1_KNOWN_ISSUES.md
- [x] V1_DATABASE_ANALYSIS.md
- [x] V2_REQUIREMENTS.md
- [x] PHASE_1_FINAL_VERIFICATION_REPORT.md (this verification)
- [x] Files verified for completeness and accuracy
- [x] No V1 files modified during audit
- [x] No secrets exposed in documentation

---

## 12. Conflicting/Overlapping Requirements Identified

| Conflict | Description | Resolution Needed in Phase 2 |
|----------|-------------|------------------------------|
| REQ-SEC-004 vs REQ-SEC-019 | RLS isolation vs service-role bypass | Define clear policy: when service role allowed |
| REQ-F-PAT-004 vs REQ-F-PAT-006 | Live queue booking vs fixed fee | Clarify if fee applies to all bookings |
| ARCH-002 vs ARCH-011 | Custom auth vs minimal service role | Define exact service role use cases |
| REQ-NF-004 vs REQ-NF-005 | New Supabase vs new schema | Can share Supabase org, separate project |

---

*Requirements derived from OCAIS V1 reverse engineering audit (2026-12-08), verified against source code.*