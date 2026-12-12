#!/usr/bin/env python3
"""Add your own photos to the gallery.

Reads JPEG, PNG and WebP files from originals/ (next to index.html; ignored by
git, so raw photos never get committed) and for each one:

1. checks it: real image content (not just the extension), at most 50 MB and
   50 megapixels (decompression-bomb guard), at least 16 px, not animated;
2. applies the EXIF orientation, so portrait photos stand upright;
3. converts the colours to sRGB if the file has an ICC profile, then drops the
   profile (decision: no metadata at all in the output, and sRGB pixels look
   right without a profile);
4. copies only the pixels into a fresh image, so ALL metadata is left behind:
   EXIF (camera, date, GPS position), XMP, IPTC, ICC, comments;
5. writes img/<id>-large.webp (longest side 1600 px) and img/<id>-thumb.webp
   (480 px), and verifies that the written files contain no metadata chunks;
6. merges the pictures into images.json: files already listed (same id, which
   is the file name as a slug) keep their alt text, caption and category; new
   ones get a placeholder alt text that you must replace.

images.json and index.html (the no-JavaScript fallback grid) are written
atomically, and only after every photo has been processed.

Usage:
    python3 tools/build_images.py
    python3 tools/build_images.py --category travel
    python3 tools/build_images.py --site-dir /path/to/copy --originals /path/to/photos

Requires Python 3.9+ and Pillow with WebP support.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import re
import sys
import unicodedata
import warnings
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

import gallery_data as gd

try:
    from PIL import ImageCms
except ImportError:  # Pillow built without LittleCMS
    ImageCms = None

ALLOWED_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_FILE_BYTES = 50 * 1024 * 1024
MAX_PIXELS = 50_000_000
MIN_SIDE = 16
MAX_ASPECT = 10


class Skip(Exception):
    """Not an image we handle (wrong type, hidden file, folder): reported, not an error."""


class Refuse(Exception):
    """An image file we will not process (too large, corrupt, animated...): an error."""


@dataclass
class Result:
    image_id: str
    large: tuple[int, int]
    thumb: tuple[int, int]
    color: str
    notes: list[str]


def slugify(stem: str) -> str:
    text = unicodedata.normalize("NFKD", stem).encode("ascii", "ignore").decode("ascii").lower()
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return text[:48].strip("-")


def unique_id(path: Path, taken: set[str]) -> str:
    base = slugify(path.stem) or "photo-" + hashlib.sha256(path.name.encode("utf-8")).hexdigest()[:8]
    candidate, n = base, 2
    while candidate in taken:
        candidate = f"{base}-{n}"
        n += 1
    return candidate


def open_checked(path: Path) -> Image.Image:
    """Open an image after the cheap checks; raises Skip or Refuse."""
    if path.name.startswith("."):
        raise Skip("hidden file")
    if path.is_symlink():
        raise Skip("symbolic link (copy the file instead)")
    if not path.is_file():
        raise Skip("not a regular file")
    if path.suffix.lower() not in ALLOWED_SUFFIXES:
        raise Skip(f"not a JPEG, PNG or WebP file ({path.suffix or 'no extension'})")
    size = path.stat().st_size
    if size > MAX_FILE_BYTES:
        raise Refuse(f"file is {size / 1e6:.0f} MB; the limit is {MAX_FILE_BYTES // 1024 // 1024} MB")
    try:
        img = Image.open(path)  # reads the header only
    except (Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise Refuse(f"refused as a possible decompression bomb: {exc}") from None
    except UnidentifiedImageError:
        raise Refuse("not a readable image (the content does not match a known format)") from None
    except OSError as exc:
        raise Refuse(f"cannot open: {exc}") from None
    if img.format not in ALLOWED_FORMATS:
        img.close()
        raise Refuse(f"content is {img.format}, not JPEG, PNG or WebP")
    w, h = img.size
    if w * h > MAX_PIXELS:
        img.close()
        raise Refuse(f"{w}x{h} is more than {MAX_PIXELS // 1_000_000} megapixels")
    if min(w, h) < MIN_SIDE:
        img.close()
        raise Refuse(f"{w}x{h} is too small (minimum {MIN_SIDE} px per side)")
    if max(w, h) / min(w, h) > MAX_ASPECT:
        img.close()
        raise Refuse(f"{w}x{h} is narrower than 1:{MAX_ASPECT}")
    if getattr(img, "n_frames", 1) > 1:
        img.close()
        raise Refuse("animated images are not supported")
    return img


def to_rgb_modes(img: Image.Image) -> Image.Image:
    """Return an RGB or RGBA image (keeps transparency)."""
    if img.mode in ("RGB", "RGBA"):
        return img
    if img.mode in ("I;16", "I;16B", "I;16L", "I;16N", "I", "F"):
        return img.convert("I").point(lambda v: v * (1 / 256)).convert("L").convert("RGB")
    has_alpha = img.mode in ("LA", "La", "PA", "RGBa") or (img.mode == "P" and "transparency" in img.info)
    return img.convert("RGBA" if has_alpha else "RGB")


def to_srgb(img: Image.Image, icc: bytes | None, notes: list[str]) -> Image.Image:
    """Convert pixels from the embedded ICC profile to sRGB (the profile itself is dropped later)."""
    if not icc:
        return to_rgb_modes(img)
    if ImageCms is None:
        notes.append("Pillow has no colour management; dropped the ICC profile without converting")
        return to_rgb_modes(img)
    if img.mode not in ("RGB", "RGBA", "CMYK", "L"):
        img = to_rgb_modes(img)
    try:
        source = ImageCms.ImageCmsProfile(io.BytesIO(icc))
        target = ImageCms.createProfile("sRGB")
        out_mode = "RGBA" if img.mode == "RGBA" else "RGB"
        converted = ImageCms.profileToProfile(img, source, target, outputMode=out_mode)
    except (ImageCms.PyCMSError, OSError, ValueError, TypeError) as exc:
        notes.append(f"could not convert the colour profile ({exc}); colours may look slightly off")
        return to_rgb_modes(img)
    return to_rgb_modes(converted)


def pixels_only(img: Image.Image) -> Image.Image:
    """A brand-new image holding only the pixel data: no EXIF, XMP, ICC or other info."""
    return Image.frombytes(img.mode, img.size, img.tobytes())


def process(path: Path, image_id: str, img_dir: Path) -> Result:
    notes: list[str] = []
    with open_checked(path) as img:
        icc = img.info.get("icc_profile")
        try:
            img.load()
            upright = ImageOps.exif_transpose(img)  # applies the Orientation tag
            clean = pixels_only(to_srgb(upright, icc, notes))
        except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
            raise Refuse(f"cannot decode: {exc}") from None
    large_size = gd.fit_within(clean.size, gd.LARGE_MAX)
    thumb_size = gd.fit_within(clean.size, gd.THUMB_MAX)
    large = pixels_only(clean.resize(large_size, Image.LANCZOS, reducing_gap=3.0) if large_size != clean.size else clean)
    thumb = pixels_only(clean.resize(thumb_size, Image.LANCZOS, reducing_gap=3.0))
    large_src, thumb_src = gd.file_names(image_id)
    gd.save_webp(large, img_dir.parent / large_src, gd.LARGE_QUALITY)
    gd.save_webp(thumb, img_dir.parent / thumb_src, gd.THUMB_QUALITY)
    if large_size == clean.size and max(clean.size) < gd.LARGE_MAX:
        notes.append(f"smaller than {gd.LARGE_MAX} px, kept at {clean.size[0]}x{clean.size[1]}")
    return Result(image_id, large.size, thumb.size, gd.average_color(thumb), notes)


def merge(existing: list[dict], results: list[Result], category: str) -> tuple[list[dict], list[str]]:
    """Update listed entries (keeping alt, caption, category) and append new ones."""
    by_id = {r.image_id: r for r in results}
    merged, seen = [], set()
    for entry in existing:
        r = by_id.get(entry["id"])
        if r:
            entry = gd.make_entry(entry["id"], entry["category"], entry["alt"], entry.get("caption", ""), r.large, r.thumb, r.color)
        merged.append(entry)
        seen.add(entry["id"])
    new_ids = []
    for r in results:
        if r.image_id not in seen:
            merged.append(gd.make_entry(r.image_id, category, gd.PLACEHOLDER_ALT, "", r.large, r.thumb, r.color))
            new_ids.append(r.image_id)
    return merged, new_ids


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Convert your photos in originals/ into gallery images without metadata.")
    parser.add_argument("--site-dir", type=Path, default=gd.SITE_DIR, help="site folder (default: the folder above tools/)")
    parser.add_argument("--originals", type=Path, help="folder with your photos (default: <site-dir>/originals)")
    parser.add_argument("--category", default=gd.DEFAULT_CATEGORY, help=f"category for new pictures (default: {gd.DEFAULT_CATEGORY})")
    args = parser.parse_args(argv)

    if not gd.CATEGORY_RE.match(args.category):
        parser.error("--category must be lowercase a-z, 0-9 and '-', 1-32 characters")
    site_dir = args.site_dir.resolve()
    originals = (args.originals or site_dir / "originals").resolve()
    img_dir = site_dir / gd.IMG_DIRNAME
    data_path = site_dir / gd.DATA_NAME
    if not originals.is_dir():
        print(f"error: {originals} does not exist; create it and put your photos there", file=sys.stderr)
        return 1

    # Pillow warns above MAX_IMAGE_PIXELS and raises above twice that; make both an error.
    Image.MAX_IMAGE_PIXELS = MAX_PIXELS
    warnings.simplefilter("error", Image.DecompressionBombWarning)

    try:
        data = gd.load_gallery(data_path, missing_ok=True)  # fail before touching any file
    except gd.GalleryError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1

    results: list[Result] = []
    taken: set[str] = set()
    refused = 0
    for path in sorted(originals.iterdir()):
        image_id = unique_id(path, taken)
        try:
            result = process(path, image_id, img_dir)
        except Skip as exc:
            print(f"skip    {path.name}: {exc}")
            continue
        except (Refuse, gd.GalleryError) as exc:
            print(f"REFUSED {path.name}: {exc}", file=sys.stderr)
            refused += 1
            continue
        taken.add(image_id)
        results.append(result)
        extra = f" ({'; '.join(result.notes)})" if result.notes else ""
        print(f"ok      {path.name} -> {image_id}  {result.large[0]}x{result.large[1]} + thumb {result.thumb[0]}x{result.thumb[1]}{extra}")

    merged = data["images"]
    if results:
        merged, new_ids = merge(data["images"], results, args.category)
        out = {"version": gd.DATA_VERSION, "images": merged}
        errors = gd.validate_gallery(out)
        if errors:
            print("error: merged data is invalid, nothing written to images.json:\n  " + "\n  ".join(errors), file=sys.stderr)
            return 1
        gd.write_atomic(data_path, gd.dumps_gallery(out).encode("utf-8"))
        print(f"updated {data_path}: {len(results) - len(new_ids)} updated, {len(new_ids)} new, {len(merged)} in total")
        if new_ids:
            print(
                f"\nREMINDER: describe the {len(new_ids)} new picture(s) in images.json. Replace the placeholder alt text "
                f'"{gd.PLACEHOLDER_ALT}" (what the picture shows, for people who cannot see it), add a caption '
                f'and set the category for: {", ".join(new_ids)}'
            )
    else:
        print("no pictures processed; images.json unchanged")
    # Always refresh the no-JavaScript grid, also after editing images.json by hand.
    index = site_dir / gd.INDEX_NAME
    if index.is_file() and not gd.update_static_html(index, merged):
        print("note: no static grid markers in index.html; the no-JavaScript fallback was not updated", file=sys.stderr)
    if refused:
        print(f"{refused} file(s) refused; see the messages above", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
