# Phase 7I focused security review

Payment authority is exposed through service-role RPCs with fixed search paths and private tables. The signed application actor is revalidated in the transaction. Hospital, payer, appointment, merchant, environment and integer amount association govern fulfilment. Local-only simulation requests are guarded by the existing registry and runtime boundary. Provider events require HMAC over the original body. Captures and inbox entries have independent uniqueness constraints. A second debit is retained for review.

The transaction lock coordinates booking, collection and financial review. Journal balance is enforced at transaction completion and history is append-only. Receipt read access is authorized and logged. Independent financial request and review capabilities require current proofs. Original collector and hospital staff lack platform approval authority.

Review targets include forged callbacks, conflicting evidence, expired reservation, duplicate collection, lost responses, tenant access, immutable ledger constraints and legacy checkout paths. The live provider transport, external evidence provenance and production financial/legal readiness remain unverified. Preserve B01-B10 and existing release gates.

Guidance applied: Ponytail, ECC TDD and finance/security guidance, Supabase and focused Cloudflare security-audit. ECC TDD drove the initial failing regression cycle. Superpowers TDD and verification guidance were applied after those skills became available. Impeccable hardening guidance was used for interruption recovery and the receipt UI.

Phase 7I.1 verifies the current actor and delegation before every financial command and command replay. Commands bind the verified person, UUID and canonical payload, while matched funds require signed correlation and a distinct reviewer. A deferred trigger guards paid appointments outside the application route. Historical fixture keys are explicitly registered for local database tests. See [corrective closure](PHASE_7I_1_CORRECTIVE_CLOSURE_REPORT.md).
