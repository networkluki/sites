// Unit tests (Node, no browser) for diagram.js and content.js. Besides the
// geometry, these compare what the page says with the repository itself:
// the paths in the diagram must exist, and every command must be the one the
// Makefile, the CI workflow and package.json really run.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { CI, LAYERS, LESSONS, MAKE_TEST } from "../content.js";
import {
  EDGES,
  LAYOUTS,
  NARROW,
  NARROW_BELOW,
  NODES,
  assignLanes,
  borderPoint,
  boxesOverlap,
  connections,
  edgeGeometry,
  layoutFor,
  nodeBox,
  segmentHitsBox,
} from "../diagram.js";

const REPO = fileURLToPath(new URL("../../../", import.meta.url));
const read = (path) => readFileSync(REPO + path, "utf8");
const SLUG = "github-test-page";

test.describe("diagram data", () => {
  test("ten parts with unique ids, labels and descriptions", () => {
    expect(NODES).toHaveLength(10);
    expect(new Set(NODES.map((n) => n.id)).size).toBe(NODES.length);
    for (const node of NODES) {
      expect(node.label.length, node.id).toBeGreaterThan(2);
      expect(node.sub.length, node.id).toBeGreaterThan(2);
      expect(node.text.length, node.id).toBeGreaterThan(40);
      expect(["docs", "content", "tool", "test"]).toContain(node.kind);
    }
  });

  test("every edge joins two different, existing parts, with no duplicates", () => {
    const ids = new Set(NODES.map((n) => n.id));
    const seen = new Set();
    for (const edge of EDGES) {
      expect(ids.has(edge.from), edge.from).toBe(true);
      expect(ids.has(edge.to), edge.to).toBe(true);
      expect(edge.from).not.toBe(edge.to);
      expect(seen.has(`${edge.from}>${edge.to}`)).toBe(false);
      seen.add(`${edge.from}>${edge.to}`);
      expect(edge.label.length).toBeLessThanOrEqual(14);
      expect(edge.text).toMatch(/\.$/);
    }
  });

  test("every path in the diagram exists in the repository", () => {
    for (const node of NODES) {
      for (const pattern of node.paths) {
        const path = pattern.replace("<slug>", SLUG);
        if (path.includes("*")) {
          const dir = path.slice(0, path.lastIndexOf("/") + 1);
          const suffix = path.slice(path.lastIndexOf("*") + 1);
          const matches = readdirSync(REPO + dir).filter((name) => name.endsWith(suffix));
          expect(matches.length, `${node.id}: ${pattern}`).toBeGreaterThan(0);
        } else {
          expect(existsSync(REPO + path), `${node.id}: ${pattern}`).toBe(true);
          if (path.endsWith("/")) expect(statSync(REPO + path).isDirectory()).toBe(true);
        }
      }
    }
  });

  test("connections() lists outgoing then incoming edges", () => {
    const cli = connections("cli");
    expect(cli.map((c) => [c.direction, c.other.id])).toEqual([["out", "site"], ["out", "manifest"], ["in", "makefile"], ["in", "ci"], ["in", "tests"]]);
    expect(connections("readme")).toEqual([]);
    for (const node of NODES.filter((n) => n.id !== "readme")) expect(connections(node.id).length, node.id).toBeGreaterThan(0);
  });

  test("layout choice by container width", () => {
    expect(layoutFor(NARROW_BELOW - 1)).toBe("narrow");
    expect(layoutFor(NARROW_BELOW)).toBe("wide");
    expect(layoutFor(320)).toBe("narrow");
    expect(layoutFor(1280)).toBe("wide");
  });
});

