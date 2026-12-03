# /// script
# requires-python = ">=3.10"
# dependencies = [
#     "pillow>=10.0",
# ]
# ///
"""Generate 1920x1080 Zoom virtual backgrounds for the Toastmasters Timer role.

Usage:
    uv run zoom-backgrounds/make_backgrounds.py              # logo-free images (committed)
    uv run zoom-backgrounds/make_backgrounds.py --with-logo  # also logo variants (gitignored)

The logo-free images go to zoom-backgrounds/no-logo/*.png. With --with-logo, the official
Toastmasters International logo is downloaded at run time into zoom-backgrounds/logo/
and composited, unmodified (no recolor, no distortion, aspect ratio kept), onto a white
rounded badge in the top-left corner of copies written to zoom-backgrounds/with-logo/.
Both of those folders are gitignored: the logo is a registered trademark and is never
committed. Instead of downloading, you can pass --logo-file with a file you got from the
Toastmasters Brand Portal (https://www.toastmasters.org/resources/brand-portal).
"""

from __future__ import annotations

import argparse
import logging
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

logger = logging.getLogger("make_backgrounds")

Box = tuple[int, int, int, int]

WIDTH, HEIGHT = 1920, 1080
HERE = Path(__file__).resolve().parent
LOGO_DIR = HERE / "logo"
NO_LOGO_DIR = HERE / "no-logo"
WITH_LOGO_DIR = HERE / "with-logo"

# Public site-header logo on toastmasters.org (no login needed). The Brand Portal has
# higher-resolution files but requires a member login; use --logo-file for those.
DEFAULT_LOGO_URL = (
    "https://www.toastmasters.org/content/images/globals/toastmasters-logo@2x.png"
)

FONT_CANDIDATES = [
    Path("/System/Library/Fonts/Supplemental/Arial Black.ttf"),
    Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf"),
]

# Text sits in the top band so a seated speaker (center / lower-center) never covers it.
TEXT_CENTER_Y = 175
TEXT_MAX_WIDTH = 1100  # centered; leaves the top-left corner free for the logo badge
TEXT_MAX_HEIGHT = 230

# Logo badge (top-left). The brand manual asks for clear space >= the wordmark height
# around the mark and a minimum on-screen size of 72 px.
BADGE_MARGIN = 40
LOGO_MAX_W, LOGO_MAX_H = 180, 150
LOGO_MIN_PX = 72
BADGE_RADIUS = 28


