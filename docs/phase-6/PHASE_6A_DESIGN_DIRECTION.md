# Phase 6A design direction

## Direction: Clinical Wayfinding

V2 should feel like a calm, trustworthy Indian healthcare service rather than a
generic SaaS dashboard. The memorable idea is a **care-path line**: one quiet
structural motif connects booking, arrival, queue, consultation and follow-up.
It appears as progress, chronology or a selected-route marker — never as
decoration behind clinical content.

The identity retains V1's warm paper, forest green and ordered clinic qualities.
The redesign replaces card piling and the dark admin/light portal split with
consistent information density, explicit role context and healthcare-grade
status language.

## Visual authority

- **Operate surfaces:** precise, light, scannable and quiet. One strong focal
  region per page; dense tables/lists where staff repeat tasks.
- **Patient surfaces:** warm and reassuring, with large next actions and visible
  visit context.
- **Display:** high-contrast, distance-first and deliberately sparse.
- **Editorial warmth:** Instrument Serif italic may support public/home or
  welcome moments; it does not appear in tables, forms, queue controls or
  clinical/operational headings.

## Tokens

Candidate semantic palette for Phase 6B; contrast must be verified in every
locale and mode before adoption.

| Token            | Value     | Use                                      |
| ---------------- | --------- | ---------------------------------------- |
| `canvas`         | `#F7F7F2` | Warm application ground                  |
| `surface`        | `#FFFFFF` | Primary content surface                  |
| `surface-muted`  | `#EDF2ED` | Grouped secondary region                 |
| `ink`            | `#172C22` | Primary text and display                 |
| `ink-muted`      | `#52645A` | Secondary text                           |
| `line`           | `#D5DFD7` | Dividers and default borders             |
| `primary`        | `#205E46` | Primary action and selected route        |
| `primary-strong` | `#164A38` | Hover/pressed and high-emphasis headings |
| `info`           | `#2F6F9F` | Informational state                      |
| `success`        | `#2F7D55` | Confirmed/served/saved                   |
| `warning`        | `#9A5B0A` | Delay/attention with text label          |
| `danger`         | `#B42318` | Destructive/error with text label        |
| `accent-warm`    | `#B86B2B` | Small sponsored/editorial accent         |
| `display-bg`     | `#102D21` | Waiting-room display ground              |
| `display-token`  | `#DDF7E8` | High-contrast token text                 |

Do not use gradients as the primary hierarchy, purple SaaS palettes, decorative
blobs, glass panels, oversized marketing cards or a single green hue for every
semantic state.

## Typography

- UI and headings: existing self-hosted Geist Variable.
- Hindi/Marathi: self-hosted Noto Sans Devanagari or an equally verified
  Devanagari face with matched metrics and license.
- Editorial accent only: Instrument Serif italic.
- Base body 16px/1.55–1.65; operational metadata no smaller than 14px except
  non-critical table annotations after rendered accessibility review.
- Use tabular numerals for tokens, waits, times, fees and metrics.
- Scale hierarchy with size, weight and spacing, not all-caps everywhere.

Suggested scale:

`12 display / 10 page title / 8 section / 6 subheading / 4 body / 3 small / 2 label / 1 helper`  
(64/48/32/24/16/14/13/12px with responsive reduction only after layout review).

## Layout and shape

- Four-point spacing grid with primary steps `4, 8, 12, 16, 24, 32, 48, 64`.
- Content widths: Patient 720px, Hospital 1440px, Super Admin 1600px, Scan
  task width 720–960px, Display full viewport.
- Desktop staff shell: 224–248px navigation rail, 64px top context bar, content
  region with 24–32px gutters.
- Mobile Patient/staff/Admin: stable top context and five-item bottom navigation;
  forms remain single-column.
- Radii: `8` controls, `12` grouped surfaces, `16` prominent task panels, `999`
  pills. Do not nest cards.
- Elevation is reserved for active overlays, sticky command surfaces and a
  single focal patient/visit panel. Ordinary grouping uses space and lines.

## Shared component contract for Phase 6B

| Component family        | Required states                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------- |
| Brand and app shell     | light/dark display, role context, current route, mobile/desktop                                         |
| Buttons and links       | primary, secondary, quiet, destructive, busy, disabled, focus                                           |
| Field set               | text, phone, PIN/password, select, search, date/time, code entry, inline error/help                     |
| Choice controls         | chips, segmented control, tabs, checkbox/radio, selected and disabled                                   |
| Status and token badges | booked, checked-in, in consult, completed, cancelled, no-show, skipped, delayed, paused, offline, stale |
| Visit/doctor cards      | available, limited, sponsored label, selected, unavailable                                              |
| Queue/step indicator    | position, current, next, recalled, stale, disconnected                                                  |
| Data table/list         | desktop table, mobile summary, sort/filter, empty/loading/error, pagination                             |
| Feedback                | inline alert, page error, toast/live region, confirmation dialog, offline banner                        |
| Navigation              | patient bottom/side rail, hospital role rail, admin sections, breadcrumb/back                           |
| Accessibility settings  | language, text scale, senior mode, low-data mode, reduced motion                                        |

All components use semantic tokens, visible labels, keyboard behavior and
localized copy. Icons supplement text and follow one approved icon family.

## Surface composition

- **Patient home:** active visit path card, one Find care action, then compact
  discovery. Avoid a dashboard of equal-weight tiles.
- **Hospital overview:** role and hospital context; top operational exceptions;
  appointment/queue summary; then scheduled work. Metrics are secondary unless
  action is required.
- **Hospital work surface:** persistent context, compact filter bar, main list/
  table and a contextual detail panel or sheet. No nested cards.
- **Super Admin:** light dense operations shell; approvals, provenance and
  freshness are more prominent than decorative network claims.
- **Scan:** one task, one result, no general portal navigation.
- **Display:** token-first composition; delay/pause message uses text plus icon,
  not motion alone.

## Motion and feedback

Motion clarifies route/state change in 120–220ms and never delays work. Use no
decorative bounce in clinical or queue surfaces. Honor
`prefers-reduced-motion`; preserve progress, arrival and error confirmation with
static state changes.

## Anti-goals

- No fake production metrics, approvals, payments or live status.
- No V1 development credential examples or decoded secrets in UI.
- No all-roles-see-all navigation.
- No unapproved clinical/EHR, rating, payment, WhatsApp-booking or analytics
  expansion.
- No page that depends on animation, color, hover or a smartphone camera alone.
- No PWA cache containing authenticated HTML, protected API data or another
  session's state.

## Phase 6B done criteria

Phase 6B receives this direction, the [audit](./PHASE_6A_VISUAL_AUDIT.md) and
[UX requirements](./PHASE_6A_UX_REQUIREMENTS.md). It must deliver shared tokens,
typography, layout primitives and the component families above; verify
390/768/1440 target sizes; document every state; and pass automated
accessibility/type/unit/visual checks proportional to the implemented system.
