# Phase 7 · Handoff for approval

Stop before 7A until the supervisor and owner accept the [Phase 6 record](PHASE_6_FINAL_COMPLETION_REPORT.md). The [roadmap](../phase-2/V2_IMPLEMENTATION_ROADMAP.md) governs sequencing.

## Decisions to preserve

- 7A defines authoritative permissions, durable idempotency, transaction boundaries, event ordering and recovery. Retain all 30 migrations, generated-type checks, Phase 5 security controls and B01–B10. Test stale sessions, concurrency, replay and partial failure against real integration boundaries in 7L and Phase 8.
- 7B–7D own branch onboarding, independently approved memberships, assignments and verified patient and family access. Keep platform authority distinct from hospital grants.
- 7E–7I own BOOKING-001, QUEUE-002, HOLD-001, BREAK-002, arrival, handover, capacity, receipt linkage and payment reconciliation. Preserve equal priority and verify order ownership, amount and final state before fulfilment.
- 7J–7L own delivery, reporting and integrated live state. OFFLINE-001 requires freshness checks, safe interruption and reconciliation. Keep synthetic controls out of production and protected data out of offline caches.

## Outstanding acceptance evidence

| Gate | Required evidence and checkpoint |
| --- | --- |
| Language | Independent Hindi and Marathi reviewers separately record findings and sign-off on the [language checklists](PHASE_6G_LOCALIZATION_REPORT.md) for owner acceptance. Repeat for changed integrated copy. |
| Accessibility | Human keyboard and screen-reader users verify names, errors, focus, announcements and recovery against the [accessibility checklist](PHASE_6G_ACCESSIBILITY_REPORT.md). Carry unresolved issues to integrated 7M and release review. |
| Physical devices | Exercise real Android and iOS browsers in 7M and retain MOBILE-001 native checks. Verify camera, television readability and installed voices on actual hardware before station approval. Preserve manual alternatives and DEPLOY-001. |
| Recovery | In 7M record actual multi-device disconnect, stale behavior, reconnect and reconciliation on local and different networks using the [network checklist](PHASE_6G_PERFORMANCE_PWA_REPORT.md). |

7M targets zero extra spend. Use an existing laptop, persistent local Supabase/Docker volumes, synthetic fixtures, test OTP and payment and notification simulators. Use free private HTTPS access within service limits. Keep administration ports, secrets and preview servers private. Preserve encrypted backups, separate file and authentication recovery material, pre-migration backup, restore rehearsal, disk and failure alerts and isolated reset. Production retention and hosted approval remain separate decisions.
