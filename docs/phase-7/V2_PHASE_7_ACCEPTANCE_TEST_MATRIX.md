# Acceptance plan · Scenarios to execute

All rows are **not-tested** for the proposed business implementation. Phase 6 evidence covers presentation only. Use isolated synthetic tenants A/B, two sessions and devices, a solo clinic, separate reviewers, shared staff and distinct patient/family identities. Control server time, capture request IDs, before/after rows, events, projection and audit. Exercise both portal and direct guarded API paths, including denied paths. Use [failure register](../phase-6/PHASE_6B_VERIFICATION.md) and [final UI review](../phase-6/PHASE_6H_FINAL_UI_REVIEW.md) as seeds.

| ID / dependency | Required probes | Acceptance oracle |
| --- | --- | --- |
| B · 7A and Phase 5 | Missing licence, stale review, duplicate invitation, interrupted enrollment, self-review, setup booking | Only independently verified complete branch activates. One usable login, no orphan access |
| C · B | Solo three grants, foreign overlap, pending leave, false attendance, self-correction, revoked role, reduced capacity | Only selected active grant works. Conflicts concealed, attendance proven, commitments preserved |
| D · C | Family revocation, adult medical denial, missing consent, card replay, wrong branch, unpublished doctor | Minimal verified discovery, revoked actions denied, no unintended history |
| E · C/D | Race last two bookings for one place, 21 general plus nine protected at defaults, duplicate tabs, fourth unresolved checkout, exact cutoff and expiry, midnight and second shift | One winner per place, no oversell, same-day 001 sequence across shifts, cancelled token never reused |
| F · E | Free and paid visits, assisted consent refused, interrupted linkage, forged receipt, duplicate upgrade, repeated scan | One visit and position, no account takeover or duplicate collection. Manual path works |
| G · F | Concurrent Doctor and Reception entry, finish race, wrong patient, missing arrival, duplicate check-in, pending note, unauthorized read | Exactly one handover and occupancy, manual finish independent, doctor-only correction history |
| H · C/F/G | Hold without call, repeated hold, return at 29:59 and 30:00, delayed earlier evidence, reverse recall order, valid call, filtered page, stale device | Fixed deadline, earlier verified evidence wins, legitimate call first, no fee advantage or false cancellation |
| H2 · H | Overlap timed and indefinite breaks, stop then resume, pending leave, paused grace, stale ETA, travel without consent | No early reopening, consultation preserved, unknown range when unreliable, manual journey alternative |
| I · E/F | Duplicate capture, forged amount, wrong merchant, delayed success, uncertain QR plus cash, revoked collector, repeated refund, duplicate bank match | One fulfilment, second genuine debit reconciled, balanced immutable journals and no duplicate revenue |
| J · E/G/H/I | WhatsApp failure, explicit SMS, shared rate limit, stale push, expired entitlement, repeated milestone, fourth retry | Shared OTP controls, no unsafe fallback, essential delivery escalated, no clinical leakage |
| K · B–J | Empty periods, late event, duplicate remittance, restricted export, role change mid-download, identifying cohort | Reproducible totals, masked output and denied obsolete downloads |
| L · B–K | Five portals, lost response, conflicting edits, stream gaps, session expiry, revoked lease, duplicate worker delivery | Fresh snapshots converge, one committed result, stale writes denied. Measure two-second target and ten-second fallback |
| M · L | Laptop restart, different networks, simultaneous devices, connection loss at entry and payment, restore, unavailable camera/voice | Persistent records, manual alternatives, no offline token, no wrongful cancellation. Demonstrate audited recovery |

## Open acceptance items

| Item | Status | Evidence required |
| --- | --- | --- |
| Windows signed Scan arrival | Local timeout retained from Phase 7F. The signed journey completed in accepted CI. | Reproduce the local station confirmation with client, route and database timing. |
| Physical camera and printer | Pending hardware acceptance. | Perform camera and manual fallback checks on an approved station, then verify 58 mm and 80 mm printer output. |
| Supervisory Phase 7G review | Accepted for local engineering. | Phase 7G exact-head CI 50363410935. |
| Supervisory Phase 7H review | Pending. | Review queue, protected expiry, uncertainty, travel and reconnect evidence. |
| Smart Queue calibration and physical multi-device recovery | Pending later validation. | Phase 7M, 8E.1 and 9B require independent duration calibration, real devices and cutoff/reconnect evidence. |

