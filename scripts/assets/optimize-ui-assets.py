#!/usr/bin/env python3
"""Optimize selected CC0 / CC BY UI art into apps/web/public/assets/.

Sources live under assets/source/external/ (staged, not served):
  - kenney/fantasy-ui-borders (CC0) -> ui/frames + ui/dividers (9-slice webp)
  - opengameart/flare-windows (CC0) -> tokens/grain-night.webp
  - opengameart/spooky-backgrounds (CC0) -> ui/backdrops/*.webp
  - game-icons (CC BY 3.0) -> icons/ui/*.svg + manifest.json

Usage:
  python scripts/assets/optimize-ui-assets.py
  python scripts/assets/optimize-ui-assets.py --check
"""
from __future__ import annotations

import argparse
import json
import pathlib
import re
import sys

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
SRC = ROOT / "assets" / "source" / "external"
PUBLIC = ROOT / "apps" / "web" / "public" / "assets"
CHECK = "--check" in sys.argv

FRAME_NUMBERS = ["000", "001", "004", "005", "006", "012", "019", "027", "028", "030"]
DIVIDER_NUMBERS = ["000", "001", "002", "003", "004", "005"]

GAME_ICON_AUTHORS = {
    "lorc": ("Lorc", "http://lorcblog.blogspot.com"),
    "delapouite": ("Delapouite", "http://delapouite.com"),
    "darkzaitzev": ("DarkZaitzev", "http://darkzaitzev.deviantart.com"),
    "caro-asercion": ("Caro Asercion", "https://game-icons.net"),
    "cathelineau": ("Cathelineau", "https://game-icons.net"),
    "carl-olsen": ("Carl Olsen", "https://twitter.com/unstoppableCarl"),
    "skoll": ("Skoll", "https://game-icons.net"),
}


def rel(path: pathlib.Path) -> str:
    return path.relative_to(ROOT).as_posix()


def ensure_webp(src: pathlib.Path, dest: pathlib.Path, *, quality: int = 80,
                lossless: bool = False, resize: tuple[int, int] | None = None) -> tuple[int, int]:
    dest.parent.mkdir(parents=True, exist_ok=True)
    im = Image.open(src)
    if im.mode not in ("RGB", "RGBA"):
        im = im.convert("RGBA" if "A" in im.getbands() or "transparency" in im.info else "RGB")
    if resize and im.size != resize:
        im = im.resize(resize, Image.Resampling.LANCZOS)
    if CHECK and dest.exists():
        return dest.stat().st_size, im.size[0]
    kwargs = {"lossless": True, "method": 6} if lossless else {"quality": quality, "method": 6}
    im.save(dest, "WEBP", **kwargs)
    return dest.stat().st_size, im.size[0]


def strip_svg_background(text: str) -> str:
    # game-icons SVGs ship a black background path plus white foreground paths.
    text = re.sub(r'<path d="M0 0h512v512H0z"\s*/>', '', text)
    text = text.replace('fill="#fff"', 'fill="#000"')
    return text.strip()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    parser.parse_args()

    total = 0
    report: list[str] = []

    # 1) Kenney 9-slice frame borders (lossless webp keeps alpha edges crisp).
    for number in FRAME_NUMBERS:
        src = SRC / "kenney" / "fantasy-ui-borders" / "PNG" / "Double" / "Panel" / f"panel-{number}.png"
        dest = PUBLIC / "ui" / "frames" / f"kenney-frame-{number}.webp"
        if not src.exists():
            print(f"missing: {rel(src)}")
            continue
        size, _ = ensure_webp(src, dest, lossless=True)
        total += size
        report.append(f"ui/frames/{dest.name:28s} {size / 1024:6.1f} KB")

    # 2) Kenney dividers.
    for number in DIVIDER_NUMBERS:
        src = SRC / "kenney" / "fantasy-ui-borders" / "PNG" / "Double" / "Divider" / f"divider-{number}.png"
        dest = PUBLIC / "ui" / "dividers" / f"kenney-divider-{number}.webp"
        if not src.exists():
            print(f"missing: {rel(src)}")
            continue
        size, _ = ensure_webp(src, dest, lossless=True)
        total += size
        report.append(f"ui/dividers/{dest.name:26s} {size / 1024:6.1f} KB")

    # 3) Subtle night-stone grain overlay.
    grain_src = SRC / "opengameart" / "flare-windows" / "tekstuur_1.png"
    if grain_src.exists():
        dest = PUBLIC / "tokens" / "grain-night.webp"
        size, _ = ensure_webp(grain_src, dest, quality=66, resize=(512, 512))
        total += size
        report.append(f"tokens/{dest.name:33s} {size / 1024:6.1f} KB")

    # 4) Two atmospheric backdrop candidates for the host stage.
    backdrops = [
        ("opengameart/spooky-backgrounds/skullmoon.png", "skullmoon.webp", 960, 72),
        ("opengameart/spooky-backgrounds/greenmist.png", "greenmist.webp", 1280, 70),
    ]
    for rel_src, name, width, quality in backdrops:
        src = SRC / rel_src
        if not src.exists():
            continue
        im = Image.open(src)
        height = round(im.height * width / im.width)
        dest = PUBLIC / "ui" / "backdrops" / name
        size, _ = ensure_webp(src, dest, quality=quality, resize=(width, height))
        total += size
        report.append(f"ui/backdrops/{name:27s} {size / 1024:6.1f} KB")

    # 5) game-icons silhouette SVGs (use as CSS mask-image + currentColor).
    icon_src_root = SRC / "game-icons" / "icons"
    icons: list[dict[str, str]] = []
    if icon_src_root.exists():
        out_dir = PUBLIC / "icons" / "ui"
        out_dir.mkdir(parents=True, exist_ok=True)
        for svg in sorted(icon_src_root.rglob("*.svg")):
            author_slug = svg.parent.name
            slug = svg.stem
            author_name, author_url = GAME_ICON_AUTHORS.get(author_slug, (author_slug, "https://game-icons.net"))
            dest = out_dir / f"{slug}.svg"
            if not CHECK or not dest.exists():
                dest.write_text(strip_svg_background(svg.read_text("utf-8")), encoding="utf-8")
            total += dest.stat().st_size
            icons.append({
                "slug": slug,
                "file": f"icons/ui/{slug}.svg",
                "source": f"https://game-icons.net/1x1/{author_slug}/{slug}.html",
                "author": author_name,
                "authorUrl": author_url,
                "license": "CC-BY-3.0",
            })
        (out_dir / "LICENSE.txt").write_bytes((SRC / "game-icons" / "license.txt").read_bytes())
        manifest = {
            "note": "Icons made by the listed authors. Available on https://game-icons.net (CC BY 3.0).",
            "icons": icons,
        }
        (out_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        report.append(f"icons/ui/{len(icons)} SVGs incl. manifest + LICENSE")

    for line in report:
        print("  " + line)
    print(f"total optimized UI assets: {total / 1024:.1f} KB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
