# Phase 6D.2 · Verification

Local evidence on 14 December 2026 for [Receptionist presentation](PHASE_6D_2_RECEPTIONIST_IMPLEMENTATION.md). The starting branch matched origin at [d1c14b0](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/49257979314). Verified source bundle 6d2-start.bundle outside the repository. Draft [PR #4](https://github.com/sahillwankhade/OCAIS-V2/pull/4) tracks exact commit and six CI gates after push.

| Local check | Result |
| --- | --- |
| Lint and workspace typechecks | Passed, 14 of 14 workspaces |
| Unit | 58 passed |
| Hospital | Six foundation and seven Receptionist tests passed |
| Patient, shared UI, portal smoke | 22, nine and five passed respectively |
| Production | Hospital rebuilt locally. Smoke used existing builds for the other four portals. All five clean builds, 15 authentication browser cases, 89 database cases, 30 migrations and generated-type parity are checked separately in CI. |

## Evidence

| Task | Samples |
| --- | --- |
| Identify | [Dashboard](screenshots/6d2/01-dashboard.png) · [Family lookup](screenshots/6d2/02-lookup.png) · [Assisted minor](screenshots/6d2/03-registration.png) |
| Book | [Regular](screenshots/6d2/04-booking.png) · [Paid](screenshots/6d2/05-paid.png) · [Online placeholder](screenshots/6d2/06-upi.png) · [Cash](screenshots/6d2/07-cash.png) |
| Issue | [Mobile ticket](screenshots/6d2/08-confirmation.png) · [58 mm slip](screenshots/6d2/09-slip.png) · [Private receipt](screenshots/6d2/10-receipt.png) |
| Operate | [Visits](screenshots/6d2/11-visits.png) · [Mobile arrival](screenshots/6d2/12-arrival.png) · [Queue](screenshots/6d2/13-queue.png) · [Collections](screenshots/6d2/14-collections.png) |

Chrome DevTools MCP traversed all destinations and arrival at 360×800, 390×844, 768×1024, 1280×900, 1440×900 and 1920×1080. No horizontal document overflow. Inspected rendered screens and opened the online panel interactively. The Close control received focus. No console errors or unexpected external traffic observed.

Playwright covered English, Hindi and Marathi, reduced motion, 320px with 200% root text, keyboard dismissal and focus return, mobile navigation and axe checks on English screens. No tested WCAG violations. The first run exposed incorrect test assumptions about the navigation current-location value and the doctor selector. Tests now target the rendered semantics. Print media emulation checked identity exclusion and repeat output across all three formats. A separate Chromium print run exposed the language header above the document. The corrected selector and regression assertions exclude the header and sidebar. Both slip and private receipt produced a single page on 58 × 200 mm, 80 × 200 mm and A4 virtual stock. No PDF was retained.

Additional checks covered assisted minor registration, cash, confirmation and receipt at all six viewport widths plus 320px with doubled root text in all three languages. At that extreme, the single-line receipt search scrolls internally for a long reference. The ticket and document also show the reference in wrapping text.

The new cases exercise pending/conflicting identities, consent, duplicate registration, full/absent/paused doctors, duplicate visit and repeated confirmation, disconnect, history, refresh, site and role change. Payment scenarios include unresolved cash denial, no-debit recovery, late review, lost cash response, paid upgrade and repeat blocking. Arrival cases cover mismatch, cancellation, expiry, offline and repeat checks without consultation completion. Linkage results are sample dispositions. See [future enforcement tests](PHASE_6D_2_PAYMENT_AND_RECEIPT_CONTRACT.md#enforcement-and-failure-tests).

Impeccable 4.13.8 design context, critique, adaptation, colour, hardening and polish guided the review. Narrowed lookup and moved QR exceptions below a disclosure after inspecting mobile arrival. ECC 2.2.3 security, browser QA and accessibility guidance informed negative cases. Ponytail 5.4.0 guided shared visit and document reuse. Superpowers 7.1.0 guided planning, debugging and fresh verification. Git and GitHub provide source and CI evidence.

This covers presentation in Chromium. Physical thermal output, devices, assistive technology, native language review, provider activation, financial and concurrency enforcement and cross-portal integration remain open. No commercial, production, security or hosted approval is implied. Preserve B01–B10 and stop before 6D.3.
