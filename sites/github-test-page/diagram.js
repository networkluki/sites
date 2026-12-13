// The repository diagram: parts, how they connect, and two layouts.
//
// Pure module. Every node lists the repository paths it stands for, so a test
// can check them against the real files (with <slug> read as this site); the geometry helpers are used both
// to draw the SVG and to test that no arrow runs through a box.

export const NODES = Object.freeze([
  {
    id: "readme",
    label: "README.md",
    sub: "conventions and commands",
    kind: "docs",
    paths: ["README.md"],
    text: "The starting point: the layout, the site.json rules, the conventions (self-contained sites, relative URLs, storage keys prefixed with the slug, no third-party resources by default) and every command.",
  },
  {
    id: "templates",
    label: "templates/basic/",
    sub: "starting point for a site",
    kind: "content",
    paths: ["templates/basic/index.html", "templates/basic/style.css", "templates/basic/script.js"],
    text: "index.html, style.css and script.js with {{TITLE}}, {{DESCRIPTION}} and {{SLUG}} placeholders. The template's Content-Security-Policy meta tag starts from default-src 'self'.",
  },
  {
    id: "site",
    label: "sites/<slug>/",
    sub: "index.html, site.json, tests/",
    kind: "content",
    paths: ["sites/<slug>/index.html", "sites/<slug>/site.json", "sites/<slug>/tests/*.spec.mjs"],
    text: "One folder per site. index.html and site.json (title, description, status, tags, created) are required; tests/*.spec.mjs holds the site's own Playwright tests. Folders whose names start with _ or . are ignored.",
  },
  {
    id: "manifest",
    label: "sites/manifest.json",
    sub: "generated list of sites",
    kind: "content",
    paths: ["sites/manifest.json"],
    text: "Version 1, one entry per valid site with slug, path, title, description, status, tags and created. It is committed; check fails when it is out of date, and the dev server generates it on every request.",
  },
  {
    id: "dashboard",
    label: "index.html + dashboard/",
    sub: "the dashboard",
    kind: "content",
    paths: ["index.html", "dashboard/app.js", "dashboard/style.css"],
    text: "Reads sites/manifest.json and shows a card per site with search, a status filter, sorting and optional live previews.",
  },
  {
    id: "cli",
    label: "scripts/sites.py",
    sub: "new, list, build, check, serve",
    kind: "tool",
    paths: ["scripts/sites.py"],
    text: "Python 3.9+, standard library only. new copies the template and writes site.json; build regenerates the manifest and refuses while any site has errors; check validates metadata, HTML basics and local references; serve is the dev server (no caching, live manifest, refuses dotfiles and node_modules).",
  },
  {
    id: "makefile",
    label: "Makefile",
    sub: "make check, make test",
    kind: "tool",
    paths: ["Makefile"],
    text: "Shortcuts for the CLI and the test suites: new, list, build, check, serve, unit, smoke, e2e, and test, which runs unit, check, smoke and e2e.",
  },
  {
    id: "tests",
    label: "tests/",
    sub: "test_sites.py, smoke.mjs",
    kind: "test",
    paths: ["tests/test_sites.py", "tests/smoke.mjs"],
    text: "test_sites.py unit-tests the CLI against a scratch repository. smoke.mjs loads the dashboard and every site in headless Chromium and fails on console errors, uncaught exceptions, failed requests and HTTP errors.",
  },
  {
    id: "playwright",
    label: "playwright.config.mjs",
    sub: "runs sites/*/tests/",
    kind: "test",
    paths: ["playwright.config.mjs"],
    text: "Finds sites/*/tests/*.spec.mjs, runs them fully parallel with no retries and 30 s per test, and starts the dev server on E2E_PORT (default 8123).",
  },
  {
    id: "ci",
    label: "CI workflow",
    sub: ".github/workflows/sites.yml",
    kind: "test",
    paths: [".github/workflows/sites.yml"],
    text: "Runs on pull requests, pushes to main and on demand. The first job runs the unit tests and check; the browser job runs after it, installs Chromium, then runs the smoke test and the per-site tests.",
  },
].map((node) => Object.freeze({ ...node, paths: Object.freeze([...node.paths]) })));

