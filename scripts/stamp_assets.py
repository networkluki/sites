#!/usr/bin/env python3
"""Stamp a version token on the stylesheet and script URLs of the sites that share sites/_kit/.

The published site sits behind a cache that lets browsers keep CSS and JavaScript for hours,
including a "404 Not Found" answer. A token made from the file's content gives every version of
a file its own address, so a change (or a file that was missing and now exists) is fetched at
once instead of when the cached copy expires.

    python3 scripts/stamp_assets.py --write    rewrite the HTML files
    python3 scripts/stamp_assets.py            check only; exit 1 if a token is missing or stale

Only sites that load something from ../_kit/ are handled: sites with their own tests stamp their
files with their own tests/version.mjs. Only href/src attributes that point at a local .css or
.js file are changed; nothing else in the HTML is touched.
"""
from __future__ import annotations

import argparse
import hashlib
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
SITES = REPO / "sites"
ATTR = re.compile(r'''(?P<attr>\b(?:href|src))="(?P<url>[^"#?]+\.(?:css|js))(?:\?v=[0-9a-f]{10})?"''')
TOKEN_BYTES = 10


def token(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:TOKEN_BYTES]


def kit_sites() -> list[Path]:
    """Site folders whose index.html loads a file from the shared kit."""
    out = []
    for folder in sorted(p for p in SITES.iterdir() if p.is_dir() and not p.name.startswith((".", "_"))):
        index = folder / "index.html"
        if index.is_file() and "../_kit/" in index.read_text(encoding="utf-8", errors="replace"):
            out.append(folder)
    return out


def stamp(html: Path) -> tuple[str, str]:
    """Returns (current text, text with every local .css/.js reference stamped)."""
    text = html.read_text(encoding="utf-8")

    def replace(match: re.Match[str]) -> str:
        url = match.group("url")
        if re.match(r"^[a-z][a-z0-9+.-]*:|^//|^/", url):
            return match.group(0)  # another host or a root-relative URL: not ours to stamp
        target = (html.parent / url).resolve()
        if not target.is_file() or REPO not in target.parents:
            return match.group(0)
        return f'{match.group("attr")}="{url}?v={token(target)}"'

    return text, ATTR.sub(replace, text)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--write", action="store_true", help="rewrite the HTML files instead of only checking")
    args = parser.parse_args(argv)
    stale = []
    files = 0
    for folder in kit_sites():
        for html in sorted(folder.rglob("*.html")):
            files += 1
            before, after = stamp(html)
            if before == after:
                continue
            stale.append(html.relative_to(REPO))
            if args.write:
                html.write_text(after, encoding="utf-8")
    if args.write:
        print(f"stamped {len(stale)} of {files} HTML file(s)")
        return 0
    if stale:
        print(f"{len(stale)} HTML file(s) have a missing or stale version token; run: python3 scripts/stamp_assets.py --write", file=sys.stderr)
        for path in stale[:20]:
            print(f"  {path}", file=sys.stderr)
        return 1
    print(f"OK: {files} HTML file(s) carry current version tokens")
    return 0


if __name__ == "__main__":
    sys.exit(main())
