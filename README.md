# Toastmasters Roles

Browser tools for the people running a Toastmasters meeting, one page per role.
Live at **https://andros613.com/toastmasters-roles/**.

| Role | Page | Status |
|---|---|---|
| Timer | [/timer/](https://andros613.com/toastmasters-roles/timer/) | Live |
| Distractions Keeper / Grammarian | [/distractions/](https://andros613.com/toastmasters-roles/distractions/) | New |

Unofficial tool, not affiliated with or endorsed by Toastmasters International.

## Timer

A big, color-coded speech timer for the Toastmasters **Timer** role.

- **Agenda:** the speaker list doubles as the meeting agenda, with green/yellow/red chips per speaker. **+** inserts
  directly below the selected speaker with the same timing (or the preset's `next`, e.g. Table Topics Master → Table
  Topics). Each speaker's **⋯** menu moves or deletes them.
- **Big timer:** turns green, yellow and red at each mark, and black with an OVER TIME badge past END. It stays on
  screen beside the agenda; **Present** goes fullscreen.
- **Timing:** Start/Stop (or the Space key) records each speaker's time; Stop then Start adds to the same total. Reset
  asks first.
- **Ad-hoc tab:** a quick timer outside the agenda, clearly marked NOT SAVED and never stored or exported.
- **Summary:** under / on time / over / past END per speaker, with each speaker's notes; export to **Markdown** or
  **PDF**.
- **Zoom backgrounds:** green, yellow, red and over-time images, downloadable from the Timer page (see
  [zoom-backgrounds/](zoom-backgrounds/)).
- **Setup:** timings from the web UI or a **YAML config** in **Advanced setup** (linked at the bottom of the page;
  [schema](https://andros613.com/toastmasters-roles/timings.schema.json), [example](examples/meeting.yaml),
  [club agenda](examples/club-meeting.yaml)). Apply shows the list of changes and asks before changing anything.
- **New meetings** (first visit and **Clear & start new meeting**) start from a default setup: the built-in
  [club agenda](examples/club-meeting.yaml), your own saved YAML, or empty.
- **Privacy:** everything is saved in your browser (localStorage) only. Nothing is sent to a server. **Clear & start
  new meeting** wipes it after a confirmation. Clearing site data also wipes it, so export your report first.

## Distractions Keeper

For the **Grammarian / Distractions Keeper** role: select the speaker, then tap a word each time you hear it.

- Big tap tiles for each filler word (default: uh, um, so, and, you know, like, basically), each with a **−**, plus
  **Undo last tap**.
- A word heard **5 or more times** is highlighted as a **crutch word** (the threshold is a setting).
- A separate **Word of the Day** counter, with the word and its meaning shown at the top.
- Notes per speaker; a **Summary** table and **Markdown/PDF** export.
- Speakers start from the Timer's default meeting setup; filler words, threshold and Word of the Day are set on the
  page under **Settings**. Saved in this browser only, separately from the Timer.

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
# yaml-language-server: $schema=https://andros613.com/toastmasters-roles/timings.schema.json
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
make dev       # http://localhost:4321/toastmasters-roles/ (Timer at /timer/)
make test      # unit tests (vitest)
make e2e       # browser tests (Playwright) against the production build
make build     # astro check + build
make schema    # regenerate web/public/timings.schema.json from the zod schema
```

Logic lives in `web/src/lib/` (pure TypeScript, unit-tested); the React UI is in `web/src/components/`.
Planning docs: `.sanhedrin/` (one folder per feature).

Deployed to GitHub Pages by `.github/workflows/deploy-site.yml` on every push to `main`, after the tests pass.
