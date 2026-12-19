# Phase 7K.1 original scenario reconciliation

Original Phase 7K master prompt, section 19. Status is scenario-specific. Evidence from inherited tests is identified separately from corrective tests. PASS denotes local scenario assertions, including the targeted signed journey, and remains subject to the blocked mandatory exact-head CI gate. A PARTIAL or MISSING row is an outstanding verification item.

| # | Original requirement | Implementation | Test identifier (substring) | Assertion / evidence | Status | Corrective action or gate |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Empty report periods | report_period/report_operations | scopes doctor and reception | 1900-01-01 confirmed=0; duration and rush null | PASS | — |
| 2 | Hospital-local midnight | report_period | honors half-open hospital-local reporting periods | 2024-02-29 IST bounds 18:30 UTC | PASS | — |
| 3 | Daily weekly monthly yearly custom ranges | report_period | honors half-open hospital-local reporting periods | Assertions for all five windows | PASS | — |
| 4 | Exact filter boundaries | report_period | honors half-open hospital-local reporting periods; 7K.1 calculates populated waiting-time | Half-open IST bounds and populated daily/custom period 4, next day 0 | PASS | — |
| 5 | Invalid date ranges | phase7k_report/report_period | honors half-open hospital-local reporting periods; scopes doctor and reception | Reversed custom dates and mixed daily/custom input denied | PASS | — |
| 6 | Duplicate event counting | report_operations/report_queue_event | 7K.1 writes distinct queue events | Repeated mark does not add event; confirmed=1 | PASS | — |
| 7 | Unique visits and event totals | report_operations | 7K.1 writes distinct queue events | One visit with two missed events and one recall | PASS | — |
| 8 | Paid upgrade counted once | report_finance/report_operations | 7K existing separates verified capture; inherited upgrade tests | Cash upgrade duplicate confirmation yields one appointment, one paid upgrade and 2000 paise | PASS | — |
| 9 | Valid waiting time | report_distribution/report_operations | 7K.1 calculates populated waiting-time | Persisted booking, arrival, entry and finish timestamps produce 10/30/20/20 minutes | PASS | — |
| 10 | Missing timestamp excluded | report_distribution | honors half-open hospital-local reporting periods | Three valid, one null, mean 10 | PASS | — |
| 11 | Median and P90 | report_distribution | honors half-open hospital-local reporting periods | Median 10, P90 14 | PASS | — |
| 12 | Hourly and weekday reconciliation | report_operations | reconciles countable demand; 7K.1 calculates populated waiting-time | Booking-hour and weekday totals 3; populated verified arrival-hour total 2 | PASS | — |
| 13 | Prediction error and coverage | report_prediction | reconciles countable demand | Three observations, coverage 66.67%, mean 8.33, median 5, P90 17 | PASS | Calibration policy remains external |
| 14 | Capacity and outstanding reservations | report_staffing | 7K.1 calculates populated waiting-time | Capacity 30, confirmed 4, outstanding 1 | PASS | — |
| 15 | Verified attendance vs login | report_staffing | reconciles countable demand; 7K.1 calculates populated waiting-time | Verified 839 scheduled minutes; independent logged-in doctor without attendance has zero verified minutes | PASS | — |
| 16 | Cabin occupancy interval handling | report_staffing | 7K.1 calculates populated waiting-time | Two completed overlapping 20-minute consultations yield 20 occupied cabin minutes | PASS | — |
| 17 | Digital and cash ledger reconciliation | report_finance | separates verified capture; signed 7K journey | UPI 2000, cash 0, accrual 2000; signed cash INR 20 | PASS | — |
| 18 | Duplicate settlement/remittance | report_finance | inherited Phase 7I independent settlement; signed remittance | One remittance journal in signed journey; settlement 1700 and refund 2000 remain once after replay | PASS | — |
| 19 | Late financial corrections | report_finance/summary | Phase 7I.1 independently associates signed late order evidence | Signed late matching moves hospital gross capture from 0 to 2000 and accrual from 0 to 2000 | PASS | — |
| 20 | Notification retry cost and deduplication | report_notifications | Phase 7J preserves callback identity; Phase 7J bounds transient retries | Replay yields 3 paise once; four push attempts including three retries and two fallbacks yield 18 paise total | PASS | — |
| 21 | Unauthorized hospital and role access | report_scope | scopes doctor and reception; 7K.1 fails closed | Cross-tenant, patient, tampered role and doctor finance denied | PASS | — |
| 22 | Receptionist own activity | report_scope/operations | scopes doctor and reception | Zero unrelated visits, one handled visit, no duration/rush | PASS | — |
| 23 | Small cohort suppression | report_operations | reconciles countable demand; 7K.1 fails closed | Threshold 4 masks count-3 rush/prediction; overlapping admin data gated | PASS | Approval remains external |
| 24 | Clinical/restricted field exclusion | report_operations/report_finance | scopes doctor and reception | No notes, prescription, patient_id or phone in reported object | PASS | — |
| 25 | Export request/generation authorization | phase7k_export | snapshots and deduplicates reports | Synthetic policy, other actor denied; authorized generate ready | PASS | — |
| 26 | Revoked before download | phase7k_export | snapshots and deduplicates reports | Doctor assignment revoked before download denied | PASS | — |
| 27 | Expired export denial | phase7k_export/report_expire_exports | 7K.1 expires and scrubs | Expired denied; snapshot scrub and duplicate request retained | PASS | — |
| 28 | CSV/XLSX formula injection | report-files.ts | spreadsheet exports | =HYPERLINK and tab/+ neutralized; XLSX no formula element | PASS | — |
| 29 | Excel structure/numeric fidelity | report-files.ts | spreadsheet exports; signed journey | ZIP parts, B2 typed 2000, signed XLSX PK header | PASS | — |
| 30 | Unicode PDF output | payment-receipt.ts/report-copy.ts | signed 7K journey; Phase 7K.1 report PDF rendering | Marathi actual text in signed PDF, Hindi CSV text and numeric amount, Hindi PDF embedded text marker | PASS | — |
| 31 | Duplicate export recovery | phase7k_export | snapshots and deduplicates; 7K.1 expires and scrubs | Independent concurrent requests same ID; expired replay rejected | PASS | — |
| 32 | Scheduled summary deduplication | phase7k_summarize/refresh | retains initial summary evidence | Local installation SQL, two successful pg_cron runs, competing invocation null, rollback recovery revision unchanged, daily/monthly records | PASS | — |
| 33 | Late-event summary restatement | phase7k_summarize | retains initial summary evidence | Revisions 1 then 2 after verified return; both remain | PASS | — |
| 34 | Announcement draft, publish, expiry | phase7k_notices | gates platform publishing; 7K.1 authorizes hospital notices | Draft hidden; publish visible; forced expiration hidden | PASS | — |
| 35 | Unauthorized publication | phase7k_notices | gates platform publishing | Unapproved admin/hospital denied | PASS | — |
| 36 | Hospital and portal audience isolation | phase7k_notices/station headers | 7K.1 authorizes hospital notices | Five intended portal scopes; outsider, wrong type, wrong secret denied | PASS | — |
| 37 | Withdrawn announcement suppression | phase7k_notices | gates platform publishing; signed journey | Withdrawal removes hospital visibility | PASS | — |
| 38 | Announcement duplicate delivery prevention | phase7k_notices | gates platform publishing | Same draft/publish request and single notice audit; external transport gated | PASS | External delivery remains excluded |
| 39 | Signed browser reporting/export | report-ui/maintenance-ui | signed Phase 7K journey | Signed finance, XLSX, Hindi CSV/PDF, Marathi PDF, publication and Display lease visibility/disconnect | PASS | — |
| 40 | Localized analytics and accessibility | report-ui/report-copy | signed Phase 7K journey; portal reflow/axe | Marathi PDF button via CDP, Hindi report mobile reflow and inherited portal accessibility | PASS | — |
