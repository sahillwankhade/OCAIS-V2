# Phase 7D verification

The accepted checkpoint was 888f830f74227aa358f82651885f44d71415c291 with [all six Phase 7C gates](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/50167346497). The Git bundle and PostgreSQL dump were verified before migration work. The isolated restore matched 38 migration entries, seven patients, 35 Auth subjects and 18 hospitals.

The additive migration preserves 1–38. Fresh reset and a separate populated rehearsal exercise the same migration, preserving legacy patient IDs, PRNs and verified bindings. Legacy gender defaults produce no Phase 7D response.

The Phase 7D database suite exercises mandatory fields, profile and consent concurrency, signed ownership, adult purpose separation, guardian authority, directory publication, card expiry and replay, tenant isolation and stale sessions. The signed Playwright journey includes an actual branch activation, patient registration, hospital-first discovery, Doctor details, persisted favourites, card issuance and revocation, and offline behavior. Chrome DevTools checks the accessible verified hospital heading. [Exact-head draft checks](https://github.com/sahillwankhade/OCAIS-V2/pull/5/checks) record the inherited suite and all six CI gates.

Keep B01–B10, OFFLINE-001, BREAK-002, TEST-001, QUALITY-001, Phase 8E.1, Phase 7M and external acceptance gates in force. Phase 7E requires supervisory and owner acceptance.
