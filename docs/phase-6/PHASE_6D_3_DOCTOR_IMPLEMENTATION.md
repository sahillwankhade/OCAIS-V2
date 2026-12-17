# Phase 6D.3 · Doctor workspace

The owner accepted [6D.2.3](PHASE_6D_2_3_QUEUE_LIFECYCLE_CLOSURE.md) at `3fe917c809efee6ba25941bb1dd18e02e6562590` and authorized the Doctor presentation. The [operations contract](PHASE_6D_3_SMART_OPERATIONS_CONTRACT.md) and [verification record](PHASE_6D_3_VERIFICATION.md) accompany this implementation. The owner delegated supervisory acceptance at `da4cbd2`. [6D.4 corrections](PHASE_6D_4_CONFIGURATION_CONTRACT.md) cover availability, call grace, Hold and draft handling.

## Run the sample

From the Phase 6 worktree in PowerShell, with port 4318 available, run

```powershell
$env:OCAIS_HOSPITAL_PREVIEW='1'
pnpm run preview:hospital
```

[Overview](http://127.0.0.1:4318/preview?role=doctor#overview) · [My queue](http://127.0.0.1:4318/preview?role=doctor#assigned) · [Consultation](http://127.0.0.1:4318/preview?role=doctor#consultation) · [Today’s visits](http://127.0.0.1:4318/preview?role=doctor#visits) · [My schedule](http://127.0.0.1:4318/preview?role=doctor#schedule) · [Follow-ups](http://127.0.0.1:4318/preview?role=doctor#followups) · [My reports](http://127.0.0.1:4318/preview?role=doctor#personal) · [My profile](http://127.0.0.1:4318/preview?role=doctor#profile)

## Architecture and scope

The preview entry renders DoctorWorkspace inside the existing Hospital Workspace. Its role and facility key resets the in-memory sample on context switch. Reload resets the snapshot. The stepped clock starts on 13 December 2026 at 10:10 AM IST. The opt-in loopback server restricts peer, Host, route, method, CSP and asset access. Protected routes retain server context validation, independent grants, staff TOTP, revocation and expiry. No preview operations are mounted there.

The fixture selects only the active assignment and builds visits with the existing seed. A synthetic role or facility switch demonstrates isolation. Separate sessions have independent state. Professional verification and inactive assignment examples suppress the workspace. Offline and stale conditions disable operational changes. The Doctor sees no collector, checkout, financial approval, unscoped directory or administration controls.

## Operating the console

- Overview shows the cabin, next turn, availability, capacity and derived counts. My Queue adds reasoned Hold, physical return and missed recovery. Consultation places the current and next patient first, including on mobile. Mark next in performs the shared Confirm Entry operation. Finish Consultation leaves the cabin empty.
- The assignment view in shift.ts composes the shared status, queueProjection, actionReason, transition and expiry rules. Visit filters affect the displayed list only. Doctor and Receptionist queue controls use the same token order and eligibility contract.
- Use Sample conditions to inspect attendance, leave, availability, full and reduced capacity, delays and restrictions. Stop bookings preserves confirmed visits. Schedule a break after the current consultation, or clear that choice to pause admissions now. Leaving duration empty requires manual End break.
- My Schedule shows effective settings and tomorrow’s leave request with whole-day or scheduled-period coverage. The sample includes independent approved, rejected and cancelled examples. A pending request can be withdrawn. Pending and approved periods indicate booking suppression on the affected date. The same-day preview never allocates future visits.
- Today’s Visits lists timing, hold and return history, operational state and note status. The current patient alone has a patient-reported information disclosure. An unknown allergy status stays unknown. Saved notes and finalization are separate. Review completed visits from the pending list or visit history. Correcting a finalized note preserves previous text in memory. Since 6D.4, unsaved edits survive visit switching in the same context. The historical completed fixture includes finalized examples.
- Follow-ups display future suggestions, reminder preference and completed examples. Recommendations create no appointment, token, reservation or payment. My Reports derives own counts, durations, estimates, return and recall activity, no-shows and break minutes. Its date-filtered export is a preview. My Profile presents the approved synthetic professional fields. Experience and consultation languages require explicit evidence for publication.

Clinical Wayfinding retains the shared fonts, localized navigation, compact controls and focus treatments. The Doctor presentation contains no clinical billing, diagnosis, prescription, treatment plan or general patient record system.
