# Reporting metric definitions

Version `report-7k-v1`. Live reads use a PostgreSQL statement snapshot with an as-of timestamp. A single-hospital report applies that hospital's current IANA timezone. Platform periods for timestamped events use Asia/Kolkata. Service-day rows retain their recorded local dates, and platform rush-hour bins use each hospital's local clock. Date windows are half-open. Weekly periods begin Monday. The custom end date is inclusive in the filter and converted to an exclusive bound.

| Metric | Population and unit |
| --- | --- |
| Confirmed and active visits | One non-deleted appointment ID per service day. Active states are booked, checked in and consulting. |
| Booking and regular or paid mix | Original appointment walk-in flag and reservation fee. Historical records without a reservation classify as unknown for fee. A verified paid upgrade is reported separately. |
| Completed and waiting | Authoritative consultation and verified arrival records. Minutes use actual timestamp differences. Unknown observations are absent from means and percentiles. Percentiles use continuous interpolation. |
| Missed and returned | Current missed marker and persisted eligible notice evidence for missed visits. Verified return counts use authoritative return evidence and distinguish visit count from event count. |
| Rush hours | Booking timestamp and verified arrival timestamp, separately binned by hospital-local clock. Any small nonzero bin masks the series, including related marginals for that series. |
| Prediction calibration | First configured notification milestone for an eligible visit against the first subsequent authoritative call. No retroactive inference. Coverage denominator is eligible evaluated observations with a valid range and call. Error is absolute deviation from range midpoint, in minutes. |
| Capacity | Historical assignment or branch policy and scheduled doctor-day pairs. Appointment demand is separate from still-outstanding reservations. |
| Attendance and occupancy | Verified attendance evidence maps to scheduled duty minutes. Absence and leave are separately counted. Cabin exposure uses the union of scheduled intervals per cabin, with consultations clipped to those intervals and unioned. |
| Finance | Exact integer paise. Collection dates use capture evidence, accrued services use journal posting dates, settlements and remittances use immutable evidence-backed journal movements. Unmatched reclassification keeps original digital capture timing. Remittances never increase gross collections. Missing fees, taxes and reconciliation net remain unknown. |
| Notification cost | Logical event IDs are distinct from job and attempt IDs. Delivery evidence is deduplicated per attempt. Synthetic charges are labeled and remain separate from external costs. |
| Support and onboarding | Current verification stages for cases opened in the window. Financial case backlog and aging reflect cases opened before the report watermark. Verified activation remains a separate operational condition. |

Export warehouse retention, cohort minimums, release policy for overlapping filters, approved prediction milestone and production calibration limits remain owner decisions. Scheduled summaries retain prior revisions. Historical schedule corrections, missing original evidence and later operational changes can affect restatements. Report output excludes clinical notes and doctor fee information.

## Corrective metric and audience refinements

The revision preserves report-7k-v1 meanings and adds persisted missed-event and recall-event counts after migration 49. No historical event counts are inferred. Administrative operational aggregates are masked whenever overlapping-filter policy is unconfigured; approved release policies still require separate production privacy review. Verified patient visits and live station credentials define hospital-specific announcement visibility. Expiry scrubs report snapshots while preserving metadata and replay identity. Late capture matching and notification delivery trigger restatement of the original affected reporting day.
