# Phase 6G · Accessibility, localization and responsive optimization

The supervisor accepted Phase 6F at `c868d3112a8f2c1d6718093e22523fdd94cfac96`,
CI `49734472077`, on stacked branch `codex/phase-6-ui-ux`.

## Recovery

Before further edits, all interrupted work was backed up outside the repository:

- `C:/Users/Sahil/AppData/Local/OCAIS-V2/phase-6g-checkpoint-20261216-192018/tracked.patch`
  (`40B79C93594B66833A2CFFB54BD671678CF50D3878FE95FD2CBD45BE42F9C52D`)
- `C:/Users/Sahil/AppData/Local/OCAIS-V2/phase-6g-checkpoint-20261216-192018/untracked.tar.gz`
  (`1049B3BA861688D729A9E858820A8F7146A4E997C6FE22AA264C635A8160FD9F`)

The binary patch reverse-checked the working tree and all 32 archived untracked
files matched. No interrupted source was restarted or discarded.

## Delivered batches

| Commit    | Scope                                                                                                                                                                                               |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `4a03e4f` | English/Hindi/Marathi portal copy, locale-aware IST formats, shared reading controls, Senior Citizen Mode and low-data presentation, responsive tables/display, cross-portal accessibility coverage |
| `1aeeb9e` | Scoped manifests, public launch pages, network-only offline response for Patient/Hospital/Super Admin, kiosk metadata for Scan/Display, gzip-aware preview assets                                   |
| `673bdb4` | Portal icon metadata and a regression check that prevents the avoidable `/favicon.ico` 404                                                                                                          |

The accepted Clinical Wayfinding identity, compact layouts, route structure,
permission boundaries and all existing business behavior remain intact. No
hosted change, provider action, migration, schema change or deployment was
made. `BREAK-002`, `OFFLINE-001`, Phase 7M, backup requirements, Phase 5
security boundaries and B01–B10 remain unchanged and open where previously
required.

The final responsive correction lets narrow Display destination labels wrap
within their column (`a9c211e`) and fits token numbers on one line by scaling
them with the container (`93ecaee`). The shared UI suite verifies queue geometry.

## Reports and acceptance

[CI run 49909496957](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/49909496957) passed all six gates for
`93ecaee6d5e70b41d22e4c95718431dd4ea169e2`, including the 365-case regression
baseline, 30 migrations and generated-type parity. Phase 6G engineering is
closed. The supervisor approved Phase 6G engineering at this checkpoint.

- [Localization report](PHASE_6G_LOCALIZATION_REPORT.md)
- [Accessibility report](PHASE_6G_ACCESSIBILITY_REPORT.md)
- [Performance and PWA report](PHASE_6G_PERFORMANCE_PWA_REPORT.md)
- [Integrated verification report](PHASE_6G_VERIFICATION_REPORT.md)

The reports contain structured reviewer checklists. The following external
acceptance gates are **not performed** and must remain open:

1. Independent Hindi language review — carry to Phase 6H.
2. Independent Marathi language review — carry to Phase 6H.
3. Human screen-reader and assistive-technology testing — carry to Phase 6H.
4. Physical Android and iOS testing — carry to Phase 6H/MOBILE-001 and Phase 7M
   where integration is involved.
5. Physical camera, television and installed-voice testing — carry to Phase 7M.
6. Actual multi-device network-disconnection and recovery testing — carry to
   Phase 7M.

Local browser emulation, Playwright and axe are engineering evidence only. They
do not replace those gates.

## Local previews

Use Node 22.24.0 and pnpm 9.0.0. Set the named preview flag before starting the
corresponding portal:

- Patient: `$env:OCAIS_PATIENT_PREVIEW='1'; pnpm --filter @ocaise/patient exec next start -H 127.0.0.1 -p 4317`
- Hospital: `$env:OCAIS_HOSPITAL_PREVIEW='1'; pnpm preview:hospital`
- Super Admin: `$env:OCAIS_ADMIN_PREVIEW='1'; pnpm preview:admin`
- Scan: `$env:OCAIS_SCAN_PREVIEW='1'; pnpm preview:scan`
- Display: `$env:OCAIS_DISPLAY_PREVIEW='1'; pnpm preview:display`

These are loopback synthetic walkthroughs. They do not access production,
credentials, providers or real patient data.
