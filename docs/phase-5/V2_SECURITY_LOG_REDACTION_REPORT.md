# Phase 5D.6 security logging and redaction

| Boundary | Local control or evidence |
| --- | --- |
| Patient, Hospital and Super Admin | [Portal Auth](../../apps/shared/src/portal-auth.ts) keeps fixed safe responses and private no-store. The [diagnostic writer](../../packages/auth/src/audit.ts) accepts only known portal/failure codes and generates an opaque correlation ID. No request bodies, header values or thrown errors are serialized. |
| Display, Scan and NDJSON | [Station API](../../apps/shared/src/station-api.ts) and [protected stream](../../apps/shared/src/live-stream.ts) deny unavailable scope or end the stream without logging credentials. Existing active tests check current authorization each frame. |
| Auth/recovery and DB audit | Narrow structured fields retain approved actor/entity/tenant/revision and time; case metadata is not public. [Synthetic sentinel regression](../../packages/auth/tests/key-lifecycle.test.ts) checks the actual audit and diagnostic outputs for inappropriate disclosure without printing sentinel values. |
| Local provisioning and diagnostics | [Provisioning](../../tools/provision-operator.ts) rejects production, CI and interactive standard streams up front. Route its sensitive one-use result only to a restricted local recipient, never to a log. The noninteractive-stream check does not validate the destination's permissions. Neutral stderr preserves a ticket-based reconciliation path without raw exceptions. |
| CLI, Playwright and CI | [Auth Playwright config](../../tools/playwright.auth.config.ts) keeps trace, screenshots and video off. The isolated restore driver suppresses provider/SQL payloads and plaintext dumps, reporting only verification metadata. The redacted source scan covers staged files, not live provider logs. |

Never log PIN/password, OTP, TOTP seed/URI/QR, access/refresh bearer, session cookie, invitation, API/key material, unnecessary contact details, evidence URL, clinical data, or raw provider errors. Preserve approved audit information rather than deleting accountability. Synthetic captures do not attest every future logging sink.

## Evidence and future ingress

Existing authorities keep minimal private case references, versions and audits. The restored grants deny direct public/ordinary signed case access and audit deletion by the app service. Accepted signed tests exercise reviewer/tenant boundaries. No raw national-ID store, object URL broker, or new evidence lifetime was added. Future material reads require current actor, exact purpose, action, case and tenant scope; record access in the protected audit ledger. Use separate encryption and hold-aware tombstones across backups and replicas. Do not pick a production retention period from a fixture.

Before deployment, separately verify Nginx request/response filters, container output routing, APM scrubbing, build/CI artifact access and redacted alerts with synthetic sentinels. Omit auth headers, query strings, cookies, bodies, clinical fields and raw provider exception content; isolate diagnostic and audit roles. No hosted Nginx, Hostinger or APM evidence was tested here.
