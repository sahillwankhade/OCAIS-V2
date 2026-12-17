# Phase 6C.1 Patient refinement

## Scope

Phase 6C.1 preserves the approved Clinical Wayfinding system and the existing five Patient destinations. It refines the local walkthrough only: no database migration, hosted configuration, real ownership, payment, token allocation, notification, queue mutation or Phase 7 backend is introduced.

[BOOKING-001](../V2_REQUIREMENTS.md#booking-001--queue-first-patient-booking) now governs the journey. All visits, queues, estimates, beneficiaries, fees, tokens and receipts in the walkthrough are synthetic and visibly labelled.

## Queue-first booking

The Patient path is:

1. Search and select a hospital or doctor.
2. Review the doctor and today's booking availability.
3. Review the shared queue snapshot and estimated waiting range.
4. Select the sample patient or an authorized family profile.
5. Review the ₹20 service fee and non-refundable cancellation disclosure.
6. Continue to the disabled synthetic UPI checkout.
7. View the token-focused synthetic confirmation.
8. Open the Virtual Waiting Room.

The booking review has no date picker, time picker or slot radio group. It states that patients cannot choose a consultation time or slot. The doctor profile no longer presents 10:30 AM as an appointment opening; it shows today's queue availability and an estimate.

Synthetic preview controls expose queue-open, full-capacity, booking-closed, doctor-absence and stale-data states. A real browser offline event exposes the offline state. Booking actions disable outside the available state. Selecting a family beneficiary carries into checkout, confirmation and cancellation for that in-memory journey.

The ₹20 action is clear and singular: **Pay ₹20 & Join Queue**. Checkout keeps verified UPI disabled because no provider integration is authorized. The confirmation emphasizes token 046, says a live token is assigned once only after verified payment and authoritative confirmation, and explains that reopening the sample creates no duplicate booking.

## Walk-in linkage

The Link Walk-in presentation is reachable from Home, Visits and Support. It accepts a receipt-reference format while explicitly separating a locator from authentication. It provides:

- malformed-format guidance without lookup;
- pending staff verification;
- the same safe unavailable result for unknown or unauthorized records;
- an already-linked synthetic result;
- a linked regular walk-in example retaining appointment identity, token, queue place, arrival state and ₹0 history.

No receipt lookup, ownership proof, entitlement, appointment mutation or payment occurs. The future contract must verify identity, consent and same-hospital ownership with the actual staff actor and link once, idempotently.

## Virtual Waiting Room

The stale Virtual Waiting Room now shows token, last-called token, people ahead, previous wait range, status, doctor, cabin, arrival state and update freshness. Departure guidance uses configurable travel time and arrival buffer, always states that it derives from the stale estimate, and never presents the calculation as live truth.

The room also covers offline mode, paused updates, no-delay/no-recall evidence, check-in guidance and missed-turn/recall expectations. Reconnecting does not claim fresh data. No protected entitlement or live projection is simulated.

## Future contracts

The existing database's `slot_date`, `slot_start_time`, `slot_end_time` and exclusive active-slot constraint cannot be treated as the future patient booking model. Phase 7A must inventory them and define a safe forward-only correction. The existing 30 migrations remain unchanged in Phase 6C.1.

7A defines queue-first data and state contracts. 7E owns reservations, checkout concurrency and atomic sequential allocation. 7F routes assisted and linked walk-ins through the same authority. 7H owns fairness, dynamic estimates and freshness. 7I owns verified payment and idempotent fulfilment. 7L owns end-to-end portal integration. 8D owns concurrency and financial correctness.

Local review instructions remain in the [Phase 6C implementation guide](./PHASE_6C_IMPLEMENTATION.md). Verification evidence is recorded in [Phase 6C.1 verification](./PHASE_6C_1_VERIFICATION.md).
