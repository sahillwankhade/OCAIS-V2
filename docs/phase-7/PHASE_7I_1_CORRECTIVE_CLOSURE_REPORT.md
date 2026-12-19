# Phase 7I.1 corrective closure

The accepted baseline is `7c635b8ea916a5e916eabdd69eb217b189001329`, CI run 50389336075. Source and isolated local database backups were restored before edits. The restored database contained 44 migrations, 87 appointments, eight consultations, four fulfilments, 16 finance journals and four entitlements. The source restored at the accepted SHA.

## Corrective authority

Migration 45 adds a deferred paid-visit constraint for ledger, fulfilment, receipt and entitlement integrity. Retired checkout and desk payment commands are fenced at ordinary API routes and database entry points. PostgreSQL-only fixtures use an explicit, expiring registry. Historical financial records are preserved and regular walk-ins remain free.

An unidentified verified payment keeps its original inbox evidence and unattributed journals. Later signed order evidence can suggest a match. An authorized proposer records the evidence and an independent authorized reviewer applies the association. The resolution reverses the unattributed posting and records the tenant capture without double counting. The booking transaction enforces the original reservation deadline. Ineligible captures retain unapplied funds for correction. Conflicting matches are held for review.

A durable, immutable command receipt binds the command UUID to a verified person and canonical payload. The financial UI retains the UUID and original command until the outcome is known. Permission and recent-auth checks are reapplied on replay. Financial reconciliation compares payment and provider evidence, captures, fulfilment, receipts, entitlements, journal values and settlement allocations. The oversight view presents typed tables and row actions based on scope and state.

## Receipts and verification

The receipts use PDFKit (MIT) and an embedded, SIL OFL 1.1 Noto Sans Devanagari font from the published [Noto font source](https://github.com/notofonts/noto-fonts/tree/ffebf8c1ee449e544955a7e813c54f9b73848eac/hinted/ttf/NotoSansDevanagari). Original text is preserved in PDF marked content. Payment controls and review labels support English, Hindi and Marathi. The font coverage verified here is Latin and Devanagari. Physical printing remains a separate gate.

The focused tests cover retired authority, protection against unaccounted paid visits, two-person matching, replay conflicts, expired reservations, revoked reviewers and receipt content. The signed journey exercises receptionist cash and maker/checker remittance recovery. The Windows queue refresh diagnostic retains its original assertion and records route, readiness and heading if it fails. The browser and bundled runtime checks caught two integration defects. The payment controls now wait for hydration and PDFKit starts without a dependency on its default font files. Exact-head results are tracked on [draft PR #5](https://github.com/sahillwankhade/OCAIS-V2/pull/5/checks).

Payment, bank and provider evidence is synthetic. Live provider capability, commercial settings, physical camera/printer checks and prior Windows scanner acceptance remain external. No production or Phase 7J changes are included.
