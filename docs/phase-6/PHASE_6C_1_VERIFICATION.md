# Phase 6C.1 verification

## Source preservation

The interrupted worktree was confirmed on `codex/phase-6-ui-ux` at `1ce03d6241a37750198505eb0f5094bec3d05cee`. Before edits, the tracked diff and all untracked files were backed up outside Git at:

`C:\Users\Sahil\.codex\worktree-backups\phase-6c.1\20261214-000650`

| Backup          | Verification                                                                                                               |
| --------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `tracked.patch` | Applies cleanly to the clean index; SHA-256 `30E652B8D11DFADD102FBEB109E31237F8399C2E789B176095DBA7C84C740166`.            |
| `untracked.tgz` | Extracts to all five recorded untracked files; SHA-256 `6550A306A1CBAE0704621E73FBB5B4FA55E618E33492DE63AAF1CDB784B52688`. |

The existing implementation was extended rather than recreated. No migration file changed.

## Verification results

Local production builds and tests ran sequentially where they share a Next.js output directory. The database was reset locally from the 30 repository migrations before its suites ran.

| Gate                   | Result                                                                                               |
| ---------------------- | ---------------------------------------------------------------------------------------------------- |
| Lint                   | `pnpm run lint` passed.                                                                              |
| Typecheck              | 14 of 14 workspace typechecks passed.                                                                |
| Unit tests             | 58 tests passed across eight files.                                                                  |
| Database regression    | 89 tests passed across six database suites.                                                          |
| Authentication browser | 15 tests passed in Chromium using the isolated local Supabase stack.                                 |
| Build                  | All five portal production builds passed.                                                            |
| Portal smoke           | Five portal cases and 18 Patient cases passed.                                                       |
| Shared UI browser      | Nine tests passed at 320, 390, 768, 1440 and 1920 plus interaction, projection and preference cases. |
| Migrations             | All 30 applied; local and recorded versions matched 30/30.                                           |
| Generated types        | Fresh generation matched the committed type file byte-for-byte.                                      |
| Dependency audit       | `pnpm audit --audit-level=high` reported no known vulnerabilities.                                   |

The 18 Patient cases include 320px/200% text reflow, English/Hindi/Marathi transitions, focus handling, axe checks, checkout interruption, repeated confirmation, offline/stale states, walk-in misuse states and JavaScript-free public disclosures. No test was removed or weakened.

The dependency and secret-scan jobs are also defined in the six-job GitHub workflow. Exact-head conclusions are recorded in the draft pull request rather than inferred from local runs.

## Product checks

The targeted browser journey proves:

- no date, time or slot control appears in booking;
- self and authorized-family selection persists through the in-memory checkout journey;
- queue-first guidance explicitly prohibits slot choice and pre-confirmation token promises;
- full, closed, doctor-absent, stale and offline availability disable joining;
- the disabled UPI example cannot initiate payment;
- repeated confirmation navigation creates no second booking or token;
- the Link Walk-in presentation retains format, pending, unavailable, already-linked and linked examples;
- loading any booking or walk-in journey issues no mutation request.

## Rendered evidence

Playwright regenerated the committed views at 360 × 800, 768 × 1024 and 1280 × 900:

- [Booking 360](screenshots/6c/book-360.png) · [768](screenshots/6c/book-768.png) · [1280](screenshots/6c/book-1280.png)
- [Checkout 360](screenshots/6c/checkout-360.png) · [768](screenshots/6c/checkout-768.png) · [1280](screenshots/6c/checkout-1280.png)
- [Confirmation 360](screenshots/6c/confirmation-360.png) · [768](screenshots/6c/confirmation-768.png) · [1280](screenshots/6c/confirmation-1280.png)
- [Waiting room 360](screenshots/6c/live-360.png) · [768](screenshots/6c/live-768.png) · [1280](screenshots/6c/live-1280.png)
- [Link Walk-in 360](screenshots/6c/link-walk-in-360.png) · [768](screenshots/6c/link-walk-in-768.png) · [1280](screenshots/6c/link-walk-in-1280.png)

Chrome DevTools MCP `1.16.0` inspected the production patient preview in an isolated page. At exact 360px the document width was 360, at 1280px it was 1280, and both reported no horizontal overflow, clipped inspected text or date/time/slot controls. The 1280px page reported no console errors; 15 rendered requests were local `200` responses. Impeccable `4.13.1` `detect --json --changed` returned an empty findings array.

## Plugin application

- **Ponytail** kept the change inside the existing Patient route and reused shared controls and formatting.
- **Impeccable** applied a targeted Operate/harden refinement: preserved Clinical Wayfinding, added the missing availability states, tested text expansion/reflow and visually inspected the rendered page.
- **ECC product-lens and browser-qa** drove independent product judgment, truthful state coverage, console/network inspection and the read-only verdict.
- **Chrome DevTools MCP** supplied exact viewport, DOM, console and network evidence.
- **Playwright** supplied repeated interaction, axe, localization and screenshot regression coverage.

## Remaining limitations

This is local synthetic presentation evidence, not backend or production acceptance. It does not prove ownership, hospital capacity, atomic token allocation, queue fairness, payment, entitlement, notifications or reconciliation. Manual screen-reader, physical-device, independent Hindi/Marathi review and constrained-network testing remain open. No migration, hosted change, real OTP/payment, deployment, purchase or merge occurred.