test.describe("diagram geometry helpers", () => {
  const box = { x: 0, y: 0, w: 100, h: 50, cx: 50, cy: 25 };

  test("borderPoint", () => {
    expect(borderPoint(box, 500, 25)).toEqual({ x: 100, y: 25 });
    expect(borderPoint(box, 50, -500)).toEqual({ x: 50, y: 0 });
    expect(borderPoint(box, 150, 125)).toEqual({ x: 75, y: 50 });
    expect(borderPoint(box, 150, 75)).toEqual({ x: 100, y: 50 });
    expect(borderPoint(box, 50, 25)).toEqual({ x: 50, y: 25 });
  });

  test("segmentHitsBox", () => {
    expect(segmentHitsBox(-10, 25, 110, 25, box)).toBe(true);
    expect(segmentHitsBox(-10, 60, 110, 60, box)).toBe(false);
    expect(segmentHitsBox(-10, 60, 110, 60, box, 12)).toBe(true);
    expect(segmentHitsBox(120, -10, 120, 60, box)).toBe(false);
    expect(segmentHitsBox(-50, -50, 150, 100, box)).toBe(true);
    expect(segmentHitsBox(50, 25, 50, 25, box)).toBe(true);
    expect(segmentHitsBox(-20, 0, -10, 100, box)).toBe(false);
  });

  test("boxesOverlap", () => {
    expect(boxesOverlap(box, { ...box, x: 99 })).toBe(true);
    expect(boxesOverlap(box, { ...box, x: 101 })).toBe(false);
    expect(boxesOverlap(box, { ...box, x: 101 }, 5)).toBe(true);
  });

  test("assignLanes keeps overlapping or touching spans apart", () => {
    expect(assignLanes([{ min: 0, max: 2 }, { min: 3, max: 5 }])).toEqual([0, 0]);
    expect(assignLanes([{ min: 0, max: 2 }, { min: 2, max: 4 }])).toEqual([0, 1]);
    expect(assignLanes([{ min: 0, max: 9 }, { min: 1, max: 2 }])).toEqual([1, 0]);
    expect(assignLanes([])).toEqual([]);
  });

  test("nodeBox refuses unknown layouts and parts", () => {
    expect(() => nodeBox("tiny", "cli")).toThrow(RangeError);
    expect(() => nodeBox("wide", "nope")).toThrow(RangeError);
    expect(() => nodeBox("narrow", "nope")).toThrow(RangeError);
  });
});

for (const name of ["wide", "narrow"]) {
  test.describe(`${name} layout`, () => {
    const layout = LAYOUTS[name];
    const boxes = NODES.map((n) => ({ id: n.id, ...nodeBox(name, n.id) }));

    test("every part is inside the view box", () => {
      for (const b of boxes) {
        expect(b.x, b.id).toBeGreaterThanOrEqual(0);
        expect(b.y, b.id).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w, b.id).toBeLessThanOrEqual(layout.width);
        expect(b.y + b.h, b.id).toBeLessThanOrEqual(layout.height);
      }
    });

    test("no two parts overlap or touch", () => {
      for (let i = 0; i < boxes.length; i += 1) {
        for (let j = i + 1; j < boxes.length; j += 1) {
          expect(boxesOverlap(boxes[i], boxes[j], name === "wide" ? 40 : 16), `${boxes[i].id} / ${boxes[j].id}`).toBe(false);
        }
      }
    });

    test("no straight arrow runs through a part it does not join", () => {
      for (const g of edgeGeometry(name).filter((e) => e.kind === "line")) {
        for (const b of boxes) {
          if (b.id === g.edge.from || b.id === g.edge.to) continue;
          expect(segmentHitsBox(g.x1, g.y1, g.x2, g.y2, b, 8), `${g.edge.from}->${g.edge.to} crosses ${b.id}`).toBe(false);
        }
      }
    });

    test("every arrow starts on its source and ends on its target", () => {
      for (const g of edgeGeometry(name)) {
        const a = nodeBox(name, g.edge.from);
        const b = nodeBox(name, g.edge.to);
        const onBorder = (p, bx) => {
          const insideX = p.x >= bx.x - 0.1 && p.x <= bx.x + bx.w + 0.1;
          const insideY = p.y >= bx.y - 0.1 && p.y <= bx.y + bx.h + 0.1;
          const onEdge = Math.abs(p.x - bx.x) < 0.2 || Math.abs(p.x - bx.x - bx.w) < 0.2 || Math.abs(p.y - bx.y) < 0.2 || Math.abs(p.y - bx.y - bx.h) < 0.2;
          return insideX && insideY && onEdge;
        };
        const start = g.kind === "arc" ? { x: NARROW.nodeX + NARROW.nodeW, y: g.y1 } : { x: g.x1, y: g.y1 };
        const end = g.kind === "arc" ? { x: NARROW.nodeX + NARROW.nodeW, y: g.y2 } : { x: g.x2, y: g.y2 };
        expect(onBorder(start, a), `${g.edge.from}->${g.edge.to} start`).toBe(true);
        expect(onBorder(end, b), `${g.edge.from}->${g.edge.to} end`).toBe(true);
        expect(g.d).toMatch(/^M [\d.]+ [\d.]+ /);
      }
    });
  });
}