// from -> to, a short label for the drawing and a sentence for the text version.
export const EDGES = Object.freeze([
  { from: "templates", to: "site", label: "new copies", text: "sites.py new copies templates/basic/ into a new sites/<slug>/ folder." },
  { from: "site", to: "manifest", label: "build", text: "sites.py build collects every valid site.json into sites/manifest.json." },
  { from: "manifest", to: "dashboard", label: "read by", text: "The dashboard fetches sites/manifest.json to list the sites." },
  { from: "cli", to: "site", label: "new · check", text: "sites.py new creates site folders and check validates them." },
  { from: "cli", to: "manifest", label: "build · serve", text: "sites.py build writes the manifest; serve generates it on every request." },
  { from: "makefile", to: "cli", label: "wraps", text: "The Makefile wraps the CLI: make new, list, build, check and serve." },
  { from: "playwright", to: "site", label: "runs tests/", text: "Playwright runs each site's tests/*.spec.mjs against the dev server." },
  { from: "ci", to: "cli", label: "check", text: "CI runs python3 scripts/sites.py check." },
  { from: "ci", to: "tests", label: "unit · smoke", text: "CI runs the CLI unit tests and the smoke test." },
  { from: "ci", to: "playwright", label: "e2e", text: "CI runs npm run e2e, which is playwright test." },
  { from: "tests", to: "cli", label: "unit tests", text: "tests/test_sites.py unit-tests scripts/sites.py." },
].map((edge) => Object.freeze(edge)));

export const NODE_W = 200;
export const NODE_H = 64;
export const NARROW = Object.freeze({ width: 320, nodeX: 8, nodeW: 200, nodeH: 52, pitch: 84, top: 8, laneStart: 16, laneStep: 16, port: 10, radius: 6 });

export const LAYOUTS = Object.freeze({
  wide: Object.freeze({
    name: "wide",
    width: 1100,
    height: 480,
    nodeW: NODE_W,
    nodeH: NODE_H,
    positions: Object.freeze({
      templates: [120, 64], site: [400, 64], manifest: [680, 64], dashboard: [960, 64],
      readme: [120, 240], cli: [540, 240], makefile: [960, 240],
      playwright: [400, 416], ci: [680, 416], tests: [960, 416],
    }),
  }),
  narrow: Object.freeze({
    name: "narrow",
    width: NARROW.width,
    height: NARROW.top * 2 + NARROW.pitch * 9 + NARROW.nodeH,
    nodeW: NARROW.nodeW,
    nodeH: NARROW.nodeH,
    order: Object.freeze(["readme", "templates", "site", "manifest", "dashboard", "cli", "makefile", "tests", "playwright", "ci"]),
  }),
});

/** Below this container width (CSS px) the narrow layout is used. */
export const NARROW_BELOW = 860;
export const layoutFor = (containerWidth) => (containerWidth < NARROW_BELOW ? "narrow" : "wide");

export const nodeById = (id) => NODES.find((n) => n.id === id) ?? null;

/** The box of a node in a layout: { x, y, w, h, cx, cy }. */
export function nodeBox(layoutName, id) {
  const layout = LAYOUTS[layoutName];
  if (!layout) throw new RangeError(`unknown layout ${layoutName}`);
  let cx;
  let cy;
  if (layout.positions) {
    const pos = layout.positions[id];
    if (!pos) throw new RangeError(`no position for ${id}`);
    [cx, cy] = pos;
  } else {
    const index = layout.order.indexOf(id);
    if (index === -1) throw new RangeError(`no position for ${id}`);
    cx = NARROW.nodeX + NARROW.nodeW / 2;
    cy = NARROW.top + index * NARROW.pitch + NARROW.nodeH / 2;
  }
  const w = layout.nodeW;
  const h = layout.nodeH;
  return { x: cx - w / 2, y: cy - h / 2, w, h, cx, cy };
}

/** Where the line from the box centre towards (tx, ty) leaves the box. */
export function borderPoint(box, tx, ty) {
  const dx = tx - box.cx;
  const dy = ty - box.cy;
  if (dx === 0 && dy === 0) return { x: box.cx, y: box.cy };
  const sx = dx === 0 ? Infinity : box.w / 2 / Math.abs(dx);
  const sy = dy === 0 ? Infinity : box.h / 2 / Math.abs(dy);
  const s = Math.min(sx, sy);
  return { x: box.cx + dx * s, y: box.cy + dy * s };
}

/**
 * True when the segment (x1,y1)-(x2,y2) passes through the box grown by
 * `margin` on every side (Liang-Barsky clipping).
 */
