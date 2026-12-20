# Phase 7D security review

Applied the installed Cloudflare security-audit guidance to the focused source and diff review. ECC guided the ACL and source audit, Ponytail guided reuse of Phase 5 provider safeguards and the Phase 7C availability calculation, and Supabase guidance informed private tables and explicit RPC grants. Superpowers TDD began with a failing signed-server boundary test. Playwright and Chrome DevTools exercised the signed Patient surface. Impeccable guided removal of duplicate live offline announcements found in the browser.

| Boundary | Control |
| --- | --- |
| Identity ownership and record references | Each command resolves the current signed native and portal session, provider phone binding, optional MFA and recovery hold. The profile RPC derives ownership from the session and preserves PRN and phone. Adult links require purpose-specific consent from the beneficiary's own account. |
| Family authority | Booking, adult medical disclosure and guardian evidence use separate predicates. The database checks purpose, relationship scope, expiration, revocation, conflicting evidence and current verified guardian oversight. An editable age cannot release an existing minor review requirement. |
| Clinical fields and records | RLS and explicit table and RPC grants keep patient-reported information behind ownership or effective medical authority. Unknown information is nullable and explicit negative responses are preserved. Command history contains action, digest and receipt. |
| Discovery | Current branch activation, membership, identity, grant, assignment and latest professional verification gate publication. The Patient projection includes only the approved fields and a coarse availability result. |
| Card and replay | A random reference is represented by its digest. Only a current scoped Administrator or Receptionist can consume it at the selected active hospital before expiry. Consumption is atomic and auditable. |

The existing Phase 7F historical ownership gate and Phase 7E booking gate govern those later actions. Clinical disclosure outside patient-authorized medical scope and guardian verification procedures remain subject to the approved policies.

[Supabase database function privileges](https://supabase.com/docs/guides/database/functions#function-privileges)
