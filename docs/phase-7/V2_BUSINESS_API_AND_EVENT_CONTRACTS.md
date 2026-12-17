# Business APIs, events and synchronization

## Version 1 command envelope

Portal adapters accept a command UUID, contract version, target IDs, expected aggregate versions, correlation ID and an allowlisted payload. Derive actor, tenant, role, lease, provider environment and server time independently. Reads return authorized fields, as_of, stream revision, freshness, effective permissions and safe reason codes. Writes return result ID, outcome, new versions and a scoped read cursor. No sensitive bodies in URLs, errors or logs.

| Command group | Required input beyond envelope | Result and emitted fact |
| --- | --- | --- |
| reviewBranch, activateBranch, provision | revision, action, evidence references, target grant | review or setup state, BranchReviewed / GrantActivated |
| configureAssignment, verifyAttendance, decideLeave | duty, effective interval, policy or evidence, decision | revised eligibility, DutyChanged / PresenceVerified / LeaveDecided |
| authorizeFamily, verifyLink, revokeCard | beneficiary, purpose, mandate, proof reference or card ID | restricted decision, AuthorityChanged |
| discover, eligibility, waitingRoom | filters or assignment, visit for private reads | scoped directory, effective gates or entitled queue range |
| reserve, deskBook, fulfil, cancel, upgrade | beneficiary, assignment, lane, consent, reservation or visit, verified evidence where needed | expiry or confirmed visit, DemandReserved / VisitConfirmed / VisitCancelled / TrackingActivated |
| recordArrival, call, hold, return, recall | visit, queue revision, method and readiness or reason evidence | updated bucket and timestamps, ArrivalRecorded / CallStarted / Held / Returned / Recalled |
| enter, finish, finalizeNote, recommendFollowUp | expected current, candidate and cabin for entry, verification, restricted revision or date | clocks and occupancy, ConsultationStarted / Finished / DocumentationChanged |
| restrict, resume | branch or assignment, kind, duration or indefinite, reason, restriction ID for end | independent state, RestrictionChanged |
| collect, reconcile, correct | intent, verified provider or cash evidence, batch or approval | journal reference, CaptureVerified / CashRecorded / AdjustmentPosted |
| dispatch, acknowledge, publishNotice | due job or authenticated callback, audience, validity | delivery receipt or publication, DeliveryChanged / NoticePublished |
| report, export, snapshot, changes, recover | scoped filters, period, format, cursor or command reference | authorized summary, ExportRequested, snapshot, delta or existing result |

## Atomicity and retry

Persist command_result with unique (authority scope, actor, command ID), canonical payload digest including operation and targets, state, result reference and expiry class. Authenticate before lookup. A matching retry returns the authorized result, even after a lost response. Reuse with different content conflicts. Concurrent retries wait on the unique key or receive pending and a status reference. Fresh IDs still encounter domain uniqueness. Retain tombstones through replay and dispute windows.

Lock in a fixed order across all writers and jobs. Acquire actor and grant fences, tenant policies and affected scopes, initiator quota, assignment days, beneficiary claims, visits and cabins, intents and journals, then stream counters. Sort peers by stable key. Shared policy locks allow ordinary work but exclude concurrent policy edits. Recheck expected versions, rights, trusted time and eligibility after locking. Transactionally write domain facts, audit, result and outbox. Roll back together on failure. Retry serialization conflicts with bounded backoff and same key. Never hold a transaction across a provider request.

Return authentication required for expired sessions, scoped denial or concealed missing resource for unauthorized access, validation errors for incorrect input, conflict plus fresh authorized state for stale writes, and retry guidance for throttled or unavailable service. An ambiguous timeout requires result lookup before another action. Reauthorize after sign-in. Reject incompatible versions.

## 7L stream contract

domain_event(event_id UUID, schema_version, stream_id, revision, kind, aggregate_id, occurred_at, recorded_at, actor reference, command_id, correlation_id, causation_id, minimal payload). Increment a transactional scope counter once per event under lock. Uniqueness on stream and revision. Publish only after commit. Project separate public, staff and patient streams with their own contiguous cursors to avoid leaking hidden events. Consumers deduplicate by consumer and event ID with atomic checkpoint and side effect. Lease pending outbox work, retry abandoned leases and quarantine unsupported versions. Add optional fields compatibly. Version breaking changes and replay-test readers.

