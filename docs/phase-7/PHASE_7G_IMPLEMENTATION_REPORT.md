# Phase 7G implementation

Doctor and Receptionist use the same signed Hospital queue. Confirmed visits appear in the full assignment queue in token order without requiring an arrival event. The current visit, valid call and verified return order are resolved on the server. Calling, manual arrival and station arrival leave the cabin alone. Confirm entry requires explicit physical verification. It records missing arrival, finishes the previous consultation and starts the next in one transaction. Manual finish closes the current consultation without requiring a successor.

The consultation record supplies the authoritative start, finish, actors and duration. The existing appointment state and timestamps are projected from that record so the prior patient and station views can continue using them. Booking identifiers, ownership, capacity, tokens and payment records are preserved.

Doctor and verified delegated Hospital roles can manage their permitted restriction scopes. A timed or indefinite break blocks new bookings and entry. A deferred break activates when the applicable cabin or branch clears. A manual intake stop can remain in force after a break ends and allows eligible existing visits to proceed. Call grace pauses over overlapping admission interruptions. Verified recall and return preserve the allocated token. Direct Hold and Unhold preserve the original episode boundary and leave late returns held for authorized review.

The treating Doctor can finalize a short note, append a correction with its reason and record a follow-up recommendation date. Operational completion is independent of documentation. Receptionist and Administrator see documentation status.

The browser saves only the operation ID for an uncertain command. Reconnection checks the receipt and refreshes the authoritative queue before allowing another action. Protected controls are unavailable while offline. Full hold expiry, delayed evidence reconciliation, predictions, travel guidance and realtime synchronization remain in their approved later phases.

[Security review](PHASE_7G_SECURITY_REVIEW.md) · [Verification](PHASE_7G_VERIFICATION_REPORT.md)
