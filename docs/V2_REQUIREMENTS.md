# MASTER-SPEC-001 — OCAIS V2 product requirements

**Authority:** Owner-approved consolidated baseline. This document governs future scope; the accepted implementation and historical evidence remain intact. “Must” denotes required behavior, not a claim of delivery. Use the [traceability matrix](./phase-2/V2_REQUIREMENTS_TRACEABILITY.md) for IDs and evidence, [roadmap](./phase-2/V2_IMPLEMENTATION_ROADMAP.md) for ordering, [feature register](./V2_APPROVED_FEATURE_REGISTER.md) for approved and excluded features, and [revision report](./V2_REQUIREMENTS_ROADMAP_REVISION_REPORT.md) for conflicts and open decisions.

OCAIS is a commercially deployable, multi-tenant Smart Appointment & Queue Management Platform: it reduces waits and congestion, provides transparent consultation estimates, supports online and walk-in care at clinics of any size, and offers sustainable ₹20 digital booking/tracking. It is not a hospital management suite, EHR, pharmacy, or doctor billing platform. The [V1 inventory](./V1_FEATURE_INVENTORY.md), [routes](./V1_PAGE_AND_ROUTE_INVENTORY.md), [workflows](./V1_WORKFLOW_DOCUMENTATION.md), [visual specification](./V1_UI_DESIGN_SPECIFICATION.md), [database analysis](./V1_DATABASE_ANALYSIS.md), and [known issues](./V1_KNOWN_ISSUES.md) describe the relevant baseline, not defects or superseded scope to reproduce.

## Specification register

The owner’s consolidation supplies the confirmed scope below. No separately versioned originals for these 17 IDs were located in the repository; unstated field limits, policies and workflows are not inferred. Each label anchors the relevant requirements and has a corresponding trace group.

