# Phase 6A visual audit

**Preparation complete. Phase 6B is ready; portal implementation is not part of
Phase 6A.**

## Evidence and method

This audit used Impeccable audit/shape guidance, ECC frontend-design-direction
and WCAG 2.2 accessibility guidance, and Ponytail scope discipline. V1 at
`C:\Users\Sahil\OCAIS` was inspected read-only. V1 was not started or modified.

| Evidence             | Observed                                                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1 route inventory   | 28 pages, 5 layouts and 14 shared/local components                                                                                                         |
| V1 rendered evidence | Committed Patient and Hospital phone screenshots and Super Admin desktop screenshot under `test-results/release-ui`                                        |
| V1 source evidence   | Route, navigation, form, responsive, PWA, styling and state implementations                                                                                |
| V2 current state     | 11 pages, 5 layouts and 12 shared source files; authenticated shells and security flows are real, while portal home/dashboard content remains foundational |
| Audit limits         | Scan/Display lacked committed screenshots; V1 was source-reviewed only for those portals. No device, screen-reader or throttled-network run was performed. |

The audit score below is intentionally not a Phase 6 delivery score. It measures
the V1 baseline and the gaps V2 must resolve.

## Audit health score

| Dimension                |     Score | Evidence-backed finding                                                                                                                              |
| ------------------------ | --------: | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accessibility            |       2/4 | Labels, focus styles, 48px targets and reduced motion exist in places, but coverage is inconsistent and screen-reader/device evidence is absent.     |
| Performance              |       2/4 | The queue needs low-data behavior, yet polling, media and animation policies are not measured or globally budgeted.                                  |
| Theming                  |       2/4 | A recognizable green/paper identity exists, but hard-coded values and a separate dark Super Admin world create drift.                                |
| Responsive design        |       2/4 | Patient and Hospital phone layouts exist; the Hospital shell exposes ten role-blind links and the display/scan breakpoints are not evidenced.        |
| Implementation integrity |       2/4 | Healthcare-specific assets and workflows are present, but dense card composition, tiny operational labels and hard-coded admin metrics weaken trust. |
| **Total**                | **10/20** | **Acceptable; significant redesign work is required.**                                                                                               |

Phase 6 implementation progress at this checkpoint: **0 of 8 Phase 6 batches
(0%)**. Phase 6B design-system implementation is 0%; design inputs are ready.

## Screen and journey inventory

### Patient

Routes: home, login, search, doctor booking, confirmation, appointments, live
queue, profile and privacy. Primary journeys are sign-in and profile setup;
doctor/hospital discovery; slot booking and confirmation; appointment
management; QR arrival; and live queue tracking with optional travel guidance.

Working strengths: mobile-first hierarchy, a persistent five-item bottom/side
navigation, large token numbers, practical loading/empty/error states, and
explicit privacy access.

### Hospital

Routes: staff login, overview, consultation, reception, calendar/slots, patient
directory, reports, staff/forms, modify staff, stations and settings/audit.
Primary journeys are role-scoped sign-in; operational overview; reception
lookup/walk-in/check-in; doctor call/skip/complete/pause/delay; schedule and
staff administration; reports; and station/audit management.

Working strengths: the workflow is complete enough to expose the real
information architecture, and it visibly separates doctor, reception and
administrator tasks.

### Super Admin

Routes: login and platform panel. The panel covers network counts, hospital
onboarding, hospital/doctor inspection and platform health.

The rendered shell has a clear editorial sign-in composition, but the operational
panel switches to an unrelated dark card system. Hard-coded aggregate values
(`1,420`, `99.98%`) and a visible development credential example cannot be
carried into V2.

### Scan

Routes: station chooser and doctor-specific cabin scanner. The journey is
station selection, manual or camera QR entry, clear accept/reject/pending
feedback, retry queue and touchless arrival.

### Display

