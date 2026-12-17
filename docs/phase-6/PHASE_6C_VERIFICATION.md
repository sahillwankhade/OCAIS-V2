# Phase 6C · Verification and owner review

[Phase 6C.1 verification](./PHASE_6C_1_VERIFICATION.md) is current for the queue-first booking, Link Walk-in and refined Virtual Waiting Room. This page preserves the earlier 6C evidence.

[Implementation and local review instructions](PHASE_6C_IMPLEMENTATION.md) · [Approved direction](PHASE_6A_DESIGN_DIRECTION.md) · [Shared component evidence](PHASE_6B_1_REFINEMENT.md)

## Source integrity

Before edits, the clean worktree and GitHub draft #4 both reported `codex/phase-6-ui-ux` at `9e9f632d6656efc810c7490a174083b60b4fb35c`. [Run 49096434697](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/49096434697) passed the six existing gates. Git verified complete history and the branch ref in `%LOCALAPPDATA%\OCAIS-V2\phase6c-source-9e9f632.bundle`. SHA-256 `12DE9C7EFB37A8FAD4A7C5520C69374AE771FC5C351F16A21E52503E66604A15`. The bundle stays outside Git. See the draft PR for the run associated with the submitted commit.

Phase 6C was then submitted at `dded13981e8503b0139330d74814b3048e5ceb38`. Before corrective edits, local Git and the remote branch matched that commit. A tracked-source archive was verified against all 393 tracked files at `%USERPROFILE%\.codex\backups\phase-6-ui-ux\dded1398-source.zip`; SHA-256 `C00D3E4B2B5F55FC93709EF0EFC3C49B43699079AD65570D18A51FF39E3F456E`.

## Corrective closure

[Run 49132047707](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/49132047707), job `151137171703`, reproduced locally at `tools/auth.browser.ts:251`: after selecting Hindi, the dashboard remained at `<html lang="en">`. The Patient header's Phase 6C language control rendered enabled in server HTML before the shared authentication-language hook was ready, so an early interaction could be lost during hydration. The existing shared picker already prevents this with `disabled={!ready}`.

The correction exposes that existing readiness state through `PatientPreferences` and disables the Patient language control until hydration completes. It adds no provider, storage key, timeout or authentication change. English, Hindi and Marathi transitions, translated authenticator controls, refresh/lease behavior and logout remain in the existing authentication browser test.

Local corrective verification, after clearing only the stale generated Patient Next cache:

| Check                                | Result                                       |
| ------------------------------------ | -------------------------------------------- |
| Original failing authentication test | 1 passed                                     |
| Authentication browser suite         | 15 passed                                    |
| Patient browser suite                | 17 passed                                    |
| Shared UI suite                      | 9 passed                                     |
| Five-portal smoke suite              | 5 passed                                     |
| Lint and 14-package typecheck        | Passed                                       |
| Unit tests                           | 58 passed across 8 files                     |
| Production portal builds             | All five passed sequentially on Node 22.24.0 |
| Migrations                           | 30 preserved                                 |

The exact corrective commit's six GitHub Actions gates are authoritative in draft #4; local results are not substituted for that run.

## Captures

Playwright, Chromium, local production build, synthetic scenarios at 1×. The checkout capture shows the top of a scrollable review. Scroll to inspect the inline cancellation warning, disabled payment and example confirmation.

| Journey       | 360 × 800                              | 768 × 1024                             | 1280 × 900                               |
| ------------- | -------------------------------------- | -------------------------------------- | ---------------------------------------- |
| Public ticket | [360](screenshots/6c/landing-360.png)  | [768](screenshots/6c/landing-768.png)  | [1280](screenshots/6c/landing-1280.png)  |
| Sign-in       | [360](screenshots/6c/login-360.png)    | [768](screenshots/6c/login-768.png)    | [1280](screenshots/6c/login-1280.png)    |
| Patient home  | [360](screenshots/6c/home-360.png)     | [768](screenshots/6c/home-768.png)     | [1280](screenshots/6c/home-1280.png)     |
| Checkout      | [360](screenshots/6c/checkout-360.png) | [768](screenshots/6c/checkout-768.png) | [1280](screenshots/6c/checkout-1280.png) |
| Waiting room  | [360](screenshots/6c/live-360.png)     | [768](screenshots/6c/live-768.png)     | [1280](screenshots/6c/live-1280.png)     |

## Test evidence

Run from the worktree root. Leave the preview flag **unset** for the tests. Playwright enables it only for its dedicated loopback server on port 4317. A separate ordinary Patient instance must return 404 on the same route.

