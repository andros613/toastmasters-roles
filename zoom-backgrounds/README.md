# Zoom backgrounds for the Timer role

1920x1080 virtual backgrounds the Timer can switch to during a speech. The text sits in the
top band so it stays visible above your head; the center and lower area is left clear.

- [`no-logo/`](no-logo/): the four images, ready to use. Also downloadable as one .zip from the
  [timer website](https://andros613.com/toastmasters-roles/timer/).
- [`with-logo/`](with-logo/): the same images with the Toastmasters logo. They are not published;
  [make them with one command](with-logo/README.md).

| File | When to use |
|---|---|
| `no-logo/green.png` | Minimum time reached (plain green) |
| `no-logo/yellow.png` | Midpoint / warning (plain yellow) |
| `no-logo/red.png` | Maximum time reached (plain red) |
| `no-logo/overtime.png` | Past the grace period (black; yellow "OVER TIME" on red highlights across the top and stacked at the left and right edges; center left clear) |

## Set one as your Zoom background

1. Zoom → **Settings → Background & Effects → Virtual Backgrounds**.
2. Click **+** → **Add Image**, and pick a PNG. Add all four so you can switch with one click.
3. During the meeting, use the **^** next to *Stop Video* → *Choose Virtual Background* to switch.

**Mirroring:** Zoom mirrors only your own self-view, so the text may look backward to you.
Other attendees see it the right way around. Leave **"Mirror my video"** as it is; turning it off
only changes what you see.

## Regenerate

```bash
uv run zoom-backgrounds/make_backgrounds.py              # the four logo-free PNGs in no-logo/ (committed)
uv run zoom-backgrounds/make_backgrounds.py --with-logo  # also with-logo/*.png (gitignored, never committed)
```

`--with-logo` downloads the official Toastmasters International logo at run time from
toastmasters.org into `logo/`. It then places the logo, unmodified, on a white rounded badge
in the top-left corner and saves the result in `with-logo/`. Both folders are gitignored, so
the trademarked logo never goes into the repo. If the download fails, the script stops with
an error. To use a higher-resolution file from the member-only
[Brand Portal](https://www.toastmasters.org/resources/brand-portal), add
`--logo-file path/to/logo.png`. Before you use the logo, check the
[Brand Manual](https://content.toastmasters.org/image/upload/02330-001-0001-brand-manual.pdf)
and Policy 4.0 in the
[Governing Documents](https://www.toastmasters.org/Membership/Leadership/governing-documents/).

Needs macOS (Arial Black or Arial Bold from `/System/Library/Fonts/Supplemental/`).
