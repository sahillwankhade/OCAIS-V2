# Phase 6D.2.2 · Direct Hold and Unhold

Owner correction to [HOLD-001](../V2_REQUIREMENTS.md#smart-operations-amendment) and [Smart operations](PHASE_6D_2_1_SMART_OPERATIONS.md). Started on the clean Phase 6 branch at [484193d](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/49304760548) with a verified full Git bundle outside the worktree. [Draft PR #4](https://github.com/sahillwankhade/OCAIS-V2/pull/4) carries the pushed commit and CI results.

**Owner correction in [6D.2.3](PHASE_6D_2_3_QUEUE_LIFECYCLE_CLOSURE.md).** Preserve the original hold deadline across repeated Hold/Unhold in one episode, clear stale current review on verified return, restore normal Call/Hold eligibility after return, add functional missed recall and QUEUE-002 direct queue admission, and derive every action from the full doctor queue rather than filtered rows.

## Review

Use [Queue management](http://127.0.0.1:4318/preview?role=receptionist#queue). The stepped clock starts at 10:10 AM IST. Only use fictional details.

| Screenshot                                                 | What to verify                                                                                                                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Initial queue](screenshots/6d22/1-queue.png)              | Select Hold in waiting row 043. Confirm a reason or cancel with Escape. There is no preliminary Call or Missed requirement.                                                                 |
| [On Hold](screenshots/6d22/2-hold.png)                     | 042 continues, 045 is next, active waiting falls from four to three and checked-in waiting from three to two. 043 retains its place in daily capacity. Dr A still has 13 of 30 places left. |
| [Continued consultation](screenshots/6d22/3-continued.png) | Confirm entry of 045. Advance five minutes. The deadline remains 10:40 AM and 25 minutes remain.                                                                                            |
| [Restored priority](screenshots/6d22/4-return.png)         | Verify readiness in person and choose Unhold. 045 continues and 043 comes first. Confirm entry of 043 to complete 045 and start 043.                                                        |
| [Mobile](screenshots/6d22/5-mobile.png)                    | Rows wrap and the amber section below the active list keeps return actions separate.                                                                                                        |

## Rules and boundaries

- Both regular and paid waiting patients support a staff-confirmed reason. Awaiting arrival alone is insufficient. A confirmed traveller is already in the ordinary queue and can request deferral without prior arrival recording. A direct waiting hold never needs an artificial missed status. A valid call retains its five-minute sample grace for ordinary missed-turn handling.
- The shared visit retains the identifier, token, method, receipt and entitlement. The appointment-validity predicate remains unchanged. The active queue projection excludes held patients from order, next selection, arrival counts and sample estimates. Overview preserves total visits. Today’s Visits includes held patients. Eligibility for a new booking still checks duplicate visits and capacity. Sample estimates use five minutes per active waiting patient plus existing delay and uncertainty.
- The held section counts open holds, including unresolved reviews. Expired no-shows remain labelled separately without counting as open. The sample treats a requested deferral or absence before the patient's turn conservatively at expiry, requiring review instead of inferring no-show. Disruption and outage also protect against premature cancellation. No fee adjustment follows from a hold or release.
- A verified return strictly before the original 30-minute deadline receives a sequence independent of payment. Preserve active and admitted patients, resolve the existing valid call, then take returns in verification order before ordinary eligible patients. See [called, admitted and consulting](../phase-2/V2_WORKFLOW_ARCHITECTURE.md#hold-001--direct-hold-and-return). No duplicate hold or reactivation of an expired cancellation.
- Shared preview operations are ready for Doctor presentation reuse. No Doctor application changes. The local-only fixture survives destination changes within a run. Full refresh or a role or facility switch destroys the entire isolated run, including its clock. There is no durable server hold in Phase 6.

## Verification

Local Hospital typecheck, lint and 21 Playwright cases passed. The 18 prior cases remain. The old no-Hold assertion now targets the called row during grace. The delayed estimate reflects three active waiting patients after a hold, dropping from 35–50 to 30–45 minutes with the same 15-minute delay. New tests cover reason confirmation, modal dismissal, direct regular and paid holds, two intervening consultations, counts, receipt identity, collection totals, priority, repeated release, invalid controls, isolation, disruption and localized reflow.

Chrome DevTools MCP exercised Hold → 045 entry → Unhold → 043 entry. Reviewed Playwright screenshots at 1280 and 390 pixels. English, Hindi and Marathi controls were checked at 320px with 200% root text. Impeccable informed action hierarchy and compact styling, ECC browser QA and accessibility checks, Ponytail reuse of one visit list and Superpowers regression verification. These checks do not prove authoritative authorization, race safety or full accessibility.

## Integration ownership

| Phase | Required enforcement                                                                                                                                                             |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7A    | Persist visit version, immutable hold event, reason, staff actor, original deadline, return evidence and idempotency key. Keep deadline through reload, retry and role switches. |
| 7F    | Scope direct actions to the authorized desk, assignment and hospital. Require verified reason and physical readiness.                                                            |
| 7G    | Use identical Doctor and Receptionist entry commands. Protect admitted visits and atomically hand over intervals.                                                                |
| 7H    | Derive counts, estimates, outstanding-call precedence, ordered returns, grace and expiry. Reconcile trusted earlier return evidence before one conditional cancellation.         |
| 7J    | Deduplicate private hold, deadline, return and eligible cancellation notices.                                                                                                    |
| 7L    | Synchronize projections across authorized clients and recover delayed events without restarting the deadline.                                                                    |
| 8D    | Race duplicate holds, simultaneous admissions, role changes and expiry against verified return. Assert no duplicate token, capacity release, fee, receipt or financial mutation. |

No hosted, production, security or commercial release gate closes here. Preserve B01–B10. Await owner review before 6D.3.
