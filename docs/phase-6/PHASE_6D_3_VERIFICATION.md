# Phase 6D.3 · Verification

Owner accepted 6D.2.3 at `3fe917c809efee6ba25941bb1dd18e02e6562590`, [CI 49353701812](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/49353701812). Verified clean worktree, remote, draft PR base and source archive inventory before changes. [Implementation and launch](PHASE_6D_3_DOCTOR_IMPLEMENTATION.md) · [Future enforcement](PHASE_6D_3_SMART_OPERATIONS_CONTRACT.md).

## Browser workflows

| Scenario | Observed result                                                                                                                                                                                                                                                              |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A        | Chrome and Playwright admitted 043, 045 and 046 after 042, finished the last consultation, then reviewed 042 independently. Chrome showed three other pending notes after finalization.                                                                                      |
| B        | Chrome held 043 and 045, admitted 046, restored 045 then 043, repeated Hold on 045 and recalled 040. Processed 043, 045 and 040 through an empty cabin. Playwright also exercised the reverse return order, original deadline, call grace and disruption review.             |
| C        | Manual stop preserved consultation handover. Full capacity, cutoff, absence, unverified attendance, leave, stale state, closed hospital, inactive and professionally unverified assignments prevented resume. Unit coverage checks the cutoff boundary and reduced capacity. |
| D        | A queued ten-minute break started on Finish. Navigation preserved remaining time. Stepped expiry restored admission and preserved booking stop. Indefinite break persisted until manual end. Six-minute custom expiry retained absence restrictions.                         |
| E        | Requesting 14 December showed pending and suppressed intake. Withdrawal retained history. Separate approved, rejected and cancelled examples showed independent outcomes without self-approval.                                                                              |
| F        | Saved and finalized a pending note, corrected it and checked earlier text. Recommended 22 December, confirmed the follow-up and 17/30 capacity, and checked report privacy.                                                                                                  |
| G        | Both roles held 043 and 045, called 046, verified returns, admitted 046 first, repeated Hold with the original 10:40 AM deadline and recovered 040. Cross-role tests verify matching ordering and isolated resets.                                                           |

Chrome DevTools MCP inspected all eight destinations at 360×800, 390×844, 768×1024, 1280×900, 1440×900 and 1920×1080. No horizontal page overflow or clipped measured controls appeared. The mobile consultation review moved the cabin actions above simulation controls. Corrected inherited low contrast on the next patient identity. The final Chrome handover showed zero external resource requests or console warnings/errors. Checked 200% CSS zoom on queue, consultation, schedule and visits.

Playwright exercised English, Hindi and Marathi reflow with 320px width and 200% root text, reduced motion, keyboard focus, dialog dismissal and axe checks. The original 25 Hospital tests passed along with seven Doctor cases, including the separately run keyboard/custom break case. Unit verification passed 74 tests including 16 queue and shift cases. Lint and 14 workspace typechecks passed. See [draft PR #4](https://github.com/sahillwankhade/OCAIS-V2/pull/4) for the final CI run and complete regression counts.

## Current evidence

- [Doctor overview](screenshots/6d3/overview.png) · [Consultation and next token](screenshots/6d3/consultation.png) · [Handover and pending documentation](screenshots/6d3/handover-pending.png) · [Mobile workspace](screenshots/6d3/mobile.png)
- [Hold](screenshots/6d3/hold.png) · [Verified return](screenshots/6d3/verified-return.png) · [Stopped bookings and capacity](screenshots/6d3/stopped-full.png) · [Timed break](screenshots/6d3/timed.png) · [Indefinite break](screenshots/6d3/indefinite.png)
- [Schedule and leave request](screenshots/6d3/schedule-leave.png) · [Follow-ups](screenshots/6d3/followups.png)
- [Receptionist queue after QUEUE-002](screenshots/6d3/reception-queue.png) · [Confirmed 047 in ordinary order](screenshots/6d3/reception-confirmed.png) · [Earlier evidence](screenshots/6d23/)

Synthetic browser tests establish presentation behavior. Real devices, screen readers, native-language review, durable authorization, clinical audit storage and concurrent clients remain separate verification work. The owner delegated supervisory acceptance at `da4cbd2`. [6D.4 corrections](PHASE_6D_4_CONFIGURATION_CONTRACT.md) cover availability, call grace, Hold and draft handling.
