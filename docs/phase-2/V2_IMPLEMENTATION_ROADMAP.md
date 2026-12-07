# V2 Implementation Roadmap

## Overview

Dependency-aware implementation roadmap for OCAIS V2, covering all 10 phases with milestones, prerequisites, and acceptance criteria.

---

## 1. Phase 3: New Infrastructure

### Objectives
- Set up independent Git repository
- Create Supabase project
- Configure domain and HTTPS
- Set up CI/CD pipeline

### Implementation Tasks
| Task | Prerequisites | Dependencies | Expected Files |
|------|--------------|--------------|----------------|
| 3.1 Initialize Git repo | None | None | Git repo at `C:\Users\Sahil\OCAIS-V2` |
| 3.2 Create Supabase project | None | None | Supabase project URL + keys |
| 3.3 Configure domains | Domain ownership verified | 3.1 | `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_HOSPITAL_URL`, `NEXT_PUBLIC_ADMIN_URL` |
| 3.4 Configure environment vars | 3.1, 3.2 | None | `.env.example` with all required vars |
| 3.5 Set up CI/CD | 3.1-3.4 | GitHub repo | GitHub Actions workflows |

### Prerequisites
- Git installed
- Supabase account
- Vercel account
- Custom domains verified

### Acceptance Conditions
- Git repo initialized at `C:\Users\Sahil\OCAIS-V2`
- Supabase project created with schema
- Vercel projects for 3 portals
- Environment variables configured
- CI/CD pipeline operational

### Completion Conditions
- All tasks 3.1-3.5 done
- `pnpm run dev` works for all 3 portals
- `pnpm run build:all` succeeds

### Approval Gate
- User approves infrastructure setup
- Custom domains confirmed
- Supabase project ready

---

## 4. Phase 4: Database Implementation

### Objectives
- Execute schema proposal
- Set up RLS policies
- Seed development data
- Verify migration integrity

### Implementation Tasks
| Task | Prerequisites | Dependencies | Expected Files |
|------|--------------|--------------|----------------|
| 4.1 Execute schema proposal | 3.5 | 4.1-4.9 | `V2_DATABASE_SCHEMA_PROPOSAL.sql` executed |
| 4.2 Set up RLS policies | 4.1 | None | RLS on all 27 tables, policies defined |
| 4.2 Seed development data | 4.1 | None | `supabase/seed.sql` executed, synthetic data |
| 4.3 Verify migration integrity | 4.1-4.2 | None | `supabase migration up/down` test |
| 4.4 Set up test data | 4.1-4.3 | None | Synthetic test data, not real patient data |

### Prerequisites
- Schema proposal approved
- Supabase project ready
- Migration tools available

### Acceptance Conditions
- Schema executed without errors
- RLS policies active and tested
- Seed data loaded (synthetic only)
- Migration up/down cycle verified

### Completion Conditions
- Tasks 4.1-4.4 done
- All RLS policies verified
- Seed data loaded (synthetic)
- Migration integrity confirmed

### Approval Gate
- User approves database schema
- RLS policies verified
- Seed data approach confirmed

---

## 5. Phase 5: Authentication and Security

### Objectives
- Implement custom session auth
- Set up PIN + TOTP for doctors
- Configure rate limiting
- Deploy security headers

### Implementation Tasks
| Task | Prerequisites | Dependencies | Expected Files |
|------|--------------|--------------|----------------|
| 5.1 Implement custom session auth | 4.1-4.4 | 5.2-5.5 | Session management code, `app_sessions` table operations |
| 5.2 Set up PIN + TOTP for doctors | 4.1 | 5.1 | `scrypt` hashing, TOTP QR code generation |
| 5.3 Configure rate limiting | 4.1 | 5.1-5.2 | `auth_attempts` table, `allow_auth_attempt` RPC |
| 5.4 Deploy security headers | 4.1 | 5.1-5.3 | next.config.ts with CSP, HSTS, etc. |
| 5.5 Test authentication flows | 5.1-5.4 | None | E2E tests for all auth flows |

### Prerequisites
- Database implemented (Phase 4)
- API routes available

### Acceptance Conditions
- Session creation/login flows work for all roles
- PIN + TOTP for doctors enforced
- Rate limiting active
- Security headers deployed

### Completion Conditions
- Tasks 5.1-5.5 done
- All auth flows tested
- Security headers present

### Approval Gate
- User approves auth design
- MFA decision confirmed (PIN+TOTP for doctors only, or also for admins)

---

## 6. Phase 6: UI Recreation

### Objectives
- Recreate V1 UI with exact visual parity
- Implement design system components
- Preserve three-portal builds
- Maintain responsive behavior

