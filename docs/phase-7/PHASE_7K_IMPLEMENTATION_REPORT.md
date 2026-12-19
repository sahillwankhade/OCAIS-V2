# Phase 7K local engineering

Migration 48 adds PostgreSQL reporting for visit, queue, staffing, finance, notification and onboarding activity. Hospital reports start with Today. The platform finance report starts with the current month. Reporting and export calls reauthorize on the server. The dashboards use the existing signed Hospital and Super Admin routes. Patient appointment and payment history keep their existing ownership checks. Scan and Display receive public, portal-targeted notices only.

The [metric definitions](V2_REPORTING_METRIC_DEFINITIONS.md) specify clock, input populations, and selected limitations. Protected reports and exports are private and use approved allowlists. Export jobs bind a request identity, session, role scope, policy, watermark and immutable aggregate snapshot. PDF uses the existing embedded Devanagari font. XLSX uses typed numeric and inline string cells. CSV and XLSX neutralize formula-like text.

Scheduled summary authority appends revisions when the snapshot changes. Local installation can use [Supabase Cron](https://supabase.com/docs/guides/cron/install) with the repository's explicit scheduler SQL. The scheduler runs in PostgreSQL and needs no external service. Approval remains required for production configuration. The maintenance publisher supports localized drafts, preview, windowed publication, withdrawal and an audit trail. Notices use a portal banner and have no maintenance-mode effects.

The Phase 7K policy row is intentionally empty. External notification delivery, production cost and tax evidence, privacy thresholds, export lifecycle policy and calibration remain gated. Hospital-specific notices currently target the signed Hospital portal. Broader tenant-aware patient and station targeting and external Phase 7J delivery of notices remain open.

Phase 7K.1 corrective engineering, migration 49 and the original scenario coverage are documented in the [corrective closure report](PHASE_7K_1_CORRECTIVE_CLOSURE_REPORT.md). Overlap policy, production retention, external messaging and other inherited acceptance gates remain pending. Phase 7L is outside this phase.
