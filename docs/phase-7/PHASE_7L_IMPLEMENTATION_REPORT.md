# Phase 7L implementation report

Status: partial local implementation.

The accepted starting commit was 21e74f2428967d0bedeadd7355e0c1bbabb0c7f9. The local recovery exercise restored the synthetic snapshot and compared representative records and the schema. The integration register inventories 59 entries from the existing six-column requirements traceability table. The 50 scenario records have individually identified acceptance intent and, where inspected, corresponding authority cases. Full feature reconciliation remains pending.

Two observed application defects have been corrected in the Patient portal: stale actionable booking quotes following a selection change, and the disconnected payment history navigation. Both reuse established state and authorized backend paths. New assertions were added to the existing signed end-to-end journey. Verification of the corrections remains pending until the signed suite runs through those assertions.

The isolated database rehearsal exposed a hardcoded fixture address. A test-only correction preserves the default hosted CI behavior and selects the explicitly permitted isolated local stack. Existing assertions and the 49 migrations remain intact.

Business email was added to the roadmap as the sixth planned service. The official hospital email field remains an existing contact field. Patient support currently offers self-help and hospital reception guidance; direct support requests are unavailable. No mailbox, provider, domain, DNS, or delivery was activated.

See the synchronized contract, defect register, scenario matrix, recovery report and local CI parity report for evidence and outstanding conditions.

## Continued local closure

The runtime matrix now includes 123 source-table rows, grouped runtime authority and downstream effects. Migration 50 extends only the leased Display projection with break and called/missed/recalled token state, and the Display and Scan share persisted language settings. The existing 49 migrations remain unchanged. The populated restore retained all representative record digests and restricted RPC grants. The initial clean 50-migration integration run passed 93/93 and generated-type parity.

Historical signed run 17/17 passed the original patient corrections. Expanded assertions cover the seven remaining outcomes: L02 active-branch staff enrollment, L09 profile ownership, L10 session recovery, L17 cancellation and duplicate-capture refund, L21 manual arrival, L25 cross-portal queue state and L50 a fully completed paid visit. The latest expanded execution is tracked separately until it passes.
All 50 scenario rows now have specific assertion evidence, including the completed paid same-patient journey in candidate 3aff0b6. The overall signed test still failed afterward at an inherited setup-session fence, corrected by separating the added active administrator context from the original setup session. No full-suite acceptance is claimed until final exact candidate verification.
The complete f98b231 application rehearsal passed 459 unique regressions, including the complete signed suite and all 77 authority cases. All 50 local scenario assertions have evidence. All documentation is consolidated into the Phase 7L report suite; the documentation-complete commit will receive its exact final rehearsal.
