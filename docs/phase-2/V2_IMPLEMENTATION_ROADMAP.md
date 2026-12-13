# OCAIS V2 — master development roadmap

[MASTER-SPEC-001](../V2_REQUIREMENTS.md) defines scope; [traceability](./V2_REQUIREMENTS_TRACEABILITY.md) cross-references acceptance requirements; [authorization and data strategy](./V2_FUTURE_DATA_AND_SECURITY_IMPACT.md) and the [revision report](../V2_REQUIREMENTS_ROADMAP_REVISION_REPORT.md) record gaps and decisions. Phase 5E.3C is locally accepted. The owner-approved [roadmap amendment](../phase-5/V2_PHASE_5E_3C_ROADMAP_AMENDMENT_PROPOSAL.md) permits independently eligible local Phase 6 and Phase 7 development while every B01–B10 and hosted release gate remains open. A usable UI, local green checks, hosted verification, production release and owner acceptance remain different gates.

## Phase 6B sequencing amendment

6A is accepted. Review [6B shared components](../phase-6/PHASE_6B_IMPLEMENTATION.md) visually with the owner before 6C. Apply BRAND-001 to every subsequent public surface. Require QUALITY-001 scenarios and evidence at each workflow gate, including genuine race tests for authoritative mutations. Apply COST-001 to delivery, payments and capacity reviews before rollout.

Keep the scoped PWAs through 6G/6H. Schedule MOBILE-001 separately for Patient and Hospital on Android and iOS, including device and native API compatibility, session storage and deep-link security, privacy disclosures, accessibility and store review. DEPLOY-001 preserves five builds and full kiosk testing. After B01–B10 and applicable hosted, load and release approvals, start only Patient, Hospital and Super Admin with manual arrival and announcements. PILOT-001 ramps to 10–15 hospitals over 3–4 months with capacity, delivery and incident reviews between cohorts. Hold Scan and Display deployment for separate approval.

## Completed foundation

| Phase | Status and preserved evidence |
| --- | --- |
| 1 — V1 reverse-engineering audit | Complete; [audit verification](../PHASE_1_FINAL_VERIFICATION_REPORT.md). |
| 2 — Architecture and design | Complete; [historical design verification](./PHASE_2_FINAL_VERIFICATION_REPORT.md); this revision is a controlled amendment, not a reopening. |
| 3 — Infrastructure and repository | Complete; [verification](../phase-3/PHASE_3_FINAL_VERIFICATION_REPORT.md); retain monorepo/local/CI setup. |
| 4 — Database foundation and security | Complete; [completion report](../phase-4/PHASE_4_COMPLETION_REPORT.md); no applied migration rewrites. |

[HOST-001](./HOST_001_ARCHITECTURE_AMENDMENT.md) and [HOST-002](../phase-3/HOST_002_INFRASTRUCTURE_COMPATIBILITY_AUDIT.md) amend only hosting design and compatibility planning. Phases 2 and 3 remain complete. Hostinger is selected; procurement, sizing and deployments are not authorized by the amendment.

## Phase 5 — Authentication and authorization (in progress)

