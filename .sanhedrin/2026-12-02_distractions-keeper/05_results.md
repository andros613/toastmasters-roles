# 05 — Results

| Iter | What changed | Unit (vitest) | E2E (Playwright) | Build/check | Pass? |
|---|---|---|---|---|---|
| 1 | Brief, spec, evals | n/a | n/a | n/a | ✅ docs |
| 2 | Tests first: 48 new unit tests (reducer, storage, golden Markdown, PDF) + 10 e2e | 126/126 + 3 files fail (no modules) | 0/10 new (page missing) | n/a | ❌ as expected |
| 3 | `distractions.ts` (state, reducer, undo, crutch words, word list) + `distractions-storage.ts` (zod) | 168/168 | n/a | n/a | ✅ |
| 4 | `distractions-export.ts` (Markdown matches golden; landscape PDF, crutch cells filled) | **174/174** | n/a | n/a | ✅ |
| 5 | Page + components + CSS | 174/174 | 9/10: "Remove…" in a word's ⋯ menu was detached: Playwright's scroll-into-view closed the menu (RowMenu closes on scroll by design; the Timer suite scrolls first too) | 0 errors | ❌ |
| 6 | e2e helper scrolls the ⋯ button into view before opening it (same as `app.spec.ts`) | 174/174 | 10/10 | 0 errors | ✅ |
| 7 | Screenshot review at 400 px: "basically" broke mid-word and "crutch word" wrapped in the two-column phone grid → on phones the count sits under the word, label kept on one line, subtitle hidden | 174/174 | 10/10 | 0 errors | ✅ |
| 8 | Full run, Timer suite included | **174/174** | **35/35** (25 Timer + 10 new) | **0 errors** | ✅ (local) |

Visual check: per-speaker view at 400 px and 1200 px (light), 400 px dark, summary at 1200 px and settings at
400 px. Tap tiles are 68 px tall (≥ 44 px asserted), − buttons 44 px wide, no horizontal overflow (asserted).
Crutch tiles are orange-red with a "CRUTCH WORD" text label; the Word of the Day tile is dashed green, solid green
once used.

Spec deviations: none. No new dependencies. No existing Timer file was edited (reuses `RowMenu`, `ConfirmDialog`,
`template.ts`, `browser.ts`, `session.ts`'s `DATE_RE` and `global.css` unchanged).

## Follow-ups
- YAML config of the filler list and Word of the Day (kept out of scope while `config.ts` / `ConfigPanel.tsx`
  change on main).
- A link from the Timer page footer to this page (left out to avoid touching `App.tsx`); README section.
- When the repo moves to `/toastmasters-roles/`: nothing in this page hard-codes the base; the e2e spec opens
  `./distractions/` relative to Playwright's `baseURL` and checks the back link against `/toastmasters-timer/`
  (update that one expectation).
- Manual check on a real phone (Safari iOS): tap feedback and that double-tap does not zoom (`touch-action:
  manipulation` is set).

## Later iterations (main session)

| Iteration | Change | Unit | E2E | Result |
|---|---|---|---|---|
| A | Defaults add "right" and "tongue click"; notes labeled "Notes & interesting language" (page, summary, exports). Tests that used "right" as their example custom word now use "actually"; expectations sized for 7 words updated to 9 (user request) | 179/179 | 40/40 | ✅ |
| B | Summary like the Timer's: expand arrow per row with notes (+ expand/collapse all) shows them inline; notes headings show totals, crutch words and Word of the Day (page, Markdown, PDF; golden updated first); shared Chevron component (user request) | 179/179 | 41/41 | ✅ |
