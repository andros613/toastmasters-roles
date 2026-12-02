# 02 — Technical spec: Toastmasters Timer

Traces to `01_brief.md`. Bracketed tags like **[B:Big timer]** point to the brief item each part serves.

## Architecture
Fully static single-page app on GitHub Pages. No backend, and no data leaves the browser.

- **Astro 6 + one React island**, matching `niggun-saloon` (same Node 22 + Pages CI pattern as the sibling repos).
- **All logic lives in pure TypeScript modules** under `web/src/lib/`, with no DOM, React or `Date.now()` inside
  (time is passed in). The React layer is thin. This makes the core unit-testable without a browser.
- Deploy: `andros613/toastmasters-timer` → GitHub Actions → Pages. Astro `site: 'https://andros613.com'`,
  `base: '/toastmasters-timer/'`. The org's user site already has custom domain `andros613.com` (checked:
  `gh api …/pages` → `cname: andros613.com`), so the project site appears at
  `https://andros613.com/toastmasters-timer/` with no DNS work. **[B:Live URL]**
- Not using `@andros613/theme`: this tool isn't part of the Jewish-learning brand, and skipping it avoids the
  GitHub Packages auth step in CI. It gets its own small stylesheet.

### Dependencies (all permissive licenses, all run locally)
| Package | Use | License |
|---|---|---|
| astro, @astrojs/react, react, react-dom | UI | MIT |
| zod (v4) | runtime validation + JSON Schema generation (`z.toJSONSchema`) | MIT |
| yaml | YAML 1.2 parse/stringify, with line numbers in errors | ISC |
| jspdf, jspdf-autotable | client-side PDF | MIT |
| vitest, @playwright/test, ajv (dev) | tests | MIT |

## File layout
```
toastmasters-timer/
  Makefile                      # make dev | test | e2e | build | schema
  README.md
  .github/workflows/deploy-site.yml
  examples/meeting.yaml         # example config with $schema modeline
  web/
    astro.config.mjs
    public/timings.schema.json  # GENERATED from zod; committed; drift-checked by a test
    src/pages/index.astro
    src/components/             # App.tsx, SpeakerList, SpeakerEditor, BigTimer, Notes, Summary,
                                # ConfigPanel (YAML), ConfirmDialog
    src/lib/
      time.ts       # parseDuration, formatDuration
      limits.ts     # Limits type, validateLimits, phaseAt, statusFor
      config.ts     # zod ConfigSchema, parseConfigYaml, configToYaml, built-in presets
      session.ts    # Session/Speaker types, reducer (pure), elapsedMs
      storage.ts    # load/save localStorage with zod validation
      export.ts     # toMarkdown(session, now), toPdf(session, now) -> Blob
    scripts/gen-schema.ts
    tests/unit/*.test.ts        # vitest
    tests/e2e/*.spec.ts         # playwright, against `astro preview`
```

## Data model
All durations are stored internally as **integer seconds**. Wall-clock times are epoch milliseconds.

```ts
type Limits = { green: number; yellow: number; red: number; end: number };   // seconds
type Preset = { id: string; label: string; limits: Limits };
type Segment = { start: number; stop: number | null };                       // epoch ms
type Speaker = { id: string; name: string; presetId: string | null; limits: Limits;
                 notes: string; segments: Segment[] };
type Session = { version: 1; meeting: { title: string; date: string /* YYYY-MM-DD */ };
                 endGrace: number; presets: Preset[]; speakers: Speaker[];
                 activeSpeakerId: string | null };
```

**Invariants** (enforced by `validateLimits` and the reducer, which throw on a violation):
- `0 < green < yellow < red < end`, all whole seconds.
- At most one speaker has an open segment (`stop === null`). Starting speaker B stops A first.
- Segments do not overlap and `stop >= start`.

**Timing math.** `elapsedMs(speaker, now) = Σ (stop ?? now) − start`. Elapsed time is always recomputed from
timestamps and never by counting ticks, so the clock stays correct after a reload, when a background tab is
throttled, or when the laptop sleeps. Start/Stop/Start keeps adding to the total (pause and resume), and **Reset**
clears that speaker's segments. **[B:Start/Stop]**

