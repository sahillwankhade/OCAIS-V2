# Phase 6D.5 cross-role operational contract

## Authority

Shared Hospital records do not confer shared permissions. A mutation requires an active verified identity, current membership, applicable grant, active assignment where relevant, fresh authorized context and current authoritative state.

| Action                                                | Doctor                        | Authorized Receptionist             | Authorized Administrator                             |
| ----------------------------------------------------- | ----------------------------- | ----------------------------------- | ---------------------------------------------------- |
| Start/end own assignment break                        | Own authorized assignment     | No implicit ownership by role       | Only through delegated hospital operations authority |
| Start/end selected doctor break                       | Own assignment only           | Selected same-hospital doctor       | Selected same-hospital doctor                        |
| Stop/resume selected doctor bookings                  | Own assignment only           | Selected same-hospital doctor       | Selected same-hospital doctor                        |
| Start/end hospital-wide break                         | No                            | Yes, within active hospital         | Yes, within active hospital                          |
| Stop/resume hospital-wide bookings                    | No                            | Yes, within active hospital         | Yes, within active hospital                          |
| Clinical notes, diagnosis or treatment                | Treating Doctor only          | Denied                              | Denied                                               |
| Payment approval, collection or financial correction  | Denied outside separate grant | Only separately granted cash action | Denied without separate finance scope                |
| Staff grants, attendance correction or leave approval | Denied                        | Denied                              | Only within independent-review rules                 |

Changing role does not combine permissions. A staff member must have the active role, active hospital, assignment and specific action authority. Cross-hospital actions, stale offline mutations, duplicate starts and duplicate ends fail closed.

## Restriction state

The server-side design must persist these independent records:

1. hospital-wide break;
2. hospital-wide manual booking stop;
3. doctor-specific break;
4. doctor-specific manual booking stop;
5. attendance and unexpected absence;
6. approved or pending leave;
7. capacity and protected walk-in reservation;
8. schedule, temporary closure, holiday and cutoff;
9. active disruption and hold protection.

Starting a break pauses new consultation admission and stops new bookings. It never ends a consultation, cancels an appointment, changes a token, changes payment/receipt/tracking identity, reorders a queue or affects another hospital. The current consultation can finish normally.

Ending a break clears only that break record. A manual stop, capacity-full state or cutoff remains. Resuming bookings clears only the authorized stop; booking admission remains closed until every effective eligibility condition passes.

Timed breaks use authoritative server time and expire idempotently. Indefinite breaks require an authorized end operation. Duplicate commands return the existing state or a conflict with the current revision; they do not create a second restriction.

## Projection contract

Every role projection uses one effective eligibility decision. It includes:

- current, next eligible, ready, called, missed and held queue buckets for the selected assignment;
- effective capacity, walk-in reserve, cutoff, schedule and call grace;
- assignment break/stop state and hospital break/stop state;
- consultation preservation and pause-aware call deadlines;
- freshness, last-known and offline read-only indicators.

Patient-facing availability must state the applicable restriction and must not promise a token or exact consultation time. Timed and indefinite doctor breaks and hospital-wide breaks prohibit new booking. Unknown estimates show as unknown. Travel guidance uses the current range and evidence; it is removed after verified arrival or when stale/offline evidence cannot support it.

## Required server operations

Phase 7 must replace the synthetic preview with versioned, idempotent operations equivalent to:

- `start_break(subject, scope, duration|indefinite, expectedRevision, idempotencyKey)`;
- `end_break(subject, scope, expectedRevision, idempotencyKey)`;
- `set_booking_stop(subject, scope, stopped, expectedRevision, idempotencyKey)`.

Each operation validates tenant, actor, active role/assignment, current revision and applicable hospital. It emits an auditable event and returns the authoritative projection. Tests must cover simultaneous starts/ends, expiry races, role revocation, stale revisions, reconnects and cross-hospital attempts.

## OFFLINE-001 authority

[OFFLINE-001](../V2_REQUIREMENTS.md#offline-001--continuity-and-recovery) is a production release gate, not permission for offline queue mutation.

- Last-known queue/availability may be displayed only with truthful stale/offline labels.
- A disconnected device is not proof that the hospital is unavailable.
- Booking admission rechecks server connectivity and current eligibility.
- Centrally confirmed bookings are retained and reconciled by stable appointment/order identity.
- Session revalidation and current authoritative-state retrieval occur on reconnection.
- Confirmed token and appointment identity are never replaced by local data.
- Interrupted payment intents recover by idempotent order/appointment binding.
- Wrongful no-show cancellation caused by hospital disruption is prohibited.
- Availability, breaks, call grace, estimates and capacity are recalculated after reconnection.
- Authorized manual review is limited to genuine conflicts or unverifiable offline activity.

Proposed initial server thresholds are approximately 10 seconds for an operational signal, approximately 30 seconds for uncertain status and approximately 60 seconds before affected admission is paused. These values require authoritative design, load, failure and regional-network validation. They are not implemented as production policy in 6D.5.

Ownership maps to Phase 7A recovery data contracts, 7E connectivity-aware booking, 7F–7H queue continuity/reconciliation, 7I interrupted payments, 7J disruption notices, 7L authoritative resynchronization, 7M real multi-device interruption testing, Phase 8 concurrency/regression and Phase 9 reliability/disaster recovery.
