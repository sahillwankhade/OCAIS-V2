# Phase 6D.1 · Active context and navigation

[Requirements](../V2_REQUIREMENTS.md) · [Foundation](PHASE_6D_1_HOSPITAL_FOUNDATION.md) · [Accepted Patient decisions](PHASE_6C_1_FUNCTIONAL_REVIEW.md)

| Active role | Overview priority | Destinations after Overview |
| --- | --- | --- |
| Hospital Administrator | Throughput, doctor availability, exceptions, staffing and configuration | Operations, Staff management, Departments, Schedules & capacity, Attendance & leave, Cabins & devices, Operational reports, Settings |
| Receptionist | Booking, lookup, slips, arrivals and accepting doctors | New booking, Patient lookup, Queue management, Today’s visits, Slips & receipts, My activity, My collections only for the explicitly authorized sample |
| Doctor | Current consultation, next eligible token, waiting, duration, cabin, pause, shift and follow-ups | My queue, Consultation, Today’s visits, My schedule, Follow-ups, My reports, My profile |

The receptionist shortcuts use the same destinations as the menu. Every pending destination explains its availability and links back to Overview. No action claims success. Device workflows remain optional. Role and hospital selection resets the sample workspace. Browser history restores the corresponding sample context.

## Authorization

PortalDashboard checks the Hospital session server-side. It accepts exactly one active option matching the validated hospital and role. For an existing single-assignment session with an empty grant list, the public directory supplies the name of only the hospital in the validated identity. A failed lookup, conflicting active rows or mismatched identity leaves the workspace unavailable. Only validated alternatives reach StaffContextSwitcher.

The server switch endpoint remains authoritative. The existing session version keys the protected subtree. Successful switches replace the dashboard URL across tabs, clearing prior fragments and subscriptions. No new activity calls or renewal logic. A fragment is resolved only against the current role’s menu. It cannot change the role, tenant or backend access.

HA-SPEC-001, REC-SPEC-001, DOC-SPEC-001 and FLEX-SPEC-001 remain independent. No union of memberships. Additional administrator grants require platform approval. Administration gives no automatic clinical, finance or cash access. The validated shell receives no separate collection or finance capability today, so those destinations are absent. Future endpoints must enforce every grant independently.

## Prerequisites for 6D.2 and Phase 7

Obtain owner review before Receptionist presentation. Confirm the assisted-booking consent, task-scoped lookup, authorized collector, arrival, print and ownership states before building detailed forms. Preserve independent approval for financial exceptions.

- BOOKING-001 keeps one authoritative same-day queue and sequential allocation after confirmation. Internal schedules govern capacity. No patient-selected time, paid priority or reserved sample token.
- Regular walk-ins cost ₹0. Paid walk-ins and eligible private tracking upgrades cost ₹20. Support authorized cash and verified UPI, with a printable token slip separate from a private financial receipt.
- Account association and later receipt linkage require verified ownership. A phone, QR or receipt alone is insufficient. Linking or upgrading preserves appointment, token, queue position and arrival. Never create a second visit.
- Phase 7 owns real booking, payment, entitlement, audit, freshness and synchronization. Doctor actions wait for 6D.3, Administrator workflows for 6D.4 and integrated acceptance for 6D.5.
