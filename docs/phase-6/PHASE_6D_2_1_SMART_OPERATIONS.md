# Smart operations · Phase 6D.2.1

Owner-approved amendment to [MASTER-SPEC-001](../V2_REQUIREMENTS.md), 14 December 2026. Applies to all portals. This contract supersedes earlier pre-attendance booking, unconditional missed-token expiry and documentation-before-handover rules. Existing security, ownership, consent, payment, privacy, clinical and release requirements continue.

**Owner correction in [6D.2.2](PHASE_6D_2_2_HOLD_UNHOLD_VERIFICATION.md).** Direct Hold is available on eligible waiting rows without a preliminary call or missed status. Retain the confirmed appointment and its capacity outside the active queue. Unhold verifies readiness and restores priority. The original screenshots and test counts below describe the 6D.2.1 checkpoint. [6D.2.3](PHASE_6D_2_3_QUEUE_LIFECYCLE_CLOSURE.md) further closes missed recall, direct queue admission under QUEUE-002, repeated episode and full-queue action agreement.

## Receptionist walkthrough

Run the [existing loopback preview](PHASE_6D_2_RECEPTIONIST_IMPLEMENTATION.md#review-on-this-machine). In [Queue management](http://127.0.0.1:4318/preview?role=receptionist#queue) the clock starts at 10:10 AM IST. Advance by one, five or thirty sample minutes. The header is the original snapshot time.

1. Dr A has 12 completed visits, one consultation and four others, leaving 13 of 30 places. Choose **Hold** and confirm verified absence for 040. Waiting 043 also supports direct Hold. Its deadline is 10:40 AM. Confirm actual entry of 043 to complete 042 and start 043. Choose **Unhold** after verifying 040's return before expiry. Check the next token, then inspect [Today’s visits](http://127.0.0.1:4318/preview?role=receptionist#visits) for timing and documentation state.
2. On a fresh run hold 040 and advance 30 minutes. Inspect cancellation, preserved cash and the unavailable slip. With a disruption or lost connectivity, expiry requires review instead. To try a second hold, call the next waiting token and advance five minutes before confirming absence.
3. Use **Sample disruption** and [New booking](http://127.0.0.1:4318/preview?role=receptionist#booking) → Sample availability. Compare booking stop with a timed break. Advance ten minutes or choose Open to model manual resumption. Removing hospital closure leaves a prior manual stop intact. Scenarios illustrate decisions and confer no staff permissions.

Reception owns the shared visit list, simulated clock and conditions. Operations calculates availability and orders candidates without fee inputs. Confirm entry and Finish Consultation update that list. The clock is stepped for reproducible boundary checks. No background worker, persistent state, location lookup, real notification, charge, session or database write. Refresh or context change destroys the entire fictional run. A production hold must survive these events. Frozen estimates with sample offsets, a simulated ten-place reduction and synthetic reservations illustrate outcomes only. The Doctor and Administrator remain separate 6D.1 snapshots.

## State and authority

Phase 7A stores separate, versioned dimensions for hospital operating state, assignment verification and attendance, booking gates, admission gates, break, leave, appointment lifecycle, arrival, hold, queue eligibility, payment, tracking entitlement and restricted documentation. A single server decision returns effective availability, safe reason codes, remaining capacity, applicable boundary, version and freshness. All clients consume the same projection. Revalidate the actor, hospital, assignment, eligibility and version on every command. Deduplicate command IDs, persist transitions and events atomically and project them to queue, notifications, reporting and audit. No stale client write. [Role boundaries](../phase-2/V2_AUTH_AND_AUTHORIZATION.md#smart-operations-authority) apply.

### AVAILABILITY-001 and CAPACITY-001

An operational hospital, active verified assignment, confirmed physical presence, allowed booking schedule, absence of leave or unexpected absence, time before cutoff, allocatable capacity and no stop or restriction are jointly necessary. Authorized staff may verify attendance manually with actor, assignment, time and evidence. Login never establishes presence. Retain hospital-local same-day scheduling. The prior two-hour opening may narrow the window but can never open it before verified attendance. No patient-selected dates or slots.

Administrators persist operating hours, default daily limit (30 per assignment), doctor overrides and schedules, cutoff duration, optional specific closure and walk-in reserve until authorized change. Take the earlier hospital/session close minus the cutoff (default 60 minutes), capped by any earlier explicit booking closure. Equality closes intake. Keep configurable 30% walk-in protection within total capacity.

Under a single assignment/day transaction count each confirmed or consumed visit once, including completed consultations, plus valid outstanding reservations not yet converted. An upgrade, linkage, retry or conversion never adds a second place. Release eligible unconsumed cancellations once. Never reuse a token. Lowering limits preserves existing appointments and blocks excess intake. Recheck every gate before reopening. Keep the five-minute checkout default, 3–10 minute bounds and maximum three unresolved checkouts. A stop or cutoff prevents new reservations. Preserve existing valid reservations under the approved expiry and fulfilment rules. Reconcile changed eligibility or ambiguous capture before fulfilment. Never auto-cancel payments or extend expiry.

Stop Bookings affects the Doctor's active assignment only. It leaves consultations, existing appointments, payments and priority unchanged. Resume Bookings clears only that stop. Neither action changes admission pause.

### LEAVE-001 and BREAK-001

Doctors request whole-day or scheduled-period leave starting tomorrow or later. Requested leave suppresses affected availability conservatively. Approved leave blocks the affected period automatically. Rejected, withdrawn or cancelled requests trigger fresh evaluation. Independent approval uses actual identity across roles. Private reasons stay restricted. Unexpected absence follows the disruption path. Guide existing patients to approved replacement, transfer with agreement or independent financial correction. No silent reassignment or cancellation.

Start Break accepts optional preset or custom duration. Omission means indefinite until End Break. A break can be scheduled after current completion. Preserve the active visit, order and timers. Block new admissions while on break. Timed breaks can admit new bookings only if still eligible within schedule and capacity. Indefinite breaks block intake by default. At the authoritative deadline end a timed break once, then recheck all restrictions. Manual end follows the same checks. Neither event implies arrival or entry. Refresh estimates and notify affected patients.

### QUEUE-001 and HOLD-001

Authorized Receptionist and Doctor use the same intentional entry command. Verify patient identity, physical cabin entry, current and next visit IDs, outstanding call precedence, assignment, cabin, restrictions and expected queue version. In one transaction record missing actual arrival, close the previous operational interval if active, stop its timer, start the next interval and timer, update occupancy, metrics and eligibility, then publish one event. Reject stale competing commands and return the prior result on replay. Manual Finish Consultation closes only the expected active visit. Ordinary arrival, scanning, payment, polling and break expiry never trigger handover. Mandatory short notes remain pending for the Doctor independently of operational completion. No receptionist access to clinical content.

- A legitimate call starts missed-call grace (five minutes by default, configurable 2–15). For ordinary missed-call handling, wait for grace and confirm absence. Independently, authorized staff may hold a waiting visit directly for confirmed unavailability or patient-requested deferral. Travel alone never establishes absence. Record immutable hold start and deadline 30 minutes later. Other eligible patients continue. Replays, refresh, role change and retries cannot restart that clock. GPS, ETA and app inactivity never establish absence.
- Verify physical return in the half-open window from hold start up to but excluding deadline. Preserve visit, token, fee, tracking and historical arrival evidence. Keep active and already admitted patients and resolve any valid outstanding call first. Then process verified returns by authoritative verification order with a stable event sequence for ties, before ordinary eligible patients. Payment has no priority. Continue approved controlled recalls without resetting the hold.
- Serialize return and expiry against the hold version. Record trusted verification time at intake before asynchronous work. An earlier verified return wins even if processing lags. At or after the deadline, reconcile accepted events and gaps before one conditional no-show cancellation. A late return cannot silently reinstate a cancelled visit. Block automatic cancellation for invalid calls, outages, delayed evidence or hospital disruption. Route to audited independent review and approved remedies. Never trust a backdated client timestamp. Preserve voluntary no-show non-refund and exceptional correction rules.

### SMART-001

Estimate a range using actual durations, assignment history, configured fallback, elapsed consultation time, every eligible regular and paid visit, arrivals, holds, ordered returns, delays, break bounds, schedule, capacity, cabin and freshness. Omit diagnoses, medicines and notes. Recompute after meaningful changes. Suppress unreliable countdowns during indefinite pauses or stale data. Never promise an exact call.

For entitled private tracking, offer explicit opt-in location estimation or manual duration. Recommended departure = earlier estimated call boundary − travel duration − patient buffer (default 20 minutes). When already due, give timely leave-now or contact-reception guidance. After actual arrival is recorded, show waiting instructions instead. Booking alone continues to show travel guidance. Avoid continuous tracking and redundant provider requests.

Notify for confirmation, approach, departure, significant delay, break, resumption, call, hold, approaching hold expiry, verified return, no-show cancellation and absence or hospital disruption. Retain existing milestones and reliable essential delivery. Use in-app and Web Push with approved WhatsApp/SMS fallback for essential events. Respect entitlement, consent, language, minimal disclosure and COST-001. Deduplicate by event, recipient and milestone, suppress obsolete messages and retry essential delivery without cost-driven omission.

## Delivery and verification

| Phase | Proof required                                                                                                                                                        |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7A    | Versioned contracts, immutable event times, idempotent commands and independent state dimensions                                                                      |
| 7C    | Physical attendance and manual alternatives, persistent schedules, overrides, reduced limits and tomorrow's requested/approved leave. Deny self-approval across roles |
| 7D    | Shared directory suppresses absent or stale availability and private reasons                                                                                          |
| 7E    | Race for last place, concurrent reservations, cutoff during checkout, closed hospital despite resume, conversions and release                                         |
| 7F    | Scoped desk commands, verified manual arrival and delayed offline reconciliation                                                                                      |
| 7G    | Simultaneous Doctor and Receptionist entry, duplicate finish, active consultation during break, deadline and manual end                                               |
| 7H    | FIFO returns, live call precedence, boundary races, unfair priority denial, missed grace, outages, ETA calibration and travel changes                                 |
| 7I    | Late capture, no-show, disrupted service, remittance and exceptional correction without duplicate charge                                                              |
| 7J    | Deduplicated milestones, essential retries and fallback                                                                                                               |
| 7K    | Reconcile operational events, timer intervals and counts without clinical content                                                                                     |
| 7L    | Consistent portal projections, role revocation, reconnect and stale-write denial                                                                                      |
| 8D    | Load and concurrency tests with clock skew, delayed delivery, duplicate transitions, financial reconciliation and timer races                                         |

[Desktop hold](screenshots/6d21/hold.png) · [Mobile break after verified return](screenshots/6d21/break.png)

The local Hospital suite passed 18 cases including the previous 13. Five new Playwright cases cover intentional and repeated entry, elapsed time, manual finish, arrival isolation, call grace, multiple holds, valid call precedence, no paid priority, return order, expiry, disruption review, capacity, stale availability, breaks, delay and checkout eligibility changes. Chrome DevTools MCP inspection at 1280 and 360 informed the combined clock/selector row and responsive hold actions. Existing English, Hindi, Marathi, 320px doubled-root reflow and axe checks remain. Physical devices, assistive technology, native review, shared authority and race proofs remain open. No 6D.3 implementation or release approval.
