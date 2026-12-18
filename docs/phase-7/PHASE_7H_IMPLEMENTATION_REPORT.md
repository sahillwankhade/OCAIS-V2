# Phase 7H implementation

Migration 43 extends the Phase 7G queue authority. The same PostgreSQL ordering determines eligible staff visits, private Patient positions and anonymous Display tokens. Confirmed visits retain original tokens and payment classification never enters queue precedence or prediction. Calling and arrival still leave the cabin occupied until intentional handover or finish.

Hold now accepts verified waiting or called visits. It removes the visit from active order without altering its booking. Each episode retains the original deadline and return sequence uses the server intake order. Accepted return evidence is recorded transactionally. An expiry review first resolves applicable earlier evidence, checks explicit absence and continuity, and requires server-observed facility traffic through the deadline. A declared interruption, missing signal or conflicting arrival blocks cancellation. No-show evidence is unique and retains the original confirmed reservation and token. Call-grace expiry alone permits recall.

The range model uses operational duration quartiles, configured fallback, current cabin duration, eligible visits ahead, delay and overlapping restrictions. Unknown conditions suppress predictions. Private tracking is limited to current signed Patient ownership and an isolated expiring synthetic entitlement. Travel guidance uses manual journey minutes and a configurable buffer, default 20. Optional consented browser location estimates are transient approximations when verified destination coordinates are available; manual input remains accessible. Actual notifications and paid entitlement remain deferred.

Hospital, Patient and Display consume fresh authorized full snapshots every two seconds, with ten-second fallback reconnect. The existing Scan operation records arrival without altering occupancy or queue precedence. No protected payloads are stored for replay. Reconnection obtains current authority and receipt reconciliation uses the existing stable command identities.

[Security](PHASE_7H_SECURITY_REVIEW.md) · [Verification](PHASE_7H_VERIFICATION_REPORT.md)
