# Phase 6C.2 · Verification

Clean worktree, remote and draft PR #4 matched `c765114b5837c56166da23cf0738222d1838ad54`. [Baseline CI](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/49152781050) passed six gates. Before edits Git verified the complete history in `~/.codex/phase6c2-20261214130002.bundle` with SHA-256 `AAD9ED6CED44510379DF2FC2809957996A7BC564DE995650E67DAFC2B3B18CD0`.

## Rendered comparison

Playwright Chromium, production preview, English, default scale, CSS pixels. [Before measurements](screenshots/6c2/before.json) and [after measurements](screenshots/6c2/after.json) cover five pages at each size. Action coordinates are viewport top and bottom at initial scroll. At 1280 nav is the sidebar container. Null means absent. All 40 samples had zero horizontal overflow.

| Viewport | Review scroll height | Summary height | Action before → after | Full captures |
| --- | --- | --- | --- | --- |
| 360 × 800 | 2385 → 1037 | 162 → 73 | 1836–1884 → 605–653 | [Before](screenshots/6c2/before-book-360.png) · [After](screenshots/6c2/after-book-360.png) |
| 390 × 844 | 2310 → 1015 | 162 → 73 | 1787–1835 → 584–632 | [Before](screenshots/6c2/before-book-390.png) · [After](screenshots/6c2/after-book-390.png) |
| 768 × 1024 | 1779 → 1024 | 178 → 73 | 1327–1375 → 547–595 | [Before](screenshots/6c2/before-book-768.png) · [After](screenshots/6c2/after-book-768.png) |
| 1280 × 900 | 1732 → 900 | 178 → 73 | 1349–1397 → 558–606 | [Before](screenshots/6c2/before-book-1280.png) · [After](screenshots/6c2/after-book-1280.png) |

The [360](screenshots/6c2/review-360.png) and [390](screenshots/6c2/review-390.png) initial viewports show the disclosure and action above navigation. Full-page captures retain the fixed bar at the viewport boundary. Content below it scrolls into view.

Chrome DevTools MCP independently emulated 360 × 800. Root and body stayed at 16px. Main went from 16 to 15px, heading 26 to 20.34px, header 65 to 55px and bottom bar 73 to 61px. Review height fell from 2382 to 1035px and the action moved from 1834–1882 to 604–652px. The summary fell from 162 to 73px. No horizontal overflow.

- [Home before](screenshots/6c2/before-home-360.png) · [after](screenshots/6c2/after-home-360.png). Active visit shrank 335 → 225px. With eight new shortcuts and extra links, Home grew 1084 → 1135px in Playwright.
- [Find before](screenshots/6c2/before-find-360.png) · [after](screenshots/6c2/after-find-360.png). [Hospital rows](screenshots/6c2/after-hospitals-360.png) grew from [84](screenshots/6c2/before-hospitals-360.png) to 127px and [doctor rows](screenshots/6c2/after-doctors-360.png) from [84](screenshots/6c2/before-doctors-360.png) to 140px. Both now expose availability and actions. Doctor count grew from one to eight.

## Checks and limits

Local lint, 14 workspace typechecks, 58 unit tests, five production builds, five portal smoke cases, 21 Patient cases and nine shared UI cases passed. Next builds ran sequentially per output with fresh webpack caches after a Windows WasmHash failure. Local Supabase listed 30 matching migrations. Fresh types matched after CRLF normalization. See [draft PR #4](https://github.com/sahillwankhade/OCAIS-V2/pull/4) for exact-head CI including isolated database, type parity and authentication checks.

Playwright covered keyboard focus, axe contrast and targets, reduced motion, low data, senior and independent scale, availability and walk-in states. Additional 320px checks at 200% root text found no horizontal overflow across Home, All, hospital, Doctors, review and checkout in English, Hindi and Marathi. Impeccable flagged the shared tab underline as a rounded card accent. The tab explicitly uses zero radius and retains the selection cue.

Synthetic evidence only. Physical devices, manual screen-reader use, native-language review and owner acceptance remain open. No hosted changes, deployment or merge.
