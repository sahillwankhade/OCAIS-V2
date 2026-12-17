# Phase 6D.2.3 · Queue lifecycle closure

Owner correction to [QUEUE-001, QUEUE-002 and HOLD-001](../V2_REQUIREMENTS.md#smart-operations-amendment), [6D.2.1](PHASE_6D_2_1_SMART_OPERATIONS.md) and [6D.2.2](PHASE_6D_2_2_HOLD_UNHOLD_VERIFICATION.md). This closes the synthetic preview lifecycle for owner review. Phase 7 owns authority, persistence and concurrency.

## Resumption checkpoint

Resumed the interrupted work on `codex/phase-6-ui-ux` at `6bb784fa47d3cccf6c498f54e60654d18c8afeb2`. Verified all 24 pending tracked and untracked files against a separate SHA-256 backup before editing. Preserved the shared transitions, verification dialogs, recall, repeated holds, tests and [historical screenshots](screenshots/6d23/). The historical screenshots show the pre-QUEUE-002 interface.

## Reproduction

Start from the clean `codex/phase-6-ui-ux` checkpoint `6bb784fa47d3cccf6c498f54e60654d18c8afeb2` and open [Queue management](http://127.0.0.1:4318/preview?role=receptionist#queue).

1. Hold 043 and 045.
2. Finish 042.
3. Observe 040 as Missed, 046 as Booked, both held patients in the amber section, no Next Eligible patient and no entry path for 040.
4. On a fresh run, hold 043 and 045, then Unhold 045 and 043. Observe both return to Waiting, but the historical hold field suppresses their normal Hold and Call controls.

Chrome DevTools MCP reproduced both failures at the verified checkpoint. The first showed `Next eligible —`, 040 with only Hold and informational Recall assistance, and 046 with only Hold. The second exposed missing controls after repeated return.

## Confirmed root causes

- `nextVisit()` excluded Missed and Booked visits, but no transition restored a missed visit, so the queue had no eligible patient after 042 finished.
- Recall assistance changed only local explanatory UI state. It did not mutate the visit or create a verified-return sequence.
- `inQueue()` treated Missed and Booked visits as ready, inflating waiting and arrival counts and contradicting next eligibility.
- Call and Hold tested `hold === undefined`. That historical episode flag remained after a successful return, so a returned patient looked permanently held to action eligibility.
- Queue actions used the filtered display rows for next-patient authority. This coupled search/filter state to operational eligibility.
- Queue eligibility depended on prior arrival. The interrupted patch added a second arrival confirmation in Queue Management, which QUEUE-002 supersedes.
- Unhold did not itself require an explicit physical-presence confirmation at the action boundary.
- A Called visit did not become recoverable when sample grace expired.
- Status waiting and “Today’s visits” used overlapping projections, causing total visits and ready counts to move together.
- Repeated holds could preserve stale review state, preventing a valid timely return from clearing the current episode.

## QUEUE-002

Every confirmed patient online, regular walk-in, paid walk-in or receptionist-assisted booking starts in ordinary token order. The synthetic Hospital fixture models confirmed bookings with unrecorded arrival, and all Reception desk fulfilment uses the same waiting state. The Patient portal previews confirmation and travel guidance independently. Connecting the portals to the authoritative queue remains Phase 7 work.

The active queue has no separate arrival section, metric or prerequisite. Authorized staff may optionally record presence through the manual or QR arrival flow. It leaves call precedence, position and cabin occupancy intact. Staff use Confirm Entry when the correct patient is physically entering the cabin. The same operation records any missing arrival, finishes the previous operational interval and starts the next. A confirmed booking with unrecorded arrival continues to receive applicable travel guidance.

## Shared projection and transition contract

`queueProjection(visits, doctor)` is the single operational read model. It derives:

| Bucket   | Definition                                           |
| -------- | ---------------------------------------------------- |
| Current  | The consulting visit for the assignment              |
| Ready    | Confirmed Waiting visits                             |
| Called   | Valid outstanding Called visits                      |
| Missed   | Missed visits awaiting verified recall               |
| Held     | Currently Held visits                                |
| Returned | Ready visits with a current verified-return sequence |

Returned is a subset of Ready. The other buckets are disjoint. `nextVisit()` considers the full assignment queue, with a valid call first, then Ready visits by verified-return sequence and ordinary token order. Search, visible rows and doctor filters do not supply authority.

`actionReason()` is shared by rendered controls and `transition()`. A stale or invalid action returns the original immutable list and never partially mutates a visit. The transition family covers Arrival, Call, Mark Missed, verified Recall, Hold, deferral, verified Return, intentional Entry and Finish.

## State and action matrix

| State                                 | Permitted action                         | Preconditions                                                              | Result                            | Waiting, metrics and consultation effect                                               |
| ------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------- |
| Booking confirmed                     | Automatic queue admission                | Successful booking fulfilment within applicable capacity and payment rules | Waiting, arrival unrecorded       | Enters ordinary token order immediately                                                |
| Waiting or Called, arrival unrecorded | Optional manual or authorized QR arrival | Staff verifies the visit and physical presence                             | State unchanged, arrival recorded | Queue order and cabin occupancy stay the same                                          |
| Waiting                               | Requested deferral                       | Staff confirms patient-requested deferral                                  | Held                              | Excluded from Ready with capacity retained                                             |
| Waiting                               | Call                                     | Patient is next; no other valid call; admissions open                      | Called                            | Five-minute grace starts; no handover                                                  |
| Waiting, next                         | Confirm Entry                            | Identity and physical cabin entry verified, eligible with admissions open  | Consulting                        | Records missing arrival and atomically hands over the cabin                            |
| Waiting, not next                     | Hold                                     | Confirmed absence or staff-authorized reason                               | Held or review                    | Leaves active order; capacity and token remain                                         |
| Called, grace active                  | Confirm Entry                            | Patient remains eligible and physical entry is verified                    | Consulting                        | Resolves call and records any missing arrival in the handover                          |
| Called, grace expired                 | Mark Missed or automatic expiry          | Grace complete                                                             | Missed                            | Call no longer affects next eligibility; verified recall remains                       |
| Called, grace expired                 | Hold                                     | Confirmed absence                                                          | Held                              | Excluded from Ready; preserved for timely verified return                              |
| Missed                                | Verify & Recall                          | Physical presence and current readiness explicitly confirmed               | Returned Waiting                  | Receives next verified-return sequence; original ID, token, payment and receipt remain |
| Missed                                | Hold                                     | Confirmed current absence                                                  | Held                              | Recovery remains available through timely verified return                              |
| Held, before deadline                 | Unhold                                   | Physical return and readiness explicitly confirmed                         | Returned Waiting                  | Current hold episode clears review; visit receives new return order                    |
| Held, deadline or later               | Authorized review                        | Automatic cancellation is unsafe or disruption evidence is unresolved      | Review state                      | Precise blocking explanation; no invented extension                                    |
| Returned Waiting                      | Call, Hold or Entry                      | Same rules as Ready; subsequent Hold before original deadline              | Called or Held                    | Call and Hold are not suppressed by historical hold metadata                           |
| Returned Waiting, deadline passed     | Exception review                         | The original episode cannot be extended by ordinary Hold                   | Blocked with guidance             | No silent deadline reset                                                               |
| Consulting                            | Finish Consultation                      | Expected current visit                                                     | Completed                         | Timer stops; cabin becomes empty; no new consultation starts                           |
| Completed                             | None                                     | Terminal                                                                   | Terminal                          | Documentation remains independently pending                                            |
| Cancelled                             | None                                     | Terminal                                                                   | Terminal                          | Preserved evidence; no late reinstate/refund                                           |
| Expired hold                          | Conditional cancellation or review       | Deadline reached after evidence reconciliation                             | Cancelled or review               | Capacity and financial history preserved                                               |

## Lifecycle rules

- Verified recall never creates an appointment, token or payment. It updates the original visit to Ready and assigns the next return sequence.
- First verified return is first served after any valid outstanding call. A later repeated return receives a later sequence rather than inheriting old priority.
- A hold keeps its original start and 30-minute deadline across repeated Hold/Unhold within that episode. Historical starts and returns are retained.
- A successful return resolves the current review flag. A later Hold before the deadline remains available; after the deadline, ordinary Hold is blocked and exception review is explicit.
- One valid call may exist per doctor assignment. Called, Held, Cancelled and Completed states cannot remain an outstanding call.
- Arrival, Recall and Unhold do not complete a consultation. Intentional Entry alone performs the operational handover.
- Break/closure blocks admission and calls, but not safe recording of arrival or verified return.
- Ready, Called, Missed, Held and current counts are separate. “Today’s visits” includes all non-cancelled visits; it does not fall merely because a visit is not ready.
- Queue status never changes payment, receipt or tracking entitlement.

## Additional defects corrected

- Calls now expire into Missed, exposing a functional recovery path rather than stranding the queue.
- Ready rows that are not next expose their queue position instead of an unexplained empty action area.
- Confirm Entry is disabled with a reason when admission is blocked, and becomes available through derived state immediately after the preceding handover.
- The On Hold list remains separate and uses a token-specific verified return action.
- Queue Management groups Current, Called, Ready and Missed records without expanding into a second console.
- Doctor assignment isolation is retained for every bucket and action.

## Browser walkthrough

| Scenario                           | Observed outcome                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A · Chrome DevTools and Playwright | Held 043 and 045, finished 042, verified recall of 040 and admitted the original visit ahead of waiting 046. Returned 043 then 045 and admitted 043, 045 and 046 in that order. Finished 046 with an empty cabin and no active queue entries. The original 040 cash visit and ₹40 collection total remained intact.                             |
| B · Chrome DevTools and Playwright | Returned 045 before 043. Admitted 045 and immediately saw Confirm Entry for 043. Held 043 again, exposing 046, then returned and admitted 043 before 046. The original 10:40 AM deadline and next-patient Call action were preserved.                                                                                                           |
| C · Playwright Chromium            | Confirmed regular 047 and synthetic verified UPI 048. Both appeared as Waiting with arrival unrecorded before use of Confirm Entry. Each entry recorded actual presence and handed over from the previous current visit. Verified 047 completed with documentation pending and 048 retained its reference and ₹20.00 receipt.                   |
| D · Playwright Chromium            | Held all waiting patients; only the missed patient had a verified recovery path and the cabin could remain empty. Covered exact hold expiry, multiple verified returns, valid calls, breaks, stopped booking, offline guards, duplicate events and hospital disruption. Checked capacity, token identity, payment fairness and receipt history. |

## Regression evidence

- `pnpm run test:unit` passed 70 tests, including 11 queue transitions. The ten interrupted transition cases were retained, with QUEUE-002 expectations updated and one atomic-arrival regression added.
- `pnpm run test:smoke` passed 5 portal smoke, 22 Patient and 25 Hospital cases. The 23 interrupted Hospital cases were retained, with two added for direct booking admission and the all-held/missed-only state.
- `pnpm run test:ui` passed 9 cases. Lint and 14 workspace typechecks passed. The Hospital browser checks include English, Hindi and Marathi, keyboard interaction, axe WCAG checks, reflow at 320px with 200% text, and loopback-only traffic. Chrome DevTools showed no warnings or errors in the interactive repeated-return walkthrough.
- Exact-head build, authentication browser, disposable database, migrations, generated-type parity and security evidence are recorded in [draft PR #4](https://github.com/sahillwankhade/OCAIS-V2/pull/4) and its linked CI run.

## Remaining limits and Phase 7 ownership

This is an in-memory preview. A refresh reconstructs the fixture. There is no durable actor identity, server version, operation ID, audit event, race serialization or cross-client projection.

| Phase | Required enforcement                                                                                                                                    |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7A    | Persist visit version, immutable call/hold/return/arrival/entry events, deadline, return sequence, actor and operation ID                               |
| 7E/F  | Commit confirmation, token allocation and ordinary queue admission for all booking lanes; verify scoped optional arrival and reconcile delayed evidence |
| 7G    | Serialize missing arrival and Doctor/Receptionist handover, deduplicate Finish and preserve independent documentation                                   |
| 7H    | Recompute one server queue projection, call precedence, grace, recall order, hold deadline and exception review                                         |
| 7J    | Deduplicate call, hold, return, deadline and recovery notices                                                                                           |
| 7L    | Broadcast consistent projections and reject stale/offline commands                                                                                      |
| 8D    | Race duplicate actions, simultaneous entry, deadline/return boundary, role revocation and financial reconciliation                                      |

B01–B10 and all production release gates remain in force. Owner accepted this checkpoint at `3fe917c` and authorized [Phase 6D.3](PHASE_6D_3_DOCTOR_IMPLEMENTATION.md). [Current Receptionist evidence](PHASE_6D_3_VERIFICATION.md#current-evidence) reflects QUEUE-002.
