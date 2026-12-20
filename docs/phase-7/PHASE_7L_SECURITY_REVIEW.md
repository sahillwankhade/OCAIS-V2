# Phase 7L security review

## Reviewed changes

- Patient booking switch: the route key prevents an obsolete quote and its actionable form from crossing from one doctor/hospital query to another. The backend booking handler remains the authority for capacity, consent, reservation expiry and payment fulfilment. No change was made to its permissions.
- Payment history: the signed page mounts the existing PaymentHistory component, which uses the existing 'read' payment command and receipt authorization path. The preview remains separate. No new data endpoint, public receipt URL or role grant was introduced.
- Local test isolation: alternate authority fixture selection accepts the explicitly named loopback endpoint and matching rehearsal SQL container. Existing default CI behavior and assertions are preserved. The fixture changes execute only through test entry points.
- Queue stream: the shared client cancels superseded generations and the server checks authority before each snapshot. Full signed evidence of denial and freshness is still required.

## Evidence and limits

The historical accepted six-gate run remains the baseline. The preliminary local dependency audit reported no known vulnerabilities. The offline pinned TruffleHog scan returned zero for the previously recorded commit. The complete candidate secret scan and authority run are pending. The initial signed run passed the 15 authentication cases, including foreign-origin rejection and revoked membership, expiration and containment stream cases; registration in the main integrated journey failed, so complete-suite acceptance is withheld.

No migration, RLS rule, database grant, auth configuration or hosted workflow changed in the implementation diff. The inherent provider, hardware, hosted authentication, privacy, calibration, scheduler activation, retention and release gates remain open. A complete critical/high-severity integration audit remains outstanding.

## Display migration review

Migration 50 replaces only public.read_station_display, retaining its existing station authorization, assignment and expiry boundaries and previous projection fields. The added fields are breakState and nullable calledToken, missedToken and recalledToken, computed from the scoped operational rows and explicit queue events. The exact response allowlist is asserted in signed browser tests. No patient identities, clinical information, financial data, timestamps or internal event IDs are exposed. SQL grant verification on the populated restored clone confirmed anon and authenticated denial and service-role execution. Complete regression and signed checks remain pending.

The complete f98b231 local rehearsal passed all 17 signed tests, 93 integration cases and 77 authority cases, including the original recent-MFA and stale-revision regression, setup-session invalidation, station revoked/expired cutoffs, exact anonymous projection allowlist, private receipt and export authorization, consent and provider safeguards. The pinned offline TruffleHog scan and dependency audit passed. No unresolved critical or high-severity defect was identified in the reviewed Phase 7L diff. Production and inherited external security gates remain open. Final documentation-candidate exact verification is required.
