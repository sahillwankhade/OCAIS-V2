# MASTER-SPEC-001 — revision and checkpoint preservation report

**Scope:** Documentation consolidation only. Phases 1–4 complete; 5A and 5B accepted engineering; 5C–5E not started. Do not start 5C without explicit owner approval. Release and hosted verification remain outstanding.

## Checkpoint and interrupted work

- Repository [OCAIS V2](https://github.com/sahillwankhade/OCAIS-V2), dedicated worktree `C:/Users/Sahil/.codex/worktrees/phase-5-authentication-security/OCAIS-V2`, branch `codex/phase-5-authentication-security`. Verified Git root/worktree metadata, origin, HEAD, tracking branch and ancestor relationships before edits.
- Accepted implementation [8529cc61f96c195253d898ad608065d32a08b453](https://github.com/sahillwankhade/OCAIS-V2/commit/8529cc61f96c195253d898ad608065d32a08b453), closure/starting [417ccdaa1d78fa90d5b6e4fb07889b5bb134214f](https://github.com/sahillwankhade/OCAIS-V2/commit/417ccdaa1d78fa90d5b6e4fb07889b5bb134214f). At preflight, [draft PR #3](https://github.com/sahillwankhade/OCAIS-V2/pull/3) was open and unmerged at closure HEAD.
- [Implementation CI](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48360187480) and [closure CI](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48365715849) are prior evidence, separate from revision CI. Accepted engineering: 15 migrations; generated types matched; 59 database/signed Auth + 22 unit + 8 authentication browser + 5 smoke = **94 passing automated tests**, five portal builds. Closure run was verified at its exact commit: Dependency Review, Lint & Typecheck, Database Integration Tests, Unit Tests, Secret Scan and Build All Portals all succeeded.
- Historical records retained: [Batch A](./phase-5/PHASE_5_BATCH_A_COMPLETION_REPORT.md), [Batch B](./phase-5/PHASE_5_BATCH_B_COMPLETION_REPORT.md), [security review](./phase-5/PHASE_5_BATCH_B_SECURITY_REVIEW.md), [MFA decision](./phase-5/PHASE_5_BATCH_B_PATIENT_MFA_DECISION.md) and [recovery](./phase-5/V2_MFA_ENROLLMENT_AND_RECOVERY.md). Batch B recorded verified source-archive integrity (208 entries; SHA-256 in the report), not a database restore. 5E and 9E still require actual backup restoration evidence.
- Phone-only native TOTP enrollment previously failed because the provider built its account label from an empty email. The accepted application-managed factor removed that dependency without inventing an email or a native AAL2 claim. Provider OTP and signed native sessions remain authoritative; an OTP-only bearer cannot read protected data where the enrolled factor is required.
- Recovered exactly seven unstaged/untracked Markdown drafts, with no unrelated changes in the authorized worktree. Existing work had already assembled baseline ID groupings, the V1 defect crosswalk, phase structure, architecture amendment, future data inventory and earlier feature register. The drafts still used the prior 20-feature shortlist, older clinical/refund/cash and single-role assumptions; consolidation retained useful content/lineage while replacing stale approvals. No original V2, V1 or hosted project write.

| Deliverable owner | Contents |
| --- | --- |
| [Master requirements](./V2_REQUIREMENTS.md) | Consolidated 17-spec register, product/global requirements, portal responsibility, role/field policies and explicit master precedence. Standalone specification originals not found in tracked docs; the owner's consolidation is the evidence of approval. |
| [Feature register](./V2_APPROVED_FEATURE_REGISTER.md) | 19 original IDs with portal/actor, database/security and batch acceptance, and separately deferred/unapproved scope. |
| [Roadmap](./phase-2/V2_IMPLEMENTATION_ROADMAP.md) | 12 phases, per-subphase dependencies, checkout/payment staging, testing, release, pilot and acceptance gates. |
| [Traceability](./phase-2/V2_REQUIREMENTS_TRACEABILITY.md) | Current requirement/feature ID mapping, source/status/role/dependency/data/security/evidence and old IDs/V1 defect regressions. |
| [Compatibility, DB and 5C plan](./phase-2/V2_FUTURE_DATA_AND_SECURITY_IMPACT.md) | Inspected foundation, authorization matrix, proposed expansions, 5C scope and acceptance, migration/fee retirement and security testing. |
| [Historical architecture notice](./phase-2/V2_SYSTEM_ARCHITECTURE.md) | Points Phase 2 readers to current authority; historical body unchanged. |
| This report | Accepted evidence, revision lineage, historical conflicts and open decisions. |

## Historical requirement conflicts

Current owner decisions supersede older proposals only for the conflicting scope. Historical audit/completion evidence remains true of its checkpoint.

| Historical proposal or assumption | Current resolution | Delivery or review |
| --- | --- | --- |
| Single hospital and role per staff identity; multi-hospital identity only a proposal | Multiple independently approved memberships and roles; one validated active pair, no union. Existing role binding remains until reviewed additive change. | 5C/7C; D01–D04 |
| Accepted staff timeout 8 h/15 min; previous provider/credential or native patient AAL2 assumptions | Deliberately change staff targets to max 16 h/default idle 120 min and retain five-minute recency; Supabase sole issuer, accepted application patient TOTP unchanged, test literal PIN bounds and claims. | 5C/5E |
| Shared admin or email-as-login; simple same-hospital PIN reset or SMS recovery | Named private identities, mandatory operator factors, independent approvals, safe offline bootstrap and verified human recovery with revocation/re-enrollment. | 5D/5E |
| 20 additions and comprehensive consultation with prescriptions/forms/clinical summaries | 19 approved original IDs; feature 20 and broad clinical suite deferred. Short restricted note, operational history, optional recommendation/reminders only; preserve historical records. | 7G/7J; D08 |
| Hospital facilities profile; universal hardware assumption | Facilities module excluded; clinics may have optional cabins/stations and use manual essential paths. | 7B/7C, 6F/7F |
| All booking/walk-in fee treatment unsettled, refunds broadly described, consultation-fee data usable | ₹20 online/paid walk-in, free regular and optional speed-neutral tracking upgrade; no voluntary cancel/no-show refund, lawful exceptions only. Consultation charges outside product; reviewed retirement after dependency proof. | 7A/7E–7I/7K, 10B |
| Advance booking/self-reschedule, GPS arrival, queue priority assumptions | Same-day local date; no voluntary reschedule/GPS check-in; controlled free hospital disruption replacement, atomic daily tokens and unified queue. | 7E–7H |
| Cash previously not authorized, mixed gateway methods or revenue sharing | Approved controlled cash ledger and UPI/dynamic QR only for digital, ₹20 incl taxes, no sharing; independent corrections and verified remittance. | 7I/10B |
| Outbound WhatsApp as launch baseline | MSG91 SMS, Web Push and in-app; WhatsApp later evaluation only, booking via WhatsApp unapproved. | 7J/10C, 12F |
| Legacy 3-build/custom issuer/exact visual reproduction assumptions | Five portals, Supabase Auth and modular monolith; preserve recognizable identity with accessibility and reliability improvements, not exact cloning. | 6A–6H; 7L |
| Older exact retention periods and technical prescriptions in design artifacts | Retention remains a reviewed decision (D17); previous route names, data layouts and provider-specific transport are not current contracts. Relevant baseline requirements remain in the trace crosswalk. | 5C, 7A, 9C, 10B |
| Old baseline patient demographics had no distinct “Prefer not to say”; broad family linking could imply broad access | Add exact response and privacy acknowledgment through reviewed profile change; relationship, booking and medical access independent. | 5C, 7A/7D |
| Public queue implied identifiable details; automatic direct scan or routes were treated as authorization | Anonymous doctor/cabin/token only, no payment class; server-authorized action and separately scoped devices; private tracking needs entitlement. | 5C/5E, 7F/7H |

## Outstanding decisions and risks

All items below are **unresolved design/operational decisions**; approved product constraints still apply. The batch must record approver and decision evidence before dependent delivery, not invent values.

| ID | Decision / material risk | Assigned phase and acceptance gate |
| --- | --- | --- |
| D01 | Exact multi-membership schema and verified migration mapping; risk wrong identity merge. | 5C.1: owner design review, legacy lineage and duplicate/ambiguity cases. |
| D02 | Role-switching transaction design; stale retries or old scopes. | 5C.2: atomicity/expiry and signed concurrent switch/revoke proof. |
| D03 | Realtime subscription revocation; open sockets may outlive authorization. | 5C.4, then 5E: prove old delivery denied and reconnect reauthorized locally and hosted. |
| D04 | Independent privileged approval workflows and last-admin guard; conflict of interest. | 5D: model separate approvals; 7B/7I exercise deny-self, last-admin and audit. |
| D05 | Detailed identity recovery and approved evidence; loss/identity mix-up. | 5D procedure review/drill and 5E readiness before any real patient. |
| D06 | Booking opening configuration limits beyond approved same-day boundary and two-hour default. | 7A/7E: agree allowed range and hospital-local boundary acceptance. |
| D07 | Release policy for unused 30% default walk-in reservation. | 7A/7E/7H: review fairness/capacity simulations and concurrent limits. |
| D08 | Short consultation note length and exceptional completion handling. | 7A/7G: approve minimum data and exception/audit rules; mandatory note baseline unchanged. |
| D09 | Prediction algorithm and minimum sample count. | 7H and 9B: transparent calibration and holdout tests, sparse fallback. |
| D10 | Congestion thresholds and clearing/hysteresis rules. | 7H/7J: tune with real-shaped scenarios and duplicate suppression proof. |
| D11 | Cash settlement deadlines. | 7I design, 10B professional approval and delinquency simulation. |
| D12 | Outstanding cash-balance limits and escalation. | 7I/10B: approved limits and blocked/alerted excess flow. |
| D13 | Hospital cash collection agreements. | 10B: professional review, signed authority before live collection. |
| D14 | Merchant pricing and commercial provider agreements. | 10B/10C: provider/commercial review, no patient surcharge or change to ₹20 without approval. |
| D15 | Tax treatment and legally required exception handling. | 10B: professional sign-off tied to receipts/reconciliation. |
| D16 | SMS commercial rates. | 7J cost instrumentation, 10C commercial/provider verification and essential exceptions. |
| D17 | Data retention by classification, exports, evidence and restore. | 7A design/9C evidence/10B sign-off; verify deletion and retained audit without clinical loss. |
| D18 | Reporting privacy thresholds. | 7K/9C: agree sparse cohort and independent detail policies; prove export denials. |
| D19 | Exact aggregation refresh intervals. | 7K/9B: reconcile authoritative totals and validate freshness at load. |
| D20 | [Hostinger selected](./phase-2/HOST_001_ARCHITECTURE_AMENDMENT.md); VPS capacity, region, exact deployment configuration and cost unapproved. | 9B measurements/10A sizing and owner approval; no unsupported capacity claims. |
| D21 | Operational recovery targets. | 9D/9E: approve RTO/RPO and demonstrate restoration; separately satisfy 5E restore gate for hosted auth. |

## Revision checks and next gate

Local structural validation checked seven Markdown paths, 17 specification IDs, 19 approved feature IDs, 12 phases and 54 named batches, 47 current trace rows, all 103 inherited requirement IDs, 21 open decisions and 79 relative links/anchors. Git scope checks found no changes outside these documentation paths and no changes to historical Phase 5 reports. Exact-head revision CI is tracked on [draft PR #3](https://github.com/sahillwankhade/OCAIS-V2/pull/3); historical runs above are not substitutes for it. No source, migration, generated types, dependencies, CI workflow, hosted project, backup archive or deployment changes are part of this revision.

ECC document-role guidance, Ponytail full-mode scope control, and Superpowers planning/verification inform this revision. Supabase compatibility is based on committed artifacts and accepted evidence, not hosted execution. Impeccable and Playwright are assigned to later UI/test work; no UI changes or manual/browser execution claimed here.

**Next owner decision:** Review [5C scope and acceptance](./phase-2/V2_FUTURE_DATA_AND_SECURITY_IMPACT.md#phase-5c-implementation-preparation), including identity mapping, role/context invalidation, device/Realtime transport plus signed access gates. Preserve 5A/5B controls and defer 5D/5E and business implementation to their own approvals. This review is not authorization to begin.
