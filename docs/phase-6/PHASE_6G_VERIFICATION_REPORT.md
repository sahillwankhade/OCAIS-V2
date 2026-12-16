# Phase 6G.4 · Integrated verification report

## Environment and scope

- Node.js 22.24.0, pnpm 9.0.0.
- Phase 6F base: `c868d3112a8f2c1d6718093e22523fdd94cfac96`.
- Phase 6G code batches: `4a03e4f`, `1aeeb9e`, `673bdb4`.
- Synthetic UI and public launch metadata only. No migration, schema, hosted
  resource, provider, secret, deployment or merge changed.
- The 30 migrations and committed generated types are unchanged from the
  accepted base. `BREAK-002`, `OFFLINE-001`, Phase 7M, backup requirements,
  Phase 5 security boundaries and B01–B10 remain preserved.

## Executed local checks

| Suite                                                | Fresh result |
| ---------------------------------------------------- | -----------: |
| Hospital browser                                     |        62/62 |
| Patient browser                                      |        24/24 |
| Super Admin browser                                  |        12/12 |
| Scan and Display browser                             |        18/18 |
| Shared UI and axe                                    |          9/9 |
| Five-portal smoke                                    |          5/5 |
| Scoped launch, icon and offline isolation            |          5/5 |
| Cross-portal localization, reflow and reading modes  |        11/11 |
| Unit, including catalog, IST formats and compression |      115/115 |
| Local browser/unit subtotal                          |      261/261 |

`pnpm lint`, all 14 workspace typechecks and `pnpm build` passed. The build
created all five production portals, including manifest and launch-worker
routes. The metadata icon correction was rebuilt in the affected four portals
and the five launch tests reran successfully.

The local Supabase stack was not running and was not reset or modified. The 15
authenticated-browser cases and 89 database/Auth/RLS cases therefore run in the
isolated CI database job. With those preserved cases, the expected integrated
total is 365 tests: the 346 accepted baseline cases plus 3 unit, 5 launch and
11 cross-portal accessibility/localization cases.

## Exact-head delivery gate

The authoritative remote result is the six checks attached to draft PR #4 for
the final pushed commit: Lint & Typecheck, Unit Tests, Database Integration
Tests, Build All Portals, Dependency Review and Secret Scan. The database gate
must include a fresh local Supabase reset, all 30 migrations, the 89
database/Auth/RLS cases, generated-type comparison and the 15 authenticated
browser cases.

Do not substitute prior run `49734472077`, which belongs to the Phase 6F base.

## Open acceptance gates

1. Independent Hindi language review — not performed.
2. Independent Marathi language review — not performed.
3. Human screen-reader and assistive-technology testing — not performed.
4. Physical Android and iOS testing — not performed.
5. Physical camera, television and installed-voice testing — not performed.
6. Actual multi-device network disconnection and recovery testing — not
   performed.

No local automation result closes these gates. Phase 6G engineering work stops
before Phase 6H for supervisory acceptance.
