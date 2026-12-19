# Phase 7L cross-portal synchronization contract

Patient waiting-room reads use GET /api/queue. The Hospital consultation desk opens /api/consultation for the selected doctor. Display opens /api/station with station credentials. These consumers share apps/shared/src/queue-live.ts. The server in apps/shared/src/live-stream.ts authorizes a full projection before admission and rechecks authority for subsequent snapshots. Each reader determines the role-specific fields and lease or session validity.

The client accepts increasing sequence numbers for each connection and nondecreasing server check times. Switching URL or request headers cancels the old connection. A generation guard discards late callbacks. Going offline marks the view stale. An interrupted stream triggers an authoritative read before reopening. The two-second server read interval and approximately 24-second stream rotation are implementation settings. Cross-portal latency remains unmeasured.

POST /api/booking delegates to the shared Patient backend. The reservation form binds its command to a hospital, doctor and beneficiary. Changing the booking URL invalidates the old quote. A retry of the same payload in a mounted form reuses its request identity after interruption. Confirmation, token and payment state require an authoritative response. Full-browser restart recovery remains to be demonstrated.

Open evidence includes commit-to-display timing for arrival, hold, recall, consultation, finance, notification and maintenance changes. Duplicate events, out-of-order delivery, revoked authority and concurrent commands require scenario-specific assertions.
