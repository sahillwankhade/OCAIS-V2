# Phase 5D.4V — MSG91 and patient contact validation

**Outcome:** Local validation only. The owner selected MSG91 WhatsApp-first and user-requested SMS for ordinary Supabase OTP delivery, with a separate MSG91 Widget candidate for replacement-contact proof. Existing patient recovery remains partial. Neither contact-changing recovery action, live MSG91 delivery, hosted configuration nor a production migration was enabled.

## Checkpoint and backup

The registered, clean phase worktree and upstream matched `9f234781a40e7fef6811d837ea11e7ba2d91e773` on `codex/phase-5-authentication-security`. The accepted design, 5D.3 and 5D.4 checkpoints are ancestors. The remote and open, draft, unmerged [PR #3](https://github.com/sahillwankhade/OCAIS-V2/pull/3) matched; all six jobs passed for the [exact baseline run](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48551105216). The separate V1 and V2 checkouts were not edited.

The verified source archive is `D:/OCAIS-Backups/Phase-5D.4V-9f23478-20261210/OCAIS-V2-9f23478-source.zip`: 262 tracked files, 695,001 bytes, SHA-256 `57d2521b3b6a97231fc9a43ec5c623fd18e3566cc1a0b45379e9b3974035d076`. All ZIP contents were matched to the Git blobs with archive line-ending conversion disabled; the adjacent manifest records the checkpoint, path, size and SHA-256 of each entry. It is not a database backup or restore drill.

## Evidence by trust boundary

| Boundary | What the evidence establishes | What it does not establish |
| --- | --- | --- |
| Official MSG91 and Meta documentation | Authentication templates and integrated WhatsApp sender delivery are documented. SMS Flow can deliver a Supabase-supplied template value; India DLT applies to the SMS route. Widget docs describe mobile WhatsApp/SMS/voice settings, send and retry request IDs, OTP verification, server token verification and verified identifier, error bodies, and delivery reports. | The OCAIS account's route, locale, approval, quotas, actual Widget expiry/rotation/replay, callback authenticity, pricing and delivery are not verified. No vendor key or message was used. |
| Supabase ordinary OTP | The documented hook supports alternate channels and receives a native OTP and phone. The pinned payload does not attest OCAIS channel choice; require a trusted one-to-one dispatch correlation and direct-provider request controls before enabling the WhatsApp/SMS gateway. | A hook alone does not prove secure user-requested fallback or actual MSG91 delivery. |
| Synthetic models | The [contract tests](../../packages/auth/tests/phase5d4v-contract.test.ts) use no provider network. They check neutral responses, shared limits, explicit fallback, latest-code and expiration, no OTP-only application access, exact case/patient/subject/destination/action binding, independent proof, revision and credential fencing, wrong OTP/identifier, single-flight verification, one-use proof, reissues, timeout, malformed/duplicate replies and replay. | In-memory arbitration is not evidence of vendor behavior, production rate limiting or database concurrency. |
| Genuine local Auth and application data | The [signed probe](../../packages/database/tests/auth-integration.test.ts) used pinned GoTrue v2.199.0, the mapped local test OTPs and supported SDK/Auth APIs. It rejected occupied contact, revoked both target sessions using a genuine target JWT without revoking an unrelated session, preserved native subject and patient ID, observed provider/app divergence and reconciled once against expected prior state. Old refreshes and protected bearer/application access were denied. The original TOTP still gated the fresh login; a new subject using the released number could not read the old profile or appointment. | Administrative change is not contact proof. The test paused between writes without introducing a new production action or actually injecting ambiguous provider writes. No supported, verified by-ID native revoke-all flow with an unavailable target JWT was established. |
| Existing shipped hold and independent authority | Accepted genuine signed Auth and Playwright tests still exercise scoped independent approval, durable holds with competing login denial, old access invalidation and historical disposition without reassignment. | These fixed-action fences are not an end-to-end test of a contact-changing workflow. No new release/unhold authority was introduced. |

## Local verification

| Final local suite | Passed | Failed | Skipped | Not run |
| --- | ---: | ---: | ---: | ---: |
| Database integration | 30 | 0 | 0 | 0 |
| Database security | 30 | 0 | 0 | 0 |
| Genuine signed Auth | 15 | 0 | 0 | 0 |
| Unit and synthetic contract | 41 | 0 | 0 | 0 |
| Authentication browser and active transport | 15 | 0 | 0 | 0 |
| Production portal smoke | 5 | 0 | 0 | 0 |
| **Distinct local cases** | **136** | **0** | **0** | **0** |

The 117 accepted cases were retained, plus 18 synthetic contract cases and one genuine local Auth probe. Focused reruns are not counted twice. Lint, all 14 package typechecks and a strict check of the synthetic test model, the dependency audit, five uncached portal builds, redacted secret scanning, documentation links and Git whitespace passed.

The fresh and populated-forward fixtures recorded all 26 unchanged migration versions and private recovery RLS. Regenerated public types were byte-identical to the [checkpoint types](../../packages/database/src/generated/types.ts), SHA-256 `ce8c2d19c5dbccb37bb5be9ad25fbe2ef1f06c24a8fe4fe5ecd44ab85eca56e4`. The runtime, dependency lock, migration files and six-job CI workflow are unchanged. Verified the original 17 specification IDs, six registration field groups and 19 feature IDs. The ₹20 booking model, appointment and queue requirements, and existing authorization rules were preserved.

Docker 29.10.1 was responsive. Preflight found about 965 MiB of free Windows physical memory, 2,815 MiB available in WSL, 2,048 MiB swap free and 61.3/90.3 GiB free on C:/D:. Genuine Auth and browser tests reused the authorized synthetic stack (API 57321, DB 57322). The already seeded PostgreSQL-only fixture isolates security tests from old mutable seed rows on the long-lived Auth stack. Structural verification uses the fresh and populated-forward fixtures one at a time; no unrelated stack or volume is reset or removed.

Used ECC security review, contract-first/change-impact and browser-testing guidance; Ponytail; Superpowers debugging and verification; Supabase skill, docs search, official documentation, pinned source, CLI and SDK; Git and GitHub; Vitest, Playwright and redacted Gitleaks. Impeccable was reserved for Phase 6.

## Remaining conditions and recommended Phase 5D.4C scope

- [Delivery and contact verification contract](./V2_MSG91_CONTACT_VERIFICATION_CONTRACT.md): prove authorized fallback routing, live account Widget behavior and local expiry independent of longer vendor OTP expiry. Supabase alone issues login; confirmed possession never establishes independent identity or authorizes recovery.
- [Future live validation checklist](./V2_MSG91_CONFIGURATION_AND_LIVE_VALIDATION_CHECKLIST.md): separately approve an isolated environment, recipients, sender and account controls, credentials and custody, Meta and DLT templates, rate/cost quote and evidence retention. Prove authenticated and replay-safe delivery reporting if used; callbacks are never proof or authentication.
- [Contact transition contract](./V2_PATIENT_CONTACT_TRANSITION_CONTRACT.md): first resolve supported revocation without the target JWT. After separate approval, start with exact contact-only recovery: independent authority/proof, destination reservation, durable access hold, single execution, supported same-subject write, guarded reconciliation and fresh login with unchanged TOTP. Prove concurrent login and partial/ambiguous write handling end to end first. Keep combined factor replacement disabled pending safe and separately authorized evidence.

Neither 5D.4C nor 5D.5 was started. No production accounts, keys, credits, SMS, WhatsApp messages, or patient records were used.
