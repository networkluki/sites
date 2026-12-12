# Image gallery tools

Two Python scripts (Python 3.9+, Pillow with WebP support) that produce the
files the page reads: `img/*.webp`, `images.json`, and the static grid inside
`<noscript>` in `index.html` (the version of the gallery that works without
JavaScript). Both write `images.json` and `index.html` atomically (temporary
file, then rename) and validate the data before writing.

Run them from the site folder, `sites/image-gallery/`.

## generate_demo_images.py: the demo pictures

```bash
python3 tools/generate_demo_images.py
python3 tools/generate_demo_images.py --only dune-night   # re-render one scene
```

Draws the 18 demo pictures procedurally with Pillow: layered mountains, sea and
islands, aurora, star trails, dunes and abstract patterns. Nothing is
downloaded, so there are no licensing questions. Every scene uses a fixed random
seed, so the output is byte-for-byte the same on every run with the same Pillow
and libwebp versions.

For each scene it writes `img/<id>-large.webp` (longest side 1600 px, WebP
quality 80) and `img/<id>-thumb.webp` (480 px), then rewrites `images.json`.
Alt text, captions and categories are in the `SCENES` list in the script.
Entries in `images.json` that are not demo scenes (your own photos) are kept.

## build_images.py: your own photos

```bash
mkdir -p originals          # ignored by git (see ../.gitignore)
cp ~/Pictures/*.jpg originals/
python3 tools/build_images.py --category travel
```

For every JPEG, PNG or WebP file in `originals/` the script:

1. checks the file: the content must really be JPEG, PNG or WebP (the extension
   alone is not trusted), at most 50 MB and 50 megapixels (a guard against
   decompression bombs: Pillow's own limit is lowered to 50 megapixels and its
   warning is turned into an error), at least 16 px per side, not more than
   10:1, not animated. Other files (hidden files, `.txt`, folders, symbolic
   links) are skipped;
2. applies the EXIF orientation, so photos taken in portrait stand upright;
3. converts the colours to sRGB if the file embeds an ICC colour profile, for
   example Display P3 from a phone, and then drops the profile. This is a
   deliberate choice: the output carries no metadata at all, and because the
   pixels are already sRGB (the usual assumption for images without a
   profile) the colours stay close to the original. If Pillow cannot convert
   a profile, the script says so and drops it anyway;
4. copies only the pixels into a brand-new image, so all metadata stays behind:
   EXIF (camera, serial numbers, date and the GPS position), XMP, IPTC, ICC,
   PNG text chunks and comments;
5. writes `img/<id>-large.webp` and `img/<id>-thumb.webp` and reads back the
   RIFF chunks of each file: anything besides image data (an `EXIF`, `XMP ` or
   `ICCP` chunk, or the matching VP8X flags) makes it refuse to write the file;
6. merges the result into `images.json`.

The id is the file name as a slug (`Holiday GPS photo.JPG` becomes
`holiday-gps-photo`). If that id is already listed, its alt text, caption and
category are kept and only the image files and sizes are updated. This also
means a photo named like a demo picture (`alpine-dawn.jpg`) replaces it. New
pictures get the category from `--category` (default `uncategorized`) and the
placeholder alt text `TODO: describe this photo`; the script prints a reminder.
Replace it with a description of what the picture shows: the page uses it as
the image's alt text, and the e2e tests fail while a placeholder is left in.

The script exits with status 1 if any image was refused (the others are still
added) or if `images.json` is invalid, in which case it writes nothing.

To remove the demo pictures, delete their entries from `images.json` and their
files from `img/`, then run `build_images.py` once more to refresh the static
grid in `index.html`.

## gallery_data.py

Shared helpers: the `images.json` schema (it mirrors the checks in `../gallery.js`),
metadata-free WebP output with the chunk check, atomic writes and the static grid.
