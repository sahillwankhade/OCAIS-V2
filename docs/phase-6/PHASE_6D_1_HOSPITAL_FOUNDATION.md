# Phase 6D.1 · Hospital application foundation

The owner approved [Patient 6C.3](PHASE_6C_3_VISUAL_REFINEMENT.md) at `47fc61ffb9114015ca6a48f7e223cb415936003c` and authorized the first [Hospital batch](../phase-2/V2_IMPLEMENTATION_ROADMAP.md). On 14 December 2026 the owner accepted this foundation at d1c14b066708b6042f0c5db4624fd8142617af64 and authorized [6D.2](PHASE_6D_2_RECEPTIONIST_IMPLEMENTATION.md) only. All release gates remain open. [Role map](PHASE_6D_1_ROLE_NAVIGATION.md) · [Verification and screenshots](PHASE_6D_1_VERIFICATION.md)

## Local review

From PowerShell with the workspace dependencies installed, run the following if the preview is stopped.

```powershell
Set-Location 'C:\Users\Sahil\.codex\worktrees\phase-6-ui-ux\OCAIS-V2'
$env:OCAIS_HOSPITAL_PREVIEW = '1'
pnpm run preview:hospital
```

[Administrator](http://127.0.0.1:4318/preview?role=admin) · [Receptionist](http://127.0.0.1:4318/preview?role=receptionist) · [Doctor](http://127.0.0.1:4318/preview?role=doctor) · [Paused clinic](http://127.0.0.1:4318/preview?role=doctor&site=b)

Stop with Ctrl+C. Remove the flag with `Remove-Item Env:OCAIS_HOSPITAL_PREVIEW`. Port 4317 remains reserved for Patient.

## Architecture and isolation

The Hospital public entry leads to existing sign-in. The protected dashboard supplies a server render callback to PortalDashboard. StaffSession remains the live session gate. It unmounts the workspace on loss of freshness. Its lock, explicit activity, expiry, reconnect and revocation behavior is unchanged. Account, language and sign-out remain outside protected content. Loading and failures retain existing translated session messages. Authenticated overviews show an unavailable state until business integration.

One shared Workspace renders the active context, navigation, heading and content. It reuses Brand, Navigation, auth localization and the existing Patient line icons moved to the UI package with a Patient re-export. Hospital styles are scoped. The 224px sidebar becomes an inline disclosure below desktop width. Escape returns focus. A selected destination focuses the heading. Compact table rows turn into labelled fields on narrow screens. Text, icons and emphasis distinguish paused operations. The doctor’s current and next tokens have explicit labels.

The walkthrough is a separate entry point in apps/hospital/preview. The existing Vite dependency builds it in memory. The opt-in Node listener serves only the generated files and /preview, checks the peer socket and expected Host, and binds specifically to 127.0.0.1. No proxy or development file server. CSP blocks connections, form submission and embedding. No auth route, staff cookie issuance, live subscription, Supabase client or payment code runs there. Even with the flag, the ordinary Next application has no preview route. Shared language preference is stored per origin. Role and site query values exist only in the walkthrough. Never expose this local tool through a tunnel.

## Fixture contract

The sample is frozen at 10:10 AM IST on 13 December 2026. Hospital A shows 31 completed, two in consultation and nine waiting, totaling 42 visits. Seven waiting patients have arrived. Clinic B shows ten completed, two in consultation and three waiting, totaling 15. Counts come from the same rows as availability. Dr A has cabin 3, current token 042 and next eligible 043. Dr D has cabin 6 and paused calls. Each doctor view displays only its assignment. The fixtures carry no patient identities or simulated backend. No scan completes a consultation.

Desk A alone illustrates two authorized ₹20 OCAIS cash fees totaling ₹40. Desk B has no collection grant. No hospital revenue or consultation billing is implied. Schedules describe staff shifts. Cross-portal synchronization waits for Phase 7L.
