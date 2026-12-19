# Phase 7K.1 corrective closure

Starting checkpoint `27b2616ccfe8a208590ba15539df51cc13ca1389`, [CI 50471532887](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/50471532887). The clean local and remote branch matched the draft PR with base `codex/phase-6-ui-ux`. Source and PostgreSQL archive were independently restored from `D:/OCAIS-Backups/phase7k1-27b2616`. Restoration matched digests including 113 appointments and all 48 migrations. The checksum and per-table digest records remain in that backup.

## Corrective changes

- Migration 49 preserves the first 48 migrations and establishes tenant-aware announcements for a current signed hospital context, a patient's own live hospital visit, a verified station lease, or a platform operator with the respective global capability. Public stations receive global notices until a valid credential is supplied. Withdrawal and expiry remain authoritative. Scope is rechecked on periodic refresh, and the station view clears upon credential change. External messaging is gated.
- The reporting scope validates the accepted filter fields and doctor assignment restrictions. Until overlapping-filter policy is approved, administrative operational aggregates are masked. Doctor and receptionist roles retain their own operational and cash views. Separate hospital-finance authority is independently checked and revocation invalidates the projection.
- Export format, language and filter binding are checked at later stages. The expiry worker clears expired snapshot data and retains job metadata for duplicate-request audit. The current expiry policy can shorten the original job lifetime. File rendering occurs from an already authorized immutable snapshot at download and can be retried if rendering fails.
- Missed and recalled queue events are recorded independently of repeat UI commands; historical events without durable evidence remain unknown. Late notification delivery and payment matching mark the original affected report day for restatement.
- The scenario matrix maps all 40 original regression scenarios to implementation locations and specific assertions, with policy limits recorded independently.

## Local scheduler

The existing installation SQL enabled PostgreSQL pg_cron on the isolated local stack, registered `ocais-phase7k-reporting`, and the temporary five-second interval ran successfully twice. The two executions produced daily and monthly summary records. A separate connection held the existing daily summary advisory lock, and a concurrent invocation returned null. Following rollback the recovery invocation returned the unchanged revision. The test job was unscheduled. The scheduler evidence is in the backup directory. The production schedule remains subject to approved activation.

## Engineering and verification

ECC, Ponytail, Supabase and Cloudflare security audit guidance, Impeccable personal operational UI guidance and Playwright with CDP accessibility inspection were applied. Superpowers was not available in the current local skill cache. The test-first cycle independently demonstrated missing export cleanup before migration 49. Seven inherited Phase 7K database cases and the corrective cases were rerun. The final exact-head evidence and actual test counts are recorded in [draft PR #5 checks](https://github.com/sahillwankhade/OCAIS-V2/pull/5/checks).

No real patient or financial data, live provider calls, hosted changes, deployment or Phase 7L work. Production overlap/privacy thresholds, retention policy, prediction calibration, financial provider evidence, external messaging, multi-device and hardware verification require separate approval. Historical Windows scanner and queue limitations remain recorded.

The expanded signed journey initially produced Hindi CSV successfully but failed to download Hindi PDF. A focused unit regression reproduced the null-anchor crash in fontkit 2.0.4. PDFKit 0.21.0 resolves the corrected fontkit major, including the upstream [null-anchor fix](https://github.com/foliojs/fontkit/pull/374). All five focused PDF tests passed afterward, including both inherited receipt cases and English, Hindi and Marathi report text with numerical paise. The signed journey verifies Hindi and Marathi embedded text and Hindi CSV content.

Dependency review identified GHSA-px8p-9vwx-vf98 in fflate 0.8.2. The existing spreadsheet dependency was updated to the patched 0.8.3, and all seven PDF/spreadsheet regression cases passed. No untrusted archive extraction path was introduced.

## Continued final verification

The full Windows signed suite passed 15/16 before an inherited receipt endpoint returned 503. A temporary isolated loopback probe reproduced the Next server module initialization failure. Retaining PDFKit 0.17.2 with the fixed fontkit 3.1.1 dependency and explicit workspace CommonJS resolution restored the probe HTTP 200 response and all five PDF unit tests. The temporary diagnostic route was removed. Dependency audit reported no known vulnerabilities.

GitHub run 50475187458 was rejected before job initialization. The check annotation states recent account payments failed or the spending limit needs adjustment. No spending changes were made. Exact-head CI is an outstanding mandatory acceptance gate; local runs cannot replace that gate.

The final local verification of the PDF runtime correction passed the targeted signed onboarding journey in 2.6 minutes, including inherited receipt download, Hindi CSV and PDF, Marathi PDF, mobile reflow, accessibility inspection, and leased Display notice visibility and disconnect. The full signed suite immediately before the runtime correction passed 15 of 16, and the corrected final case passed independently. The 93 database integration and 76 authority tests passed against migration 49. The final local production verification passed 126 unit tests, 146 portal tests, all 14 typechecks, lint, and all five production builds. Audit returned no known vulnerabilities. No mandatory exact-head hosted CI job ran because of the account billing restriction. This is an engineering checkpoint with local evidence and remains pending supervisory acceptance.