| Approved source | Requirement section |
| --- | --- |
| SA-SPEC-001 | [Super Admin](#super-admin) |
| HOS-SPEC-001 | [Hospital registration and management](#hospital-registration-and-management) |
| HA-SPEC-001 | [Hospital Administrator](#hospital-administrator) |
| DOC-SPEC-001 | [Doctor](#doctor) |
| REC-SPEC-001 | [Receptionist](#receptionist) |
| PAT-SPEC-001 | [Patient and family](#patient-and-family) |
| FLEX-SPEC-001 | [Flexible staffing](#flexible-staffing) |
| SESSION-SPEC-001 | [Authentication and sessions](#authentication-and-sessions) |
| BOOK-SPEC-001 | [Booking services](#booking-services) |
| PAY-SPEC-001 | [Service fee policy](#service-fee-policy) |
| RBAC-SPEC-001 | [Authorization](#authorization) |
| APPT-SPEC-001 | [Appointment lifecycle](#appointment-lifecycle) |
| QUEUE-SPEC-001 | [Smart Queue Engine](#smart-queue-engine) |
| CONSULT-SPEC-001 | [Operational consultation](#operational-consultation) |
| PAYMENT-SPEC-001 | [Financial infrastructure](#financial-infrastructure) |
| NOTIFY-SPEC-001 | [Notification infrastructure](#notification-infrastructure) |
| REPORT-SPEC-001 | [Reports and analytics](#reports-and-analytics) |

## Application and universal requirements

| Portal | Port | Primary responsibility and actor |
| --- | --- | --- |
| Patient | 3000 | Account owner/authorized family booker: registration, discovery, booking, history and entitled tracking. |
| Hospital | 3001 | Administrator, Doctor or Receptionist in one validated role and tenant at a time; operational workflows. |
| Super Admin | 3002 | Individually authorized platform operators; onboarding, finance, oversight and maintenance with scoped privileged approvals. |
| Display | 3003 | Restricted station; waiting-room audience receives only anonymous token, doctor and cabin projection. |
| Scan | 3004 | Restricted station; authorized QR verification/check-in only; manual alternative in Hospital. |

Preserve the modular monolith and shared packages: Next.js, React, TypeScript, Tailwind CSS, pnpm, Turborepo, Supabase PostgreSQL/Auth/Realtime/Storage, GitHub Actions, Docker and Playwright. Razorpay, MSG91 and Web Push are approved integrations, not production evidence. No parallel token issuer or unnecessary microservices.

Hostinger is the selected application hosting provider. Keep five independent portal origins and managed Supabase services separated by environment. The candidate VPS size, region, OS and deployment tooling remain subject to verification, measured capacity and owner approval. See [HOST-001](./phase-2/HOST_001_ARCHITECTURE_AMENDMENT.md) and [HOST-002](./phase-3/HOST_002_INFRASTRUCTURE_COMPATIBILITY_AUDIT.md).

All applicable surfaces use 12-hour AM/PM displays and timezone-aware timestamps (hospital-local consultation day), English/Hindi/Marathi, desktop/tablet/mobile layouts, accessible navigation and WCAG 2.2 AA target. Minimize patient information; enforce server authorization and tenant/owner RLS, keep credentials server-only, make critical operations atomic and finance/admin actions auditable. Require protected backups and verified restoration, comprehensive functional/integration/concurrency/browser tests, at least 80% business-logic unit coverage target and zero known release-blocking defects. Preserve Phase 5 controls; never weaken authorization to pass tests.

Keep V2's repository, provider project, schema, secrets and deployment separate from V1. Retain strict TypeScript, one typed schema, versioned migrations and documented architecture decisions. Validate untrusted input, await authorization, parameterize queries, use CSP/safe errors, exclude credentials from DTOs and forbid production mock fallbacks. Review query-driven indexes, list pagination, pooling, tenant-safe caching, background delivery, N+1 patterns and protected monitoring; measure scaling rather than assume it.

## Super Admin

Named operators use a private login ID, never their business email, plus strong password and mandatory TOTP. Official business email is contact only. No shared credentials. Secure offline bootstrap/recovery; controlled dashboard provisioning of additional operators; independent approval for sensitive privileges/actions; suspend, deactivate and reactivate with a guard against losing the last operational administrator. Verify hospitals and initial/additional Hospital Administrators, activate/suspend tenants, oversee platform finances, authorize hospital cash collection, reconcile amounts and approve exceptional corrections under independent controls. Oversee notifications, platform analytics, support and maintenance. No routine medical data access: exceptional access requires independent approval, documented justification, minimum scope, recent authentication, expiry and audit.

## Hospital registration and management

Each physical branch is a distinct tenant. Multi-step drafts capture official identity/address, ownership/organization, contact and authorized representative, and applicable registration/licensing verification. Optional logo/photos and map coordinates. Configure departments, hours, holidays/temporary closures, individual schedules, optional cabins and Scan/Display stations, booking and queue parameters. No facilities information module. Track onboarding progress separately from verification. Pre-activation administrators may configure setup, never process real appointments/payments. Platform approval activates, including single-doctor clinics. Material identity/address/licence changes require controlled review.

## Hospital Administrator

Manage authorized tenant onboarding/configuration, staff and doctor lifecycle, employment, departments, schedules, leave, approved attendance corrections, capacity and optional cabins/devices. Review recommended capacity and adjust within approved controls. A clinic owner in the Administrator context may approve own routine schedules; formal leave and attendance corrections require independent approval. Cannot self-grant privileges or approve financial exceptions. Tenant reports, permitted financial reports and independently authorized cash collection are separate permissions; administrative access does not imply clinical access.

## Doctor

Professionally verified and active in the applicable hospital assignment before clinical work. Doctor experience and consultation languages are mandatory before public profile publication; a database default is not proof that experience was supplied. Manage assigned queue (including pause/resume and authorized missed-token transitions), verify patient identity, record consultation timing/short notes, recommend next visit and view own operational reports. Access patient-reported medical information only for the authorized care context. No consultation charging, general EHR, unrestricted patient browsing or staff performance rankings.

## Receptionist

Within an authorized tenant/role, handle regular/paid walk-ins, assisted booking with patient consent, eligible manual/authorized QR arrival and printed slips. Scope patient lookup to task; do not impersonate. Separately authorized collectors record cash received and export restricted own-collection/own-activity views, not approve corrections. Preserve patient ownership, booking safeguards and historical records.

## Patient and family

Registration is phone-first: mobile number, name, age, gender response including **Prefer not to say**, applicable privacy information and required acknowledgements. Optional: DOB, email, alternate contact, address, justified emergency contact, preferred language and medical profile. No patient/family photos or unnecessary identity documents. Family permissions distinguish relationship, guardianship, booking delegation and medical access; adult booking authority does not grant medical access. Support non-smartphone users via walk-ins, authorized assistance and printable slips.

Optional patient-reported medical data: blood group, allergies, medical conditions, current medicines, prior surgeries, relevant history, height/weight and assistance requirements. Label patient-reported versus professionally verified provenance; unknown allergy status is not “no known allergies.” Restricted to explicit patient/clinical authority; never expose in discovery, routine reports or messages.

Support hospital/doctor discovery by applicable name, specialty and location, favourites, limited revocable QR Digital Patient Card (identifier, not authentication), ordinary appointment and payment history, optional Senior Citizen Mode for ages 60+ (ordinary accessibility for all ages), low-data mode, opt-in location with manual location/travel-duration alternatives, and simple follow-up reminders. Location is never proof of arrival. Preserve authorized walk-in linkage; a printed receipt, QR, SMS access or knowledge of a record is not sufficient to claim historical patient ownership.

### Registration and collection classification

The [approved six-category field register](./V2_REGISTRATION_FIELDS.md) defines field-level requiredness, activation and publication gates. The table below summarizes them and does not override the register or authorize full onboarding implementation in 5C.2.

| Entity | Initial / before operational approval | Optional / progressive | Restricted / system-managed |
| --- | --- | --- | --- |
| Super Admin | Individually authorized private login ID, strong password, mandatory TOTP, official business email for contact, controlled bootstrap or dashboard provisioning. | No additional fields approved here. | Keep login identifiers, credentials, factors, independent approvals and recovery evidence restricted; business email is not a login ID. |
| Hospital | Draft supports incremental collection; before activation verify official identity/address, organization and ownership, official contacts, representative and applicable registration/licences. Set up operational configuration and an approved initial Administrator. | Logo/photos, coordinates, cabins and dedicated stations; no facilities module. | Verification evidence and representative contact are restricted; tenant ID, approval state and onboarding completion derived/audited. |
| Hospital Administrator | Verified staff identity, branch membership, mandatory employee ID unique in the hospital, and separately approved Administrator grant. Platform approves the initial and every additional appointment; no self-grant. | Shared staff profile fields only as operationally necessary. | Private staff credentials and approval evidence; no exposure through profile APIs. |
| Doctor | Verified staff identity, branch membership, mandatory employee ID unique in the hospital, approved Doctor grant and verified professional registration/qualifications before clinical activation. Establish assignment, schedule and duration fallback before booking. Require experience and consultation languages before public publication. | Other relevant profile fields, specialty/department where applicable and cabin if used. | Verification evidence and contact restricted; availability derives from assignment/schedule/absence, not a substitute for approval. No consultation-fee field. |
| Receptionist | Verified staff identity, branch membership, mandatory employee ID unique in the hospital, and approved Receptionist grant. Cash collection additionally requires separate authorization. | Shared staff profile fields only as operationally necessary. | Private credentials, approvals and limited task context; no implied clinical or finance correction access. |
| Patient/family | Required patient fields above; verify relationship/guardian/delegation as applicable before restricted action. | Contact and patient-reported details above; collect only for clear purpose. | Medical, family permissions, contact, privacy evidence and optional location restricted; account/consent provenance and entitlements system-managed. |

Shared staff fields: name and authorized private identity/contact for authorized staff onboarding; designation, department and employment/schedule details only as operationally necessary. Restrict attendance, leave reasons and employment status. No payroll scope.

## Flexible staffing

One verified identity can have multiple independently approved hospital memberships and any valid combination of Administrator, Doctor and Receptionist. Validate **one active hospital and role** on the server with no union of privileges. Switching invalidates previous subscriptions/cached context and must not extend session expiry. Support account-, membership- and role-level revocation. Employee IDs are mandatory on active memberships and unique within each hospital, not global identifiers. Additional Hospital Administrator appointments require platform approval. Prevent cross-hospital schedule conflicts; preserve historical records and audit on deactivation. A verified doctor may perform all three roles when separately authorized but cannot grant themselves privileges. Never automatically merge identities by name, email or phone. All essential workflows have manual alternatives to optional Scan/Display hardware.

## Authentication and sessions

Supabase Auth remains sole issuer; retain exact native subject/session, portal and factor binding. Supabase generates and verifies ordinary patient OTPs; MSG91 WhatsApp and SMS are delivery only. Patient assurance is application-managed TOTP, never falsely labelled native AAL2. Staff policy changes below are future Phase 5C work, not accepted 5B runtime claims.

| Identity | Login and MFA | Target session and recent authentication |
| --- | --- | --- |
| Hospital staff | Private identity, 8–16 digit PIN, mandatory TOTP. | Default idle 120 min; maximum 16 h; recent 5 min; configurable within approved security limits. |
| Super Admin | Private login ID, strong password, mandatory TOTP. | Max 8 h; idle 5 min; recent 2 min. |
| Patient | Mobile Supabase OTP: MSG91 WhatsApp first, with user-requested MSG91 SMS as the alternative. Both share the approved four requests and eight verification attempts per ten minutes and 30 s resend control; live delivery is subject to provider validation. Optional TOTP; once enrolled required on subsequent authentication. | Standard 8 h; explicit Remember Me up to 30 days within provider limits. |
| Dedicated devices | Restricted revocable station identities/leases; not staff login. | Invalidate on revocation/expiry; narrow permitted context/actions. |

Passive polling, notifications and automatic queue updates do not extend inactivity. Switching roles must not extend session expiry. Recovery is independently verified and human-assisted; neither WhatsApp nor SMS OTP alone bypasses enrolled TOTP. The MSG91 OTP Widget is the selected replacement-contact proof candidate, subject to validation; possession is neither patient identity nor recovery authority. Historical patient record ownership requires hospital-assisted verification. Authorized same-hospital administration may recover eligible hospital-local staff only within approved scope. Shared multi-hospital staff credential recovery is independently verified and platform-controlled; one hospital must not reset shared credentials affecting other hospitals. Hospital Administrator recovery remains under platform oversight and platform operator recovery uses a controlled offline procedure. Verify identity and authorization, audit, invalidate old access, securely re-enroll. No unverified recovery endpoint.

## Authorization

Require role, tenant, current native session/factor, relationship/ownership, resource state and any separate approval or paid entitlement at the relevant server and database boundary. No permission by UI visibility, legacy claims alone, QR possession, phone knowledge, or client-supplied tenant. Keep public projections, private tracking, sensitive clinical records and financial authorization separate. The [Phase 5C authorization matrix](./phase-2/V2_FUTURE_DATA_AND_SECURITY_IMPACT.md) defines deny-by-default paths and future evidence.

## Booking services

Online appointment ₹20; paid walk-in ₹20; regular walk-in ₹0. Optional ₹20 upgrade preserves appointment identity, token, queue position and arrival status. Paying has no effect on clinical treatment or operational queue priority. Private tracking, Virtual Waiting Room, personal estimates and travel alerts require verified entitlement. Regular walk-ins retain public display, physical announcements and slips. Registration, family profiles, Digital Patient Cards, ordinary history and simple follow-ups are not paywalled. Doctor consultation charges are wholly outside OCAIS: no display, capture, collection, filters, settings, accounting or revenue; [safely retire legacy dependencies](./phase-2/V2_FUTURE_DATA_AND_SECURITY_IMPACT.md#consultation-fee-retirement) later.

## Service fee policy

₹20 including applicable taxes, no surcharge. Voluntary cancellation and no-show are non-refundable. Use a small inline checkout warning, no checkbox/pop-up/extra acknowledgement; repeat prominently in the mandatory cancellation confirmation. Preserve legally required exceptional corrections for duplicate collection, failed debit, wrong amount, undelivered service or applicable hospital disruption. No ordinary voluntary refund and no hospital approval of corrections; use restricted platform authorization and independent controls. Tax, merchant and cash agreements, remittance deadlines and outstanding limits need professional review before commercial rollout.

## Appointment lifecycle

Only same-day appointments in hospital-local time. Configurable opening, default two hours before a consultation session, never before the consultation date. Checkout reservation defaults to five minutes, constrained to 3–10 minutes; max three unresolved checkouts. Atomically allocate token sequence from 001 per hospital/doctor assignment/consultation date, resetting daily not by shift; never reuse cancelled numbers. Prevent duplicate active visits and duplicate check-ins. Manual or authorized QR arrival only (never GPS-only).

No voluntary rescheduling; eligible cancellation then new booking is distinct. Hospital-caused cancellation or absence allows controlled free replacement/reschedule/transfer with patient agreement and no second fee. Follow-up recommendation is not advance booking. Keep visit, queue, payment and tracking entitlement states independent. Receipt of payment alone never bypasses booking fulfilment safeguards.

## Smart Queue Engine

One unified paid/regular queue for the applicable doctor/session. Recommend capacity; authorized Administrator approves/adjusts; reserve 30% walk-in capacity by default, configurable. Actual call begins missed-token grace (default 5 min, allowed 2–15). Authorized transition; multiple controlled recalls until closure. First verified recall first served; recalled patient comes next eligible after active consultation and any already valid call. No interruption of an active consultation, priority manipulation or payment priority. Recompute on arrival, delay, pause/resume, duration and cabin changes; automatic occupancy with audited corrections.

Estimate ranges using both paid and regular patients, actual durations and operational signals; configured duration fallback when evidence insufficient, freshness/uncertainty visible, never exact-time guarantees. No diagnoses, medicines or note contents as inputs. Detect congestion. Entitled Virtual Waiting Room and optional travel guidance use default 20-minute patient-configurable arrival buffer. Target normal Realtime sync in two seconds, fallback refresh ten seconds; show freshness and read-only degraded state on connectivity failure. Manual authorized contingency and later audited reconciliation, not unsafe offline mutations. Public displays show current/upcoming eligible tokens, doctor and cabin only; never names, medical/phone data or payment class.

## Operational consultation

Verify arrival → call eligible token → verify identity → start → optionally review authorized patient-reported data → deliver treatment outside OCAIS clinical documentation → enter mandatory short note → optionally recommend next visit → complete → update queue, duration, cabin occupancy and estimates. Protect the short note as sensitive; finalized corrections retain audit history; exclude notes and medical data from ordinary reports, displays and external messages. Provide operational appointment history and simple reminders only. Clinical summaries, prescriptions, medicine catalogues, diagnosis, detailed clinical documentation, vitals, lab/medical reports, treatment plans and EHR are [deferred](./V2_APPROVED_FEATURE_REGISTER.md#deferred-and-unapproved).

## Financial infrastructure

Razorpay primary behind a provider-independent boundary; UPI/dynamic UPI QR only for digital, with transaction-scoped secure UPI links. Verify authenticity, order ID, signature, amount 2,000 paise, INR, merchant environment, captured status, appointment association and fulfilment eligibility server-side. Duplicate, delayed, missing or reordered events cannot duplicate appointment, charge records or entitlement activation. All service revenue belongs to OCAIS, no hospital share. Integer paise; no banking passwords, UPI PINs, card credentials or payment OTPs.

Issue automatic receipts, downloadable PDF and cash prints when needed. Daily reconciliation, support tickets and restricted financial exceptions. Cash: independently authorize hospital and individual collector; require explicit received confirmation; immutable history, cash ledger, collection reconciliation, remittance and outstanding balance tracking, verified bank evidence and independent correction controls. Remittance is not a second patient payment. No real payment tests until separately approved release activities.

## Owner amendments for Phase 6B and later

These clauses govern future work wherever older examples differ. All other approved specifications and release gates remain in effect.

- **BRAND-001** Use OCAIS on every public surface, including installed app names. Keep V2, package names and internal development identifiers in engineering contexts only.
- **DEPLOY-001** Subject to availability and ownership, use Patient `ocais.in`, Hospital `hospital.ocais.in`, Super Admin `admin.ocais.in`, Display `display.ocais.in` and Scan `scan.ocais.in`. Each has its own application, Docker image, container and authentication boundary. Retain Hostinger, Nginx and managed Supabase. Initially deploy only the first three. Fully develop and test both kiosks before their separate rollout. Preserve manual check-in and token announcements throughout.
- **MOBILE-001** Preserve scoped PWA support. Plan Android and iOS publication for Patient and Hospital after native compatibility, security and store compliance review.
- **COST-001** Measure messaging, payment, database, network and infrastructure spend. Optimize without compromising UX, accessibility, equal queue accuracy, security or essential delivery. Keep WhatsApp-first OTP with explicit SMS fallback. Prefer Push/in-app for suitable routine events. Deduplicate logical messages, retry only transient failures within bounds and preserve essential fallback and escalation even when cost targets are exceeded.
- **PILOT-001** Gradually onboard 10–15 hospitals over 3–4 months after applicable gates. Performance-test Hostinger KVM 2 as the initial candidate. Supabase Free is for synthetic testing. Pro is recommended for real hospital operations. No purchases now. Prohibit real patient data before applicable release gates pass.
- **QUALITY-001** Green tests alone cannot establish readiness. For every critical workflow document at least five applicable failure or misuse cases and expected recovery before acceptance. Exercise concurrency, double clicks, retries, timeouts, refreshes, stale sessions and partial failures. Enforce authorization, persistent idempotency, atomic transitions and recovery where applicable. Preserve equal queue treatment. Future payments must verify provider-order ownership, amount and state before reuse, deduplicate webhooks, prevent duplicate fulfilment and reconcile uncertain outcomes. Use genuine integration and concurrency tests when mocks cannot prove invariants. Demonstrate test sensitivity, CI inclusion and remaining risk. See the [scenario register](./phase-6/PHASE_6B_VERIFICATION.md).

## Notification infrastructure

Routine notifications use Web Push and in-app first. Essential notifications may use MSG91 WhatsApp or SMS under approved delivery policies. Keep messaging interfaces provider-independent; no promotion. Persist recipient-authorized jobs with deduplication, expiry, secure links and verified callbacks. At most three automatic retries for eligible non-authentication messages. English/Hindi/Marathi; no clinical details/notes externally. Essential security/disruption messages independent of payment; private queue milestones require live entitlement. Messaging cost target below ₹1 per paid booking, with essential exceptions.

Milestones: five ahead, three ahead, next eligible, token called, significant delay ≥15 min with deduplication, prepare ten minutes before suggested departure, departure, one day before a recommended visit, and when same-day booking opens. WhatsApp use beyond patient OTP and policy-approved essential notifications remains deferred to separate approval. Use central OCAIS identity, the applicable consent and approved localized templates; WhatsApp booking remains unapproved.

## Reports and analytics

Platform dashboards for authorized Super Admin, hospital operations/finance for scoped Administrator, own operations for Doctor, own activity/authorized collection reports for Receptionist, own appointment/payment history for Patient. Daily, weekly, monthly, yearly and custom periods; default Today for hospital operations, current month for platform finance. Live views, automatic daily/monthly summaries and on-demand PDF, Excel and CSV exports. Reception exports only own authorized slices. Default aggregate/masked; detailed access independently authorized.

Measure unique, active and completed appointments, cancellations/no-shows/hospital disruptions, missed and recalled tokens, mean/median/P90 and wait distributions, hourly/weekday heatmaps, doctor/department filters, capacity, prediction error/range coverage/availability, attendance/leave, cabin occupancy, paid/regular adoption, UPI/cash collections, settlements/remittances/outstanding balances, reconciliation, notification delivery/cost, support tickets and onboarding progress. Exclude clinical data and notes. Never double count upgrades, duplicate events or remittance; do not rank staff competitively, score clinical performance misleadingly or create revenue pressure incentives.
