# Field dictionary · Collection and storage

[Registration register](../V2_REGISTRATION_FIELDS.md) governs collection. R means required at submission, C conditional, O optional, S system-managed. C/O preserves register groupings where no narrower rule was approved. Drafts may be incomplete. Enforce completeness at transition. IDs are UUID, dates local date, instants timestamptz, clock values local time plus hospital zone, flags boolean, lists child rows, amounts bigint paise, versions bigint, labels text and states checked codes. All mutable roots have S id, version, created_at, updated_at and actor evidence. Use [tenant keys](V2_BUSINESS_ENTITY_RELATIONSHIP_MODEL.md).

| Record | R or transition prerequisite | C / O | S or boundary |
| --- | --- | --- | --- |
| operator_profile | full name, business email, designation, joining date | C approved mobile, restricted recovery contact. O language, zone default Asia/Kolkata | Private UUID, OCAIS, status, approval, creator, created date and credential history via Phase 5. No photo |
| branch_revision | official name, hospital and ownership types, address line 1, locality, city, district, state, PIN, country default India, primary phone, official email, representative name, designation, phone and email | C parent organization, village/taluka, registration number, authority, issue/expiry, licence and authorization evidence, emergency contact | hospitals.id, revision, checks, progress, publication and activation separate |
| branch_media and contacts | None universal | O display name, logo, photos, establishment year, description, website, address line 2, landmark, secondary, reception, enquiry and WhatsApp contact, coordinates | Approved public subset only. Contact grants no messaging permission |
| staff_profile and employment | full name, official email, membership, branch employee ID, designation, employment or engagement type, joining date, approved authorization. Administrator representative confirmation required | C/O mobile, alternate contact, photo, department except mandatory Doctor, end date, shift. Admin and Reception language/theme. Admin primary designation and supporting authority. Reception counter | Verified staff_id, membership, grant, approval and revocation history. Owner, permanent, visiting, consultant, contract and temporary engagements |
| professional and assignment | title, primary specialty, qualifications, registration number and authority, department and approved assignment. Verify before clinical work. Require supplied experience and languages before publication | C/O gender, additional specialties, institution, qualification year, issue/expiry, evidence documents, biography and certifications | Preserve doctors.id. Default experience cannot prove submission. No consultation charge |
| period and policy | Before booking require approved days, shift start/end, effective start, duration fallback and capacity. Configured reception shifts require days, bounds and effective start | C effective end, breaks, cabin, override, earlier closure | S policy revision and effective range. Multiple periods per day |
| patients and profile | verified mobile, full name, age, explicit gender including Prefer not to say, applicable notice and acknowledgements | O DOB, email, alternate phone, address, restricted emergency contact, language, medical profile | Supabase subject, PRN, notice version and acceptance instant. Add explicit gender response, remove implicit MALE for new writes. Never infer historical response |
| family_members and beneficiary | full name, relationship, age, gender response | O phone, email, blood group, emergency contact and relevant medical data. C DOB, guardian proof, verification and consent by action | System family ID. Separate self, dependent and unlinked local subject. No fabricated phone, account or required photo |
| reported_health | None universal | O blood group, allergy status/details, conditions, medicines, surgeries, history, height, weight, assistance | Source, reporter, time, verification status. Unknown allergy differs from none. Isolate legacy sensitive fields |

## Operational records

Below all fields are required unless marked ? or conditional by lifecycle. The server derives actor, tenant, timestamps, transitions and keys. Reference codes point to separately restricted evidence.

| Record | Fields and conditions |
| --- | --- |
| review, provisioning | subject kind/id/revision, purpose, requester, evidence reference, state, reviewer?, reason?, decision time?, invitation digest?, expiry?, consumed_at?, provider subject? |
| department, cabin, duty | branch, label, active range. Duty links person, membership, assignment?, shift interval, cabin? and approval |
| attendance, leave_request | membership, assignment?, period, source, state, evidence, verifier?, checked_at?, correction_of?, reviewer?, decision_at? |
| policy, restriction | capacity 30, cutoff minutes 60, walk-in percent 30, opening lead 120, checkout minutes 5, grace minutes 5, duration fallback minutes 5. Restriction kind, assignment?, reason, start, scheduled trigger?, end?, ended_by? |
| delegation, link_case, card, favorite | subject, account, purpose, evidence where required, effective and revoked bounds, reviewer for linkage, visit for claim. Card has revocable digest and expiry. Favorite unique account/doctor |
| day_book, claim, reservation | assignment, date, last_token, revision. Claim has subject, lane, status and reservation or visit binding. Reservation has initiator, policy version, created and expiry times, conversion reference? |
| visit extension | appointment, beneficiary, day, source, token, lifecycle, queue bucket, arrival_at?, method?, disruption?, replaces?, version. Separate account association evidence |
| queue_event, hold_episode | visit, sequence, actor, event kind, server time, cause, call remaining seconds?, verified return sequence?, original hold start and deadline for episode, disposition? |
| consultation, note_revision, follow_up | visit, assignment, entry, finish?, cabin?, elapsed?, documentation state. Restricted author, text and predecessor on note. Recommended date and reminder consent on follow-up |
| prediction, travel | as_of, scope, sample size, method version, lower/upper minutes or unknown reason, congestion flag. Optional consent, manual journey minutes or transient estimate, buffer default 20 |
| intent, journal, receipt | [Financial dictionary and keys](V2_PAYMENT_LEDGER_AND_RECONCILIATION_DESIGN.md) |
| command_result, domain_event, message_job, export_job | [API and delivery fields](V2_BUSINESS_API_AND_EVENT_CONTRACTS.md) |

Keep document objects private with tenant, owner, purpose, digest, review status and retention class. Validate file type and size, scan before use and issue expiring scoped access. No added national ID collection or public exposure by inference.
