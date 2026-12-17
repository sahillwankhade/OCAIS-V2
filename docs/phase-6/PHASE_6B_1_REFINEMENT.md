# Phase 6B.1 · Clinical Wayfinding refinement

Awaiting owner visual approval on draft #4. The parent checkpoint is `0494f94ae866780a89053cc62e73a5c75932bcfb` ([six successful gates](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/49093635665)). Before editing, git bundle verify confirmed complete committed history at this tip in `%LOCALAPPDATA%/OCAIS-V2/phase6b1-source-0494f94.bundle`. SHA-256 is `5EA987F8916CA8B90A5D1938319A67023139E660E268DBC049545EB3CE9BC8E5`.

## Owner review

Run `pnpm install --frozen-lockfile` if needed, then `pnpm preview:ui` in the Phase 6 worktree. Open http://127.0.0.1:4316/ and compare the cabin, upcoming tokens and records. Scroll to Forms, enter १२३४ and try clearing it. Switch feedback tabs. Try Preferences in Hindi and Marathi at 150% with Senior Citizen Mode and low data. The synthetic preview resets on reload.

| Chrome DevTools MCP, isolated context, 1× | Baseline | Refined |
| --- | --- | --- |
| 390 × 844 | [Before](screenshots/before-390.png) | [After](screenshots/after-390.png) |
| 768 × 1024 | [Before](screenshots/before-768.png) | [After](screenshots/after-768.png) |
| 1440 × 900 | [Before](screenshots/before-1440.png) | [After](screenshots/after-1440.png) |

## Design process and priorities

The installed Impeccable plugin is **4.13.8**. Its Windows launcher ran `context --target packages/ui/preview/main.tsx`. The existing component system and accepted 6A direction supplied design context. Independent critique assessments used the heuristic rubric (baseline 32/40) and `detect --json` on the preview, shared sources and local page (no flags). Visual inspection found issues the detector missed. The following names are installed playbooks applied to the work, not separate CLI invocations. Ponytail guided reuse of existing primitives and ECC frontend-a11y guided focus, labeling and error checks.

| Priority and playbooks | Observed weakness | Refinement |
| --- | --- | --- |
| P2 · critique, audit, typeset, colorize | A42 dominated a uniformly pale panel while Cabin 3 looked like metadata. The desktop heading competed with the token. | Pair current token and destination in forest green with white type, retain tabular numerals, cap the page title at 40px at normal scale and connect the next tokens visually. Mute disconnected projections and keep explicit warnings. |
| P2 · layout, distill, adapt | Repeated sample captions, a separate sort strip and repeated labels slowed comparison. | Keep the accessible caption, align sort with values and use a compact table where it fits. Retain summaries in narrow containers and enlarged layouts. Senior mobile navigation flows above the content to avoid covering enlarged text. |
| P2 · harden, animate | Hash-only navigation lost position on scroll. Active tabs looked identical. Offline guidance wrapped inside the tab. The localized sample rejected Devanagari digits. | Follow visible sections, retain anchors, underline selection, shorten labels and keep recovery copy in the panel. Accept both digit sets in the synthetic field only. Restrict transitions to 140ms background feedback and suppress for low data, senior and reduced motion. |
| P3 · polish | Loose header spacing, weak selected choices, undifferentiated notices and missing form identifiers. | Align brand and context, add inline navigation symbols, label controls with stable names, refine choice, button and field states, separate modal headings and distinguish warnings from errors by text, shape and color. |

## Evidence and limits

- Local lint, 14 workspace typechecks, test-source TypeScript checks, 58 unit tests and nine Playwright cases passed. Existing CI commands include these tests. Reproduce via `pnpm test:unit` and `pnpm test:ui`. No workflow or dependency change.
- Chromium coverage at 320×760, 390×844, 768×1024, 1440×900 and 1920×1080 includes English 100%, Hindi 125% and Marathi 150%. Checked self-hosted fonts, reflow, queue fit, keyboard and modal behavior, live feedback, selected tabs, repeated submission, touch dimensions for tested controls, senior and low-data modes. The 320px case also checks 200% text reflow. Selected axe A/AA rules returned no violations. No console errors, failed responses or external asset requests in the layout cases.
- The [6B contrast tests](../../packages/ui/src/ui.test.ts) retain a 5.56:1 minimum on the tested light combinations. White on the current token's deep green is above 10:1. Only dividers and secondary decoration use low-contrast lines. Final Chrome comparison caught a selector regression that split the token and squeezed the cabin. The corrected layout has assertions on projection coverage, token line height and destination fit.
- At 390px, five table body rows fell from 589px to 223px. Fresh Chromium runs against local Vite measured 12 resource entries before and after, including the same 29,400-byte Geist font. Decoded resource bytes rose from 1,537,392 to 1,553,146 (about 1.0%). DOM elements rose from 213 to 240, including inline SVGs. No new network assets. Low data hides optional symbols. Development resource sizes include Vite and do not establish production performance.
- No manual screen reader, native-speaker, physical device, kiosk-distance, constrained-network or production performance certification. Browser semantics and UI submission guards cannot prove server-side idempotency. COST-001, QUALITY-001, the 30 migrations, identity boundaries, B01–B10 and hosted blockers are unchanged. No portal work or 6C authorization.
