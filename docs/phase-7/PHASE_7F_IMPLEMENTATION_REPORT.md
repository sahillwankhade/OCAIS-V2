# Phase 7F implementation

Reception uses the signed Hospital workspace for scoped lookup, registration, booking, arrival, token slips and linkage. The lookup accepts a short-lived Patient consent reference or an existing hospital desk subject reference. The Patient can share permission for self or a beneficiary with current booking authority and can revoke it. The desk can create a local record from name, age and consent. An exact demographic match requires review. Every visit retains either a patient identity or a hospital-scoped desk subject.

Physical and remote assistance use the Phase 7E capacity and allocation transaction. Physical presence is attested independently. A regular visit confirms at zero charge and joins the waiting queue. Paid desk visits and tracking upgrades use a fixed 2,000 paise intent and isolated evidence. Cash confirmation checks hospital and collector grants plus explicit receipt. An unresolved online attempt blocks cash. An upgrade keeps the original appointment and token. Payment receipt issuance and entitlement fulfilment remain Phase 7I gates.

Manual and station arrival writes use one independent evidence record with server time and method. The existing station lease and nonce constrain scanner access. Queue projection shows token order and actual arrival separately. Later consultation, Hold, handover and Smart Queue Engine commands retain their existing phase ownership.

Patient linkage uses a token slip locator and authenticated request. Hospital evidence, independent review and separately authorized association preserve the original visit, ordering, token, arrival and payment history. A wrong or forged locator receives a generic submission response. Revocation removes associated access. The slip prints the original token, doctor, hospital, service date and opaque locator in 58 mm, 80 mm or ordinary-paper layout. Repeat printing reads the same record. Printer stock and camera hardware remain external acceptance gates.

The signed Receptionist view refreshes its authoritative projection when hash navigation changes pages, so linkage submitted by a Patient appears without a full page reload. Offline protection continues to pause the protected workspace and removes arrival actions; reconnecting restores the current view.

[Security review](PHASE_7F_SECURITY_REVIEW.md) · [Verification](PHASE_7F_VERIFICATION_REPORT.md)
