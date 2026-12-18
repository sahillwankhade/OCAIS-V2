# Phase 7E verification

The accepted baseline was 9c262437cc7ed1a6de36a878c29fea1fb72c9f11. [Phase 7D CI](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/50264278069) passed six gates and the 392-case baseline with the signed browser journey. Before migration, verified a clean worktree, aligned remote and draft PR, a Git bundle, and an isolated restore of 39 migrations, seven appointments and 12 Auth identities.

Migrations 1–39 are byte-identical to the accepted checkpoint. A fresh local reset applied migration 40. A separate populated upgrade preserved all seven legacy appointment IDs, dates, slots and tokens, and recorded all seven token registry entries. A collision rehearsal preserved both historical records sharing token 024 and quarantined the affected day. The backup was independently restored before this migration work.

The 392-case baseline is retained. The ten Phase 7E database cases bring the tracked total to 402. The focused PostgreSQL suite exercises concurrent sessions, protected walk-in capacity, canonical delegated demand, checkout limits, expiry, local service date, revoked grants, payment evidence, cancellation, shift continuity and historical token collisions. The signed browser journey reuses actual hospital activation and attendance and exercises reservation, isolated confirmation, token, explicit cancellation and offline presentation. [Current draft CI](https://github.com/sahillwankhade/OCAIS-V2/pull/5/checks) records the complete suite and all six gates.

B01–B10, BREAK-002, OFFLINE-001, TEST-001, QUALITY-001, Phase 8D/8E.1, Phase 7M and external acceptance gates remain in force. Supervisory and owner acceptance is required before Phase 7F.