| Batch | Prerequisites | Deliverable and exit evidence |
| --- | --- | --- |
| 5A — Authentication and Session Foundation | 4 | **Accepted**; preserve [completion evidence](../phase-5/PHASE_5_BATCH_A_COMPLETION_REPORT.md). |
| 5B — Login, MFA, Enrollment and Recovery | 5A | **Engineering accepted**; preserve [completion](../phase-5/PHASE_5_BATCH_B_COMPLETION_REPORT.md) and [security evidence](../phase-5/PHASE_5_BATCH_B_SECURITY_REVIEW.md); recovery readiness and hosted rollout remain open. |
| 5C — Flexible Identity, Authorization, Device Security and Realtime | 5B + owner approval of [5C preparation](./V2_FUTURE_DATA_AND_SECURITY_IMPACT.md#phase-5c-implementation-preparation) | Additive identity/membership/role relations, session context/switch and revocation, resource and finance scopes, clinical/paid entitlement permission contracts, optional station identities and channel enforcement. Revise staff policy deliberately. Prove direct Data API, role switching, cross-tenant, stale socket/cache and accepted signed Auth/browser regressions. Business use cases remain with 7B–7K. |
| 5D — Security hardening and recovery | 5C | Independent recovery/provisioning/privilege/financial approval, account/session/device revocation, abuse controls, key custody/rotation, operational security review and security regression. Prove rehearsed procedures, failure/retry, no WhatsApp/SMS-only bypass of enrolled TOTP and evidence redaction. |
| 5E — Hosted authentication rollout and closure | 5D + separate hosted authorization | Verify target, supported Node/container runtime and production-shaped HTTPS ingress in a separately authorized nonproduction environment, including per-portal origins, proxy client IP and protected streams. Retain issuer/signing keys, hosted RLS/grants, redaction, approved WhatsApp/SMS abuse, key custody, tested backup restoration and all-auth-pathway gates. Verify recovery before real patient onboarding; security reports + owner closure. Local 5B is not hosted verification. |

[Phase 5D.4V](../phase-5/PHASE_5D_4V_VERIFICATION_REPORT.md) records the owner-selected MSG91 delivery direction and validates contracts in isolation. The owner temporarily deferred 5D.4C to allow independently eligible 5D.5 work; changed-number and combined recovery remain disabled with all original provider and native revocation prerequisites. [5D.5](../phase-5/PHASE_5D_5_COMPLETION_REPORT.md) is partial: legacy single-actor resets are retired, but independently approved staff credential recovery is disabled pending a supported native invalidation contract. [5D.6](../phase-5/PHASE_5D_6_COMPLETION_REPORT.md) delivers independently eligible synthetic key lifecycle and offline PostgreSQL reconciliation only. [Operational decisions](../phase-5/V2_PHASE_5D_6_OPEN_OPERATIONAL_DECISIONS.md), supported native restore/release proof and deferred recovery remain open. Later phases and hosted changes require separate authorization.

[Phase 5D.7](../phase-5/PHASE_5D_7_INTEGRATED_VERIFICATION_REPORT.md) integrates fresh local evidence against [R01–R22](../phase-5/V2_PHASE_5D_R01_R22_ACCEPTANCE_MATRIX.md). [Conditional closure](../phase-5/PHASE_5D_SECURITY_CLOSURE_REPORT.md) leaves Phase 5D partial and Phase 5 hosted/production not ready. 5D.4C remains deferred; 5D.5/5D.6 remain partial; native exact-subject revocation, live MSG91, native restore release, independent post-backup history and production custody remain open in the [blocker register](../phase-5/V2_AUTHENTICATION_SECURITY_BLOCKER_REGISTER.md). [5E prerequisites](../phase-5/V2_PHASE_5E_HOSTED_VERIFICATION_PREREQUISITES.md) are preparation, not authorization or execution.

[Phase 5E.1](../phase-5/PHASE_5E_1_HOSTED_PREFLIGHT_REPORT.md) verifies read-only development identity, the 12 applied/16 pending ledger, stage-12 catalog and Advisor baseline; preflight remains partial because hosted Auth and Data API settings were not verified. Managed Auth compatibility is not verified; hosted migration and production readiness are **not ready**. The [risk register](../phase-5/V2_HOSTED_MIGRATION_RISK_REGISTER.md) and [B01–B10](../phase-5/V2_AUTHENTICATION_SECURITY_BLOCKER_REGISTER.md) govern future work. Phase 5D remains partial, and 5E.2 requires separate owner authorization.

[Phase 5E.2](../phase-5/PHASE_5E_2_COMPATIBILITY_ASSESSMENT_REPORT.md) rehearsed all 28 accepted migrations locally. The observed ACL profile blocks two active server paths despite successful DDL; actual hosted configuration, provider contract, backup and restoration gates remain open. Phase 5D stays partial; hosted migration and production readiness remain **not ready**.

[Phase 5E.3](../phase-5/PHASE_5E_3_BACKUP_PREPARATION_REPORT.md) prepares the development database, native Auth, Storage and isolated-restoration procedures, and proposes a narrow additive RPC correction for the two ACL failures. It does not execute a backup, restore or migration and does not close any provider/custody gate. Native Auth/Storage backup requires provider confirmation; B03/B04 restoration release and B05 custody decisions remain open. Production disaster recovery remains a commercial-launch requirement.

[Phase 5E.3A](../phase-5/PHASE_5E_3A_ACL_CORRECTION_REPORT.md) locally implements migration 29 with two service-only, fixed-path RPCs and updates both server callers without broad grants. Fresh 1→29, hosted-like access, direct-denial, type, lint, audit, build and smoke evidence is recorded. Hosted application, managed-provider execution, backup/restore and production readiness remain **not ready** under B06 and the existing independent gates.

[Phase 5E.3A-R](../phase-5/PHASE_5E_3A_R_TRANSPORT_CORRECTION_REPORT.md) corrects nullable authentication-audit identifiers at the real SDK/PostgREST boundary. Explicit JSON null replaces omitted `undefined` properties; migration 29 remains unchanged and a four-combination transport regression verifies exact persisted fields. Hosted and production gates remain open.

[Phase 5E.3B](../phase-5/PHASE_5E_3B_LEAST_PRIVILEGE_REPORT.md) assesses stage-29 residual service non-DML privileges, public default inheritance and five PUBLIC helper routines. It proposes a smallest forward-only correction but implements none. SU-591012 remains pending; hosted migration and production remain **not ready**.

[Phase 5E.3C](../phase-5/PHASE_5E_3C_RESIDUAL_ACL_CORRECTION.md) locally implements migration 30, removes the confirmed residual non-DML and future-table privileges, and restricts the five legacy routines. Fresh and populated-forward rehearsals, generated-type parity and 165 accepted cases passed in CI run `49010814533`. Hosted provider evidence, hosted application, restore/release gates, B01–B10 and production readiness remain open.

## Phase 6 — UI recreation and enhancement

**Owner-authorized for independently eligible local development.** Phase 6A completes design preparation; 6B may start only after 6A acceptance. Phase 6 delivery does not authorize, simulate or bypass protected APIs, hosted checks or production release.

Plan states and fixtures honestly; UI may not authorize, simulate real production success, or bypass the future protected APIs.

| Batch | Prerequisites | Deliverable and exit evidence |
| --- | --- | --- |
| 6A — V1 visual audit and UX requirements | Approved baseline; historical V1 UI/workflows | **Locally accepted delivery:** [visual audit](../phase-6/PHASE_6A_VISUAL_AUDIT.md), [UX requirements](../phase-6/PHASE_6A_UX_REQUIREMENTS.md) and [design direction](../phase-6/PHASE_6A_DESIGN_DIRECTION.md). |
| 6B — Shared design system | 6A | Typography, colours, spacing, components, layouts, responsive states, loading/empty/errors, accessible feedback and interaction patterns. Verify shared components and tokens across sizes. |
| 6C — Patient portal | 6B; 5C ownership contracts | Auth, patient/family profiles, discovery, favourites/card, same-day checkout, Virtual Waiting Room, history, follow-ups, preferences and Senior Citizen Mode. Verify owner/no-smartphone alternatives and unchanged security confirmations. |
| 6D — Hospital portal | 6B; 5C tenant and role switching | Separate Administrator/Doctor/Receptionist views; staff, attendance/leave, scheduling, walk-ins/assistance/cash, consultations and reports. Verify role transitions do not retain stale state. |
| 6E — Super Admin portal | 6B; 5C privileged boundary | Onboarding/approval, staff oversight, finance, notifications, platform analytics, support and maintenance. Verify sensitive actions do not appear as automatically approved. |
| 6F — Scan and Display portals | 6B; 5C station/channel policy | Device setup, QR and eligible arrival, anonymous token projection, manual fallback. Verify station expiry, public privacy and readable distance/appropriate input. |
| 6G — Accessibility, localization and responsive optimization | 6C–6F | English/Hindi/Marathi; independent Hindi/Marathi native-speaker review, keyboard/screen reader/assistive technology, accessible charts, mobile/tablet/desktop, WCAG 2.2 AA target, 12-hour AM/PM, Senior Citizen Mode and low-data mode. Evidence from actual reviewers, devices and constrained network testing. |
| 6H — UI verification and approval | 6G | Impeccable design review and Playwright visual/functional regression; review responsiveness, accessible navigation and no fake production behavior; owner approval. |

## Phase 7 — Complete business features

Independently eligible local design and implementation may proceed under the owner-approved amendment. Phase 7 dependencies, acceptance evidence, ₹20 model, data/privacy rules and B01–B10 release gates are unchanged; local implementation is not hosted or production acceptance.

| Batch | Prerequisites | Deliverable and exit evidence |
| --- | --- | --- |
| 7A — Requirements and database expansion design | 5C authorization; MASTER-SPEC-001; Phase 4 inventory | ERD, inventory, required/optional field dictionary, requirement/schema mapping, permission/RLS matrix, tenant/migration/retention plan, ledger, queue state machine, event architecture, metric definitions, consultation-fee retirement, privacy and deferred exclusions. Approve design/acceptance cases before migrations. |
| 7B — Super Admin and hospital onboarding | 7A; 5D approval contracts | Branch drafts, verification/activation, change review, progress, initial Administrator provisioning. Prove complete provisioning/login, idempotent retry and no real operations before activation. |
| 7C — Hospital and staff management | 7B; 5C identity | Membership use, employment, verification, attendance/leave, capacity/schedules, absence and optional cabins. Prove own routine schedule exception only, approved leave/corrections, cross-tenant conflict denial and directory synchronization. |
| 7D — Patient and family management | 7A, 7C directory; 5C ownership | Minimal profiles and optional patient-reported data, family/guardian permissions, discovery, favourites and revocable card. Prove adult booking not clinical access, stale identities denied. |
| 7E — Appointment and checkout | 7C–7D; 7A appointment/payment contract | Same-day limits, capacity/expiry, daily tokens, no duplicate active visits, absence replacement, checkout warning and printable confirmation. Prove ordering/expiry and hospital-day boundaries with synthetic payment fixtures only until 7I. |
| 7F — Reception and walk-in | 7E; 5C station and delegated permissions | Regular/paid/assisted walk-in, consent, arrival, QR/manual and printable slips. Prove duplicate check-in denial, ₹0 clinical fairness and no smartphone/device dependency; paid path goes live only after 7I/7L and release gates. |
| 7G — Operational consultation | 7F; 7A transition contract | Arrival, call, short restricted note, start/complete, duration, missed-token handling/recall and simple follow-ups. Prove atomic transitions, correction audit and note isolation. No deferred clinical modules. |
| 7H — Smart Queue Engine | 7C, 7F, 7G; 5C Realtime; 7I for paid activation | Fair ordering, recall integration, ETA ranges, Virtual Waiting Room, congestion, travel, occupancy, resync and read-only degraded mode. Prove anonymous projection, two-second target/ten-second fallback and calibration; entitled views integrate after 7I. |
| 7I — Payment and financial infrastructure | 7A ledger contract; 7E reservations, 7F cash workflows | Verified Razorpay UPI/QR, paid upgrades, receipts, cash, settlements/remittances, exceptional corrections, daily reconciliation and support. Prove paise/merchant/appointment binding and duplicate/late/out-of-order behavior in authorized test environments. |
| 7J — Notification infrastructure | 7E, 7G–7I events and entitlement; 5E provider boundary | Routine Web Push/in-app, policy-approved essential MSG91 WhatsApp/SMS, jobs/callbacks and disruption, travel and follow-up schedules. Verify consent, tenant, deduplication, three retries, expiry, localization and cost tracking. |
| 7K — Reports, analytics, operational controls | 7B–7J authoritative event/ledger sources | Role-scoped dashboards, rush hours, prediction, attendance, finance, delivery costs, secure exports and maintenance. Verify totals, masked defaults, own-activity restrictions and no duplicate counts. |
| 7L — Complete business integration | 7B–7K; 6H; applicable hosted authorization before any hosted checks | End-to-end five-portal role, data, security, transaction and sync testing with authoritative records; owner acceptance and known limitations. |

**Uncouple checkout and payment:** 7A defines stable reservation/order references and state contracts. 7E validates booking/expiry and allocates tokens atomically under the contract; 7F delivers the independent regular lane and models protected cash actions. 7I verifies settlement/capture/cash server-side and integrates idempotent fulfilment and entitlement activation. Agree late capture/expired reservation resolution without silently reinstating an expired visit or charging again. 7H queue correctness does not depend on payment: private projection tests use synthetic entitlement fixtures until 7I; 7L proves actual integrated authorization, with no live release based on fixtures.

## Phase 8 — Comprehensive testing

| Batch | Prerequisites | Deliverable and exit evidence |
| --- | --- | --- |
| 8A — Unit and business logic | 7L (start alongside each 7 batch) | Coverage report targeting ≥80% of business logic, including boundary and error paths. |
| 8B — Database and integration | 7L | Locally applied additive migrations, signed Auth/grants/RLS, constraints, rollback/forward recovery and cross-portal authoritative state. |
| 8C — End-to-end browser | 6H, 7L | Playwright patient, hospital roles, platform, Scan and Display journeys; no unresolved mocked production integration. |
| 8D — Concurrency and finance | 7L, 8B | Simultaneous bookings, token allocation, capacity, recall, payment retries, upgrades, cash and reconciliation. |
| 8E — Regression and acceptance | 8A–8D | Verify all approved requirements and V1 defect-prevention cases. |
| 8F — Testing closure | 8E | Evidence, failed/skipped/not-run accounting and unresolved-issue register; no promotion with unresolved release blocker. |

## Phase 9 — Security, performance and disaster recovery

| Batch | Prerequisites | Deliverable and exit evidence |
| --- | --- | --- |
| 9A — Application and database security | 8F, 5D | Independent applicable OWASP ASVS control review; signed access, session, station and finance abuse tests. |
| 9B — Performance and scalability | 8F; 7H/7K | Realistic workload, query plans, queue latency, prediction calibration, reporting and low-data optimization. Measure five Node processes, proxy, concurrent streams, worker contention and Supabase limits on candidate infrastructure; report observed limits, not guarantees. |
| 9C — Privacy and data protection | 8F, 7K | Retention and purge evidence, tenant and restricted-data denial, masked export and scope checks. |
| 9D — Monitoring and incident response | 9A/9C control design | Redacted logs, app and independent uptime, VPS/proxy/TLS and provider alerts, and incident runbooks; drill handoff/escalation. |
| 9E — Backup and disaster recovery | 9C/9D policies | Prove isolated restoration of Supabase database, Storage and authorized deployment configuration/recovery material; rehearse continuity against agreed recovery targets. |
| 9F — Hardening closure | 9A–9E | Reviewed closure of blocking security/performance defects, measured evidence and residual risk. |

## Phase 10 — Production readiness and deployment

| Batch | Prerequisites | Deliverable and exit evidence |
| --- | --- | --- |
| 10A — Production architecture review | 8F, 9F | Confirm Hostinger VPS sizing, actual regions, OS, topology, domains, cost and environment choices against 9B evidence; retain owner approval of the final configuration. |
| 10B — Commercial and compliance readiness | 8F, 9C; 7I/7J evidence | Professional review of privacy, terms, service fee, tax, cash/merchant contracts and limits; resolve rollout prerequisites. |
| 10C — Provider onboarding | 10A/10B | Verify Razorpay, MSG91 WhatsApp/SMS and Widget account prerequisites, Meta authentication templates, SMS DLT registration, Web Push and controlled environments. |
| 10D — Deployment preparation | 10A–10C, 9E | Prepare reproducible versioned portal images, private-network and reverse-proxy configuration, deployment authorization and locking. Verify origins, HTTPS, health/readiness, environment/secrets, controlled migration, rollback, restore, existing CI and operator runbooks/training in staging. |
| 10E — Controlled production deployment | 10D + explicit owner authorization | Deploy approved immutable versions to the authorized Hostinger target, with staged health, origin/auth/stream and rollback checks; live financial activation remains separately authorized. |
| 10F — Production sign-off | 10E | Verified evidence, release approval and zero known release-blocking defects before real hospital pilot. |

## Phase 11 — Hospital pilot and validation

| Batch | Prerequisites | Deliverable and exit evidence |
| --- | --- | --- |
| 11A — Single-hospital pilot | 10F; verified restoration and recovery readiness | One approved clinic/hospital, measured infrastructure and workflow baseline comparison, and documented support/incidents. |
| 11B — Multi-hospital pilot | 11A gates passed | Approximately 3–5 hospitals; verify tenant isolation and support/cash controls at expansion. |
| 11C — Expanded pilot | 11B + owner approval | Consider 10–20 hospitals only when operational capacity and evidence support expansion. |
| 11D — Operational calibration | Pilot evidence from 11A–11C as applicable | Assess ETA accuracy, queue fairness, adoption, staff usability, cash remittance, digital payments, delivery, cost and incident rate; remediate material issues. |
| 11E — Commercial launch approval | 11D + owner sign-off | Approve based on actual pilot evidence and operating readiness, not planned capacity. |

## Phase 12 — Commercial launch and operations

| Batch | Prerequisites | Deliverable and exit evidence |
| --- | --- | --- |
| 12A — Controlled commercial launch | 11E | Controlled launch and monitored rollback/escalation criteria. |
| 12B — Hospital onboarding and support | 12A | Repeatable permissioned onboarding, customer support and ownership handoffs. |
| 12C — Finance and settlements | 12A | Reconciled daily settlement/remittance, exception and dispute operations. |
| 12D — Monitoring, maintenance and updates | 12A | Incident readiness, maintenance and secure update verification. |
| 12E — Performance and cost optimization | 12A; actual operational metrics | Use actual capacity, availability and cost evidence for scaling or high availability; preserve privacy and accessibility. |
| 12F — Future expansion | 12A and separate owner approval for any scope | Evaluate WhatsApp beyond approved authentication and essential delivery, clinical and other features separately; evaluation does not authorize implementation. |

## Mandatory batch acceptance

Record requirement IDs, implementation scope and exclusions, dependencies, relevant skills actually used, database and security impact, tests and expected deliverables before work. At closure record actual verification evidence, limits, failed/skipped/not-run cases and regression results, updated documentation and owner approval where required. Use scoped synthetic fixtures, no bypasses, and distinct acceptance states for local engineering, hosted verification and production readiness. Never start 5C on the basis of this documentation change alone.
