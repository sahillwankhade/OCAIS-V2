# Phase 5D.4R corrective verification

**Status: Phase 5D.4 remains PARTIAL.** The signed-Auth CI failure was corrected in the synthetic test fixture. Staffed unchanged-number recovery and historical disposition-only review are unchanged. Changed-number and combined changed-number/TOTP recovery are disabled. See the [contact recovery capability report](./V2_PATIENT_CONTACT_RECOVERY_CAPABILITY_REPORT.md) for the evidence and recommended owner decision.

## Checkpoint and source backup

The authorized registered worktree started clean on `codex/phase-5-authentication-security` at `ce3b338ba71e86f2a35953cdaf43a703aca459f4`. HEAD matched the configured upstream, remote branch and open, draft, unmerged [PR #3](https://github.com/sahillwankhade/OCAIS-V2/pull/3); accepted Phase 5D.3 `530fdfe3d17f88e9ecd7888021aed5876806e576` is an ancestor. The separate V1 and main V2 checkouts were not modified.

The pre-edit archive is `D:/OCAIS-Backups/Phase-5D.4R-ce3b338-20261210/OCAIS-V2-ce3b338-source.zip`: **260 tracked files, 689,374 bytes**, SHA-256 `e3ed9702d3b1a156078c21567b91039a70dbafbb230e9474d5940eae6e5826f1`. The adjacent `manifest.json` records the starting commit and every path, size and content hash. The archive inventory was compared to the Git tree and the entries streamed for checksum verification. This is a source archive, not a database backup or a restoration drill.

## Failed CI and correction

The [exact-head run](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48543647287) passed five jobs. The [Database Integration Tests job](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48543647287/job/149141948460) applied all 26 migrations, then recorded 73 passed and one failed. It skipped subsequent generated-type and authentication-browser steps. The failing [signed recovery test](../../packages/database/tests/auth-integration.test.ts) received HTTP 429 `over_sms_send_rate_limit` on the second OTP send, with the message “For security purposes, you can only request this after 0 seconds.”

- Both the Ubuntu CI fixture (Node 22) and the Windows fixture used Supabase CLI 3.5.0, GoTrue v2.199.0, and a five-second SMS minimum interval. The [workflow](../../.github/workflows/ci.yml) enables the synthetic OTP map but does not change that interval or the configured 30-per-hour SMS setting. Earlier tests sharing the mapped destination record their send time after the response and delete their synthetic Auth user in cleanup.
- [GoTrue](https://github.com/supabase/auth/blob/v2.199.0/internal/api/phone.go) rate-limits against the user's stored confirmation-send timestamp even for a mapped OTP. Its [error formatter](https://github.com/supabase/auth/blob/v2.199.0/internal/api/errors.go) truncates the remaining time to whole seconds. This is the per-user resend gate, not the general SMS-quota message. The test measured its 5.1-second delay from *before* the prior asynchronous request, so the time waiting for that send could eat the 100 ms margin. The failed job log does not expose exact server send timestamps or establish an OS-specific cause.
- A mapped-number probe delayed only the first request dispatch by 500 ms. The original test schedule reproduced the same 429 and “0 seconds” message; a schedule measured from the previous response then completed the real send and verified a genuine signed session. The fixture now uses one monotonic deadline measured after each awaited send, including the application recovery OTP request. No retries, provider changes, weakened assertions or test skips were introduced.

## Verification of the enabled scope

The focused signed test passed. The complete signed suite and Playwright suite exercised distinct-person approval, anonymous intake without a hold, denied OTP-only protected access with an enrolled factor, genuine registered-number OTP, durable containment, old cookie/bearer/refresh and pending MFA invalidation, replay prevention, and fresh normal login with the new factor. Same-number session containment preserves the factor; historical review remains a private disposition with appeal/evidence isolation, not a record transfer or new clinical access. Browser verification included active Hospital stream cutoff tests.

| Final local suite | Passed | Failed | Skipped | Not run |
| --- | ---: | ---: | ---: | ---: |
| Database integration | 30 | 0 | 0 | 0 |
| Database security | 30 | 0 | 0 | 0 |
| Genuine signed Auth | 14 | 0 | 0 | 0 |
| Unit | 23 | 0 | 0 | 0 |
| Authentication browser and active transport | 15 | 0 | 0 | 0 |
| Production portal smoke | 5 | 0 | 0 | 0 |
| **Distinct cases** | **117** | **0** | **0** | **0** |

The final counts do not include diagnostic attempts. The initial focused launch lacked the expected SQL-fixture binding and was rerun against the verified synthetic stack. The combined database run passed 72/74: the long-lived synthetic database had an older fixed appointment and a separate active appointment already occupying today's doctor/token tuple. This tripped the uniqueness constraint during two Hospital isolation setups, before the authorization assertions. All 30 unchanged security tests then passed on the clean seeded PostgreSQL fixture; the other 44 had passed on the authorized full stack. No security assertion changed, and no persistent fixture was reset or edited to clear those failures.

Lint, 14 uncached typechecks, the dependency audit, five uncached portal builds, redacted change-set secret scan, documentation link checks and Git whitespace checks passed. Both the fresh and populated forward fixtures had all 26 checkpoint migrations and kept private recovery state inaccessible to the authenticated role. Regenerated public TypeScript types matched the [committed types](../../packages/database/src/generated/types.ts) byte-for-byte (SHA-256 `ce8c2d19c5dbccb37bb5be9ad25fbe2ef1f06c24a8fe4fe5ecd44ab85eca56e4`). No migration, production code, generated type, product register or CI-OPT-001 workflow changed.

## Resources, tools and remaining decision

Docker 29.10.1 was responsive. Preflight found about 2.5 GiB free in Windows, 1.5 GiB available in Docker WSL, about 2 GiB of swap free and 60.8/86.4 GiB free on C:/D:. Database and browser verification reused the full synthetic stack (API 57321, DB 57322); structural checks used the existing PostgreSQL-only fixtures sequentially. The phone-confirmation probe used a separate synthetic local project, with no real delivery, and was stopped with its volumes preserved. No unrelated database reset, volume deletion, host restart, hosted change or deployment took place.

Used ECC security review, change-impact and browser-testing guidance; Ponytail; Superpowers systematic debugging and verification; Supabase guidance and documentation search; the GitHub connector for complete job logs; Git, Supabase CLI, Vitest, Playwright and Gitleaks for verification. Impeccable was reserved for Phase 6.

The recommendation is to authorize a separate controlled proof of the documented MSG91 Widget challenge contract, then verify exact-subject administrative mutation, revocation and fail-closed reconciliation before enabling either contact-changing action. MSG91 delivery, pricing, account configuration, reviewer/evidence custody and operational policy remain unverified or unapproved as applicable. This correction does not authorize Phase 5D.5. Exact-head CI must be checked separately from local results; the prior failed run is not acceptance.
