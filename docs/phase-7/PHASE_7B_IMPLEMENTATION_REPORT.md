# Phase 7B · Local branch onboarding

The authenticated development paths use local Supabase. Production delivery, real identity vetting and live staffing remain blocked. The Phase 6E preview grants no authority.

## Upgrade from 30

| Order | Migration suffix | Boundary |
| --- | --- | --- |
| 31 | branch_onboarding | Private cases, immutable profile revisions with evidence, reviews, people, invitations, readiness, request receipts and versioned event outbox. Validates submission and limits discovery and staff scope. |
| 32 | branch_provisioning | Service-only branch_command, scoped platform capabilities, maker/checker decisions, correction and resubmission, setup and lifecycle actions. |
| 33 | branch_enrollment | Service-only branch_enroll, enrollment recovery and membership commit. Gates appointments and collection. |
| 34 | branch_operational_fences | Identity and station checks, stage prerequisites, suspended leases and invitation binding. |

Migrations 1–30 remain intact. The generated public types expose RPC signatures. Private records have no direct client access. Events are durable pending work, with no delivery worker.

## Operator path

Use only a disposable local project with independently vetted synthetic people and separate authorized platform operators. See [signed fixtures](../../tools/onboarding.browser.ts) for roster, delegation and isolated mailbox setup. The owner-controlled roster is a prerequisite, never populated from the applicant's claims. Use the signed Admin dashboard to save or reopen a physical branch draft, provide applicable evidence and submit. Independent reviewers check evidence, request corrections or approve the revision. The public name remains unchanged until reviewed. Each location has its own ID.

Propose the vetted Administrator and obtain independent approval. Issue to the private test mailbox only. Use Hospital /enroll to initialize PIN and TOTP or reuse a signed verified account. Sign in with branch ID, Administrator role, account ID, PIN and current TOTP. Setup can configure departments. A setup ID does not confer authority. Failed invitation delivery requires revocation and reissue. Reconcile an interrupted finish with its original request before retry.

## Handoff

7C must supply authoritative, revision-bound staffing, professional verification, reception, schedules and policy readiness with invalidation on change. No production readiness writer exists. Only isolated fixtures exercised activation. Retain the separate approval for suspension and reactivation. Before broader use require an approved roster source, evidence intake and retention process, secure invitation courier and security review. See [security](PHASE_7B_SECURITY_REVIEW.md) and [verification](PHASE_7B_VERIFICATION_REPORT.md).
