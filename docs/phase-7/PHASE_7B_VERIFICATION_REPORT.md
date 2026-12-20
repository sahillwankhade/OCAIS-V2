# Phase 7B · Verification record

Start was clean at af2b404e489857c5a7bf5ffe453f77fa57caf16c, matching upstream and stacked draft #5. Run 50052634353 passed six gates on that base only. Node 22.24.0 and pnpm 9.0.0 were used locally.

## Recovery before change

Under LocalAppData/OCAIS-V2, git bundle verify accepted phase7a-af2b404.bundle (SHA-256 028EE45BC47909544D2B677DC42762141AD83B27DBA6BB596F714AF0BCE852BB). Docker project ocais7baf2b404 was isolated on loopback with zero users and zero public tables before migration. Under 7b-af2b404, pristine.dump restored into restored7b with the local privileged restore role after the initial role lacked permission.

At migration 30, base30.dump (SHA-256 65AE8241734F7661198F71540D5FEC37DB178A81CB8A8CD053EEF34ADD4C9799) restored into restored30 with 30 catalog entries and the synthetic hospital sentinel. The final four scripts applied transactionally to that populated copy, retaining the sentinel and adding eight private tables. A further proof34 restore of 7b-before-final.dump recovered four synthetic cases. Fresh local reset applied 34 migrations and regenerated types matched. This verifies database recovery only, excluding external delivery and device state.

## Evidence

- [Database tests](../../packages/database/tests/onboarding.test.ts) went from missing contracts to four passing checks covering ACLs, operational fences, missing sessions and validation.
- [Playwright](../../tools/onboarding.browser.ts) passed against real local signed Auth, two platform actors and the Hospital app. Includes invalid evidence, races, review, revoked and expired invitations, replay after enrollment, scoped login, multiple memberships, setup, synthetic activation, change publication, suspension, reactivation and delegation revocation. A fresh install exposed a disabled login when the directory was empty. The corrected flow passed.
- Chrome DevTools checked enrollment mode switching and empty-form behavior. Local lint and 14 workspace typechecks passed. Browser coverage mixes visible actions with authenticated requests and isolated fixture assertions. This is not complete interaction coverage.
- Reproduce only on the isolated test stack using local test keys, the authorized test container, the database Vitest onboarding file and pnpm test:auth-browser onboarding.browser. Never point fixtures at hosted services.

## Acceptance

The [draft checks](https://github.com/sahillwankhade/OCAIS-V2/pull/5/checks) and PR description carry final SHA evidence. Require all six gates including baseline 365 cases plus focused regressions, 14 typechecks, five builds and type parity. No future run is counted here.

Keep TEST-001, QUALITY-001, 8E.1, OFFLINE-001, 7M zero-cost recovery, B01–B10 and all release gates open as applicable. Carry interrupted delivery and enrollment fault injection, complete multilingual interaction inventory, independent Hindi and Marathi, human assistive technology, physical devices, camera, TV, voice, actual multi-device recovery and production acceptance forward. Supervisory and owner approval required before 7C.
