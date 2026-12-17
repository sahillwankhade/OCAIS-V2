# Phase 6G.2 · Accessibility, responsiveness and Senior Citizen Mode

## Engineering result

Shared reading controls expose 100%, 125% and 150% scale, Senior Citizen Mode
and low-data mode, persist local preferences, restore focus after the native
dialog closes and keep the state visible after reload. Patient retains its
device-local preferences and adds a simplified Senior Citizen Mode presentation:
navigation icons are omitted, specialty discovery is collapsed behind a named
disclosure and enlarged status links remain available.

All portals use semantic landmarks, headings, form labels, native dialogs and
focus-return behavior. Minimum visible control dimensions in the reading-mode
suite are 48×48 CSS pixels. Tables reflow into column-aware summaries; display
token columns stack by container width. Reduced-motion, low-data and
forced-colors rules retain state through text, layout and focus rather than
animation or color alone.

At narrow Display container widths, destination labels wrap within their
column and token numbers scale to fit on one line (final commit `93ecaee`).

## Automated evidence

- [CI run 49909496957](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/49909496957) passed the shared UI/axe
  and cross-portal reflow suites on the final correction.

- `tools/accessibility.spec.ts`: 11 cross-portal cases covering English, Hindi
  and Marathi; 320px at 200% root text; forced-colors; dialog focus and Escape;
  scale persistence; Senior Citizen Mode; low-data system fonts and suppressed
  motion; reversible preferences; 48×48 controls; localized Super Admin
  workflows and Marathi formats.
- axe WCAG 2.0 A/AA, 2.1 AA and 2.2 AA rules found no violations in the new
  cross-portal pass. Existing Patient, Hospital, Super Admin, shared UI and
  Scan/Display axe checks remain green.
- Hospital 62/62, Patient 24/24, Super Admin 12/12, Scan/Display 18/18 and
  shared UI 9/9 passed on Node 22.24.0.
- The low-data Chrome DevTools render at 320px in Marathi, 150% scale, Senior
  Citizen Mode and low-data mode reported `scrollWidth=320`, zero visible
  controls below 48px and zero animation/transition time.

Automated axe and browser assertions cannot establish human screen-reader
usability or physical touch behavior.

## Assistive-technology checklist — PENDING

| Check                                                                                    | Target                                               | Result        |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------- | ------------- |
| Browse headings, landmarks, tables and navigation without a pointer                      | NVDA + Chrome, VoiceOver + Safari, TalkBack + Chrome | Not performed |
| Name, role, state and description for buttons, selects, checkboxes, radios and summaries | All five portals in three locales                    | Not performed |
| Dialog containment, Escape, focus restoration and page focus after navigation            | Keyboard and screen reader                           | Not performed |
| Live status, validation, stale/offline and call announcements                            | No duplicate, missing or interrupted announcements   | Not performed |
| 200% browser zoom, 320px reflow and increased text spacing                               | No lost content or function                          | Not performed |
| High contrast/forced colors, reduced motion and visible focus                            | Browser and OS settings                              | Not performed |
| Queue, ticket, table and printable summaries have equivalent text                        | Public and staff views                               | Not performed |

## Physical Android and iOS checklist — PENDING

| Check                                                         | Evidence required                                 | Result        |
| ------------------------------------------------------------- | ------------------------------------------------- | ------------- |
| Real touch targets, soft keyboard and orientation changes     | Supported Android and iOS browsers                | Not performed |
| Text enlargement, pinch zoom and long localized labels        | Patient, Hospital and Super Admin at narrow width | Not performed |
| Voice/TalkBack, switch access and hardware keyboard           | Actual device notes                               | Not performed |
| Install, update, standalone launch and sign-out isolation     | Per-device notes, no protected cache retained     | Not performed |
| Background/foreground, low memory and slow-device interaction | Frame and task-completion notes                   | Not performed |

Physical devices and human assistive-technology sessions remain open under
Phase 6H/MOBILE-001 and applicable Phase 7M integration gates.
