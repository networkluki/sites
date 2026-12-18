# sites

A workspace for practising web development: every site lives in its own folder
under `sites/`, and a dashboard in the repository root lists them all.

## Layout

```text
.
├── index.html             dashboard (reads sites/manifest.json)
├── dashboard/             dashboard CSS, JS and icon
├── sites/
│   ├── manifest.json      generated list of sites; commit it
│   └── <slug>/            one folder per site
│       ├── index.html     entry page (required)
│       ├── site.json      metadata shown on the dashboard (required)
│       └── ...            any other files the site needs
├── templates/basic/       starting point for new sites
├── scripts/sites.py       CLI: new, list, build, check, serve
│       └── tests/         optional end-to-end tests: *.spec.mjs
├── tests/
│   ├── test_sites.py      unit tests for the CLI
│   └── smoke.mjs          browser smoke test for the dashboard and every site
├── playwright.config.mjs  runs sites/*/tests/*.spec.mjs against the dev server
└── Makefile               shortcuts for the commands below
```

Folders in `sites/` whose names start with `_` or `.` are ignored, so
`sites/_drafts/` can hold scratch work that should not appear on the dashboard.

## Requirements

- Python 3.9+ (standard library only) for the CLI, checks and dev server
- Node.js 20+ and npm, only for the browser tests (`npm ci`, then
  `npx playwright install chromium` once)
- GNU make, optional

## Quick start

Create a site:

```bash
make new SLUG=landing-page TITLE="Landing page" TAGS=css,layout
```

Start the dev server, then open http://127.0.0.1:8000/:

```bash
make serve
```

Check one site, or all of them:

```bash
make check SLUG=landing-page
```

```bash
make check
```

Without make, call the CLI directly; `python3 scripts/sites.py --help` lists
every command and option.

## Workflow for a site

1. `make new SLUG=<slug>` copies `templates/basic/` to `sites/<slug>/`, writes
   `site.json` and rebuilds `sites/manifest.json`.
2. Work in `sites/<slug>/` with `make serve` running. The dev server disables
   caching and generates the manifest on every request, so a reload shows the
   current state.
3. Update `status` in `site.json` as the site progresses.
4. Add tests for the site's behaviour in `sites/<slug>/tests/*.spec.mjs`
   (Playwright Test; see `sites/notes-snippets/tests/` for an example).
5. Before committing: `make build` if you changed any `site.json` or added a
   folder by hand, then `make check SLUG=<slug>`, `make smoke SLUG=<slug>` and
   `make e2e SLUG=<slug>`.

## site.json

```json
{
  "title": "Landing page",
  "description": "Hero, features and pricing sections.",
  "status": "wip",
  "tags": ["css", "layout"],
  "created": "2026-12-12"
}
```

| Key           | Required | Rules                                                           |
| ------------- | -------- | --------------------------------------------------------------- |
| `title`       | yes      | non-empty, at most 80 characters                                |
| `description` | no       | at most 280 characters                                          |
| `status`      | yes      | `idea`, `wip`, `done` or `archived`                             |
| `tags`        | no       | up to 10 lowercase tags of `a-z`, `0-9` and `-`, no duplicates  |
| `created`     | yes      | `YYYY-MM-DD`                                                    |

The folder name is the slug: lowercase `a-z`, `0-9` and `-`, 1 to 48
characters, not starting or ending with `-`.

## Conventions

- **Self-contained:** a site loads only files from its own folder. The checker
  warns when a site loads something from elsewhere in the repository.
- **Relative URLs:** use `style.css` or `img/logo.png`, never `/sites/...`.
  Root-relative URLs break when the repository is served from a subpath, such
  as a GitHub Pages project site.
- **Namespaced storage:** every site shares one origin, so `localStorage`
  and `sessionStorage` are shared too. Prefix keys with the slug, for example
  `sites.notes-snippets.notes`.
- **No third-party resources by default:** the template sets a
  Content-Security-Policy of `default-src 'self'`, so CDN scripts, fonts and
  styles are blocked until you change it. Prefer vendoring a file into the
  site folder over loosening the policy.

## Checks and tests

| Command      | What it does                                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------------------- |
| `make check` | Validates every `site.json`; checks that each HTML file has a doctype, `lang`, charset, viewport and title; resolves every local `href`, `src`, `srcset` and CSS `url()`/`@import`; fails if `manifest.json` is out of date. |
| `make unit`  | Unit tests for `scripts/sites.py`.                                                                             |
| `make smoke` | Loads the dashboard and every site in headless Chromium, as a 1280×800 desktop and as a touch phone (320×640, then 844×390); fails on console errors, uncaught exceptions, failed requests, HTTP errors, sideways scrolling and touch targets under 24 px. It never uses the real network: requests to other origins get an empty JSON answer, so pages that call public APIs on load show their own no-data state. The dashboard is checked with its live previews switched off; a separate check covers the previews (one lazy iframe per card with the expected sandbox, one preview really loading, no sideways scrolling, the on/off switch) without waiting for every site inside them to finish loading. |
| `make e2e`   | Runs each site's own tests in `sites/<slug>/tests/*.spec.mjs` with Playwright Test, against the dev server on port 8123 (`E2E_PORT` to change). |
| `make test`  | All of the above.                                                                                              |

`check` exits with 1 on errors only; add `--strict` to also fail on warnings:

```bash
python3 scripts/sites.py check --strict
```

CI (`.github/workflows/sites.yml`) runs the unit tests, `check`, the smoke
test and the per-site tests on every pull request and on pushes to `main`. The
smoke test and the per-site tests run in parallel jobs, the per-site tests split
into three shards (`npx playwright test --shard=N/3`), so each job stays well
inside its time limit as sites are added.

## Dev server

`make serve` binds to `127.0.0.1` by default. It refuses paths with a segment
starting with `.` (such as `.git`) or named `node_modules`, but it is a
development server, not hardened for exposure. On a remote host, keep the
default bind address and reach it through an SSH tunnel:

```bash
ssh -L 8000:127.0.0.1:8000 user@host
```

## Hosting

The repository is a plain static site: serve the root directory with any web
server (Apache, nginx, GitHub Pages). The dashboard needs `sites/manifest.json`
to be committed and current, which `make check` and CI enforce. Opening
`index.html` directly from disk (`file://`) does not work, because browsers
block reading the manifest there.

On GitHub Pages the empty `.nojekyll` file in the root must stay. Without it Pages runs Jekyll,
which leaves out every folder whose name starts with `_`, and the sites that load shared files
from `sites/_kit/` are published without their styles and scripts. A unit test checks this.