### Implementation Tasks
| Task | Prerequisites | Dependencies | Expected Files |
|------|--------------|--------------|----------------|
| 6.1 Recreate V1 UI components | 5.1-5.5 | 6.2-6.5 | All UI components from `V2_UI_DESIGN_SYSTEM.md` |
| 6.2 Implement portal builds | 5.1-5.5 | 6.1 | Three Next.js apps with `NEXT_PUBLIC_APP_PORTAL` |
| 6.3 Preserve visual parity | 5.1-5.5, 6.1-6.2 | None | `V2_UI_PARITY_MATRIX.md` verified |
| 6.4 Implement responsive behavior | 5.1-5.5, 6.1-6.2 | None | Mobile/ tablet/ desktop media queries |
| 6.5 Implement accessibility | 5.1-5.5, 6.1-6.2 | None | WCAG 2.2 AA, ARIA, focus management |

### Prerequisites
- Auth implemented (Phase 5)
- Design system approved

### Acceptance Conditions
- All 28 pages rendered matching V1 parity matrix
- Mobile, tablet, desktop views verified
- All 3 locales (EN, HI, MR) operational
- Accessibility tests passing (axe-core)

### Completion Conditions
- Tasks 6.1-6.5 done
- Parity matrix verified
- Responsive behavior verified
- Accessibility tests passing

### Approval Gate
- User approves UI recreation
- Visual parity confirmed
- Accessibility acceptable

---

## 7. Phase 7: Business Functionality

### Objectives
- Implement all approved V1 business features
- Ensure payment processing works
- Implement notification system
- Implement device management

### Implementation Tasks
| Task | Prerequisites | Dependencies | Expected Files |
|------|--------------|--------------|----------------|
| 7.1 Implement appointment booking | 6.1-6.5, 5.1-5.5 | 7.2-7.5 | `POST /api/appointments`, `reserve_checkout` RPC |
| 7.2 Implement walk-in registration | 6.1-6.5, 5.1-5.5 | 7.2-7.5 | `POST /api/dashboard/reception/walk-in` |
| 7.3 Implement doctor console | 6.1-6.5, 5.1-5.5 | 7.3-7.5 | `GET /api/dashboard/consultation`, state transitions |
| 7.4 Implement prescription flow | 6.1-6.5, 5.1-5.5 | 7.3-7.5 | `prescriptions` table, structured prescriptions |
| 7.4 Implement notification system | 6.1-6.5, 5.1-5.5 | 7.4-7.5 | `POST /api/notifications/follow-up`, adapters |
| 7.5 Implement device management | 6.1-6.5, 5.1-5.5 | 7.5-7.6 | `POST /api/device/heartbeat`, `POST /api/device/enroll` |
| 7.6 Implement payment processing | 6.1-6.5, 5.1-5.5, 7.5-7.6 | 7.6-7.7 | `Razorpay integration`, webhook, reconciliation |

### Prerequisites
- UI recreated (Phase 6)
- Auth implemented (Phase 5)
- Database operational (Phase 4)

### Acceptance Conditions
- All business workflows functional
- Payment processing tested (mock mode)
- Notifications sent via adapters
- Device heartbeats tracked

### Completion Conditions
- Tasks 7.1-7.7 done
- All workflows functional
- Mock payments verified
- Notifications tested

### Approval Gate
- User approves business functionality
- Payment flow tested (mock)
- All workflows operational

---

## 8. Phase 8: Comprehensive Testing

### Objectives
- Execute all test types
- Verify V1 issue remediations
- Perform load and security testing
- Validate backup and restoration

### Implementation Tasks
| Task | Prerequisites | Dependencies | Expected Files |
|------|--------------|--------------|----------------|
| 8.1 Execute unit tests | 7.1-7.7 | None | `pnpm run test:unit` |
| 8.2 Execute integration tests | 7.1-7.7 | None | `pnpm run test:integration` |
| 8.3 Execute RLS policy tests | 7.1-7.7 | None | Custom SQL tests |
| 8.4 Execute API authorization tests | 7.1-7.7 | None | Authorization test suite |
| 8.5 Execute E2E tests | 7.1-7.7 | None | `playwright test` |
| 8.5 Execute load tests | 7.1-7.7 | None | `k6` tests |
| 8.6 Execute accessibility tests | 7.1-7.7 | None | `axe-core` tests |
| 8.7 Execute performance tests | 7.1-7.7 | None | `Lighthouse CI` |
| 8.7 Execute security tests | 7.1-7.7 | None | `OWASP ZAP` or custom |
| 8.8 Execute backup restoration tests | 7.1-7.7 | None | Restore from PITR |
| 8.9 Run regression tests for all V1 issues | 7.1-7.7 | None | All 13 fixed issues verified |