Return snapshot and watermark from one consistent read. Subscribe with replay after the watermark. Drop duplicates, buffer gaps briefly then refetch. Expired cursor requires full snapshot. Recheck scope on subscription, outbound delivery and reconnect. On role change or revocation close streams and clear private state. Realtime target two seconds, fallback refresh ten seconds. Keep restricted launch behavior and never cache protected data in service workers.

OFFLINE-001 shows an authorized last-known in-memory view labeled stale while the session permits. Disable unsafe writes, official tokens and stale announcements. A device disconnect cannot establish branch disruption. Proposed server heartbeat 10 s, uncertain 30 s, pause affected intake 60 s pending validation. Require evidence across authorized operational sources. Protect checkouts, calls, holds and confirmed visits. Reconnect by authenticating, refreshing snapshot, reviewing command and provider status and recomputing gates and timers. Resolve matching evidence automatically. Send only conflicting or unverifiable contingency records to audited review. Never replay local edits over newer versions.

## 7J delivery

Keep patient OTP on the Supabase Auth path with MSG91 WhatsApp first and explicit SMS alternative. Both share four requests and eight verification attempts per ten minutes and 30-second resend control. Preserve enrolled TOTP and recovery gates. No routine delivery retry policy for OTP.

message_job stores recipient authority, event, milestone, occurrence, language, template version, channel, consent basis, due time, expiry, attempts, next retry, cost and delivery state. Unique logical recipient/event/milestone occurrence across fallback channels. Use a visit and milestone epoch to coalesce repeated estimates. Verify subscription ownership and callback identity. Suppress obsolete jobs and recheck scope before send. Routine in-app and Web Push first. Approved essential MSG91 WhatsApp/SMS only, including security and disruption independent of payment. Use minimal English/Hindi/Marathi text and expiring authenticated links. No clinical details. At most three automatic retries for transient non-auth failures, then escalate essential failures. Measure all channel costs against target below ₹1 per paid booking without dropping essential delivery.

Schedule confirmation, five and three ahead, next, called, delay ≥15 minutes, breaks/resumption, hold and nearing expiry, return, cancellation, disruption, preparation ten minutes before departure, departure, day-before follow-up and same-day opening. Private queue and travel events require live entitlement. Follow-up never books automatically.

## 7K reporting

Use branch-local half-open day, week, month, year or custom windows with explicit zone and as-of watermark. Default Today for hospital operations and current month for platform finance. Live projections plus deduplicated daily/monthly snapshots keyed by scope, period and definition version. Restate late facts with audit.

- Count distinct confirmed visit IDs by service day. Active excludes terminal states. Split completed, voluntary cancellation, no-show and disruption. Count missed/recall by distinct affected visits and show event totals separately. Label paid at confirmation versus later upgrades.
- Report booking-to-entry and actual arrival-to-entry separately for entered visits with valid timestamps. Show mean, median, P90, distribution, missing counts and hourly/weekday demand by doctor and department. Prediction coverage = actual calls inside range / evaluated calls. Track midpoint absolute error and range availability among eligible observations at a fixed sampling milestone.
- Capacity used counts confirmed demand once. Report outstanding reservations separately. Attendance compares verified versus scheduled duty minutes, separating approved leave. Occupancy uses union of occupied intervals over available cabin minutes. Avoid staff ranking.
- Aggregate ledger movements by payment channel, outstanding, settlement, remittance and discrepancy. Report unique delivery outcomes and spend, support case backlog and onboarding stages. Exclude clinical fields. Authorize detail separately.
- export_job stores subject, role, tenant, field set, filters, format, watermark, status, expiry and audit. Recheck permission at request, generation and download. Mask by default, suppress identifying small cohorts, neutralize spreadsheet formulas, expire private PDF, Excel and CSV files. Notices require approved audience, localized copy and effective interval.
