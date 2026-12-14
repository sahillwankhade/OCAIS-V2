# Phase 6C.2 · Compact Patient experience

Owner visual approval is pending. Stop before Phase 6D.

## UI-001

[UI-001](../V2_REQUIREMENTS.md#ui-001--compact-and-accessible-interface-standard) preserves Clinical Wayfinding’s warm canvas, green actions, selected-route underline and prominent tokens. The browser root was already 16px. A 1.6 line height, 26–40px headings, 24px gaps and stacked progress, metrics and beneficiary panels pushed the action below two phone screens.

Shared tokens now separate body type, page and section headings, card padding and gaps. Normal Patient copy starts at 15px. Senior mode keeps its 125% minimum and roomier spacing. Larger scale choices and browser zoom remain available. Public headlines stay expressive. Lists, dialogs, forms, tables, feedback and progress use tighter spacing. Shared mobile shell navigation sits above the form to avoid covering inputs. Patient keeps its measured bottom bar and uses flowing navigation for enlarged text.

Hospital, Super Admin and Scan receive foundation sizing. Staff account pages use smaller insets. Queue numbers, Scan feedback and distance-readable Display retain emphasis. No new operational workflows.

## Walkthrough

1. Home puts the active visit and waiting room first when available. Search and Digital Patient Card precede eight specialty shortcuts and links to facilities, visits, favourites, follow-ups and receipt linking.
2. Find Care opens Hospitals. All separates facilities and doctors. Search matches names, specialty, location and PIN. Each facility opens its own doctors. Try Cardiology → Dr D → Clinic B. Removable specialty and entity links use URL fragments. Free text clears on refresh or entering a facility. Beneficiary selection stays in memory through checkout and back.
3. Review groups today’s doctor and cabin, sample availability and queue estimates, beneficiary, tax-inclusive ₹20 fee and cancellation/no-show disclosure. The action opens disabled checkout. Closed, full, absent, stale and offline review states suppress estimates and prevent joining.
4. Only local preview presents the frozen directory. Phase 7D must derive specialties from verified active doctors. BOOKING-001 and receipt ownership, entitlement, capacity, expiry, atomic allocation, arrival and recall contracts remain unchanged. No slot choice, promised token, paid priority or real transaction.

## Local preview

With Node 22, pnpm 9 and installed dependencies in the Phase 6 worktree, run in PowerShell

```powershell
pnpm run build:patient
$env:OCAIS_PATIENT_PREVIEW = "1"
pnpm --filter @ocaise/patient exec next start -H 127.0.0.1 -p 4317
```

Open [Home](http://127.0.0.1:4317/preview), [Find Care](http://127.0.0.1:4317/preview#find) or [Review](http://127.0.0.1:4317/preview#book). Stop the server before rebuilding. See [verification](PHASE_6C_2_VERIFICATION.md).
