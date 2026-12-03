# Toastmasters Timer

A big, color-coded speech timer for the Toastmasters **Timer** role.
Live at **https://andros613.com/toastmasters-timer/**.

- Add speakers on the fly: **+** inserts directly below the selected speaker with the same timing (or the preset's
  `next`, e.g. Table Topics Master → Table Topics). Each speaker has green / yellow / red / END marks.
- Full-width timer that turns green, yellow and red at each mark and flashes past END; **Present** goes fullscreen.
- Start/Stop (or the Space key) records each speaker's time; Stop then Start adds to the same total.
- Notes per speaker; **Summary** with under / on time / over / past END; export to **Markdown** or **PDF**.
- Timings from the web UI or a **YAML config** ([schema](https://andros613.com/toastmasters-timer/timings.schema.json),
  [example](examples/meeting.yaml), [club agenda](examples/club-meeting.yaml)).
- New meetings (first visit and **Clear & start new meeting**) start from a default setup: the built-in
  [club agenda](examples/club-meeting.yaml), your own saved YAML, or empty (set in Advanced setup, linked at the bottom of the page).
- Everything is saved in your browser (localStorage) only. Nothing is sent to a server. **Clear & start new meeting**
  wipes it after a confirmation. Clearing site data also wipes it, so export your report first.

## Built-in presets

| Preset | Green | Yellow | Red | END |
|---|---|---|---|---|
| Ice Breaker | 4:00 | 5:00 | 6:00 | 6:30 |
| Prepared speech | 5:00 | 6:00 | 7:00 | 7:30 |
| Table Topics | 1:00 | 1:30 | 2:00 | 2:30 |
| Evaluation | 2:00 | 2:30 | 3:00 | 3:30 |

END defaults to red + 30 seconds (`endGrace` in the YAML).

## YAML config

```yaml
# yaml-language-server: $schema=https://andros613.com/toastmasters-timer/timings.schema.json
version: 1
presets:
  - { id: humorous, label: Humorous speech, green: "5:00", yellow: "6:00", red: "7:00" }
speakers:
  - { name: Jane Doe, preset: prepared }
  - { name: Bob, preset: table-topics, red: "2:15" }
```

A preset can set `next: <preset id>`: pressing **+** while a speaker with that preset is selected adds the new
speaker below it with the `next` preset. The [club agenda](examples/club-meeting.yaml) uses this so table topics
speakers can be added under the Table Topics Master as they come up.

Durations are `"m:ss"` or whole seconds. Limits must be ascending (green < yellow < red < END). Errors are reported
with their path and line, and an invalid file changes nothing. Applying a config matches speakers by name, keeps
their notes and times, adds new names, and never removes anyone. With the VS Code YAML extension, the first-line
modeline gives autocomplete and validation.

## Development

Requires Node 22+.

```sh
make install   # npm ci + Playwright Chromium
make dev       # http://localhost:4321/toastmasters-timer/
make test      # unit tests (vitest)
make e2e       # browser tests (Playwright) against the production build
make build     # astro check + build
make schema    # regenerate web/public/timings.schema.json from the zod schema
```

Logic lives in `web/src/lib/` (pure TypeScript, unit-tested); the React UI is in `web/src/components/`.
Planning docs: `.sanhedrin/2026-12-02_toastmasters-timer/`.

Deployed to GitHub Pages by `.github/workflows/deploy-site.yml` on every push to `main`, after the tests pass.