## 7M environment and later gates

Run five test builds against persistent local Supabase/Docker volumes on an existing laptop. Use isolated synthetic fixtures, test OTP and deterministic payment and notification simulators, including timeout, reorder and callback replay. Verify production rejects test flags. Use a free private authenticated HTTPS tunnel or private port forwarding for approved app origins only. Test LAN and different networks. Keep database, admin, service credentials and loopback previews private. Target zero additional spend. Stop at free limits and record blocked cases. Demonstrate encrypted backup, shutdown persistence, isolated reset and restoration before destructive fixture changes.

8D repeats races with actual transactions and independent sessions. Demonstrate test sensitivity with controlled failing fixtures. 8E records code-quality triage. 8E.1 requires [TEST-001](../V2_REQUIREMENTS.md#test-001--comprehensive-interactive-and-exploratory-testing) before 8F. For each control and requirement record build, portal, role, route, control ID, precondition, input class, concurrent actor or interruption, locale, viewport, assistive mode, expected, actual, evidence, severity, defect, owner, retest and status. Reconcile inventory against routes, scoped permissions and rendered controls, including previously unverified Phase 6 paths. Report applicable, exercised, passed, failed, corrected, blocked and not-tested totals with exclusions justified. Corrected requires independent retest before pass. Open critical/high defects block release. 9B validates performance and prediction. 9C verifies privacy and purge.

## Phase 7I local acceptance

| Area | Evidence | Status |
|---|---|---|
| Payment, cash and ledger authority | Phase 7I database and signed browser regressions | Verification pending |
| Provider, tax and remittance settings | Owner/provider and financial/legal review | Outstanding |
| Physical receipt printing and existing camera/scanner requirements | External acceptance | Outstanding |

## Phase 7I.1 acceptance

| Area | Evidence | Acceptance |
|---|---|---|
| Financial authority, unmatched association and command recovery | [Corrective closure evidence](PHASE_7I_1_CORRECTIVE_CLOSURE_REPORT.md) | Supervisory review |
| Unicode receipts | Latin and Devanagari document checks | Physical printer pending |
| Windows receptionist queue refresh | Bounded signed-browser diagnostics | Retain separately if reproduced |

## Phase 7J local acceptance

| Area | Evidence | Status |
|---|---|---|
| Notification events, durable claims, callback and retry | [Phase 7J verification](PHASE_7J_VERIFICATION_REPORT.md) | Local verification |
| MSG91, Web Push, approved templates, costs and device permission | External account/provider and device proof | Outstanding |

## Interrupted verification follow-up

Phase 7J notification locale navigation returns to the confirmed appointment before verifying token 001. The subscription consent, expiry and callback regressions are included in the final authority test suite. External provider approval and physical device verification remain pending.

## Phase 7K recovery and release gates

| Area | Evidence | Outstanding acceptance |
| --- | --- | --- |
| Reports and secure exports | [Metrics](V2_REPORTING_METRIC_DEFINITIONS.md), [verification](PHASE_7K_VERIFICATION_REPORT.md) | Privacy overlap and suppression policy, export retention, real workload and device validation |
| Prediction and staffing depth | [Metric definitions](V2_REPORTING_METRIC_DEFINITIONS.md) | Approved sample policy, source coverage, calibration and production load |
| Maintenance notices | [Security review](PHASE_7K_SECURITY_REVIEW.md) | Approved expanded tenant targeting and external delivery, localization and multi-device review |

Phase 7K.1 corrective engineering, migration 49 and the original scenario coverage are documented in the [corrective closure report](PHASE_7K_1_CORRECTIVE_CLOSURE_REPORT.md). Overlap policy, production retention, external messaging and other inherited acceptance gates remain pending. Phase 7L is outside this phase.

## Phase 7L local closure

The [50 individual integration outcomes](PHASE_7L_SCENARIO_COVERAGE_MATRIX.md) and [runtime feature reconciliation](PHASE_7L_INTEGRATION_TRACEABILITY_MATRIX.md) track additional local acceptance. Consult the [verification and parity report](PHASE_7L_LOCAL_CI_PARITY_REPORT.md) for exact execution evidence. Hosted acceptance remains separately authorized. All prior external, hardware, localization and production gates retain their original status.
