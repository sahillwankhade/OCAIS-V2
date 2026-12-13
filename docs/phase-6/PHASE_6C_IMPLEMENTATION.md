# Phase 6C · Patient application

The owner visually approved Phase 6B.1 at `9e9f632d6656efc810c7490a174083b60b4fb35c` in the implementation conversation on 13 December 2026, then chose an illustrated sample queue ticket, sign-in for public actions and a local-only synthetic walkthrough. [Draft #4](https://github.com/sahillwankhade/OCAIS-V2/pull/4) remains stacked on Phase 5. Stop here for owner visual and functional presentation approval before Phase 6D.

## Review locally

From the Phase 6 worktree in PowerShell, with the repository's Node and pnpm versions installed, run the following. Skip installation if dependencies are current.

```powershell
Set-Location 'C:\Users\Sahil\.codex\worktrees\phase-6-ui-ux\OCAIS-V2'
pnpm install --frozen-lockfile
pnpm build:patient
$env:OCAIS_PATIENT_PREVIEW = '1'
pnpm --filter @ocaise/patient exec next start -H 127.0.0.1 -p 4318
```

Open the [public landing page](http://127.0.0.1:4318/), [sign-in](http://127.0.0.1:4318/login) and [local walkthrough](http://127.0.0.1:4318/preview). Use the walkthrough without credentials. Leave the real login form unsubmitted. Playwright intercepts sign-in, OTP and registration in its own isolated browser. Do not use personal data. Stop with Ctrl+C and remove the preview setting from this shell with `Remove-Item Env:OCAIS_PATIENT_PREVIEW` before normal use or tests.

The preview requires both the server flag and a loopback Host. Bind only to loopback. It has no public entry link, no patient session and no real account controls. Normal builds return 404 for this URL without the flag. The example at 10:30 AM IST on 13 December 2026 is frozen. Hospital A, Dr A, family profiles, visits, tokens and amounts in the walkthrough are synthetic.

## Screen inventory

The [master specification](../V2_REQUIREMENTS.md), [field register](../V2_REGISTRATION_FIELDS.md), [approved feature register](../V2_APPROVED_FEATURE_REGISTER.md) and [patient journey](PHASE_6A_UX_REQUIREMENTS.md) take precedence over legacy examples. The 23 requested items share views when a separate page would duplicate the same decision.

| Items | Entry | What to review |
| --- | --- | --- |
| 1 | `/` | Ticket, sign-in, hospital and doctor entry, guide, fee comparison, FAQ, support, privacy, booking terms, language and Senior Citizen Mode. Only the queue ticket is illustrative. |
| 2–3 | `/login` | Existing phone → OTP → profile or MFA, remembered session, expired-session guidance and staffed recovery. Only find, hospitals and doctors are allowed as post-login destinations. |
| 4 | `/dashboard` and `/preview#home` | Existing server session check, retry and expired redirect remain authoritative. The real dashboard offers preferences, authenticator, help, sign-out and availability notices. Only the walkthrough shows an illustrative active visit and saved providers. |
| 5–6 | `#find`, `#hospitals`, `#doctors`, `#hospital`, `#doctor` | Search by name, specialty and location. Try an unknown name, clear it, then open a hospital and doctor. No geolocation, fabricated ratings, advertising or consultation charges. |
| 7–10 | `#book`, `#checkout`, `#confirmation`, `#cancel` | Choose a same-day opening. Check ownership, time, tax-inclusive ₹20 fee, default five-minute hold explanation, disabled UPI and sample confirmation. No reservation, order, charge, valid QR or issued token. Cancellation repeats the non-refund rule, keeps a safe exit and cannot submit. |
| 11–12 | `#live` | Virtual Waiting Room shows the last call, next tokens, destination, timestamp and a stale estimate. Try offline and reconnect. Private updates require proven entitlement. No polling, arrival or queue mutations. |
| 13–14 | `#card`, `#family` | Card identifier, disabled revocation and no scannable code. Separate consent, adult booking delegation, guardianship and medical access. |
| 15–16 | `#appointments`, `#payments`, `#receipt` | Current and past visits, payment history, sample receipt, disabled PDF and duplicate-debit help. |
| 17–19 | `#favourites`, `#reminders`, `#notifications` | Saved care, suggested follow-ups without reservations and notification examples. No outbound delivery. |
| 20–22 | `#profile`, `#security`, `#preferences` | Profile, privacy, MFA entry, language, text scale, senior and low-data modes. Actual MFA remains behind the authenticated dashboard. |
| 23 | `#support`, `/#support` | Payment, arrival and account help. Ticket submission unavailable. Loading, error, offline, stale, disabled and empty states appear in context. |

## Design and integration

Clinical Wayfinding carries from the illustrated ticket into the visit slip and queue. Public typography pairs Geist with a single Instrument Serif italic line in English. Operational screens use Geist and Noto Sans Devanagari, tabular figures, localized INR and hospital-zoned times. The ticket is text, CSS and inline SVG. Only its queue markers animate once. Low data removes supporting artwork. No animation framework, remote asset, provider or service worker was added.

The Patient layout consumes the existing UI workspace, including Surface, Brand, Settings, Navigation, Dialog, controls, Steps, VisitOption, Feedback, Queue and formatting. Optional snapshot wording on Queue leaves the previous behavior intact by default. The patient-only dashboard slot follows the existing server validation. The other four applications retain their entry points. CSS is scoped to Patient. Native links preserve history and a fragment allowlist selects views. Display flags and the existing language choice are the only stored preferences. Search, form and time selection stay in memory.

[Verification and captures](PHASE_6C_VERIFICATION.md) include known limitations and the failure scenarios. The roadmap, all 30 migrations, six gates, BRAND-001, DEPLOY-001, MOBILE-001, COST-001, PILOT-001, QUALITY-001 and B01–B10 remain in force. No Phase 7 business integration, hosted service configuration, provider change, deployment or merge.
