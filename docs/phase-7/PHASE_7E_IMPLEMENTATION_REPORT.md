# Phase 7E implementation

The signed Patient journey now reviews a verified hospital and doctor, selects the patient or an eligible beneficiary, reserves same-day capacity, and opens checkout. The fee is 2,000 INR paise. Only the isolated synthetic checkout can currently supply digital confirmation evidence. A successful confirmation allocates one token and creates an ordinary waiting appointment. It records no arrival and makes no wait-time prediction.

The allocator keeps a daily sequence for the published doctor assignment, with a stable hospital and doctor key across shifts and assignment replacement. It preserves historical slot values and registers all tokens, including deleted and terminal visits. The first successful allocation follows the historical maximum. Historical collisions quarantine the day without renumbering.

General and staff-attested physical walk-in requests share the same capacity and allocator. It counts existing commitments and time-valid reservations once and reserves the ceiling-rounded walk-in share. A policy reduction protects claims already made within their deadline. New evidence that conflicts with current eligibility or arrives after the deadline enters reconciliation. A hospital disruption preserves the appointment and token pending the governed replacement or financial process. Voluntary cancellation releases an eligible visit and retains its token and history.

[Security review](PHASE_7E_SECURITY_REVIEW.md) · [Verification](PHASE_7E_VERIFICATION_REPORT.md)
