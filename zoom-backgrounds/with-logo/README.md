# Zoom backgrounds with the Toastmasters logo

The images with the Toastmasters International logo are **not published** in this repo or on the
website, because the logo is a Toastmasters trademark. You can make them on your own computer
with one command; it takes a few seconds.

## Make them

You need [uv](https://docs.astral.sh/uv/getting-started/installation/) (it installs the Python
packages the script needs automatically). Then run:

```bash
git clone https://github.com/andros613/toastmasters-timer.git
cd toastmasters-timer
uv run zoom-backgrounds/make_backgrounds.py --with-logo
```

This writes `green.png`, `yellow.png`, `red.png` and `overtime.png` into this folder
(`zoom-backgrounds/with-logo/`). They are the same as the ones in [`../no-logo/`](../no-logo/),
with the official logo on a white badge in the top-left corner.

The script downloads the logo from toastmasters.org. If you have a higher-resolution file from
the member-only [Brand Portal](https://www.toastmasters.org/resources/brand-portal), use it
instead:

```bash
uv run zoom-backgrounds/make_backgrounds.py --with-logo --logo-file path/to/logo.png
```

Git ignores everything in this folder except this README, so the generated images stay on your
computer.

## Using the logo

Use them for your club's Toastmasters meetings. Don't change the logo, and follow the
[Brand Manual](https://content.toastmasters.org/image/upload/02330-001-0001-brand-manual.pdf)
and Policy 4.0 in the
[Governing Documents](https://www.toastmasters.org/Membership/Leadership/governing-documents/).
To add them to Zoom, see [the main Zoom backgrounds README](../README.md#set-one-as-your-zoom-background).
