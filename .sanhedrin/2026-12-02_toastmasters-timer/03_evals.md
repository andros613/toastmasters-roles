# 03 — Definition of done: tests and checks

Written before the code. Changing anything here after approval needs your OK.

## Commands
| What | Command | Pass threshold |
|---|---|---|
| Unit tests (vitest) | `make test` | 100% pass |
| End-to-end (Playwright, Chromium, against the production build) | `make e2e` | 100% pass |
| Type check + build | `make build` | exits 0, `astro check` reports 0 errors |
| Live site | `curl -sI https://andros613.com/toastmasters-timer/` and `…/timings.schema.json` | both 200 |

## Unit tests (`web/tests/unit/`)
**time.test.ts**
- `parseDuration`: `"4:00"→240`, `"1:30"→90`, `"0:05"→5`, `"12:00"→720`, `90→90`, `"90"→90`.
- Errors (each must throw with a message that names the input): `""`, `"1:75"`, `"-1:00"`, `"1:5"`, `"abc"`, `1.5`, `-3`.
- `formatDuration`: `0→"0:00"`, `65→"1:05"`, `3600→"60:00"`. Round-trips with `parseDuration`.

**limits.test.ts**
- `validateLimits` accepts 240/300/360/390. It throws, naming the field, for equal values, for descending values, and for zero.
- `phaseAt` at every boundary for icebreaker limits (4/5/6/6:30): 239→none, 240→green, 299→green, 300→yellow, 360→red,
  389→red, 390→end, 10 000→end.
- `statusFor`: not-started, under, on-time at exactly green and at exactly red, over at red+1, past-end at end+1.

**config.test.ts**
- Built-in presets match the spec table, and `end` defaults to red + 30.
- `examples/meeting.yaml` parses. Its overrides apply (Bob's red = 135), and a preset-less speaker gets its own limits.
- `endGrace: "0:20"` changes the default END. An explicit `end` beats the default.
- Errors are thrown with path, plus line where available. Each case is checked with a `toThrow(/…/)` match:
  YAML syntax error, `version: 2`, unknown top-level key, unknown speaker key, unknown preset id,
  a speaker with no preset and a missing `red`, yellow ≤ green, a malformed duration.
- Atomicity: applying an invalid config leaves the session object unchanged.
- Apply-merge: a matching name (case and whitespace differences ignored) updates limits and keeps notes and segments.
  A new name is appended. A speaker not in the YAML is kept.
- `configToYaml(session)` → `parseConfigYaml` round-trips presets and speaker limits.
- **Schema drift:** `web/public/timings.schema.json` deep-equals the freshly generated schema.
- **Schema agreement:** ajv validates `examples/meeting.yaml` against the JSON Schema, and ajv rejects the
  unknown-key and bad-duration cases too.

**session.test.ts**
- `elapsedMs` sums closed segments and adds `now − start` for an open one.
- Start A → start B closes A's segment at the same instant, so only one is ever open.
- Stop → Start accumulates. Reset clears the segments. Stop when nothing is running throws.
- Add/delete/reorder/rename/update limits. Updating with invalid limits throws and the state is unchanged.
- Clear session returns the built-in presets, `today`, and no speakers.

**storage.test.ts** (with an in-memory Storage stub)
- save→load round-trip is lossless, including an open segment.
- Corrupt JSON and schema-invalid data return `{ ok: false, error, raw }`, and the raw data is still in storage.
- A storage `setItem` that throws (quota) surfaces as an error result, not a silent drop.

**export.test.ts**
- `toMarkdown` matches the golden file `tests/unit/__golden__/meeting.md` for a fixed session and `now`.
- A pipe and a newline in a name or notes do not break the table.
- A running speaker shows `(running)`.
- `toPdf` returns a non-empty Blob with type `application/pdf` whose text contains every speaker name.

## End-to-end (`web/tests/e2e/`, Playwright with `page.clock` faked time)
1. **Timing flow:** add speaker "Jane" (icebreaker) → Start → advance 3:59: label `—`/neutral → advance 1s: GREEN →
   5:00: YELLOW → 6:00: RED → 6:30: past END (flashing class set) → Stop → the summary shows `6:30` and "past END".
2. **+ on the fly:** while Jane runs, click **+**, set custom 0:30/0:45/1:00/1:10, start the new speaker →
   Jane's segment stops automatically and only one timer runs.
3. **Persistence:** start a speaker, advance 1:10, reload, advance 0:05 → shows `1:15` and still running. Notes
   typed before the reload are still there.
4. **Clear:** click Clear → Cancel keeps the data. Clear → Confirm leaves no speakers, and after a reload there are
   still none.
5. **YAML:** paste valid YAML → Apply adds the speakers. Paste YAML with `yellow` below `green` → the error is shown
   with its path and nothing changes.
6. **Exports:** Export Markdown downloads a `.md` containing the name and notes. Export PDF downloads a `.pdf`
   whose first bytes are `%PDF`.
7. **Invalid stored data:** seed bad JSON into localStorage → error screen with Download raw / Clear. The raw data
   is not deleted until Clear is clicked.
8. **Invalid limit input in the editor:** typing `5:99` marks the field invalid and the saved limits don't change.

## Manual check (once, before calling it done)
- Present mode in Chrome and Safari: the colors are readable from across a room, and the label is visible.
- The YAML modeline gives autocomplete and validation in VS Code (with the YAML extension).
