# Shared kit

Files shared by the sites that were imported from the earlier practice repository. A site that
uses the kit links to it with a relative path (`../_kit/kit.css`, `../_kit/kit.js`).

| File | What it is |
|---|---|
| `kit.css`, `kit.js` | Base theme, header with back link, cards, buttons, the SV/EN switch and the light theme |
| `langs.css` | Styles for the language switch on older pages |
| `nav.js`, `nav.css` | The "all sites" pill for pages without a kit header (`nav.css` styles the link that is in the HTML) |
| `land.js` | Outline map data used by map pages |
| `ai.js`, `ai-worker.js`, `voice.js` | Helpers for pages that run a model or speech in the browser |
| `vendor/` | Third-party libraries with their licences: three.js, sql.js and transformers.js |

Folders whose name starts with `_` are not sites: `scripts/sites.py` skips them, so the kit has no
`site.json` and does not appear in the manifest. New sites should stay self-contained and not use
the kit; `scripts/sites.py check` warns about files loaded from outside a site's folder.

Touch targets in `kit.css` are at least 24 × 24 CSS px, because `tests/smoke.mjs` checks every page
at phone sizes.

## After changing a stylesheet or script

The published site lets browsers keep CSS and JavaScript for hours. Every `href` and `src` to a
local `.css` or `.js` file in these sites therefore carries a token made from the file's content
(`kit.css?v=9f629d5f0e`). After changing such a file, in the kit or in a site that uses it, run:

```bash
python3 scripts/stamp_assets.py --write
```

A unit test fails when a token is missing or out of date.
