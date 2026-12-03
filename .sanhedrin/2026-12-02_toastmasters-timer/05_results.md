# 05 — Results

| Iter | What changed | Unit (vitest) | E2E (Playwright) | Build/check | Pass? |
|---|---|---|---|---|---|
| 1 | M1 time + limits | 44/44 | n/a | n/a | ✅ M1 |
| 2 | M2+M3 config, session, storage | 95/96: zod union swallowed the duration message | n/a | tsc: missing @types/node | ❌ |
| 3 | Duration error on the regex branch; add @types/node | 96/96 | n/a | 0 errors | ✅ M2, M3 |
| 4 | M5 Markdown + PDF export | 101/101 | n/a | 0 errors | ✅ M5 |
| 5 | M4 UI + e2e suite | 101/101 | did not start: stale Astro 7 preview lock | 0 errors | ❌ |
| 6 | `astro preview --ignore-lock` | 101/101 | 3/8: inexact locators ("Start" ⊂ "Clear & start…"); Preset select's name contained "Prepa**red**"; YAML test checked rows on the Config tab | 0 errors | ❌ |
| 7 | Explicit `<label for>` on editor fields (a11y fix); exact locators; YAML test switches to the Timer tab | 101/101 | 7/8: Notes textarea inside its label had its value in its accessible name | 0 errors | ❌ |
| 8 | Explicit labels for Notes and Config YAML | **101/101** | **8/8** | **0 errors** | ✅ M4, M6 (local) |
| 9 | Summary column order → #, Speaker, Type, Time, Status ‖ G/Y/R/END (user request); golden updated first | 101/101 | 9/9 (incl. screenshot run) | 0 errors | ✅ |
| 10 | + inserts below the selected speaker; preset `next`; `examples/club-meeting.yaml` (user request); tests first | 111/111 | 9/9 (new: table topics in place) | 0 errors | ✅ |
| 11 | Default setup for new meetings: built-in Club meeting on first visit and Clear; saved custom or empty default in Config (user request); tests first | 119/119 | 11/11 | 0 errors | ✅ |
| 12 | Card colors #06ff01/#e5ff00/#ff0000 on the website and Zoom images; past END = black with OVER TIME badge, no flashing (user request); e2e expectations updated first | 119/119 | 11/11 | 0 errors | ✅ |
| 13 | Agenda: soft G/Y/R chips per speaker row, type hidden when it repeats the name; 3 table topics slots in club YAML; sticky Speakers header + (verified the test fails without it); fixed row overflow found in screenshot, with a layout test (user requests) | 119/119 | 14/14 | 0 errors | ✅ |
| 14 | Go live: repo public, Pages via Actions; CI test + deploy green (run 46998937601); live page, schema and favicon 200; live browser smoke test passes | 119/119 | 14/14 + live smoke | 0 errors | ✅ DONE |
| 15 | Desktop: agenda scrolls inside its own panel, big timer pinned on screen beside it (no scrolling up/down to reach Start); Reset asks for confirmation showing the time it erases (user requests); tests first, header-flush check verified failing without the fix | 119/119 | 17/17 | 0 errors | ✅ (local) |
| 16 | Summary: time + status next to each name under Notes (UI, Markdown, PDF; golden updated first); table rows with notes get a clear expand arrow (plus expand/collapse all) showing the notes inline (user requests) | 120/120 | 18/18 | 0 errors | ✅ (local) |
| 17 | Agenda row actions: tiny ↑/↓/✕ replaced by one 36px "⋯" menu (Move up / Move down / Delete…), fixed-position so it is never clipped, opens upward when needed, keyboard + Escape support (user chose option 2); tests first | 120/120 | 20/20 | 0 errors | ✅ (local) |
| 18 | Table Topics naming: club slots "Table Topics: Speaker 1–3", + continues "Table Topics: Speaker 4", built-in label "Table Topics"; type line hidden when the name starts with it (user request); tests first | 120/120 | 20/20 | 0 errors | ✅ (local) |
| 19 | Zoom backgrounds: no-logo/ (committed) and with-logo/ (README + script only; the logo stays unpublished, per user); "Download Zoom backgrounds" .zip on the Timer page, built from no-logo/ at dev/build time (user requests); test first | 120/120 | 21/21 | 0 errors | ✅ (local) |
| 20 | Ad-hoc tab: standalone timer in memory only (never stored, summarized or exported), NOT SAVED banner + tag (also in Present) + dashed border, preset/limit editor, only one timer runs at a time, leave-page warning while it has time (user request); tests first | 126/126 | 23/23 | 0 errors | ✅ (local) |
| 21 | Preset dropdown options show their times, e.g. "Evaluation [2:00 \| 2:30 \| 3:00]" (Timer and Ad-hoc; user request); test first | 126/126 | 24/24 | 0 errors | ✅ (local) |
| 22 | Tabs: the running timer's time in a phase-colored pill on the other tab (Ad-hoc and Timer) instead of a dot (user request); tests first | 126/126 | 24/24 | 0 errors | ✅ (local) |
| 23 | Preset dropdown format: "Evaluation ( 2:00 \| 2:30 \| 3:00 )" (user request); test first | 126/126 | 24/24 | 0 errors | ✅ (local) |
| 24 | Config moved out of the tabs: "⚙ Advanced setup" link at the bottom of the page, with a "you don't need this to run a meeting" header and Back button; docs/messages updated (user request); test first | 126/126 | 25/25 | 0 errors | ✅ (local) |
| 25 | **Spec change (user-approved):** Apply now makes the agenda match the YAML (names, order, removals; matched names keep times/notes; no `speakers` key = speakers untouched), after a confirm dialog listing adds/removes/limit changes/reorder and warning in red when recorded time or notes would be deleted; "No changes" when nothing differs. Root cause of "config editing doesn't work": the old merge-only Apply appended renamed speakers and never removed any, while reporting "Applied". Tests first | 131/131 | 27/27 | 0 errors | ✅ (local) |

Visual check: screenshots with the real clock confirm the yellow background and the flashing past-END state. Under
Playwright's fake clock, CSS transitions freeze, so the color looks stale in screenshots. Assertions use `data-phase`.

Spec deviations: Astro 7 (spec said 6; 7 is current). TypeScript 6 (pinned by @astrojs/check's peer range).

Remaining manual checks: Present mode in Safari; VS Code YAML modeline autocomplete.
