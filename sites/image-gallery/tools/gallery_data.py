"""Shared helpers for the image-gallery tools.

Used by generate_demo_images.py and build_images.py:

- the images.json format and its validation (mirrors gallery.js in the page),
- metadata-free WebP output with a check of the written RIFF chunks,
- atomic file writes,
- the static <noscript> grid in index.html, so the gallery works without JavaScript.

Standard library plus Pillow.
"""

from __future__ import annotations

import contextlib
import html
import io
import json
import os
import re
import struct
import tempfile
from pathlib import Path

SITE_DIR = Path(__file__).resolve().parent.parent
DATA_NAME = "images.json"
INDEX_NAME = "index.html"
IMG_DIRNAME = "img"

DATA_VERSION = 1
LARGE_MAX = 1600  # longest side of the large version, in pixels
THUMB_MAX = 480  # longest side of the thumbnail
LARGE_QUALITY = 80
THUMB_QUALITY = 76
MAX_ENTRIES = 1000
MAX_TEXT = 400
MAX_SIDE = 20000

PLACEHOLDER_ALT = "TODO: describe this photo"
DEFAULT_CATEGORY = "uncategorized"

ID_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$")
CATEGORY_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$")
SRC_RE = re.compile(r"^img/[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.(?:webp|avif|jpe?g|png)$")
COLOR_RE = re.compile(r"^#[0-9a-f]{6}$")

STATIC_START = "<!-- gallery:static:start -->"
STATIC_END = "<!-- gallery:static:end -->"

# RIFF chunks a WebP image needs. Anything else (EXIF, XMP, ICCP, ...) is metadata.
IMAGE_CHUNKS = {"VP8 ", "VP8L", "VP8X", "ALPH"}
# VP8X feature flags (WebP container spec): ICC profile, EXIF and XMP present.
VP8X_ICC, VP8X_EXIF, VP8X_XMP = 0x20, 0x08, 0x04


class GalleryError(Exception):
    """Invalid gallery data or a file the tools refuse to write."""


# ---------------------------------------------------------------------------
# images.json
# ---------------------------------------------------------------------------


def _size_errors(name: str, value: object) -> list[str]:
    if not isinstance(value, dict):
        return [f"'{name}' must be an object with src, width and height"]
    errors = []
    src = value.get("src")
    if not isinstance(src, str) or not SRC_RE.match(src):
        errors.append(f"'{name}.src' must be a file name inside img/ (got {src!r})")
    for key in ("width", "height"):
        v = value.get(key)
        if not isinstance(v, int) or isinstance(v, bool) or not 1 <= v <= MAX_SIDE:
            errors.append(f"'{name}.{key}' must be an integer from 1 to {MAX_SIDE}")
    return errors


def entry_errors(entry: object) -> list[str]:
    """Return the problems with one images.json entry (empty when valid)."""
    if not isinstance(entry, dict):
        return ["entry must be an object"]
    errors = []
    if not isinstance(entry.get("id"), str) or not ID_RE.match(entry["id"]):
        errors.append("'id' must be lowercase a-z, 0-9 and '-', 1-64 characters")
    if not isinstance(entry.get("category"), str) or not CATEGORY_RE.match(entry["category"]):
        errors.append("'category' must be lowercase a-z, 0-9 and '-', 1-32 characters")
    alt = entry.get("alt")
    if not isinstance(alt, str) or not alt.strip() or len(alt) > MAX_TEXT:
        errors.append(f"'alt' must be non-empty text of at most {MAX_TEXT} characters")
    caption = entry.get("caption", "")
    if not isinstance(caption, str) or len(caption) > MAX_TEXT:
        errors.append(f"'caption' must be text of at most {MAX_TEXT} characters")
    if "color" in entry and (not isinstance(entry["color"], str) or not COLOR_RE.match(entry["color"])):
        errors.append("'color' must look like #a1b2c3")
    errors += _size_errors("large", entry.get("large"))
    errors += _size_errors("thumb", entry.get("thumb"))
    return errors


def validate_gallery(data: object) -> list[str]:
    if not isinstance(data, dict):
        return ["top level must be an object"]
    if data.get("version") != DATA_VERSION:
        return [f"'version' must be {DATA_VERSION}"]
    images = data.get("images")
    if not isinstance(images, list):
        return ["'images' must be a list"]
    if len(images) > MAX_ENTRIES:
        return [f"more than {MAX_ENTRIES} images"]
    errors = []
    seen = set()
    for i, entry in enumerate(images):
        label = entry.get("id") if isinstance(entry, dict) and isinstance(entry.get("id"), str) else f"#{i}"
        errors += [f"images[{i}] ({label}): {e}" for e in entry_errors(entry)]
        if isinstance(entry, dict) and entry.get("id") in seen:
            errors.append(f"images[{i}]: duplicate id {entry['id']!r}")
        if isinstance(entry, dict):
            seen.add(entry.get("id"))
    return errors


def empty_gallery() -> dict:
    return {"version": DATA_VERSION, "images": []}


def load_gallery(path: Path, missing_ok: bool = False) -> dict:
    """Read and validate images.json. Raises GalleryError; never returns partial data."""
    try:
        raw = path.read_text(encoding="utf-8")
    except FileNotFoundError:
        if missing_ok:
            return empty_gallery()
        raise GalleryError(f"{path} does not exist") from None
    except (OSError, UnicodeDecodeError) as exc:
        raise GalleryError(f"cannot read {path}: {exc}") from None
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise GalleryError(f"{path} is not valid JSON: {exc}") from None
    errors = validate_gallery(data)
    if errors:
        raise GalleryError(f"{path} is invalid:\n  " + "\n  ".join(errors))
    return data