Route: doctor-specific waiting-room board. The journey is passive readout:
current token, cabin, delay/pause announcement and next safe token projection.
The source uses high contrast and large token numerals.

## Detailed findings

### P1 — release-relevant UX gaps

1. **Role-blind Hospital navigation.** Ten top-level links are shown in one
   horizontally scrolling strip. Reception sees consultation tools, Doctors
   see finance/settings, and mobile users must visually search for their actual
   job. Use role-specific groups with at most five primary areas.
2. **Super Admin visual discontinuity.** Dark slate cards, decorative metrics
   and light portal surfaces read as different products. Sensitive workflows
   must use a calm, light operations shell with explicit approval/provenance.
3. **Incomplete language and access modes.** English/Hindi/Marathi exist on
   selected patient/home/auth surfaces, but not as a complete product contract.
   Senior Citizen Mode and low-data mode are not implemented.
4. **Operational text is too small.** Repeated 10–12px labels and dense nested
   cards make scanning fragile for older patients and busy staff. Use a
   16px base, 14px minimum for non-essential metadata, and clearer grouping.
5. **PWA boundaries are incomplete.** V1 manifests exist, but Hospital/Admin
   scopes are `/`, the service worker is only an activation shell, and safe
   offline behavior is not defined. Private HTML/API/auth responses must not be
   cached.
6. **Rendered accessibility evidence is partial.** Keyboard, screen-reader,
   zoom/reflow and actual display-distance checks were not recorded. Source
   contains good labels and focus styles, but this is not WCAG 2.2 AA proof.

### P2 — quality debt

- Cards nested inside cards, mixed radii, borders and shadows, and repeated
  all-caps micro-labels create visual noise.
- Hospital page headings and action weights vary between screens without a
  shared page-header contract.
- Statuses rely on several unrelated badge treatments; semantic status tokens
  and consistent text labels are needed.
- Display motion includes `animate-bounce`; a reduced-motion/high-signal
  alternative is required.
- Scan and Display layouts have no committed visual or device evidence.
- V1 has separate manifests but no shared install, update, offline or storage
  policy.

### P3 — polish opportunities

- The clinic illustration and green identity are recognizable and should be
  retained selectively.
- Patient doctor cards communicate fee, wait and action efficiently; the
  booking action needs a quieter card and clearer availability comparison.
- Tabular numerals and large queue tokens are worth preserving across V2.

No P0 defect is asserted from design-only evidence.

## V1 parity and approved additions

Carry forward the real journeys, not every V1 screen or field. V1 parity
candidates are Patient discovery/booking/appointments/queue/profile/privacy;
Hospital role-based overview/consultation/reception/scheduling/patients/staff/
stations/settings; Super Admin onboarding oversight; Scan; and Display.

Do not carry V1 development credentials, mock success, unapproved clinical
workspaces, comprehensive medical records, rating systems, booking/payment
behavior, or operational metrics unless their approved later batch authorizes
them.

The 19 approved additional features remain undelivered:

| Portal       | Missing approved experience                                                                                                                                                            |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Patient      | Virtual Waiting Room, waiting-time prediction, favourite doctors, Digital Patient Card, simplified follow-up, congestion guidance, Senior Citizen Mode, low-data mode, printable token |
| Hospital     | arrival confirmation, missed-token recall, doctor-absence management, staff leave, cabin occupancy, assisted booking, printable token, rush-hour analytics                             |
| Super Admin  | hospital onboarding progress, booking revenue dashboard, maintenance announcements                                                                                                     |
| Scan/Display | arrival confirmation and privacy-safe congestion projection                                                                                                                            |

## Phase 6B readiness

Ready: portal inventory, parity boundaries, UX requirements, design direction,
target viewports and component contract.

Must be proven in 6B or later: rendered responsive screenshots, WCAG 2.2 AA
review, keyboard/screen-reader evidence, Hindi/Marathi native review,
constrained-network behavior, PWA install/update/offline policy and removal of
all fake production success.
