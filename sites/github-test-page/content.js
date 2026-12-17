// Text of the "How we test" section. Pure data; a unit test compares every
// command here with the Makefile, the CI workflow and package.json, so the
// page cannot drift from what the repository really runs.

// Layers of the testing pyramid, from the base (cheap, many) to the top.
export const LAYERS = Object.freeze([
  {
    id: "static",
    name: "Static checks",
    make: "make check",
    commands: ["python3 scripts/sites.py check", "python3 scripts/sites.py check <slug> --strict"],
    runs: "Validates every site.json; checks that each HTML file has a doctype, lang, charset, viewport and title; resolves every local href, src, srcset and CSS url() or @import; fails if sites/manifest.json is out of date. With the strict flag, warnings fail too.",
    catches: "Broken paths, missing or invalid metadata, a forgotten make build, external resources the CSP would block.",
  },
  {
    id: "cli-unit",
    name: "CLI unit tests",
    make: "make unit",
    commands: ["python3 -m unittest discover -s tests"],
    runs: "tests/test_sites.py runs scripts/sites.py against a scratch repository: metadata validation, scaffolding, the manifest build, reference checks, and the dev server's live manifest and dotfile blocking.",
    catches: "Regressions in the tooling that every site and the CI depend on.",
  },
  {
    id: "site-unit",
    name: "Per-site unit tests",
    make: "make e2e SLUG=<slug>",
    commands: ["npx playwright test sites/<slug>/"],
    runs: "Pure modules (validation, parsing, maths, this page's checks and runner) are imported straight into the spec and tested in Node, without a browser, next to the site's end-to-end tests.",
    catches: "Logic bugs and malformed input, fast and deterministically, with fixtures and fake clocks.",
  },
  {
    id: "smoke",
    name: "Smoke test",
    make: "make smoke",
    commands: ["node tests/smoke.mjs", "node tests/smoke.mjs <slug>"],
    runs: "Serves the repository from its own static server and loads the dashboard and every site in the manifest in headless Chromium, as a 1280 × 800 desktop and as a touch phone at 320 × 640 and 844 × 390.",
    catches: "Console errors, uncaught exceptions, failed requests and HTTP errors on any page, a dashboard that shows the wrong number of cards, sideways scrolling at any of the three sizes and touch targets under 24 px.",
  },
  {
    id: "e2e",
    name: "End-to-end tests",
    make: "make e2e",
    commands: ["npx playwright test", "npx playwright test sites/<slug>/"],
    runs: "Playwright Test drives each site in Chromium against the dev server: user flows, storage, error paths and phone layouts. The network is mocked with page.route, so no test calls a real API.",
    catches: "Broken interactions, wrong error handling, content rendered as HTML instead of text, horizontal overflow at 360 and 320 px.",
  },
].map((layer) => Object.freeze({ ...layer, commands: Object.freeze([...layer.commands]) })));

// What the CI workflow runs, step by step. After the first job, the smoke test and the three
// end-to-end shards run in parallel. `workflowName` is the job's name as written in the
// workflow, where it differs from the name shown here.
export const CI = Object.freeze({
  file: ".github/workflows/sites.yml",
  triggers: "pull requests, pushes to main, and manual runs (workflow_dispatch)",
  jobs: Object.freeze([
    Object.freeze({ name: "Unit tests and static checks", commands: Object.freeze(["python3 -m unittest discover -s tests", "python3 scripts/sites.py check"]) }),
    Object.freeze({
      name: "Smoke test",
      needs: "Unit tests and static checks",
      commands: Object.freeze(["npm ci --no-audit --no-fund", "npx playwright install --with-deps chromium", "npm run smoke"]),
    }),
    Object.freeze({
      name: "End-to-end tests (1/3, 2/3, 3/3)",
      workflowName: "End-to-end tests (${{ matrix.shard }}/3)",
      needs: "Unit tests and static checks",
      note: "Three jobs side by side, one per shard: SHARD is 1, 2 or 3 and SHARDS is 3, so each job runs a third of the tests. Together they took 9-13 minutes as one job, which outgrew its time limit.",
      commands: Object.freeze(["npm ci --no-audit --no-fund", "npx playwright install --with-deps chromium", 'npm run e2e -- --shard="$SHARD/$SHARDS"']),
    }),
  ]),
  workers: "playwright.config.mjs sets no workers, so Playwright uses its default of half the logical CPU cores; on the CI runner that gives 2 workers in each job, as the test log shows. forbidOnly is on in CI, retries are 0, and the reporter is the GitHub one plus a list.",
});

export const MAKE_TEST = Object.freeze({ command: "make test", runs: "unit, check, smoke and e2e, in that order" });

// Lessons from this repository's own history (commit messages and fixes).
export const LESSONS = Object.freeze([
  {
    title: "A test must fail without the code it protects",
    text: "Fixes here come with a test that was first seen failing without the fix and passing with it, for example the weather search that aborts its pending request on every input change and the markdown editor's length limit. Breaking the code for a moment is the cheapest proof that a test really tests something.",
  },
  {
    title: "Mock the network with page.route",
    text: "Tests never reach the real network. page.route answers requests with fixtures, HTTP errors, malformed JSON or no answer at all, so failure paths and timeouts are as easy to test as the happy path. This page mocks the manifest and every page its runner fetches.",
  },
  {
    title: "The CI runner has wider fonts",
    text: "A select in the Titan explainer kept the width of its longest option. With the wider default font on the CI runner it pushed the page 21 px past a 360 px viewport, while locally the overflow only appeared at 340 px and below. Layout tests now also run at 320 px and name the elements that stick out.",
  },
  {
    title: "Timing-sensitive tests break under load",
    text: "In the solar system site a periodic clock refresh cleared a date error message; it was only seen as a failing end-to-end test when the whole suite ran at once. Wait for states with expect() instead of fixed sleeps, and inject clocks: this page's runner is tested with a fake clock.",
  },
  {
    title: "Static checks catch the boring mistakes first",
    text: "A broken relative path or a manifest that was not rebuilt fails make check in a fraction of a second, before any browser starts, and CI runs that job before the browser tests.",
  },
].map((lesson) => Object.freeze(lesson)));
