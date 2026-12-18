# networkluki — Who I am

A fullscreen landing page with a space-themed slideshow for **Luki Hackwell / networkluki**.

## Structure

```
index.html              Page markup (8 slides)
favicon.ico / .svg      Site icon (planet + orbit)
site.webmanifest        App/home-screen icon config
assets/css/style.css    The single stylesheet for the whole site
assets/js/slider.js     Slideshow logic (no dependencies, ~4 KB)
assets/img/             Space backgrounds, 1920×1080 JPG
assets/icons/           PNG icons (16–512 px, apple-touch, maskable)
assets/fonts/           Self-hosted Space Grotesk + JetBrains Mono (SIL OFL 1.1)
tools/gen_space.py      Script that generated the space images
```

## Editing

- **Text on a slide:** edit the `slide__cmd` and `slide__title` lines in `index.html`.
- **Add a slide:** copy an `<article class="slide">` block and point it at a new image.
  The dots and counter are built automatically.
- **Speed:** change `--interval` (time per slide) and `--fade` at the top of `style.css`.
- **Colours:** change the `--accent-*` variables in `style.css`.

## Features

- Crossfade + slow zoom, animated captions, progress bar per slide
- Prev/next buttons, clickable progress dots, pause/play, arrow keys, swipe on mobile
- Pauses while the tab is hidden; no autoplay for visitors with *reduced motion* enabled
- Works without JavaScript (shows the first slide)
- No external requests: fonts and images are all local

## Credits

- Space images: generated procedurally with `tools/gen_space.py` (original, no third-party rights).
- Fonts: Space Grotesk and JetBrains Mono, SIL Open Font License 1.1 (licence files in `assets/fonts/`).

Regenerate images: `pip install numpy opencv-python-headless && python3 tools/gen_space.py assets/img`

## On nqu97.github.io

Published as `sites/networkluki-site/`. Added for this site:

- A `Content-Security-Policy` and `referrer` meta tag, like on every other page here (`script-src 'self'`, no inline scripts or styles).
- `../_kit/nav.js`: the round "all sites" button, placed in the top bar next to the status pill, and offline support.