**Phase** (`phaseAt(limits, elapsedSec)`): `none` (< green), `green` (≥ green), `yellow` (≥ yellow),
`red` (≥ red), `end` (≥ end). Each boundary is inclusive at the mark. **[B:Big timer]**

**Status** for the summary (`statusFor`): `not-started` (no segments), `under` (< green), `on-time`
(green ≤ t ≤ red), `over` (red < t ≤ end), `past-end` (> end). **[B:Summary]**

## Built-in presets
| id | label | green | yellow | red | end |
|---|---|---|---|---|---|
| `icebreaker` | Ice Breaker | 4:00 | 5:00 | 6:00 | 6:30 |
| `prepared` | Prepared speech | 5:00 | 6:00 | 7:00 | 7:30 |
| `table-topics` | Table topics | 1:00 | 1:30 | 2:00 | 2:30 |
| `evaluation` | Evaluation | 2:00 | 2:30 | 3:00 | 3:30 |

When `end` is omitted anywhere, it defaults to `red + endGrace`, and `endGrace` defaults to `0:30`. **[B:END]**

## YAML config + schema **[B:YAML]**
```yaml
# yaml-language-server: $schema=https://andros613.com/toastmasters-timer/timings.schema.json
version: 1
meeting: { title: "Weekly meeting", date: "2026-12-02" }   # optional
endGrace: "0:30"                                           # optional
presets:                       # optional; same id overrides a built-in, new id adds one
  - { id: prepared, label: Prepared speech, green: "5:00", yellow: "6:00", red: "7:00" }
speakers:                      # optional; the agenda
  - { name: Jane Doe, preset: prepared }
  - { name: Bob, preset: table-topics, red: "2:15" }       # per-field override
  - { name: Guest, green: "2:00", yellow: "2:30", red: "3:00", end: "3:20" }   # no preset
```
- A duration is either `"m:ss"` (seconds 00–59, minutes unbounded) or a non-negative integer number of seconds.
  YAML 1.2 is used, so an unquoted `1:30` is read as the string "1:30", and that works too.
- Validation is **strict**. It rejects unknown keys, an unknown `preset` id, a speaker with no preset that is missing
  a limit, non-ascending limits, a malformed duration, a wrong `version`, and YAML syntax errors.
  Every error is reported with its path and, where possible, its line, e.g.
  `speakers[1].yellow (line 9): must be greater than green (1:30)`. Nothing is half-applied: the config is
  applied completely or not at all.
- **Applying a config to an existing session** never deletes data. Presets and meeting info are replaced. Each
  YAML speaker whose name matches an existing speaker (case-insensitive, trimmed) gets that speaker's limits updated,
  keeping their notes and times. Any other YAML speaker is appended. Existing speakers not in the YAML are kept.
- **JSON Schema** is generated from the zod schema (`make schema`) into `web/public/timings.schema.json`,
  which is served at the URL in the modeline. A unit test fails if the committed file drifts from the generated one.
  Ascending order is a cross-field rule that JSON Schema can't express; it is enforced by zod and stated in the schema
  `description`.
- In the UI, a **Config panel** shows the current setup as YAML in an editable textarea. It has **Apply**,
  **Import file…** and **Download YAML** buttons, and shows validation errors inline.

## UI **[B:all]**
- **Left: speaker list.** Each row shows the name, preset label, and elapsed time with a color dot. Clicking a row
  selects that speaker. A **+** button adds a speaker **directly below the selected speaker** (changed 2026-12-02 so
  table topics speakers can be added in place). It takes the timing of the speaker above: that preset's `next` preset
  if set (e.g. Table Topics Master → `next: table-topics`), otherwise the same preset or the same custom limits. With
  nobody selected it appends with the default preset (the last one used, otherwise `prepared`). Rows can be deleted (with an in-page confirm) and reordered with ↑/↓.
- **Speaker editor** (selected speaker): name, preset dropdown (choosing one fills the four limits), and four
  `m:ss` inputs for green/yellow/red/END. Editing a limit sets the preset to "custom". Invalid input is marked and not
  saved, and the field shows the reason.
