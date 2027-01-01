#!/usr/bin/env python3
"""Subset self-hosted UI fonts to the characters the product actually uses.

Sources live in assets/source/external/fonts/<family>/ and are not served.
Output goes to apps/web/public/assets/fonts/*.woff2 together with OFL texts.
Re-run after adding new UI copy so newly used glyphs do not fall back.

Usage:
  python scripts/assets/subset-fonts.py            # subset everything
  python scripts/assets/subset-fonts.py --check    # report sizes without writing
"""
from __future__ import annotations

import argparse
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
SRC_ROOT = ROOT / "assets" / "source" / "external" / "fonts"
OUT_ROOT = ROOT / "apps" / "web" / "public" / "assets" / "fonts"
CHARSET_TMP = ROOT / ".font-charset.txt"

# Collect every character that may be rendered by the app plus the wiki so
# titles / role names / rule terms are covered when they reach the UI.
TEXT_ROOTS = [
    "apps/web/src",
    "apps/web/index.html",
    "packages/shared/src",
    "docs/wiki",
    "docs/role-research.md",
    "docs/ui-ux-audit.md",
    "docs/ui-ux-issue-register.md",
]
EXTRA_PUNCT = "，。、；：？！“”‘’（）《》【】—…·「」『』～￥×÷≥≤■□●○◆◇★☆→←↑↓"

FONTS = [
    # (source relpath, output name, kind)
    ("cinzel/Cinzel[wght].ttf", "cinzel-latin.woff2", "latin"),
    ("cormorant-garamond/CormorantGaramond[wght].ttf", "cormorant-garamond-latin.woff2", "latin"),
    ("metamorphous/Metamorphous-Regular.ttf", "metamorphous-latin.woff2", "latin"),
    ("noto-serif-sc/NotoSerifSC[wght].ttf", "noto-serif-sc-ui.woff2", "cjk"),
    ("zcool-xiaowei/ZCOOLXiaoWei-Regular.ttf", "zcool-xiaowei-ui.woff2", "cjk"),
    ("ma-shan-zheng/MaShanZheng-Regular.ttf", "ma-shan-zheng-ui.woff2", "cjk"),
    ("lxgw-wenkai/LXGWWenKai-Regular.ttf", "lxgw-wenkai-ui.woff2", "cjk"),
]
LICENSES = [
    ("cinzel/OFL.txt", "OFL-Cinzel.txt"),
    ("cormorant-garamond/OFL.txt", "OFL-CormorantGaramond.txt"),
    ("metamorphous/OFL.txt", "OFL-Metamorphous.txt"),
    ("zcool-xiaowei/OFL.txt", "OFL-ZCOOLXiaoWei.txt"),
    ("ma-shan-zheng/OFL.txt", "OFL-MaShanZheng.txt"),
    ("noto-serif-sc/OFL.txt", "OFL-NotoSerifSC.txt"),
    ("lxgw-wenkai/OFL.txt", "OFL-LXGWWenKai.txt"),
]


def collect_chars() -> str:
    chars: set[str] = set(chr(c) for c in range(0x20, 0x7F))
    chars.update(EXTRA_PUNCT)
    chars.update("0123456789٠١٢٣٤٥٦٧٨٩")
    for rel in TEXT_ROOTS:
        path = ROOT / rel
        files = [path] if path.is_file() else [
            p for p in path.rglob("*") if p.suffix in {".ts", ".tsx", ".css", ".md", ".html"}
        ]
        for file in files:
            try:
                text = file.read_text("utf-8", errors="ignore")
            except OSError:
                continue
            for ch in text:
                if ch == "\n":
                    continue
                if "\u4e00" <= ch <= "\u9fff" or ch in EXTRA_PUNCT or 0x20 <= ord(ch) < 0x7F:
                    chars.add(ch)
    return "".join(sorted(chars))


def run_subset(src: pathlib.Path, out: pathlib.Path, kind: str, charset_file: pathlib.Path) -> None:
    cmd = [
        sys.executable, "-m", "fontTools.subset", str(src),
        f"--text-file={charset_file}",
        f"--output-file={out}",
        "--flavor=woff2",
        "--layout-features=*",
        "--no-hinting",
        "--desubroutinize",
    ]
    if kind == "cjk":
        # Keep full CJK vertical/width features only where cheap; drop rare ones.
        cmd.append("--drop-tables+=DSIG")
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="report sizes only")
    args = parser.parse_args()

    charset = collect_chars()
    CHARSET_TMP.write_text(charset, encoding="utf-8")
    print(f"charset: {len(charset)} characters")

    OUT_ROOT.mkdir(parents=True, exist_ok=True)
    (OUT_ROOT / "licenses").mkdir(parents=True, exist_ok=True)
    total = 0
    for rel, name, kind in FONTS:
        src = SRC_ROOT / rel
        if not src.exists():
            print(f"missing source: {src}")
            continue
        out = OUT_ROOT / name
        if args.check and out.exists():
            size = out.stat().st_size
        else:
            run_subset(src, out, kind, CHARSET_TMP)
            size = out.stat().st_size
        total += size
        print(f"  {name:34s} {size / 1024:7.1f} KB")
    for rel, name in LICENSES:
        src = SRC_ROOT / rel
        if src.exists():
            (OUT_ROOT / "licenses" / name).write_bytes(src.read_bytes())
    CHARSET_TMP.unlink(missing_ok=True)
    print(f"total: {total / 1024:.1f} KB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
