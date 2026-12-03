# 03 — Definition of done: tests and checks

Written before the code. Changing anything here later needs the user's OK.

## Commands (from `web/`)
| What | Command | Pass threshold |
|---|---|---|
| Unit tests | `npx vitest run` (or `make test`) | 100% pass, Timer tests included |
| Type check | `npx astro check` | 0 errors |
| End-to-end (Chromium, production build) | `npx playwright test` (or `make e2e`) | 100% pass, Timer suite included |

## Unit tests (`web/tests/unit/`)
**distractions.test.ts**
- Defaults: the filler list is exactly uh, um, so, and, you know, like, basically; `CRUTCH_THRESHOLD_DEFAULT` is 5.
- `newDistractions` rejects a bad date; starts with no counts and selects the first speaker (or none).
- `startDistractionsMeeting`: built-in club template → 15 speakers named as in `examples/club-meeting.yaml`;
  `null` template → no speakers; invalid template throws; `keep` carries words + threshold, not the Word of the Day.
- tap / untap / undo: tap +1 and logs; untap −1; untap at 0 throws and state is unchanged; undo reverses only that
  speaker's latest tap (other speakers' taps untouched); undo with nothing to undo throws; tap, tap, untap, undo → 0
  (no double count).
- Word of the Day taps count separately and are not in the filler total.
- Crutch words: 4 → none, 5 → crutch; threshold 3 flags at 3; threshold 0, 1.5 and 100 throw.
- Words: add (trimmed; empty, too long, duplicate ignoring case, and the reserved id all throw); rename keeps counts;
  rename to a duplicate throws; remove without counts works; remove with counts throws `/has 2 counts/` and the state
  is unchanged; with `discardCounts` its counts and taps go too; move up/down.
- Speakers: add `after` inserts below and selects; duplicate id throws; remove drops its taps and selects the
  neighbor; move; rename; notes; unknown id throws.
- `setWordOfTheDay` keeps counts. `setMeeting` rejects a bad date.
- The reducer never mutates its input (deep-frozen state).

**distractions-storage.test.ts** (in-memory Storage stub)
- The key is `toastmasters-timer:distractions:v1`. Nothing stored → `{ ok: true, state: null }`.
- Save → load round-trips losslessly.
- Corrupt JSON, and schema-invalid data (count for an unknown word, negative count, threshold 0, tap for an
  unknown speaker, duplicate word text, unknown key), → `{ ok: false, error, raw }` with a useful message; the raw
  data is still in storage.
- A throwing `setItem` (quota) → `{ ok: false, error }`, not a silent drop.

**distractions-export.test.ts**
- `toDkMarkdown` matches golden `tests/unit/__golden__/distractions.md` (crutch counts bold, listed per speaker,
  Word of the Day shown, notes).
- A pipe and a newline in a name, word or note do not break the table.
- `dkReportFilename` → `distractions-keeper_2026-12-02.md` / `.pdf`.
- `toDkPdf` returns a `application/pdf` Blob starting with `%PDF` that contains every speaker name.

## End-to-end (`web/tests/e2e/distractions.spec.ts`)
1. Opens at `./distractions/` with heading "Distractions Keeper", the 15 club speakers, and a "← Timer" link to the
   Timer page (base-relative).
2. Counting: select a speaker, tap "um" ×4 → count 4, no "crutch word"; 5th tap → tile and the speaker's list row
   say "crutch word"; "−" → back to 4 and the label goes; Undo last tap reverses the latest tap.
3. Word of the Day: set word + meaning in Settings → banner shows them; tap its tile → count 1 and marked used.
4. Persistence: counts, notes and the Word of the Day survive a reload.
5. Settings: add a word → a new tile; renaming a word keeps its count; removing a word with counts asks first;
   Cancel keeps it, Confirm removes it; threshold 3 flags a word at 3.
6. Speakers: + inserts below the selected speaker; rename; delete asks first.
7. Summary + exports: the table shows counts and flags crutch words; Markdown download
   `distractions-keeper_2026-12-02.md` contains the name and "crutch"; PDF download starts with `%PDF`.
8. Invalid stored data → error screen with Download raw / Clear; raw data kept until Clear.
9. Clear & start new meeting: Cancel keeps counts; Confirm clears counts but keeps a custom filler word.
10. Layout: at 400 px and 1200 px wide, every word tile button is ≥ 44 px tall and the page has no horizontal
    overflow. Screenshots of the per-speaker view (light mode, 400 px and 1200 px) saved for a visual check.
