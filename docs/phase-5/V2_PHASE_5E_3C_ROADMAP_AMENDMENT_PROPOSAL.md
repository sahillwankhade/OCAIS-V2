# Phase 5E.3C roadmap amendment proposal

## Proposed amendment

Permit independently eligible local UI and business-development work to proceed
after Phase 5E.3C is accepted, without representing the application as hosted
release ready.

Work is independently eligible only when all of the following hold:

- It does not require a hosted database, provider purchase or production
  credentials.
- It does not weaken migrations 1–30, RLS, least-privilege ACLs or authentication
  boundaries.
- It does not implement Phase 6 or resolve a B01–B10 release blocker by
  assumption.
- It retains the six CI gates and adds tests proportional to its changes.

## Unchanged gates

B01–B10 remain open. Hosted migration, deployment, real messaging, backup/restore
sign-off and production readiness remain blocked until separate evidence and
owner authorization are recorded.