@dataclass(frozen=True)
class Spec:
    name: str
    label: str | None  # None: plain color, no text
    background: str
    text: str
    stroke: str | None = None
    band: str | None = None  # highlight band behind the text
    band_edge: str | None = None  # outline color of the band
    # Where to draw the label: one block per center. Default is one block in the top band.
    centers: tuple[tuple[int, int], ...] = ((WIDTH // 2, TEXT_CENTER_Y),)
    max_box: tuple[int, int] = (TEXT_MAX_WIDTH, TEXT_MAX_HEIGHT)
    # Additional blocks with their own text: (label, center, max_box).
    extra: tuple[tuple[str, tuple[int, int], tuple[int, int]], ...] = ()


# Green/yellow/red match the club's timer cards (#06ff01, #e5ff00, #ff0000).
SPECS = [
    Spec("green", None, "#06ff01", "#1a1a1a"),
    Spec("yellow", None, "#e5ff00", "#1a1a1a"),
    Spec("red", None, "#ff0000", "#ffffff"),
    Spec(
        "overtime",
        "OVER\nTIME",
        "#000000",
        "#e5ff00",
        stroke="#000000",
        band="#ff0000",
        band_edge="#e5ff00",
        # Stacked OVER/TIME on both sides, below the logo badge; the center stays clear for the speaker.
        centers=((290, 650), (WIDTH - 290, 650)),
        max_box=(500, 470),
        extra=(("OVER TIME", (WIDTH // 2, TEXT_CENTER_Y), (TEXT_MAX_WIDTH, TEXT_MAX_HEIGHT)),),
    ),
]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--with-logo",
        action="store_true",
        help="also write logo variants to with-logo/ (gitignored)",
    )
    parser.add_argument(
        "--logo-url",
        default=DEFAULT_LOGO_URL,
        help="official logo URL to download (PNG)",
    )
    parser.add_argument(
        "--logo-file",
        type=Path,
        help="use this local official logo file instead of downloading",
    )
    return parser.parse_args()


def find_font() -> Path:
    for path in FONT_CANDIDATES:
        if path.is_file():
            return path
    raise FileNotFoundError(
        f"No bold font found; looked for: {', '.join(str(p) for p in FONT_CANDIDATES)}"
    )


def fit_font(
    font_path: Path, text: str, max_w: int, max_h: int
) -> ImageFont.FreeTypeFont:
    """Largest font size whose rendered text fits in max_w x max_h."""
    probe = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    for size in range(400, 20, -4):
        font = ImageFont.truetype(str(font_path), size)
        left, top, right, bottom = probe.multiline_textbbox(
            (0, 0), text, font=font, align="center", spacing=size // 8
        )
        if right - left <= max_w and bottom - top <= max_h:
            return font
    raise ValueError(f"Cannot fit {text!r} into {max_w}x{max_h}")


def render(spec: Spec, font_path: Path) -> tuple[Image.Image, list[Box]]:
    """Draw one background. Returns the image and the bounding boxes of all text/band marks."""
    img = Image.new("RGB", (WIDTH, HEIGHT), spec.background)
    if spec.label is None:
        return img, []
    draw = ImageDraw.Draw(img)
    stroke_w = 10 if spec.stroke else 0
    pad_x, pad_y, edge = (50, 30, 14) if spec.band else (0, 0, 0)
    blocks = [(spec.label, c, spec.max_box) for c in spec.centers] + list(spec.extra)

    boxes: list[Box] = []
    for label, center, max_box in blocks:
        font = fit_font(
            font_path,
            label,
            max_box[0] - 2 * (stroke_w + pad_x),
            max_box[1] - 2 * (stroke_w + pad_y),
        )
        text_kw = dict(
            font=font, anchor="mm", align="center", spacing=int(font.size) // 8, stroke_width=stroke_w
        )
        text_box = draw.multiline_textbbox(center, label, **text_kw)
        mark = text_box
        if spec.band:
            # Rounded highlight band hugging the text.
            mark = (
                text_box[0] - pad_x,
                text_box[1] - pad_y,
                text_box[2] + pad_x,
                text_box[3] + pad_y,
            )
            draw.rounded_rectangle(
                mark,
                radius=36,
                fill=spec.band,
                outline=spec.band_edge,
                width=edge if spec.band_edge else 0,
            )
        draw.multiline_text(center, label, fill=spec.text, stroke_fill=spec.stroke, **text_kw)
        if mark[0] < 0 or mark[2] > WIDTH or mark[1] < 0 or mark[3] > HEIGHT:
            raise ValueError(f"{spec.name}: text/band clipped at {mark}")
        for other in boxes:
            if not (mark[2] <= other[0] or mark[0] >= other[2] or mark[3] <= other[1] or mark[1] >= other[3]):
                raise ValueError(f"{spec.name}: text blocks overlap: {mark} and {other}")
        boxes.append(mark)
    return img, boxes


def download_logo(url: str) -> Path:
    LOGO_DIR.mkdir(parents=True, exist_ok=True)
    dest = LOGO_DIR / Path(url.split("?")[0]).name
    req = urllib.request.Request(
        url, headers={"User-Agent": "Mozilla/5.0 (zoom-backgrounds script)"}
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            ctype = resp.headers.get("Content-Type", "")
            data = resp.read()
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Logo download failed from {url}: {exc}") from exc
    if not ctype.startswith("image/png"):
        raise RuntimeError(
            f"Logo download from {url} returned Content-Type {ctype!r}, expected image/png"
        )
    dest.write_bytes(data)
    logger.info("Downloaded logo (%d bytes) to %s", len(data), dest)
    return dest


def load_logo(path: Path) -> Image.Image:
    if not path.is_file():
        raise FileNotFoundError(f"Logo file not found: {path}")
    logo = Image.open(path)
    logo.load()
    logo = logo.convert("RGBA")
    scale = min(
        LOGO_MAX_W / logo.width, LOGO_MAX_H / logo.height, 1.0
    )  # downscale only, never upscale
    if scale < 1.0:
        new_size = (round(logo.width * scale), round(logo.height * scale))
        logo = logo.resize(
            new_size, Image.Resampling.LANCZOS
        )  # uniform scale: aspect ratio kept
    if max(logo.width, logo.height) < LOGO_MIN_PX:
        raise ValueError(
            f"Logo {path} is {logo.size}, below the brand minimum of {LOGO_MIN_PX} px"
        )
    logger.info("Logo %s placed at %dx%d px", path.name, logo.width, logo.height)
    return logo


def add_logo_badge(
    img: Image.Image, logo: Image.Image, marks: list[Box]
) -> Image.Image:
    """Paste the unmodified logo on a white rounded badge in the top-left corner."""
    pad = max(24, logo.height // 3)  # clear space around the mark, inside the badge
    badge = (
        BADGE_MARGIN,
        BADGE_MARGIN,
        BADGE_MARGIN + logo.width + 2 * pad,
        BADGE_MARGIN + logo.height + 2 * pad,
    )
    for m in marks:
        if not (badge[2] <= m[0] or badge[0] >= m[2] or badge[3] <= m[1] or badge[1] >= m[3]):
            raise ValueError(
                f"Logo badge {badge} would overlap the text/band {m}; brand rules forbid overlapping copy"
            )
    out = img.convert("RGBA")
    ImageDraw.Draw(out).rounded_rectangle(badge, radius=BADGE_RADIUS, fill="#ffffff")
    out.alpha_composite(logo, (badge[0] + pad, badge[1] + pad))
    return out.convert("RGB")


def main() -> None:
    logging.basicConfig(
        level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s"
    )
    args = parse_args()
    start = time.monotonic()

    font_path = find_font()
    logger.info("Font: %s", font_path)

    logo = None
    if args.with_logo:
        logo_path = args.logo_file if args.logo_file else download_logo(args.logo_url)
        logo = load_logo(logo_path)
        WITH_LOGO_DIR.mkdir(parents=True, exist_ok=True)
    elif args.logo_file:
        raise ValueError("--logo-file only makes sense together with --with-logo")

    NO_LOGO_DIR.mkdir(parents=True, exist_ok=True)
    written = 0
    for spec in SPECS:
        img, marks = render(spec, font_path)
        out = NO_LOGO_DIR / f"{spec.name}.png"
        img.save(out, optimize=True)
        written += 1
        logger.info("Wrote %s", out.relative_to(HERE.parent))
        if logo is not None:
            out_logo = WITH_LOGO_DIR / f"{spec.name}.png"
            add_logo_badge(img, logo, marks).save(out_logo, optimize=True)
            written += 1
            logger.info("Wrote %s", out_logo.relative_to(HERE.parent))

    minutes, seconds = divmod(time.monotonic() - start, 60)
    logger.info("Done: %d images in %dm %.1fs", written, minutes, seconds)


if __name__ == "__main__":
    main()