- **Big timer.** `m:ss` in a very large font. The background is neutral, then the club's card colors: green #06ff01,
  yellow #e5ff00, red #ff0000. Past END it turns black with a red/yellow "OVER TIME" badge and does not flash (changed
  2026-12-02 at the user's request). A phase label (e.g. "RED") is always shown. There are Start/Stop and Reset buttons. **Present** goes fullscreen with only the timer showing.
  The Space key toggles Start/Stop when focus is not in a text field.
- **Notes** textarea for the selected speaker. It autosaves.
- **Summary** tab: a table with #, Speaker, Type, Time, Status ‖ Green, Yellow, Red, END (heavy divider before
  the limits in the UI and PDF; changed 2026-12-02 at the user's request). Buttons: **Export Markdown** and
  **Export PDF**.
- **Header.** Meeting title and date (editable) and **Clear & start new meeting**. Clear opens an in-page
  `<dialog>`: "This deletes all speakers, times and notes. This cannot be undone." Confirm/Cancel. After a confirm,
  the session resets to the built-in presets, today's date, and no speakers.

## Persistence **[B:Saved in browser]**
- `localStorage['toastmasters-timer:v1']` holds the whole `Session` as JSON, written on every state change.
- On load the session is validated with zod. If the stored data is **invalid** it is not wiped. The app shows a
  blocking error screen with the validation message, plus **Download raw data** and **Clear** buttons. If storage is
  unavailable (private mode, quota), a visible banner says the data won't be saved.
- A segment that is still running survives a reload and keeps counting from its stored `start`.

## Exports **[B:Export]**
- **Markdown** (`toastmasters-timer_<date>.md`): meeting title and date, a summary table (same columns as the UI),
  then one section per speaker with their notes. Pipes and newlines in names and notes are escaped inside the table.
  The output is deterministic for a given session and `now`, which a golden-file test checks.
- **PDF** (`toastmasters-timer_<date>.pdf`): the same content, built with jsPDF + autotable, with a colored status
  cell. The PDF is generated in the browser and nothing is uploaded.
- If a speaker is still running at export time, their row says "(running)" next to the elapsed time.

## Key decisions
| Decision | Chosen | Alternatives | Why |
|---|---|---|---|
| Framework | Astro + React island | Vanilla TS; Vite + React | Matches niggun-saloon and the sibling CI; React suits the editable lists |
| Validation | zod → JSON Schema | Hand-written JSON Schema + ajv | One source of truth; the drift test keeps them in sync |
| PDF | jsPDF (direct download) | `window.print()` + print CSS | You get a real file in one click instead of a print dialog |
| Timing | timestamps | setInterval counting | Correct after a reload, sleep, or tab throttling |
| Bad stored data | Error screen, keep data | Silently reset | Fail loudly; never lose a meeting's notes |

## Risks
- **Clock changes during a speech** (e.g. NTP adjusting the clock) skew elapsed time. Rare, so this is accepted.
  Using `performance.now()` would not survive a reload.
- **localStorage is per browser and per device**, and clearing site data wipes it. Mitigation: export early. The
  README says this.
- **Fullscreen API** behaves differently in Safari. Fallback: a CSS "presentation" layout even when fullscreen fails.
- **jsPDF bundle size** (~350 KB). It is loaded with a dynamic `import()` only when you click Export PDF.

## Milestones (each independently testable)
1. **M1 Core logic:** scaffold, `time.ts`, `limits.ts`, plus unit tests. `make test` green.
2. **M2 Config:** zod schema, YAML parse/apply/export, generated JSON Schema, drift test, `examples/meeting.yaml`.
3. **M3 Session + storage:** reducer, persistence, invalid-storage handling.
4. **M4 UI:** list, editor, big timer, notes, summary, clear dialog, present mode.
5. **M5 Exports:** Markdown (golden) + PDF.
6. **M6 E2E + deploy:** Playwright suite, Actions workflow, README. Create the GitHub repo and push
   (**after you approve this step**), then check the live URL.