def dumps_gallery(data: dict) -> str:
    return json.dumps(data, indent=2, ensure_ascii=False) + "\n"


def make_entry(image_id: str, category: str, alt: str, caption: str,
               large: tuple[int, int], thumb: tuple[int, int], color: str | None = None) -> dict:
    large_src, thumb_src = file_names(image_id)
    entry = {
        "id": image_id,
        "category": category,
        "alt": alt,
        "caption": caption,
        "large": {"src": large_src, "width": large[0], "height": large[1]},
        "thumb": {"src": thumb_src, "width": thumb[0], "height": thumb[1]},
    }
    if color:
        entry["color"] = color
    return entry


def file_names(image_id: str) -> tuple[str, str]:
    """Paths of the large and thumbnail files, relative to the site folder."""
    return f"{IMG_DIRNAME}/{image_id}-large.webp", f"{IMG_DIRNAME}/{image_id}-thumb.webp"


def fit_within(size: tuple[int, int], max_side: int) -> tuple[int, int]:
    """Scale (width, height) down so the longest side is at most max_side. Never upscales."""
    w, h = size
    scale = min(1.0, max_side / max(w, h))
    return max(1, round(w * scale)), max(1, round(h * scale))


# ---------------------------------------------------------------------------
# Files
# ---------------------------------------------------------------------------


def write_atomic(path: Path, data: bytes) -> None:
    """Write via a temporary file in the same folder, then rename over the target."""
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as fh:
            fh.write(data)
            fh.flush()
            os.fsync(fh.fileno())
        os.chmod(tmp, 0o644)
        os.replace(tmp, path)
    except BaseException:
        with contextlib.suppress(OSError):
            os.unlink(tmp)
        raise



def riff_chunks(data: bytes) -> list[tuple[str, bytes]]:
    """Split a WebP file into its top-level RIFF chunks: [(fourcc, payload), ...]."""
    if len(data) < 12 or data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        raise GalleryError("not a RIFF/WebP file")
    end = min(len(data), 8 + struct.unpack("<I", data[4:8])[0])
    chunks = []
    pos = 12
    while pos + 8 <= end:
        fourcc = data[pos:pos + 4].decode("latin-1")
        size = struct.unpack("<I", data[pos + 4:pos + 8])[0]
        payload = data[pos + 8:pos + 8 + size]
        chunks.append((fourcc, payload))
        pos += 8 + size + (size & 1)  # chunks are padded to an even size
    return chunks


def webp_metadata_problems(data: bytes) -> list[str]:
    """Return why a WebP file still carries metadata (empty when it is clean)."""
    problems = []
    for fourcc, payload in riff_chunks(data):
        if fourcc not in IMAGE_CHUNKS:
            problems.append(f"metadata chunk {fourcc!r}")
        elif fourcc == "VP8X" and payload:
            flags = payload[0]
            for bit, name in ((VP8X_ICC, "ICC"), (VP8X_EXIF, "EXIF"), (VP8X_XMP, "XMP")):
                if flags & bit:
                    problems.append(f"VP8X flag says {name} is present")
    return problems


def save_webp(img, path: Path, quality: int) -> int:
    """Encode img as WebP without any metadata, verify that, and write it atomically.

    Returns the number of bytes written. Pass a freshly built image (no .info).
    """
    buf = io.BytesIO()
    # No exif/icc_profile/xmp arguments: Pillow then writes none of them.
    img.save(buf, "WEBP", quality=quality, method=6)
    data = buf.getvalue()
    problems = webp_metadata_problems(data)
    if problems:
        raise GalleryError(f"refusing to write {path.name}: {', '.join(problems)}")
    write_atomic(path, data)
    return len(data)


def average_color(img) -> str:
    """Hex colour of the image's average, used as the tile's placeholder while loading."""
    r, g, b = img.convert("RGB").resize((1, 1), resample=4).getpixel((0, 0))  # 4 = BOX
    return f"#{r:02x}{g:02x}{b:02x}"


# ---------------------------------------------------------------------------
# Static fallback in index.html
# ---------------------------------------------------------------------------


def render_static_items(images: list[dict], indent: str) -> str:
    lines = []
    for image in images:
        e = lambda s: html.escape(str(s), quote=True)  # noqa: E731
        thumb, large = image["thumb"], image["large"]
        lines.append(
            f'{indent}<li class="tile"><a class="thumb" href="{e(large["src"])}">'
            f'<img src="{e(thumb["src"])}" width="{thumb["width"]}" height="{thumb["height"]}" '
            f'alt="{e(image["alt"])}" loading="lazy" decoding="async"></a></li>'
        )
    return "\n".join(lines)


def update_static_html(index_path: Path, images: list[dict]) -> bool:
    """Rewrite the static grid between the marker comments. Returns False if no markers."""
    text = index_path.read_text(encoding="utf-8")
    start = text.find(STATIC_START)
    end = text.find(STATIC_END)
    if start < 0 or end < start:
        return False
    line_start = text.rfind("\n", 0, start) + 1
    indent = text[line_start:start]
    body = render_static_items(images, indent)
    new = text[:start + len(STATIC_START)] + "\n" + body + "\n" + indent + text[end:]
    if new != text:
        write_atomic(index_path, new.encode("utf-8"))
    return True