test.describe("narrow layout arcs", () => {
  const geometry = edgeGeometry("narrow");
  const order = LAYOUTS.narrow.order;

  test("only neighbours get straight arrows; the rest are arcs", () => {
    for (const g of geometry) {
      const gap = Math.abs(order.indexOf(g.edge.from) - order.indexOf(g.edge.to));
      expect(g.kind, `${g.edge.from}->${g.edge.to}`).toBe(gap === 1 ? "line" : "arc");
      if (g.kind === "line") expect(g.x1).toBe(g.x2);
    }
  });

  test("arcs run in the gutter right of every part and inside the view box", () => {
    const right = NARROW.nodeX + NARROW.nodeW;
    for (const g of geometry.filter((e) => e.kind === "arc")) {
      expect(g.x).toBeGreaterThan(right);
      expect(g.x).toBeLessThanOrEqual(LAYOUTS.narrow.width - 4);
    }
  });

  test("arcs that share a lane never share rows", () => {
    const arcs = geometry.filter((e) => e.kind === "arc");
    for (let i = 0; i < arcs.length; i += 1) {
      for (let j = i + 1; j < arcs.length; j += 1) {
        if (arcs[i].lane !== arcs[j].lane) continue;
        const [a1, a2] = [Math.min(arcs[i].y1, arcs[i].y2), Math.max(arcs[i].y1, arcs[i].y2)];
        const [b1, b2] = [Math.min(arcs[j].y1, arcs[j].y2), Math.max(arcs[j].y1, arcs[j].y2)];
        expect(a2 < b1 || b2 < a1, `lane ${arcs[i].lane}`).toBe(true);
      }
    }
  });

  test("arcs meeting at a part use different ports", () => {
    const ports = new Map();
    for (const g of geometry.filter((e) => e.kind === "arc")) {
      for (const [id, y] of [[g.edge.from, g.y1], [g.edge.to, g.y2]]) {
        const key = `${id}:${y}`;
        expect(ports.has(key), key).toBe(false);
        ports.set(key, true);
        const box = nodeBox("narrow", id);
        expect(y).toBeGreaterThan(box.y);
        expect(y).toBeLessThan(box.y + box.h);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// The page's commands against the real files.

/** Parse the Makefile into variables and targets { deps, recipe }. */
function parseMakefile(text) {
  const vars = {};
  const targets = {};
  let current = null;
  for (const line of text.split("\n")) {
    const variable = /^([A-Z_]+)\s*(?:\?=|:=|=)\s*(.*)$/.exec(line);
    const target = /^([a-z0-9-]+):([^=]*?)(?:##.*)?$/.exec(line);
    if (variable) {
      vars[variable[1]] = variable[2].trim();
      current = null;
    } else if (target) {
      current = { deps: target[2].trim().split(/\s+/).filter(Boolean), recipe: [] };
      targets[target[1]] = current;
    } else if (line.startsWith("\t") && current) {
      current.recipe.push(line.slice(1));
    } else if (!line.trim()) {
      current = null;
    }
  }
  return { vars, targets };
}

/** Expand $(VAR) and $(if $(SLUG),...) the way make would, for SLUG empty or "<slug>". */
function expand(text, vars, slug) {
  let out = text;
  for (let i = 0; i < 10; i += 1) {
    const before = out;
    out = out.replace(/\$\(if \$\(SLUG\),([^()]*(?:\([^()]*\)[^()]*)*)\)/g, (_, then) => (slug ? then : ""));
    out = out.replace(/\$\(([A-Z_]+)\)/g, (_, name) => (name === "SLUG" ? slug : vars[name] ?? ""));
    if (out === before) break;
  }
  return out.replace(/\s+/g, " ").trim();
}

test.describe("the page matches the repository", () => {
  const make = parseMakefile(read("Makefile"));
  const workflow = read(".github/workflows/sites.yml");
  const pkg = JSON.parse(read("package.json"));
  const config = read("playwright.config.mjs");
  const run = (target, slug = "") => make.targets[target].recipe.map((line) => expand(line, make.vars, slug));

  test("the Makefile parser reads the real file", () => {
    expect(make.vars.PYTHON).toBe("python3");
    expect(Object.keys(make.targets)).toEqual(expect.arrayContaining(["new", "list", "build", "check", "serve", "unit", "smoke", "e2e", "test"]));
    expect(expand("$(if $(SLUG),sites/$(SLUG)/)", {}, "x")).toBe("sites/x/");
    expect(expand("$(if $(SLUG),sites/$(SLUG)/)", {}, "")).toBe("");
  });

  test("each layer's make shortcut runs exactly its first command", () => {
    const expected = {
      static: ["check", ""],
      "cli-unit": ["unit", ""],
      "site-unit": ["e2e", "<slug>"],
      smoke: ["smoke", ""],
      e2e: ["e2e", ""],
    };
    for (const layer of LAYERS) {
      const [target, slug] = expected[layer.id];
      expect(layer.make, layer.id).toBe(`make ${target}${slug ? " SLUG=<slug>" : ""}`);
      expect(run(target, slug), layer.id).toEqual([layer.commands[0]]);
    }
  });

  test("the one-site variants match the Makefile with SLUG set", () => {
    expect(run("smoke", "<slug>")).toEqual(["node tests/smoke.mjs <slug>"]);
    expect(run("e2e", "<slug>")).toEqual(["npx playwright test sites/<slug>/"]);
    expect(run("check", "<slug>")).toEqual(["python3 scripts/sites.py check <slug>"]);
    expect(LAYERS.find((l) => l.id === "static").commands[1]).toBe("python3 scripts/sites.py check <slug> --strict");
    expect(read("scripts/sites.py")).toContain('"--strict", action="store_true"');
  });

  test("make test runs unit, check, smoke and e2e in that order", () => {
    expect(make.targets.test.deps).toEqual(["unit", "check", "smoke", "e2e"]);
    expect(MAKE_TEST.runs).toBe("unit, check, smoke and e2e, in that order");
  });

  test("every CI command is a run step of the workflow, in order", () => {
    const steps = [...workflow.matchAll(/^\s*(?:- )?run: (.+)$/gm)].map((m) => m[1].trim());
    expect(CI.jobs.flatMap((job) => job.commands)).toEqual(steps);
    for (const job of CI.jobs) expect(workflow).toContain(`name: ${job.workflowName ?? job.name}`);
    expect(workflow).toMatch(/smoke:\n\s+name: Smoke test\n\s+needs: check/);
    expect(workflow).toMatch(/e2e:\n\s+name: End-to-end tests \(\$\{\{ matrix\.shard \}\}\/3\)\n\s+needs: check/);
    // The page says three shards: the matrix, SHARDS and the job name must agree.
    expect(workflow).toMatch(/shard: \[1, 2, 3\]/);
    expect(workflow).toContain("SHARD: ${{ matrix.shard }}");
    expect(workflow).toContain("SHARDS: 3");
    expect(workflow).toMatch(/push:\n\s+branches: \[main\]/);
    expect(workflow).toContain("pull_request:");
    expect(workflow).toContain("workflow_dispatch:");
    expect(CI.file).toBe(".github/workflows/sites.yml");
  });

  test("npm scripts used by CI are the commands the page names", () => {
    expect(pkg.scripts.smoke).toBe("node tests/smoke.mjs");
    expect(pkg.scripts.e2e).toBe("playwright test");
  });

  test("Playwright config claims: no workers set, parallel, no retries, 30 s, port 8123", () => {
    expect(config).not.toMatch(/\bworkers\s*:/);
    expect(config).toContain("fullyParallel: true");
    expect(config).toContain("retries: 0");
    expect(config).toContain("timeout: 30_000");
    expect(config).toContain("forbidOnly: Boolean(process.env.CI)");
    expect(config).toContain('testMatch: "*/tests/*.spec.mjs"');
    expect(config).toContain("process.env.E2E_PORT || 8123");
    expect(CI.workers).toContain("2 workers");
  });

  test("CLI claims: Python 3.9+, the five commands, the dev server rules", () => {
    const cli = read("scripts/sites.py");
    expect(cli).toContain("requires Python 3.9+");
    for (const command of ["new", "list", "build", "check", "serve"]) expect(cli).toContain(`add_parser("${command}"`);
    expect(cli).toContain('send_header("Cache-Control", "no-store")');
    expect(cli).toContain('"node_modules" in path.split("/")');
    expect(cli).toContain("manifest not written");
  });

  test("smoke test claims", () => {
    const smoke = read("tests/smoke.mjs");
    for (const phrase of ['"console"', '"pageerror"', '"requestfailed"', "res.status() >= 400", "expectCards"]) expect(smoke).toContain(phrase);
    for (const phrase of ["const DESKTOP = { width: 1280, height: 800 }", "const PHONE = { width: 320, height: 640 }", "const PHONE_LANDSCAPE = { width: 844, height: 390 }", "const MIN_TARGET_PX = 24", "hasTouch: true", "root.scrollWidth - root.clientWidth"]) expect(smoke).toContain(phrase);
    const smokeLayer = LAYERS.find((layer) => layer.id === "smoke");
    expect(smokeLayer.runs).toContain("1280 × 800");
    expect(smokeLayer.runs).toContain("320 × 640 and 844 × 390");
    expect(smokeLayer.catches).toContain("touch targets under 24 px");
  });

  test("lessons are complete sentences", () => {
    expect(LESSONS.length).toBeGreaterThanOrEqual(4);
    for (const lesson of LESSONS) {
      expect(lesson.title.length).toBeGreaterThan(10);
      expect(lesson.text).toMatch(/\.$/);
    }
  });

  test("the template's CSP is what the page says it is", () => {
    expect(read("templates/basic/index.html")).toContain(`content="default-src 'self';`);
    for (const placeholder of ["{{TITLE}}", "{{DESCRIPTION}}", "{{SLUG}}"]) expect(read("templates/basic/index.html")).toContain(placeholder);
  });
});
