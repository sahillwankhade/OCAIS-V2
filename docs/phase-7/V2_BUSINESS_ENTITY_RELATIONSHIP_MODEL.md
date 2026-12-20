# Business relationships and integrity

Logical names describe proposed storage. Existing plural names identify retained roots. A branch is a hospital. One assignment uses one stable branch doctor ID across periods, overrides and schedule revisions.

```mermaid
erDiagram
 hospitals ||--o{ branch_revision : submits
 branch_revision ||--o{ review : requires
 staff_identities ||--o{ staff_memberships : joins
 hospitals ||--o{ staff_memberships : employs
 staff_memberships ||--o{ staff_role_grants : holds
 staff_role_grants ||--o| assignment : authorizes
 doctors ||--o| assignment : anchors
 assignment ||--o{ period : schedules
 assignment ||--o{ attendance : verifies
 staff_memberships ||--o{ leave_request : requests
 hospitals ||--o{ restriction : scopes
 assignment o|--o{ restriction : narrows
 assignment ||--o{ day_book : counts
 patients ||--o{ delegation : receives
 beneficiary ||--o{ delegation : permits
 beneficiary ||--o{ reservation : requests
 day_book ||--o{ reservation : protects
 reservation o|--o| appointments : converts
 day_book ||--o{ appointments : numbers
 beneficiary ||--o{ appointments : attends
 appointments ||--o{ queue_event : orders
 appointments ||--o{ hold_episode : records
 appointments ||--o| consultation : starts
 consultation ||--o{ note_revision : documents
 reservation o|--o{ intent : funds
 appointments o|--o{ intent : fulfills
 intent ||--o{ payment_attempt : tries
 intent ||--o{ journal : posts
 journal ||--|{ posting : balances
 intent ||--o| receipt : issues
 appointments ||--o| entitlement : enables
 command_result ||--o{ domain_event : emits
 domain_event ||--o{ message_job : schedules
```

## Physical rules proposed for review

- UUID primary keys unless a composite key is specified. Tenant rows carry hospital_id and UNIQUE(hospital_id,id). Reference parents with the pair, including grants, doctor, cabin, appointment, receipt and ledger dimensions. Match assignment to both grant and doctor. Restrict deletion of referenced history. Validate cross-hospital transfers via two authorized scopes and explicit lineage. Platform, global patient and identity rows cross the tenant boundary only via scoped relationships.
- Reuse unique staff/hospital, branch/employee and membership/role keys. Retain approval versions on revocation and regrant. Enforce one current assignment per doctor, one active holder per cabin and assignment, one active restriction per scope and kind using separate branch and assignment predicates. Avoid nullable uniqueness gaps. Prevent overlapping approved duties via half-open UTC occurrence ranges per verified person, including other hospitals. Coalesce explicitly compatible same-clinic multi-role work into one duty. Serialize recurring rule edits per identity, check all intersecting recurrence rules including open-ended schedules and revalidate generated occurrences.
- One day_book per hospital, assignment and local date. Unique immutable allocation on that key plus token, and unique appointment reference, including deleted and terminal history. One live demand claim per day_book and canonical beneficiary spans reservation and visit. Lock both subjects in stable order on verified association. Quarantine collisions. Unique arrival and consultation per visit, one open consultation and one active call per assignment. Enforce positive token, ordered times, valid state combinations and one active hold per visit. Preserve historical event order with unique stream and revision.
- Index referencing columns with tenant first. Add day/queue bucket/return sequence/token, live reservation expiry, assignment/period start, membership/leave range, grant/scope version, recipient/due time, unsettled intent/next check and branch/report date indexes. Use partial indexes on stored active state, never volatile clock predicates. Search only published directory fields by normalized location, specialty, hospital and doctor. Bound pagination with ID tie-breakers. Measure query plans, policy joins, hot day locks and write cost at 9B before adding further indexes.
- Consultation note, payment, approval, audit and command evidence have separate privileges and lifecycle. Integrity constraints and protected transition functions both apply. Reject an event append without its committed state revision. Rebuild queues and summaries from authoritative snapshots plus ordered facts.
