# 02 — Technical spec: Distractions Keeper / Grammarian

Traces to `01_brief.md`. Same architecture as the Timer (`../2026-12-02_toastmasters-timer/02_spec.md`): static
Astro page + one React island, all logic in pure TypeScript under `web/src/lib/` (ids, dates and time passed in),
thin React layer. No new dependencies.

## Page and files
- `web/src/pages/distractions/index.astro` → served at `<BASE_URL>distractions/` (today
  `/toastmasters-timer/distractions/`). Every link uses `import.meta.env.BASE_URL`; nothing hard-codes the base, so
  the planned move to `/toastmasters-roles/` needs no code change here. Title "Distractions Keeper"; header link
  "← Timer" to `BASE_URL`.
- `web/src/lib/distractions.ts` — types, defaults, pure reducer, helpers, meeting start from the Timer's template.
- `web/src/lib/distractions-storage.ts` — zod schema, `loadDistractions` / `saveDistractions`.
- `web/src/lib/distractions-export.ts` — report rows, Markdown, PDF (jsPDF + autotable, lazy-loaded like `export.ts`).
- `web/src/components/distractions/*.tsx` — `DistractionsApp` (boot + tabs), `DkSpeakerList`, `Counter`,
  `DkSettings`, `DkSummary`. Reuses `RowMenu` and `ConfirmDialog` unchanged.
- `web/src/styles/distractions.css` — page-only rules, built on the CSS variables in `global.css` (light + dark).
- No existing Timer file is edited.

## Data model
```ts
const CRUTCH_THRESHOLD_DEFAULT = 5;
const WOD_TARGET = '@wod';                       // tap target for the Word of the Day
const DEFAULT_FILLER_WORDS = ['uh', 'um', 'so', 'and', 'you know', 'like', 'basically'];
// default ids: uh, um, so, and, you-know, like, basically

type FillerWord = { id: string; text: string };
type WordOfTheDay = { word: string; meaning: string; example: string };
type DkSpeaker = { id: string; name: string; counts: Record<string, number>; wod: number; notes: string };
type Tap = { speakerId: string; target: string };   // target = a word id or WOD_TARGET
type DkState = {
  version: 1;
  meeting: { title: string; date: string };          // YYYY-MM-DD
  words: FillerWord[];                               // display order
  wordOfTheDay: WordOfTheDay;
  crutchThreshold: number;                           // integer 1..99
  speakers: DkSpeaker[];
  activeSpeakerId: string | null;
  taps: Tap[];                                       // tap log, for "Undo last tap"
};
```
- Counts are keyed by **word id**, so renaming a word keeps its counts. A missing key means 0; a count never goes
  below 0 and a key at 0 is deleted.
- **Invariants** (reducer throws, storage schema rejects): word ids unique and ≠ `WOD_TARGET`; word texts trimmed,
  non-empty, ≤ 40 characters, unique ignoring case; every count key is an existing word id with a positive integer;
  `wod` a non-negative integer; every tap references an existing speaker and an existing word or `WOD_TARGET`;
  `activeSpeakerId` null or an existing speaker; speaker ids unique.

## Reducer actions (pure; throw with a clear message on invalid input; never mutate)
| Action | Effect |
|---|---|
| `addSpeaker {id, name?, after?}` | insert below `after` (else append), name defaults to `Speaker N`, select it |
| `removeSpeaker {id}` | remove it and its taps; selection moves to the next (or previous) row |
| `moveSpeaker {id, delta}` · `renameSpeaker {id, name}` · `setNotes {id, notes}` · `select {id}` | as named |
| `tap {id, target}` | +1 for that word (or the Word of the Day); appends to `taps` |
| `untap {id, target}` | −1; throws at 0; removes the latest matching entry from `taps` so Undo never double-counts |
| `undo {id}` | reverses that speaker's latest tap; throws if the speaker has none |
| `addWord {id, text}` · `renameWord {id, text}` · `moveWord {id, delta}` | edit the filler list (validated) |
| `removeWord {id, discardCounts?}` | throws `… has N counts …` if any speaker has counts for it, unless `discardCounts: true`; then its counts and taps are removed too. **Settings never silently lose counts.** |
| `setWordOfTheDay {word?, meaning?, example?}` | edits text only; counts are kept |
| `setCrutchThreshold {value}` | integer 1..99, else throws |
| `setMeeting {title?, date?}` | date must be YYYY-MM-DD |

Helpers: `countOf(sp, target)`, `totalFillers(state, sp)` (current words only), `crutchWords(state, sp)`
(words with count ≥ threshold, in list order), `lastTap(state, speakerId)`.

## Starting a meeting
`startDistractionsMeeting(today, templateYaml, newId, keep?)` reuses the Timer's `startNewMeeting` with the Timer's
stored default setup (`loadTemplate`, read-only: absent → built-in club meeting, `""` → empty, custom YAML) and
keeps only each speaker's id and name, plus the template's meeting title. `keep` carries the filler words and
crutch threshold into the new meeting ("Clear & start new meeting"); the Word of the Day, counts, notes and taps
start empty (a new meeting has a new word). An invalid template throws; the UI then starts empty with a warning,
and on Clear it refuses to clear (same as the Timer).

## Persistence
`localStorage['toastmasters-timer:distractions:v1']`, saved on every change. On load the JSON is validated with a
strict zod schema (all invariants above). Invalid JSON or schema → error screen with **Download raw data**
(`distractions-keeper_raw-data.json`) and **Clear saved data**; nothing is deleted until Clear. Storage
unavailable or `setItem` failing → a visible warning banner. Mirrors the Timer's `App.tsx` boot logic.

## UI
- **Header:** "Distractions Keeper" title, "← Timer" link, meeting title + date, **Clear & start new meeting**
  (ConfirmDialog).
- **Word of the Day banner** at the top when set: the word, meaning and example.
- **Tabs:** Count · Summary · Settings.
- **Count tab:** speaker list (same look as the Timer's agenda: + inserts below the selected speaker, "⋯" RowMenu
  with Move up / Move down / Delete…, delete confirms). Each row shows total fillers and a "crutch: um ×6" badge.
  The **per-speaker view** (first on phones, beside the list on desktop): speaker name input, Previous / Next speaker
  buttons, a grid of **word tiles** (tap target ≥ 44 px tall, typically ~64 px) with the word and its count, a small
  **−** per tile, a distinct green-bordered **Word of the Day** tile (filled green once ≥ 1), **Undo last tap**
  (names what it will undo), a total line, and a Notes textarea. A filler tile at or over the threshold turns
  orange-red with the label **"crutch word"** (text, not color alone).
- **Summary tab:** table `# | Speaker | <each word> | Total | Word of the Day | Crutch words`, crutch cells
  highlighted, notes listed below; **Export Markdown** / **Export PDF** (`distractions-keeper_YYYY-MM-DD.md/.pdf`).
- **Settings tab:** filler words (rename inline: invalid text is marked and not saved; ⋯ menu Move up / Move down /
  Remove…; removing a word with counts asks first, stating how many counts are lost), Add word form, crutch
  threshold number input, Word of the Day word / meaning / example.

## Out of scope / follow-ups
YAML config of the filler list and Word of the Day; a link from the Timer page footer; cross-device sync.
