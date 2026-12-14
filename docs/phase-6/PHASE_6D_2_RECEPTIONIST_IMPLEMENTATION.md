# Phase 6D.2 · Receptionist presentation

**Subsequent amendment.** [6D.2.1 smart operations](PHASE_6D_2_1_SMART_OPERATIONS.md) supersedes the earlier capacity sample, opening, missed-call and handover descriptions below.

The owner accepted [6D.1](PHASE_6D_1_HOSPITAL_FOUNDATION.md) at d1c14b066708b6042f0c5db4624fd8142617af64. This batch stops for visual approval. [Payment and receipt contract](PHASE_6D_2_PAYMENT_AND_RECEIPT_CONTRACT.md) · [Verification and images](PHASE_6D_2_VERIFICATION.md)

## Review on this machine

```powershell
Set-Location 'C:\Users\Sahil\.codex\worktrees\phase-6-ui-ux\OCAIS-V2'
$env:OCAIS_HOSPITAL_PREVIEW = '1'
pnpm run preview:hospital
```

Open [Reception](http://127.0.0.1:4318/preview?role=receptionist). Use fictional entries only. Reload restores 13 December 2026 at 10:10 IST. The server builds once on launch. Stop with Ctrl+C before rebuilding. Patient port 4317 is independent.

| Destination | Suggested walkthrough |
| --- | --- |
| [Overview](http://127.0.0.1:4318/preview?role=receptionist) | Hospital A has 31 completed, two consulting and nine waiting visits. Seven of the nine have arrived. Cancelled visits are excluded. Follow a shortcut or open the mobile menu. |
| [Patient lookup](http://127.0.0.1:4318/preview?role=receptionist#lookup) | Try P101, CARD-P103, 0000000001 for a family choice, P104 for pending verification, P105 for conflict, P000 for denial or an unknown ID for assisted registration. Check consent, identity and beneficiary authority before proceeding. |
| [New booking](http://127.0.0.1:4318/preview?role=receptionist#booking) | Choose Dr A. Regular provides manual check-in, announcement/display and a printable slip. Paid offers private tracking and alerts subject to verified association. Use Sample availability for full or absent. Dr E is paused. [Clinic B](http://127.0.0.1:4318/preview?role=receptionist&site=b#booking) allows online only. |
| [Today’s visits](http://127.0.0.1:4318/preview?role=receptionist#visits) | Filter by doctor, payment class, arrival and consultation state. Upgrade eligible regular token 046, then compare its identity and queue position. |
| [Check in](http://127.0.0.1:4318/preview?role=receptionist#arrival) | Enter 046 or PA046, or expand sample QR and exception cases. Match facility, visit and person before explicit confirmation. Duplicate, ambiguous, cancelled, invalid and offline actions cannot check in. |
| [Queue](http://127.0.0.1:4318/preview?role=receptionist#queue) | Inspect 042 consulting, 043 next and missed 040. Inspect pause, delay or absence. Assistance explains the return rule without calling, reordering or ending consultations. |
| [Slips and receipts](http://127.0.0.1:4318/preview?role=receptionist#slips) | Open a document from a visit or enter WI-2026-1213-043. Inspect linkage outcomes, choose public slip or private receipt and the printer width. |
| [My activity](http://127.0.0.1:4318/preview?role=receptionist#activity) and [My collections](http://127.0.0.1:4318/preview?role=receptionist#collections) | Filter own records by snapshot date. Export preview shows up to three rows without downloading. Hospital A starts with ₹40 cash, ₹20 remitted, ₹20 outstanding and ₹40 online. |

## Boundaries and design

The existing Workspace selects a destination from the active role list. Arrival is nested under visits. Only the opt-in preview supplies the Reception renderer. The protected dashboard continues using validated staff context, independent grants, TOTP, revocation and expiry. The launcher still checks loopback peer and Host, denies other routes and blocks connections and form submissions via CSP. No privileged requests, cookies for staff, persistent visit storage, database, camera, OTP or payment integration.

Reception owns one in-memory visit list for the selected desk. The facility and role key discards drafts, checkouts and visits on context change. Hash navigation preserves the current checkout. Metrics derive from assigned visits. Sequence examples use the highest assignment token including cancellations. Twelve waiting places and the earlier wait range illustrate presentation only. No patient-selected date or time. Offline operation is read-only.

Assisted registration requires mobile, name, age, gender response (including prefer not to say), applicable guardian details and consent. Optional profile fields are omitted. No smartphone, online session or automatic account creation is required. Duplicate warnings are illustrative. Only a fictional contact for lookup, minimal identity and association status accompany a new sample visit. Phase 7 must record actual staff actor, authority, acknowledgements and consent separately from patient ownership.

The compact forest-green ticket separates the token from identifying details. Booking keeps review beside doctor selection on desktop and stacks on narrow containers. Native controls, a modal dialog, text alongside status colours, flexible rows and local Devanagari fonts preserve the shared visual system. Synthetic exceptions sit behind a disclosure so arrival stays prominent. No Doctor or Administrator workflow was added.
