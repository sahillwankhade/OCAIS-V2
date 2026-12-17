# Phase 6G.1 · Localization report

## Engineering result

English, Hindi and Marathi are treated as peer locales. The Super Admin
walkthrough now translates its eleven destinations, seven-step branch
onboarding, staff oversight, approvals, finance, analytics, notifications,
support, maintenance, security, account settings, validation and permission
messages. Patient, Hospital, Scan and Display retain and expand their localized
labels and language metadata.

The Super Admin catalog has 385 Hindi/Marathi pairs. Every pair is non-empty
and contains Devanagari text. `tools/phase6g.test.ts` parses the four Super
Admin presentation modules and checks all authored `t(...)`, header, field and
choice labels plus dynamic checks, roles and permissions. The only deliberately
unchanged term is the `IST` time-zone marker.

Locale changes preserve an unfinished synthetic registration draft. Language
option elements carry their own `lang`, and document language follows the
selected locale. Dates, currency, 12-hour IST times and analytics peak times
use `Intl` for the selected locale; Marathi digits were exercised in the
browser. Export summaries localize their scope and day labels.

## Executed browser evidence

- `pnpm run test:accessibility`: 11/11 passed on Node 22.24.0 and pnpm 9.0.0.
- All five portals were checked at 320px with 200% root text in English, Hindi
  and Marathi, plus forced-colors mode.
- Super Admin registration, preserved draft, validation, finance reconciliation
  and analytics were exercised while switching Hindi to Marathi.
- Chrome DevTools MCP rendered Super Admin at 320px in Marathi, 150% scale,
  Senior Citizen Mode and low-data mode. The page stayed at 320px with no
  overflow or undersized visible controls.
- The twelve existing Super Admin browser cases and the complete Hospital,
  Patient, Scan/Display and shared UI suites remained green.

The final Display correction wraps narrow destination labels and keeps token
numbers on one line. [CI run 49909496957](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/49909496957) passed the
cross-portal localization and reflow suite at `93ecaee`.

## Independent Hindi review checklist — PENDING

| Check                                                                   | Evidence required                         | Result        |
| ----------------------------------------------------------------------- | ----------------------------------------- | ------------- |
| Natural register and grammar across all eleven Super Admin destinations | Reviewer notes by route                   | Not performed |
| Branch onboarding, review, denial, correction and permission copy       | All seven steps and generated messages    | Not performed |
| Finance, receipt, correction, cancellation and non-refund wording       | Reconciled with approved product rules    | Not performed |
| Dates, 12-hour IST, currency, numerals and mixed-script identifiers     | Screenshots or notes at 320px and desktop | Not performed |
| Devanagari shaping, line height and long-label wrapping                 | English/Hindi 100%, 125%, 150% and 200%   | Not performed |
| Screen-reader pronunciation and live announcements                      | Human screen-reader session               | Not performed |

Do not mark this gate passed from the catalog or browser checks.

## Independent Marathi review checklist — PENDING

| Check                                                            | Evidence required                     | Result        |
| ---------------------------------------------------------------- | ------------------------------------- | ------------- |
| Natural regional vocabulary and consistency across all portals   | Reviewer notes by route               | Not performed |
| Super Admin workflow, error, recovery and permission terminology | Every reachable state                 | Not performed |
| Devanagari numerals, IST time, currency and receipt/export copy  | Cross-check against Hindi and English | Not performed |
| 30–40% text expansion without clipping at 320px                  | 200% text and 150% interface scale    | Not performed |
| Devanagari joiners, shaping, font fallback and mixed identifiers | Rendered review on desktop and mobile | Not performed |
| Spoken clarity and interruption behavior                         | Human screen-reader session           | Not performed |

Both language reviews remain Phase 6H acceptance gates.
