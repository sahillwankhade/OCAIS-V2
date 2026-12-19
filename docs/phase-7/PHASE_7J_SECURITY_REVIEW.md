# Phase 7J focused security review

The authoritative event sources are PostgreSQL booking, payment, queue, attendance and security factor records. Browser requests cannot create booking or payment notices. Private tables enable RLS and deny direct ordinary role access. Signed patient RPCs recheck current ownership and booking-purpose family authorization. The staff overview is scoped to hospital and role/doctor; the platform view requires dedicated notification-read delegation. No Scan or Display private content is exposed.

Local worker claims use locking, unique job/channel identity and stable attempt references. Signed synthetic callbacks distinguish acceptance, delivery, unknown and failed outcomes. Unknown outcomes are not automatically retried. Expiry, suppression and current entitlement are checked before claiming. No external provider credentials or raw sensitive payloads are stored. Subscription keys remain private and the service worker caches no protected responses. The generic notification destination requires current portal authentication and resource authorization.

ECC TDD/security review, Ponytail, Supabase PostgreSQL guidance and Cloudflare's focused source audit were applied. Superpowers was unavailable. The personal Impeccable playbook was subsequently found and applied to the existing notification UI, including operational hardening guidance and a clean mechanical detector result. Playwright tests exercise the signed notification entry points. Live provider callback authentication, real push-device behavior, production delivery consent and deployment controls remain external acceptance.

## Forward safeguards

Migration 47 denies unconsented subscription registration, validates endpoint and key shape, retires subscriptions without a current authorized session and rechecks patient identity on routine push claims. Pending in-app jobs become available on a current authorized read when due. Delivery deduplication and replay use the existing immutable attempt/evidence authority. Temporary unavailable follow-up or consent conditions are checked again at claim time. No provider endpoint is contacted.
