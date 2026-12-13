# Phase 6C.1 functional and product review

[PRODUCT-001](../V2_REQUIREMENTS.md#owner-amendments-for-phase-6b-and-later) makes independent product judgment mandatory. V1 is read-only historical evidence, not a template. This review was performed against the approved Patient surface and V1 workflows without executing or changing V1.

## Decision summary

The Patient journey keeps the useful V1 idea: a short same-day visit, a visible token, one queue and clear staffed alternatives. It does not reproduce patient-selectable time slots, advance-date booking, consultation charges, mock payment success or receipt-based ownership. OCAIS's queue-first model is clearer and more honest for a platform whose product is the queue, not a slot inventory.

## Retain, improve and reject

| Area                 | Independent decision                                                                                                                                                        | Reason                                                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Discovery            | Retain search by doctor, specialty and location; improve the doctor profile from an apparent opening time to today's availability, estimated wait and queue-first guidance. | Patients need enough information to choose care, not an internal schedule or false reservation.                          |
| Booking              | Replace slot selection with one concise review: doctor/hospital, today's queue, estimated wait, beneficiary, ₹20 fee, cancellation disclosure and one join action.          | This removes a decision patients should not make and shortens the journey.                                               |
| Confirmation         | Make the sequential token the primary result and state that allocation occurs only after authoritative confirmation.                                                        | A slot is not the OCAIS promise; a fairly allocated queue token is.                                                      |
| Virtual Waiting Room | Retain token, last call, destination and status; improve people ahead, freshness, dynamic range, departure guidance, offline/stale states and missed-turn guidance.         | Waiting is the highest-anxiety point and needs honest uncertainty.                                                       |
| Walk-in linkage      | Add a synthetic Link Walk-in presentation with format help, pending/unavailable/already-linked states and strict ownership language.                                        | Regular walk-ins need a path to their existing visit without turning a receipt into identity or creating a second visit. |
| Cancellation         | Retain the non-refund warning; replace “choose another time” with cancelled-token and same-day rejoin rules.                                                                | There is no voluntary rescheduling and tokens are never reused.                                                          |
| History and receipts | Retain safe examples, but label every synthetic appointment, token, payment and printable receipt as a preview.                                                             | A polished example must never imply payment or ownership authority.                                                      |
| Navigation           | Preserve exactly five Patient destinations: Home, Find care, Live visit, Visits and Profile.                                                                                | Secondary tasks belong inside the five destinations; adding destination-level noise did not improve the task.            |
| Accessibility        | Preserve English, Hindi, Marathi, Senior Citizen Mode, low-data mode, focus management and 320px/200% reflow.                                                               | These are release requirements, not optional polish.                                                                     |

## Rejected legacy patterns

- Patient-selected consultation times, fixed slots and advance-date controls.
- Any exact-time or next-token promise made before server confirmation.
- Paid queue priority or payment-dependent clinical treatment.
- Consultation charges, mock payments and realistic success states disconnected from provider authority.
- Receipt, QR or phone knowledge as proof of historical ownership.
- UI visibility as authorization, or booking permission as medical-record access.
- Additional wizard steps that repeat the same review.

## Product boundaries

Phase 6C.1 is a local presentation contract. It does not reserve capacity, authorize a patient, verify a receipt, allocate a token, collect ₹20 or publish a queue update. Phase 7 must preserve the same product intent while implementing server authority:

| Future phase | Required proof                                                                                                                            |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 7A           | Queue-first state/schema contract, official allocation order, legacy slot/exclusive-slot disposition, receipt DTO and idempotency design. |
| 7D           | Self/family authority, guardianship and no booking-to-medical-access escalation.                                                          |
| 7E           | Capacity reservation, expiry and atomic next-token allocation under checkout concurrency.                                                 |
| 7F           | Receptionist-assisted and linked walk-ins using the same visit/token/queue authority without a second booking or fee.                     |
| 7H           | One fair queue, dynamic ranges, freshness, travel guidance, recall and read-only degraded mode.                                           |
| 7I           | Verified payment, idempotent fulfilment, receipts and reconciliation.                                                                     |
| 7L           | Integrated patient-to-hospital workflow with authoritative records.                                                                       |
| 8D           | Concurrency, cancellation, payment retry, linked-walk-in and financial-correctness evidence.                                              |

The [Patient refinement](./PHASE_6C_1_PATIENT_REFINEMENT.md) describes the delivered local surface. [Verification](./PHASE_6C_1_VERIFICATION.md) records the evidence and open limits.