| Command                                  | Local result                                                                                                                                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm run lint` and `pnpm run typecheck` | Passed, 14 workspace typechecks. Strict standalone TypeScript checks passed for the browser specs and Patient configuration.                                                                            |
| `pnpm run test:unit`                     | 58 passed in eight files.                                                                                                                                                                               |
| `pnpm run build`                         | All five portals built. Rebuilt Patient after refinements. Next reports the existing ESLint plugin detection warning. The separate ESLint command passed.                                               |
| `pnpm run test:ui`                       | Nine existing shared Chromium cases passed.                                                                                                                                                             |
| `pnpm run test:smoke`                    | Five existing portal cases and 18 Patient cases passed. Run the Patient subset with `pnpm run test:patient`. Set `OCAIS_CAPTURE=1` for capture regeneration.                                            |
| GitHub Actions                           | The existing build gate runs the extended smoke script. The database gate retains real local integration and auth-browser tests. Check their counts and conclusions in the PR run. No workflow changes. |

The prior Patient smoke assertion expected the retired V2 placeholder. Its Patient branch now checks the OCAIS brand, headline, computed grid, forest token, both original local fonts, health and disabled preview. The other four portals retain their original assertions. The Patient entry test failed against the old placeholder. Early runs also exposed a Next route-announcer selector collision, a closed menu reporting clipped Devanagari text and a missing favicon. Tests now inspect the actual form alert and check open and closed menu layouts.

Widths were 320, 360, 390, 768, 1024, 1280, 1440 and 1920 CSS pixels. Each exercised the landing page, login and 23 walkthrough destinations. Checks cover single headings, current location, heading focus, horizontal overflow, selected control fit, errors, failed responses and outside hosts. Additional coverage includes Marathi 150% on selected tasks, Hindi at enlarged size on the landing page and waiting room, 125% preferences, 200% root text on the smallest queue, senior and low-data modes, Escape and focus restoration, checkout keyboard clearance, reduced motion and script-free public disclosures. Axe reported no violations for the selected WCAG 2 A/AA, 2.1 A/AA and 2.2 AA tags on 31 English page states (25 at 360 and six at 1280). The shared suite checks multilingual contrast and reflow. This is partial automated coverage.

## Render and cost review

Impeccable 4.13.8 resolved the incumbent system with `context --target apps/patient/src/app/page.tsx`. The Windows launcher returned an empty findings array for `detect --json --changed` in the Patient app. The following are playbook applications, separate from the CLI invocations.

- **init, new-work, layout, typeset, colorize** — preserve the approved palette and shared controls. The single ticket uses the same token, destination and path as the patient journey. The public lead and operational screens have different reading priorities.
- **adapt, distill, animate, harden** — shorten the small-screen visit label, move enlarged navigation into normal flow, keep only one brief ticket sequence and hold pending requests against duplicate interaction. Preserve entered data on recoverable errors.
- **critique, audit, polish** — an independent review scored the initial captures 32/40. It found stale information presented in present tense and separated checkout actions. The revised queue says “Last called” with on-site guidance. The example confirmation now sits beside the other checkout actions. Review of the revised queue capture and checkout source resolved both findings. No automated score substitutes for owner approval.

Chrome DevTools MCP used isolated contexts to inspect desktop, tablet and mobile rendering, console, requests and a cold local 1280 × 900 navigation. The final trace recorded **360 ms LCP and 0.079 CLS**. The layout-shift insight implicated the local font swap affecting the hero and following sections. Resource Timing reported 14 resource entries and 329,794 transfer bytes excluding the navigation document, no outside origins, no failed HTTP resources and no console issues on that load. Next reported first load JS of 122 kB for landing, 118 kB for sign-in, 130 kB for preview and 132 kB for dashboard. These are local observations, not field metrics. No new external dependency or media service. Keep watching font shifts on constrained devices.

## QUALITY-001 failure scenarios

The table pairs at least five challenges per workflow with expected handling. The browser suite proves presentation behavior only. Server-side cases below still require their owning integration and release gates.

| Workflow                   | Failure or misuse → expected handling                                                                                                                                                                                                                                                                                                                                   |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in and recovery       | Double click → one pending request. Slow response → disable repeat actions. Network timeout → explain and allow manual retry. Refresh or another tab → do not replay or persist the challenge. Invalid phone → linked, translatable error. Expired dashboard → sign in again. Recovery without approval → require staffed proof.                                        |
| Registration and MFA       | Short OTP → remain at challenge. Premature resend → countdown. Invalid age → block submit. Rejected registration → retain values. Unsupported gender response → explain limitation without remapping. Factor load failure → retry. Invalid factor or revoked session → require server acceptance, no optimistic success.                                                |
| Discovery and booking      | No results → clear and refocus. Queue full, closed, absent, stale or offline → booking disabled with recovery. Beneficiary → retained in the in-memory journey. Reload or direct link → no real hold. Concurrent availability → no executable reservation before Phase 7.                                                                                               |
| Checkout and cancellation  | Repeated payment → disabled. Reload, second tab or interrupted checkout → no request or replay. Uncertain debit → history and assistance before retry. Duplicate debit → restricted support review. Voluntary cancellation or no-show → disclose non-refund. Keep appointment → return without mutation. Hospital disruption → agreed replacement without a second fee. |
| Arrival and queue          | Stale data → last known call and time. Offline → label snapshot and direct to reception. Reconnect → stay stale without fresh evidence. Timing change → range and uncertainty. No verified entitlement → no live private tracking. GPS alone → no arrival. Payment upgrade → never reorder the queue.                                                                   |
| Family, card and history   | Adult delegation → separate permission. Minor → verify guardian. QR possession → no authentication. Preview receipt → no payment proof or download. Another profile → no access grant. Follow-up → no future booking. Unverified ticket → no message sent.                                                                                                              |
| Navigation and preferences | Escape → restore focus. Enlarged text → reflow. Reduced motion → no ticket movement. Low data → keep essential text and alerts. Malformed display preferences → defaults. Tab language change → synchronize. Unknown fragment → safe home.                                                                                                                              |

## Open items

No production readiness or accessibility certification. Manual screen-reader, native-language, physical-device, constrained-network and larger-scale testing remain open. The current provider path is SMS only. WhatsApp-first delivery and explicit fallback require approved integration. The current registration API cannot capture “Prefer not to say” or persist the full approved acknowledgements. The fourth response is disabled and explained. Privacy and fee text is product guidance, pending final legal review.

No real business actions, transaction reconciliation, backend concurrency, payment idempotency, entitlement verification, live polling, QR issuance, support submission, device notifications, installation or offline protected caching were added. No hosted changes, deployment, purchases or merge. B01–B10 and existing release blockers remain open. Owner visual and functional presentation approval is required before 6D.
