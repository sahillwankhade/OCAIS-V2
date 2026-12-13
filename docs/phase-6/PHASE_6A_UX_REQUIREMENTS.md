# Phase 6A UX requirements

## Contract and boundaries

Phase 6B builds shared UI and tokens only. Portal batches implement their approved
journeys. The UI may present loading, empty, permission, partial and error
states, but it may not fabricate authorization, transaction, payment, clinical
or hosted success. Existing authentication, RLS, ACL, station, tenant and
Phase 5 recovery boundaries are unchanged.

Target modes are **Operate** for Patient, Hospital, Super Admin and Scan, and
**Read/Operate** for Display. Every important choice must be traceable to an
approved requirement or a V1 workflow explicitly retained for parity.

## Shared UX rules

- One primary action per screen or task stage; secondary actions are visually
  quieter and destructive actions require explicit consequence copy.
- Pages use one `h1`, ordered headings, landmark regions and visible current
  location. User-facing copy uses familiar terms; technical IDs are secondary.
- Forms keep entered data after recoverable errors, use inline text-based
  validation, and never rely on color alone.
- Loading keeps layout stable. Empty states explain what is missing and provide
  one safe next action. Partial states identify unavailable data.
- Permission states explain the boundary without revealing another tenant,
  patient, role or protected record.
- Success confirms completion and the next safe action. Sensitive mutations do
  not show optimistic “approved” or “paid” labels.
- Dynamic queue, save and session feedback uses a polite live region; errors use
  an alert pattern without stealing focus repeatedly.
- Modals trap and restore focus, close with Escape when safe, and have a visible
  close control.

## Portal information architecture and journeys

### Patient

Primary navigation has five destinations: Home, Find care, Live visit, Visits
and Profile. [BOOKING-001](../V2_REQUIREMENTS.md#booking-001--queue-first-patient-booking)
supersedes the older slot journey. The patient journey is:

`sign in/profile → discover doctor or clinic → review today’s availability and queue →
select self/authorized family → review ₹20 → verified checkout → confirmed token →
arrival or queue → visit history`.

Home prioritizes the active visit, a single “Find care” action, recent or
favourite doctors, and plain-language queue timing. Search exposes only approved
filters and clearly distinguishes sponsored content. Booking shows doctor,
clinic, today's availability, queue estimate, beneficiary, fee, cancellation
disclosure and confirmation before submission. Patients do not choose a time,
slot or advance date.

### Hospital

The shell is role-specific after authenticated context:

- Administrator: Overview, People, Schedule, Operations, More.
- Doctor: Today, Queue, Patients, Follow-ups, More.
- Receptionist: Today, Arrive, Walk-in, Schedule, More.

Role and hospital context remain visible. Staff context switching clears stale
screen state and reloads the destination with the new scope. The primary
operations journey is:

`select context → find or arrive patient → confirm ownership/visit → queue,
consult or assist → complete with explicit outcome`.

### Super Admin

Primary navigation: Overview, Hospitals, Approvals, Finance and Platform.
Onboarding separates draft data, verification, approval and activation.
Platform metrics show source, freshness and scope. Destructive or financial
actions expose approval, audit and recovery requirements; no metric is
hard-coded as live production truth.

### Scan

Scan is a focused kiosk surface: station identity/status, one large scan target,
manual code alternative, and a persistent result area. The journey is
`station ready → scan/manual entry → validating → arrived/rejected/retry saved`.
The screen must expose camera/manual fallback, duplicate-safe feedback,
connectivity status and a safe retry state without displaying another patient’s
information.

### Display

Display is a passive, distance-readable surface: hospital/doctor/cabin identity,
current token, up-next tokens and delay/pause state. It must not show patient
names, phone numbers, clinical data or staff-only actions. Refreshing, stale and
reconnect states must preserve the last safe projection and visibly mark
staleness where policy permits.

## Responsive contract

| Surface     | Required verification sizes | Layout rule                                                                                                   |
| ----------- | --------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Patient     | 390×844, 768×1024, 1440×900 | One column on phone; optional side rail from 900px; thumb-zone primary actions                                |
| Hospital    | 390×844, 768×1024, 1440×900 | Bottom/sheet navigation on phone; compact rail on tablet; side navigation and denser work surfaces on desktop |
| Super Admin | 768×1024, 1440×900          | Mobile cards for records; tables become column-aware summaries rather than horizontal scroll alone            |
| Scan        | 390×844, 1024×768 landscape | Large single-task composition; camera/manual modes remain usable under glare and touch                        |
| Display     | 1920×1080, 1366×768         | No interactive chrome; token and cabin remain legible at waiting-room distance                                |

Tables must preserve essential fields and actions when condensed. Toolbars
cannot shift when labels or busy states change. Text must reflow at 200% zoom
and satisfy WCAG reflow expectations without lost function.

## Senior Citizen Mode

Eligibility is age 60+, but accessibility improvements are available without
age disclosure. The preference is optional and local where sufficient.

Required behavior:

- 125% and 150% interface scale without clipping.
- Minimum 48×48 CSS-pixel targets and generous spacing.
- Simplified Patient navigation and one clear primary action per stage.
- Persistent larger token, time, location and next-step information.
- Less animation and fewer simultaneous choices.
- No removal of security confirmations, privacy notices, appointment facts or
  recovery options.

## Low-data mode

Low-data mode is explicit, reversible and visible. It suppresses decorative
media and non-essential animation, fetches only current task data, and uses
measured response/cache budgets. It may not cache protected HTML, API payloads,
auth tokens or cross-user state in an unsafe store.

Queue freshness and connection state remain visible. If real-time transport is
unavailable, use the approved bounded polling fallback and mark stale data.
Installation and offline-shell caches contain public assets only.

## PWA requirements

- Patient is the primary installable PWA with scope `/patient`.
- Hospital and Super Admin may be installable but each manifest is scoped to its
  own portal and must not claim the whole origin.
- Scan and Display provide kiosk-friendly launch metadata without caching
  authenticated responses.
- Service workers implement versioned update behavior and never serve a cached
  signed-in document to another session.
- Offline screens explain the current state and safe next action. Only explicitly
  approved station retry data may persist; secrets and clinical payloads do not.

## Localization

English, Hindi and Marathi are complete peer locales, not partial overlays.

- Move all user-facing strings into shared typed catalogs.
- Use `lang` on the document and localized content regions.
- Format dates, times, money and pluralization with locale-aware utilities;
  clinical timestamps remain hospital-zoned and display 12-hour AM/PM.
- Allow 30–40% text expansion. Avoid fixed-height labels and controls.
- Devanagari line height, numerals and mixed-script identifiers require explicit
  typography and native-speaker review.
- Error, permission, queue and recovery messages receive the same review as
  primary copy.

## Accessibility acceptance

Phase 6B must define and test WCAG 2.2 AA components. Minimum evidence includes:

- 4.5:1 normal text and 3:1 large/UI contrast.
- Semantic headings, labels, landmarks, tables and status messages.
- Full keyboard operation, logical focus order and visible focus.
- At least 24×24 CSS-pixel targets; project default remains 48×48 for touch.
- Reflow, text scaling and no color-only meaning.
- Reduced-motion behavior that preserves change of state.
- Screen-reader names, values, errors, dialogs, menus and live updates.
- Accessible charts/tables with textual summaries.

Native Hindi/Marathi review, assistive-technology review, constrained-network
tests and visual regression belong to 6G/6H; they cannot be inferred from source.
