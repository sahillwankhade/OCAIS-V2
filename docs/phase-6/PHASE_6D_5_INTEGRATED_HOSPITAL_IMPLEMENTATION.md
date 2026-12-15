# Phase 6D.5 integrated Hospital implementation

## Resume record

Phase 6D.5 resumed on `codex/phase-6-ui-ux` without restarting completed work. The independently verified remote baseline was `3938abc84f663bded3a5402059dbf5231297edc7`; three intermediate commits were retained:

- `097f0b4` shared facility visits across staff contexts and scoped charts to stable assignments.
- `2d745fd` propagated assignment schedules, reservation limits, independent reviews and pause-aware call grace.
- `a43a951` projected Patient intake, queue disruption and departure scenarios from synthetic examples.

The interrupted working tree was backed up before further edits. Local archive `phase-6d5-resume-20261215-164426.zip` contains the eight pending source files, the binary patch and status, and restored byte-for-byte without a mismatch. SHA-256: `655C636A90A7BDBA9F88004C100A784CFE5943107826DFB5E617309618BBBF1C`.

No migration, hosted mutation, real payment, OTP, message, patient data, deployment or merge was performed.

## Shared operational architecture

One mounted synthetic clinic owns the facility day. Switching an authorized role or staff context remounts the workspace view but retains the shared record until the facility changes or the preview reloads. This is presentation integration only, not durable server synchronization.

`ClinicDay` now carries:

- facility visits and their stable assignment, token, payment, receipt, tracking and queue identities;
- branch settings and each member's effective schedule;
- role-scoped work records for attendance, scenario, leave, chart and assignment break/stop state;
- `hospitalPause` and `hospitalStopped` independently of every assignment's `pause` and `stopped`.

`project()` combines the assignment and hospital restrictions once. `advanceDay()` advances one shared clock, credits hospital-caused call pauses, expires timed records, protects held visits for review and leaves existing consultations, appointments, tokens, payments and entitlements unchanged.

The effective state is always recomputed. A manual stop is not converted into a break, a break is not converted into leave, and ending one restriction clears only its own field. Fixed-capacity and cutoff boundaries remain authoritative after a break expires.

## Configuration propagation

Administrator settings and assignment overrides flow through the same `effective()` configuration into Reception, Doctor and Administrator projections:

- capacity, walk-in reserve, duration fallback, call grace and cutoff;
- hospital days, hours, temporary closure, holiday and schedule exceptions;
- approved leave, pending review and attendance;
- assignment-specific breaks and stops;
- hospital-wide breaks and booking admission.

Configured call grace is stored on each call and pause-aware. Disruption adds indefinite review/protection rather than silently expiring a called patient. Capacity counts each visit once and preserves confirmed demand below a later reduced limit.

## BREAK-002

Doctor Overview retains the Doctor's own break and booking-stop controls. A delegated `OperationControls` component is shared by Receptionist Queue Management and Administrator Operations. Authorized staff select either an individual doctor or the entire hospital, then use the existing break dialog for:

- 10, 15, 30 or 60 minutes;
- a required positive custom duration;
- an indefinite break when no duration is selected;
- remaining time and authorized manual ending.

Delegated breaks start immediately and pause new consultation admission while an ongoing consultation continues safely. Doctor-originated breaks retain their existing option to begin after the current consultation.

Every break stops new bookings as well as new admissions. Hospital-wide breaks apply to all applicable doctor assignments in that mounted hospital only. Individual and hospital breaks may overlap. Ending or expiring one leaves the other, manual stops, attendance, leave, capacity, schedule, cutoff and disruption intact.

## Patient projection and recovery boundary

Patient booking samples distinguish open capacity, full/protected capacity, doctor stop, leave/absence, timed or indefinite doctor break, hospital-wide break, hospital closure, stale data and offline state. A timed break no longer accepts booking. Unknown waiting ranges and departure guidance disappear when the evidence is insufficient or arrival is verified.

[OFFLINE-001](../V2_REQUIREMENTS.md#offline-001--continuity-and-recovery) remains an authoritative Phase 7 release gate. Phase 6D.5 supplies only synthetic last-known, stale and offline indicators. It cannot allocate an official token offline or infer hospital availability from a browser connectivity flag.

## Evidence

- [Administrator break controls](screenshots/6d5/admin-break-controls.png)
- [Hospital-wide indefinite break](screenshots/6d5/admin-hospital-break.png)
- [Doctor sees the same hospital break](screenshots/6d5/doctor-hospital-break.png)
- [Break ended without changing the visit](screenshots/6d5/admin-break-ended.png)
- [320px and 200% text reflow](screenshots/6d5/admin-break-mobile-320-200.png)
- [Patient hospital-wide break](screenshots/6d5/patient-hospital-break.png)
- [Patient 320px and 200% text reflow](screenshots/6d5/patient-hospital-break-mobile-320-200.png)

The final local and CI results are recorded in [verification](./PHASE_6D_5_VERIFICATION.md). The future server contract is in [the cross-role contract](./PHASE_6D_5_CROSS_ROLE_CONTRACT.md).