### Prerequisites
- All phases 3-7 complete

### Acceptance Conditions
- All test suites pass
- All V1 issue remediations verified
- Load tests within thresholds
- Security tests pass
- Backup restoration successful

### Completion Conditions
- Tasks 8.1-8.9 done
- All tests passing
- V1 issue remediations verified
- Load thresholds met

### Approval Gate
- User approves testing status
- All critical tests passing
- V1 issues remediated

---

## 9. Phase 9: Security and Performance Hardening

### Objectives
- Conduct penetration testing
- Optimize database performance
- Configure monitoring
- Implement disaster recovery

### Implementation Tasks
| Task | Prerequisites | Dependencies | Expected Files |
|------|--------------|--------------|----------------|
| 9.1 Conduct penetration testing | 8.1-8.9 | None | Pen test report |
| 9.2 Optimize database performance | 8.1-8.9 | None | Index tuning, query optimization |
| 9.3 Configure monitoring | 8.1-8.9 | None | Sentry, Prometheus metrics |
| 9.4 Implement disaster recovery | 8.1-8.9 | None | DR procedures, RTO/RPO |
| 9.5 Final security audit | 8.1-8.9, 9.1-9.4 | None | Security audit report |

### Prerequisites
- All testing complete (Phase 8)

### Acceptance Conditions
- Pen test report completed
- DB performance optimized
- Monitoring active
- DR procedures documented

### Completion Conditions
- Tasks 9.1-9.5 done
- Pen test report approved
- DB performance acceptable
- Monitoring active

### Approval Gate
- User approves security hardening
- Pen test report accepted
- DR procedures accepted

---

## 10. Phase 10: Production Readiness

### Objectives
- Final approval gate
- Production deployment
- Post-deployment monitoring
- Rollback plan

### Implementation Tasks
| Task | Prerequisites | Dependencies | Expected Files |
|------|--------------|--------------|----------------|
| 10.1 Final approval gate | 9.1-9.5 | None | User sign-off |
| 10.2 Production deployment | 10.1 | None | Vercel deployments all 3 portals |
| 10.3 Post-deployment monitoring | 10.2 | None | Sentry, Prometheus, Vercel Analytics |
| 10.4 Rollback plan | 10.1-10.3 | None | Documented procedure |
| 10.5 Post-deployment validation | 10.1-10.3 | None | Final validation checks |

### Prerequisites
- All phases 3-9 complete

### Acceptance Conditions
- All 3 portals live
- Monitoring active
- Rollback plan documented
- Final validation passed

### Completion Conditions
- Tasks 10.1-10.5 done
- All portals live
- Monitoring active
- Rollback plan documented
- User approval obtained

### Approval Gate
- User final approval for production launch

---

## 11. Implementation Roadmap Summary

| Phase | Objectives | Key Deliverables | Approx. Duration |
|-------|------------|----------------|------------------|
| Phase 3: New Infrastructure | Setup infrastructure | Git repo, Supabase project, CI/CD | 1-2 weeks |
| Phase 4: Database Implementation | Schema + RLS + seed | DB, migrations, seed data | 2-3 weeks |
| Phase 5: Authentication & Security | Session auth + PIN + TOTP + rate limits | Auth flows, security headers | 2-3 weeks |
| Phase 6: UI Recreation | V1 visual parity | All 28 pages, design system, responsive | 4-6 weeks |
| Phase 7: Business Functionality | All business features | Appointments, walk-in, prescriptions, notifications, payments | 6-8 weeks |
| Phase 8: Comprehensive Testing | All test types | Unit, integration, E2E, load, security, accessibility | 3-4 weeks |
| Phase 9: Security Hardening | Pen testing + monitoring | Pen test report, DB optimization, DR | 2-3 weeks |
| Phase 10: Production Readiness | Final approval + deployment | Live portals, monitoring, rollback plan | 1-2 weeks |

**Total Estimated Duration: 25-32 weeks**

---

## 12. Milestone Markers

| Milestone | Phase | Deliverable | Approval Required |
|-----------|---------|-------------|-------------------|
| M1 | Phase 3 | Git repo + Supabase project | User |
| M2 | Phase 4 | Schema executed + RLS | User |
| M3 | Phase 5 | Auth flows functional | User |
| M4 | Phase 6 | UI parity verified | User |
| M5 | Phase 7 | All business workflows functional | User |
| M6 | Phase 8 | All tests passing | User |
| M7 | Phase 9 | Pen test + DR complete | User |
| M8 | Phase 10 | Production launch | User |

---

*Implementation roadmap complete. All 10 phases defined with milestones, prerequisites, and acceptance criteria.*