# Phase 6B shared design system

**Awaiting owner visual approval.** Scope is the shared React package and a synthetic component preview. No portal routes, migrations, provider calls, persistence or identity changes. The [design](PHASE_6A_DESIGN_DIRECTION.md), [UX contract](PHASE_6A_UX_REQUIREMENTS.md) and [audit](PHASE_6A_VISUAL_AUDIT.md) guide this batch. See [verification](PHASE_6B_VERIFICATION.md).

## Review locally

From the Phase 6 worktree with Node 22.12+ and pnpm 9, run

```sh
pnpm install --frozen-lockfile
pnpm preview:ui
```

Open http://127.0.0.1:4316/ and use Preferences to change language, scale, Senior Citizen Mode and low data. Try sorting Token, filtering Status, paging and entering a four-digit synthetic code. Escape dismisses the confirmation without clearing. Compare offline and stale tabs. Reload resets preferences and input. No backend, environment file or real data is needed.

## Package contract

Import components from `@ocaise/ui` and load `@ocaise/ui/src/styles.css` once at the consuming root. Keep legacy shared token exports for existing consumers. Use the scoped Surface with a controlled preferences object. These are presentation components. Pass only authorized routes, roles, already sanitized records and safe queue projections. Unmount scoped state on identity change.

| Family | Supported composition and states |
| --- | --- |
| Brand, Surface, Navigation | OCAIS wordmark and path mark, header context slot, current location, compact or wide rail and mobile bottom links. Supply role-filtered destinations. Use ActionLink for back or breadcrumb navigation. |
| Layout | Four-point steps, row, bar, stack, shell, patient, admin and scan widths. Warm paper, forest text, light dividers, dark token display. Container queries switch tables and queue flow to summaries. |
| Button, ActionLink | Primary, secondary, quiet and danger. Disabled and busy suppress activation. Pair busy controls with localized live feedback. |
| Field, Select, Form | Native text, tel, password/PIN, search, date, time and code attributes, select options, associated help and inline error. Supply validation and localized failure copy. Pending form lock resets on resolve or rejection. |
| Choices | Native checkbox and radio labels, chip and segmented styles, keyboard Tabs with selected and disabled states. VisitOption accepts doctor or visit details, availability, limited, unavailable, sponsored and selected states. |
| Status, Steps, Queue | Booked, checked in, in consultation, completed, cancelled, no-show, skipped, recalled, delayed, paused, stale and offline. Current step, ordered next positions, current token, cabin and dark display. Caller determines whether last projection is safe to retain. |
| Records | Caption, sortable header state, arbitrary cells including actions, labeled mobile rows. Preview demonstrates controlled filter, sort, previous and next. Substitute Feedback when records are unavailable. |
| Feedback, Dialog | Loading, empty, partial, permission, error alert, offline and stale notices. Polite status for transient results. Native modal, visible dismissal, Escape, focus containment and restoration. |
| Settings, copy, formats | Typed English, Hindi and Marathi copy, document and region language, self-hosted Geist and Noto Sans Devanagari variable fonts with system fallbacks. Both font packages include OFL licenses. Intl date, 12-hour time with explicit hospital zone, INR and plurals. |

Senior mode raises minimum text scale to 125%, supports 150%, increases spacing and preserves confirmations. Low data hides marked decorative content and suppresses animation. Both settings are reversible, local to memory and independent of age disclosure. Respect OS reduced motion. Portal-specific navigation simplification, transport budgets, caching, reconnection and native publication remain future work.
