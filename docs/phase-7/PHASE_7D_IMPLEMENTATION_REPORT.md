# Phase 7D implementation

The signed Patient workspace now uses local database authority for phone-first registration, profile edits, family records, verified discovery, favourites, account preferences and Digital Patient Cards. The existing preview stays isolated. New registration records an explicit gender response and privacy acknowledgement while preserving provider binding and PRN allocation. Existing patient records require an explicit response on edit. Optional clinical information carries patient-reported provenance.

Adult beneficiaries issue short-lived, single-use consent codes separately for booking or access to patient-reported medical information. Acceptance identifies the requesting account and its family record. The beneficiary approves that named request before any access is granted. A current verified guardian record is purpose specific. Missing, expired, conflicting, or revoked evidence denies that purpose. This phase adds no guardian identity verification method. Booking permissions are ready for a later booking workflow.

Discovery publishes approved active branch and professional fields and shares the Phase 7C availability calculation. Patients can filter by hospital, doctor, specialty and location, and may use device location locally to sort verified map locations. Digital Patient Cards contain opaque, expiring references and resolve once through current staff authority in the selected hospital. The response contains a display name and verification time.

[Security review](PHASE_7D_SECURITY_REVIEW.md) · [Verification](PHASE_7D_VERIFICATION_REPORT.md)
