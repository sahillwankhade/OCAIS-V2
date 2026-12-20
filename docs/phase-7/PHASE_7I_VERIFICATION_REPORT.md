# Phase 7I verification

Accepted baseline: 15a2b775e2bd371fc0797988c2afa90ffad6c039, CI 50378084790, 419 cases and 43 migrations.

A Git recovery bundle and isolated local database dump were created before edits. The bundle was restored in a separate bare repository at the accepted SHA and checked for object connectivity. Database restoration verified 43 migrations, 90 appointments and eight consultations. Migration 44 installed on a fresh local database. A populated rehearsal preserved 90 appointments and eight consultations while increasing the migration count from 43 to 44. The booking suite passed 32 cases, including five Phase 7I cases. The final focused rerun passed five cases with unmatched-capture suspense coverage. Node 22 typechecks passed (14), unit tests passed (115), and lint and high-severity dependency audit passed. New cases exercise independent device sessions, duplicate callback and capture identities, suspense, cash collector revocation, remittance allocation, support assignment and independent correction review. The signed mobile journey exercises offline interruption, payment recovery across a reload, entitlement and receipt download. Refer to the PR checks for final exact-commit CI.

No hosted database, external provider, real cash, real patient data, purchases or deployment were used. Physical camera/printer and historical Windows scanner timeout remain in the acceptance register. Phase 7M and Phase 8E.1 remain governed by their existing requirements.

The [Phase 7I.1 corrective closure report](PHASE_7I_1_CORRECTIVE_CLOSURE_REPORT.md) tracks migration 45, isolated recovery, original receipt content and the new financial regression evidence.