export function segmentHitsBox(x1, y1, x2, y2, box, margin = 0) {
  const left = box.x - margin;
  const right = box.x + box.w + margin;
  const top = box.y - margin;
  const bottom = box.y + box.h + margin;
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const edges = [
    [-dx, x1 - left],
    [dx, right - x1],
    [-dy, y1 - top],
    [dy, bottom - y1],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const t = q / p;
      if (p < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 <= t1;
}

/** Do two boxes overlap (with `margin` of required space between them)? */
export function boxesOverlap(a, b, margin = 0) {
  return a.x < b.x + b.w + margin && b.x < a.x + a.w + margin && a.y < b.y + b.h + margin && b.y < a.y + a.h + margin;
}

const round = (n) => Math.round(n * 10) / 10;

/** Straight edge between box borders, with the label at the middle of the visible part. */
export function straightEdge(layoutName, edge) {
  const a = nodeBox(layoutName, edge.from);
  const b = nodeBox(layoutName, edge.to);
  const p = borderPoint(a, b.cx, b.cy);
  const q = borderPoint(b, a.cx, a.cy);
  return {
    kind: "line",
    x1: round(p.x), y1: round(p.y), x2: round(q.x), y2: round(q.y),
    d: `M ${round(p.x)} ${round(p.y)} L ${round(q.x)} ${round(q.y)}`,
    label: { x: round((p.x + q.x) / 2), y: round((p.y + q.y) / 2) },
  };
}

/**
 * Lanes for the arcs of the narrow layout: each arc spans the rows between
 * its two nodes; arcs whose spans overlap or touch get different lanes.
 * Shorter arcs get the inner lanes. Returns the lane of each span, in input order.
 */
export function assignLanes(spans) {
  const order = spans
    .map((span, pos) => ({ min: span.min, max: span.max, pos }))
    .sort((a, b) => a.max - a.min - (b.max - b.min) || a.min - b.min || a.pos - b.pos);
  const lanes = [];
  const result = new Array(spans.length);
  for (const span of order) {
    let lane = lanes.findIndex((taken) => taken.every((t) => span.max < t.min || span.min > t.max));
    if (lane === -1) {
      lane = lanes.length;
      lanes.push([]);
    }
    lanes[lane].push(span);
    result[span.pos] = lane;
  }
  return result;
}

/** Geometry of every edge in a layout, in EDGES order. */
export function edgeGeometry(layoutName) {
  if (layoutName === "wide") return EDGES.map((edge) => ({ edge, ...straightEdge("wide", edge) }));
  const layout = LAYOUTS.narrow;
  const row = (id) => layout.order.indexOf(id);
  const right = NARROW.nodeX + NARROW.nodeW;
  const result = new Array(EDGES.length);
  const arcs = [];

  EDGES.forEach((edge, index) => {
    const ra = row(edge.from);
    const rb = row(edge.to);
    if (Math.abs(ra - rb) === 1) {
      const a = nodeBox("narrow", edge.from);
      const b = nodeBox("narrow", edge.to);
      const down = rb > ra;
      const y1 = down ? a.y + a.h : a.y;
      const y2 = down ? b.y : b.y + b.h;
      result[index] = {
        edge, kind: "line", x1: a.cx, y1, x2: b.cx, y2,
        d: `M ${a.cx} ${y1} L ${b.cx} ${y2}`,
        label: { x: a.cx + 8, y: round((y1 + y2) / 2), anchor: "start" },
      };
    } else {
      arcs.push({ index, min: Math.min(ra, rb), max: Math.max(ra, rb) });
    }
  });

  const laneList = assignLanes(arcs);
  const lanes = new Map(arcs.map((arc, pos) => [arc.index, laneList[pos]]));
  // Ports: where arcs leave or enter a node's right side, spread vertically so
  // arcs never share a point. Arcs heading up take the upper ports, inner
  // lanes nearest the top; arcs heading down the lower ports.
  const ports = new Map();
  for (const id of layout.order) {
    const attached = [];
    for (const arc of arcs) {
      const edge = EDGES[arc.index];
      if (edge.from !== id && edge.to !== id) continue;
      const other = edge.from === id ? edge.to : edge.from;
      attached.push({ index: arc.index, up: row(other) < row(id), lane: lanes.get(arc.index) });
    }
    attached.sort((a, b) => (a.up === b.up ? (a.up ? a.lane - b.lane : b.lane - a.lane) : a.up ? -1 : 1));
    const box = nodeBox("narrow", id);
    attached.forEach((item, k) => {
      const y = box.cy + (k - (attached.length - 1) / 2) * NARROW.port;
      ports.set(`${item.index}:${id}`, round(y));
    });
  }

  for (const arc of arcs) {
    const edge = EDGES[arc.index];
    const lane = lanes.get(arc.index);
    const x = right + NARROW.laneStart + lane * NARROW.laneStep;
    const y1 = ports.get(`${arc.index}:${edge.from}`);
    const y2 = ports.get(`${arc.index}:${edge.to}`);
    const r = NARROW.radius;
    const dir = y2 > y1 ? 1 : -1;
    const d = `M ${right} ${y1} H ${x - r} Q ${x} ${y1} ${x} ${y1 + dir * r} V ${y2 - dir * r} Q ${x} ${y2} ${x - r} ${y2} H ${right}`;
    result[arc.index] = { edge, kind: "arc", lane, x, y1, y2, d, label: null };
  }
  return result;
}

/** Connections of one node, outgoing first, as { direction, other, label, text }. */
export function connections(id) {
  const out = EDGES.filter((e) => e.from === id).map((e) => ({ direction: "out", other: nodeById(e.to), label: e.label, text: e.text }));
  const inc = EDGES.filter((e) => e.to === id).map((e) => ({ direction: "in", other: nodeById(e.from), label: e.label, text: e.text }));
  return [...out, ...inc];
}
