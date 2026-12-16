# 6F · Station and public projection contract

## Authority

Production stays on the Phase 5 restricted station contracts in apps/shared/src/station-api.ts and the restricted_station_leases migration. Server-side enrollment, renewal, revocation, device proof, identifier consumption and live channel authorization remain unchanged. An eight-hour station lease binds hospital, assignment and device type. It confers no staff session. The station walkthroughs start with synthetic active leases. Edits to a station label or location cannot grant another capability. A multi-doctor board composes separate approved assignment scopes within Hospital A. Selecting a view can only narrow that set. Multi-channel production authorization remains future work.

No identifier, cookie, device secret, live camera or production data is required. The preview servers serve only static in-memory bundles on literal IPv4 loopback and explicit opt-in. They reject other hosts, query strings, POST and unknown paths. Browser state simulates outcomes and cannot authorize real operations. Reload starts a fresh station simulation. All fixtures are fictitious.

## Scan

BOOKING-001 and QUEUE-001 preserve direct queue eligibility before arrival. QR and manual reference fixtures resolve the same appointment. The five-minute fixture window models the Phase 5 station identifier lifetime. Human-readable aliases are local exercises only. Failure codes demonstrate categories without disclosing another branch's records. Phase 5's actual verification endpoint retains its own restricted response.

Scan invokes the existing Hospital transition with only the arrive action. Arrival updates evidence once. Ordering, appointment ID, token, payment, tracking and consultation state are unchanged. HOLD-001 requires separate staff verification for held and missed visits. Reception and Doctor manual arrival and intentional Confirm Entry remain available without hardware. The token fixtures are separate snapshots across tabs, with no shared remote state.

## Public queue

The Hospital and Display consume the same extracted assignment-level queueProjection. The Display inputs are token-only synthetic rows. Project validates the hospital, live lease, authorized assignment and numeric token, then returns approved doctor, department, cabin, current, called and up to three ready tokens. Ordinary ordering ignores payment. Held, missed, cancelled and completed visits are excluded. A single-doctor view uses one authorized assignment.

Under BREAK-002, individual pauses and absence hide calls for that assignment. Hospital breaks and closure suppress all applicable calls. Current consultations remain visible. Timed scenarios last 15 synthetic minutes. Indefinite breaks show no deadline. Stopping bookings leaves consultations and calls visible.

Speech is optional, off by default and restricted to local browser voices. A synthetic event must match the authorized outstanding call. A distinct verified recall can repeat the token. Event consumption precedes speech, including failures. The per-tab sample event ID survives reload where session storage is available. A new snapshot, locale change, duplicate or reconnect never speaks. A rejected or missing voice leaves visual guidance available. No external speech service is used.

## OFFLINE-001

Loss of connection or stale data clears the actionable view. The last snapshot time stays visible. Reconnection requires explicit refresh and a valid lease. Scan discards pending input and never replays it. Display rebuilds a current synthetic projection with the updated cabin 3 call already consumed. Revocation and expiry cannot be reversed by reconnect. The two-second target and ten-second fallback are requirements, not measured service levels. Authoritative recovery must preserve centrally confirmed bookings, avoid wrongful no-shows and reconcile duplicate events safely.
