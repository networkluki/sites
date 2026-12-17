// The map: a canvas with the Nordic map, the world map or a close-up round the impact, the damage
// rings as geodesic circles with labels, the cities, Sweden's impact structures, the impact point,
// a probe marker, plus the animation. The base map is drawn once into an offscreen canvas and
// reused; rings and the animation are drawn on top. Canvas pixels are capped at 2 per CSS pixel.
// Nothing is drawn while the tab is hidden.
import { frameAt, timeline } from "./anim.js?v=97cab7d1bb";
import { NORDIC_BOX, PROJECTIONS, clampedRing, closeProjection, densify, destination, distance, fillRings, geodesicCircle, inBox, inRings, normLon, R_EARTH } from "./geo.js?v=97cab7d1bb";
import { CITIES, SWEDISH_CRATERS } from "./places.js?v=97cab7d1bb";
import { CAT_DASH, ZONE_CAT, levelColour, litRings, mixHex, niceLength, placeLabels, strength } from "./rings.js?v=97cab7d1bb";

const MAX_DPR = 2;
const HALF_EARTH = Math.PI * R_EARTH;
export const ZONE_ORDER = Object.freeze(["shaking", "windows", "collapse", "burns", "fireball", "crater"]);
export const ZONE_DASH = Object.freeze({ shaking: [7, 4], windows: [2, 3], collapse: [], burns: [9, 3, 2, 3], fireball: [], crater: [] });
const LABEL_SUBSET = new Set(["stockholm", "goteborg", "malmo", "umea", "lulea", "kiruna", "ostersund", "visby"]);
// Where each city's name goes relative to its dot, chosen so that neighbouring names do not overlap.
const LABEL_SIDE = Object.freeze({ goteborg: "left", karlstad: "left", orebro: "below", ostersund: "left", jonkoping: "below", gavle: "left" });
// Fill strength of the crater-category rings in "All levels"; the other rings are lines only.
const LEVEL_FILL = Object.freeze({ "crater-final": 0.55, "crater-transient": 0.3, "crater-cavity": 0.3, fireball: 0.3 });
// Candidate places for a ring's label: the top of the ring, then the bottom, then the diagonals.
const LABEL_BEARINGS = Object.freeze([0, 180, 45, 315, 135, 225]);
const LABEL_MIN_PX = 16; // rings smaller than this on screen get no label
const LABEL_FONT_PX = 11;

/**
 * Creates the map. `canvas` sits in `wrap`. Callbacks:
 *   onPick([lon, lat])       the visitor clicked or tapped a point (move mode)
 *   onProbe([lon, lat])      the visitor clicked a point, or pressed Enter on the cursor (probe mode)
 *   onNudge(dLon, dLat)      an arrow key on the focused map in move mode (degrees)
 *   onNudgeTo([lon, lat])    an arrow key in move mode in the close-up (an exact point)
 *   onZoom(dir)              + (1) or − (−1) on the focused map in the close-up
 *   onAnim(state, frame)     animation state ("idle", "playing", "paused", "waiting", "done")
 */
export function createMap({ canvas, wrap, onPick, onProbe, onNudge, onNudgeTo, onZoom, onAnim }) {
  const ctx = canvas.getContext("2d");
  const base = document.createElement("canvas");
  const baseCtx = base.getContext("2d");
  let view = "nordic";
  let close = { centre: [18.1, 59.35], radiusKm: 50 };
  let closeProj = null;
  let data = { nordic: null, world: null, counties: null };
  let model = {
    point: [18.1, 59.35],
    zones: null,
    layers: {},
    ring: 0,
    result: null,
    mode: "main", // "main" (the six zones) or "all" (every drawn level)
    levels: [], // the drawn levels in "All levels", largest first
    labels: {}, // short label text by zone key or level id
    scales: {}, // colour scale per category: { weak, strong }
    clickMode: "move",
    probe: null,
    lengthText: (m) => `${Math.round(m)} m`,
  };
  let highlight = null;
  let cursor = null; // keyboard cursor in probe mode
  let cssW = 0;
  let cssH = 0;
  let colors = null;
  let baseDirty = true;
  let pending = 0;
  let zonePaths = [];
  let zonesDirty = true; // the rings are rebuilt at the next draw
  let cityBoxes = []; // city name boxes on the base map, kept free of ring labels
  let drawCount = 0;
  const anim = { state: "idle", elapsed: 0, started: 0, tl: null, raf: 0, frame: null };
  let visible = true; // map on screen
  let reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const proj = () => {
    if (view !== "close") return PROJECTIONS[view];
    if (!closeProj || closeProj.centre[0] !== normLon(close.centre[0]) || closeProj.centre[1] !== close.centre[1] || closeProj.half !== close.radiusKm * 1000) {
      closeProj = closeProjection(close.centre, close.radiusKm);
    }
    return closeProj;
  };

  function readColors() {
    const cs = getComputedStyle(canvas);
    const v = (name) => cs.getPropertyValue(name).trim() || "#888888";
    colors = {
      sea: v("--map-sea"), land: v("--map-land"), sweden: v("--map-sweden"), border: v("--map-border"), county: v("--map-county"),
      grid: v("--map-grid"), text: v("--map-text"), halo: v("--map-halo"), point: v("--map-point"), ring: v("--map-ring"), probe: v("--map-probe"),
      crater: v("--z-crater"), fireball: v("--z-fireball"), burns: v("--z-burns"), collapse: v("--z-collapse"), windows: v("--z-windows"), shaking: v("--z-shaking"),
      structure: v("--map-structure"), blast: v("--anim-blast"), quake: v("--anim-quake"), ejecta: v("--anim-ejecta"),
    };
  }

  function fit() {
    const p = proj();
    const avail = wrap.clientWidth;
    if (!avail) return false;
    const maxH = Math.max(220, window.innerHeight * (window.innerHeight < 560 ? 0.82 : 0.74));
    let w = avail;
    let h = w / p.aspect;
    if (h > maxH) {
      h = maxH;
      w = h * p.aspect;
    }
    w = Math.floor(w);
    h = Math.floor(h);
    const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (w !== cssW || h !== cssH || canvas.width !== pw || canvas.height !== ph) {
      cssW = w;
      cssH = h;
      canvas.style.setProperty("width", `${w}px`);
      canvas.style.setProperty("height", `${h}px`);
      canvas.width = pw;
      canvas.height = ph;
      base.width = pw;
      base.height = ph;
      baseDirty = true;
      zonesDirty = true;
    }
    return true;
  }

  const toXY = ([lon, lat], off = 0) => {
    const [u, v] = proj().forward([lon + off, lat]);
    return [u * cssW, v * cssH];
  };

  // --- The close-up's plane -------------------------------------------------------------------

  /** Plane metres to CSS px. */
  const planeXY = ([x, y]) => {
    const k = cssW / (2 * proj().half);
    return [cssW / 2 + x * k, cssH / 2 - y * k];
  };
  /** Points farther than this (m) from the close-up's centre are pulled in (see geo.js clampedRing). */
  const cutDistance = () => Math.min(9000e3, 2.5 * Math.SQRT2 * proj().half);

  function addPoints(path, pts) {
    pts.forEach((pt, i) => {
      const [x, y] = planeXY(pt);
      if (i) path.lineTo(x, y);
      else path.moveTo(x, y);
    });
    path.closePath();
  }

  /**
   * Fills rings of [lon, lat] on the close-up (even-odd), turning the fill inside out for rings that
   * hold the far side of the Earth. `containsCentre(ring)` says whether a ring holds the centre.
   */
  function closeRegion(rings, containsCentre) {
    const p = proj();
    const path = new Path2D();
    for (const { points, invert } of fillRings(rings.map((r) => densify(r)), p.plane, cutDistance(), containsCentre)) {
      addPoints(path, points);
      if (invert) path.rect(-2, -2, cssW + 4, cssH + 4);
    }
    return path;
  }

  function closeLines(rings) {
    const p = proj();
    const path = new Path2D();
    for (const { points } of fillRings(rings.map((r) => densify(r)), p.plane, cutDistance(), () => false)) addPoints(path, points);
    return path;
  }

  /** Does the line from a to b run along the edge of the Nordic data's box (not a real border)? */
  function onBoxEdge(a, b) {
    const e = 1e-6;
    const [w, east, s, n] = NORDIC_BOX;
    return [[0, w], [0, east], [1, s], [1, n]].some(([i, v]) => Math.abs(a[i] - v) < e && Math.abs(b[i] - v) < e);
  }

  /** Country borders on the close-up, without the straight edges where the Nordic data is cut off. */
  function closeBorders(rings) {
    const p = proj();
    const cut = cutDistance();
    const path = new Path2D();
    for (const ring of rings) {
      let run = [];
      const flush = () => {
        if (run.length > 1) {
          clampedRing(densify(run), p.plane, cut).forEach((pt, i) => {
            const [x, y] = planeXY(pt);
            if (i) path.lineTo(x, y);
            else path.moveTo(x, y);
          });
        }
        run = [];
      };
      ring.forEach((pt, i) => {
        if (i && onBoxEdge(ring[i - 1], pt)) flush();
        run.push(pt);
      });
      flush();
    }
    return path;
  }

  // --- Rings --------------------------------------------------------------------------------------

  function ringPath(path, ring, off) {
    ring.forEach((pt, i) => {
      const [x, y] = toXY(pt, off);
      if (i) path.lineTo(x, y);
      else path.moveTo(x, y);
    });
    path.closePath();
  }

  /**
   * Path2D objects for a geodesic circle: `path` to fill (closed round a pole where needed) and
   * `line` to stroke (the circle itself, without the closing segments along the pole, which would
   * show as lines at the map's top edge). On the Nordic and world maps the circle is drawn with
   * copies across the antimeridian; on the close-up it is projected point by point.
   */
  function circlePath(centre, radius) {
    if (view === "close") return closeCircle(centre, radius);
    const c = geodesicCircle(centre, radius);
    if (c.kind === "none") return null;
    const path = new Path2D();
    const line = new Path2D();
    if (c.kind === "all" || c.kind === "outside") path.rect(-2, -2, cssW + 4, cssH + 4);
    if (c.kind !== "all") {
      const circle = c.pole ? c.ring.slice(0, -3) : c.ring;
      for (const off of [-360, 0, 360]) {
        ringPath(path, c.ring, off);
        circle.forEach((pt, i) => {
          const [x, y] = toXY(pt, off);
          if (i) line.lineTo(x, y);
          else line.moveTo(x, y);
        });
      }
    }
    return { path, line, kind: c.kind };
  }

  function closeCircle(centre, radius) {
    if (!(radius > 0)) return null;
    const path = new Path2D();
    if (radius >= HALF_EARTH * 0.9999) {
      path.rect(-2, -2, cssW + 4, cssH + 4);
      return { path, line: new Path2D(), kind: "all" };
    }
    const ring = [];
    for (let i = 0; i <= 256; i += 1) ring.push(destination(centre, (360 * i) / 256, radius));
    const inside = distance(proj().centre, centre) < radius;
    const [{ points, invert }] = fillRings([ring], proj().plane, cutDistance(), () => inside);
    addPoints(path, points);
    if (invert) path.rect(-2, -2, cssW + 4, cssH + 4);
    const line = new Path2D();
    addPoints(line, points);
    return { path, line, kind: "inside" };
  }

  /** Label anchors (CSS px) of a ring: points on it at LABEL_BEARINGS, nearest copy on world maps. */
  function labelAnchors(centre, radius) {
    if (!(radius > 0) || radius >= HALF_EARTH * 0.999) return [];
    const [cx, cy] = view === "close" ? planeXY(proj().plane(centre)) : toXY(centre);
    const anchors = [];
    for (const b of LABEL_BEARINGS) {
      const pt = destination(centre, b, radius);
      let xy;
      if (view === "close") xy = planeXY(proj().plane(pt));
      else {
        const options = (view === "world" ? [-360, 0, 360] : [0]).map((off) => toXY(pt, off));
        xy = options.reduce((best, o) => (Math.abs(o[0] - cx) < Math.abs(best[0] - cx) ? o : best));
      }
      anchors.push(xy);
    }
    // Too small on screen for a label: skip.
    const [tx, ty] = anchors[0];
    if (Math.hypot(tx - cx, ty - cy) < LABEL_MIN_PX) return [];
    return anchors;
  }

  // --- Base map ------------------------------------------------------------------------------------

  function drawRings(g, rings) {
    g.beginPath();
    for (const ring of rings) {
      ring.forEach((pt, i) => {
        const [x, y] = toXY(pt);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      });
      g.closePath();
    }
  }

  function drawBase() {
    const g = baseCtx;
    const dpr = base.width / cssW;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = colors.sea;
    g.fillRect(0, 0, cssW, cssH);
    cityBoxes = [];
    if (view === "close") drawCloseBase(g);
    else drawFlatBase(g);
    baseDirty = false;
  }

  function drawFlatBase(g) {
    // Graticule.
    const [minLon, maxLon, minLat, maxLat] = proj().box;
    const step = view === "nordic" ? 5 : 30;
    g.strokeStyle = colors.grid;
    g.lineWidth = 0.6;
    g.beginPath();
    for (let lon = Math.ceil(minLon / step) * step; lon <= maxLon; lon += step) {
      const [x1, y1] = toXY([lon, maxLat]);
      const [x2, y2] = toXY([lon, minLat]);
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
    }
    for (let lat = Math.ceil(minLat / step) * step; lat <= maxLat; lat += step) {
      const [x1, y1] = toXY([minLon, lat]);
      const [x2, y2] = toXY([maxLon, lat]);
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
    }
    g.stroke();
    if (view === "nordic" && data.nordic) {
      for (const c of data.nordic.countries) {
        drawRings(g, c.rings);
        g.fillStyle = c.code === "SE" ? colors.sweden : colors.land;
        g.fill("evenodd");
      }
      drawRings(g, data.nordic.lakes);
      g.fillStyle = colors.sea;
      g.fill("evenodd");
      if (data.counties) {
        drawRings(g, data.counties.rings);
        g.strokeStyle = colors.county;
        g.lineWidth = 0.6;
        g.stroke();
      }
      for (const c of data.nordic.countries) {
        drawRings(g, c.rings);
        g.strokeStyle = colors.border;
        g.lineWidth = c.code === "SE" ? 1.3 : 0.7;
        g.stroke();
      }
    } else if (view === "world" && data.world) {
      drawRings(g, data.world.land);
      g.fillStyle = colors.land;
      g.fill("evenodd");
      if (data.nordic) {
        const se = data.nordic.countries.find((c) => c.code === "SE");
        if (se) {
          drawRings(g, se.rings);
          g.fillStyle = colors.sweden;
          g.fill("evenodd");
        }
      }
    }
    if (view === "nordic") drawMarkers(g, toXY, true);
  }

  /** The close-up: world land everywhere, the detailed Nordic data inside the Nordic box. */
  function drawCloseBase(g) {
    const p = proj();
    const C = p.centre;
    if (data.world) {
      g.fillStyle = colors.land;
      g.fill(closeRegion(data.world.land, (ring) => inRings(C, [ring])), "evenodd");
    }
    if (data.nordic) {
      const [a, b, c, d] = NORDIC_BOX;
      const box = [[a, c], [b, c], [b, d], [a, d], [a, c]];
      g.save();
      g.clip(closeRegion([box], () => inBox(C, NORDIC_BOX)), "evenodd");
      g.fillStyle = colors.sea;
      g.fillRect(0, 0, cssW, cssH);
      for (const country of data.nordic.countries) {
        g.fillStyle = country.code === "SE" ? colors.sweden : colors.land;
        g.fill(closeRegion(country.rings, (ring) => inRings(C, [ring])), "evenodd");
      }
      if (data.nordic.lakes.length) {
        g.fillStyle = colors.sea;
        g.fill(closeRegion(data.nordic.lakes, (ring) => inRings(C, [ring])), "evenodd");
      }
      if (data.counties) {
        g.strokeStyle = colors.county;
        g.lineWidth = 0.6;
        g.stroke(closeLines(data.counties.rings));
      }
      for (const country of data.nordic.countries) {
        g.strokeStyle = colors.border;
        g.lineWidth = country.code === "SE" ? 1.3 : 0.7;
        g.stroke(closeBorders(country.rings));
      }
      g.restore();
    }
    const xy = (pt) => planeXY(p.plane(pt));
    drawMarkers(g, xy, false);
  }

  /** Impact structures and cities. `xy` maps [lon, lat] to CSS px. */
  function drawMarkers(g, xy, nordic) {
    const fontPx = cssW < 420 ? 11 : 12;
    g.font = `600 ${fontPx}px system-ui, sans-serif`;
    g.textBaseline = "middle";
    g.lineJoin = "round";
    const onMap = ([x, y]) => x >= -10 && x <= cssW + 10 && y >= -10 && y <= cssH + 10;
    if (model.layers.craters) {
      for (const s of SWEDISH_CRATERS) {
        const [x, y] = xy([s.lon, s.lat]);
        if (!onMap([x, y])) continue;
        g.beginPath();
        g.moveTo(x, y - 5);
        g.lineTo(x + 5, y + 4);
        g.lineTo(x - 5, y + 4);
        g.closePath();
        g.fillStyle = colors.structure;
        g.fill();
        g.strokeStyle = colors.halo;
        g.lineWidth = 1;
        g.stroke();
      }
    }
    if (model.layers.cities) {
      for (const c of CITIES) {
        const [x, y] = xy([c.lon, c.lat]);
        if (!onMap([x, y])) continue;
        g.beginPath();
        g.arc(x, y, 2.6, 0, Math.PI * 2);
        g.fillStyle = colors.text;
        g.fill();
        if (!nordic || cssW >= 420 || LABEL_SUBSET.has(c.id)) {
          const side = nordic ? LABEL_SIDE[c.id] ?? "right" : "right";
          g.textAlign = side === "left" ? "right" : side === "below" ? "center" : "left";
          const lx = side === "left" ? x - 5 : side === "below" ? x : x + 5;
          const ly = side === "below" ? y + fontPx * 0.95 : y;
          g.lineWidth = 3;
          g.strokeStyle = colors.halo;
          g.strokeText(c.name, lx, ly);
          g.fillText(c.name, lx, ly);
          const w = g.measureText(c.name).width;
          const left = side === "left" ? lx - w : side === "below" ? lx - w / 2 : lx;
          cityBoxes.push({ x: left - 3, y: ly - fontPx / 2 - 2, w: w + 6, h: fontPx + 4 });
        }
      }
    }
  }

  // --- Overlay: rings, labels, markers -------------------------------------------------------------

  /** What to draw: { id, cat, radius, colour, dash, fill, label } for every ring on the map. */
  function buildZones() {
    zonesDirty = false;
    zonePaths = [];
    if (model.mode === "all") {
      for (const level of model.levels) {
        const c = circlePath(model.point, level.radius);
        if (!c) continue;
        const scale = model.scales[level.cat] ?? { weak: colors.ring, strong: colors.ring };
        // Label text sits nearer the strong end of the scale than the line, so light (weak) levels
        // stay readable as text on the map.
        const labelColour = mixHex(scale.weak, scale.strong, 0.55 + 0.45 * strength(level));
        zonePaths.push({ id: level.id, cat: level.cat, radius: level.radius, colour: levelColour(level, scale), labelColour, dash: CAT_DASH[level.cat], fill: LEVEL_FILL[level.id] ?? 0, ...c });
      }
      return;
    }
    const z = model.zones;
    if (!z) return;
    for (const key of ZONE_ORDER) {
      if (!model.layers[key] || !(z[key] > 0)) continue;
      const c = circlePath(model.point, z[key]);
      if (c) zonePaths.push({ id: key, key, cat: ZONE_CAT[key], radius: z[key], colour: colors[key], labelColour: colors[key], dash: ZONE_DASH[key], fill: key === "crater" ? 0.75 : key === "fireball" ? 0.4 : 0.16, ...c });
    }
  }

  function drawOverlay(frame) {
    const dpr = canvas.width / cssW;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, cssW, cssH);
    ctx.clip();
    const playing = frame && frame.phase !== "entry";
    const lit = playing ? litRings(zonePaths, frame) : null;
    const focus = zonePaths.some((z) => z.id === highlight) ? highlight : null;
    const alphaOf = (zp) => (focus && zp.id !== focus ? 0.22 : lit && !lit.has(zp.id) ? 0.25 : 1);
    const order = focus ? [...zonePaths.filter((z) => z.id !== focus), ...zonePaths.filter((z) => z.id === focus)] : zonePaths;
    for (const zp of order) {
      const a = alphaOf(zp);
      const strong = zp.id === focus;
      const fill = strong ? Math.max(zp.fill, 0.2) : zp.fill;
      if (fill > 0) {
        ctx.globalAlpha = fill * a;
        ctx.fillStyle = zp.colour;
        ctx.fill(zp.path, "evenodd");
      }
      if (model.mode === "all" || strong) {
        // A halo under the line keeps light colours readable on the map.
        ctx.globalAlpha = 0.75 * a;
        ctx.setLineDash([]);
        ctx.strokeStyle = colors.halo;
        ctx.lineWidth = strong ? 6 : 4;
        ctx.stroke(zp.line);
      }
      ctx.globalAlpha = a;
      ctx.setLineDash(zp.dash);
      ctx.strokeStyle = zp.colour;
      ctx.lineWidth = strong ? 3.5 : 2;
      ctx.stroke(zp.line);
    }
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    if (model.layers.ring && model.ring > 0) {
      const c = circlePath(model.point, model.ring);
      if (c) {
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = colors.ring;
        ctx.lineWidth = 1.5;
        ctx.stroke(c.line);
        ctx.setLineDash([]);
      }
    }
    if (frame) drawFrame(frame);
    const marks = drawPoints();
    const placed = drawLabels(marks, focus, alphaOf);
    if (view === "close") drawScale();
    ctx.restore();
    drawCount += 1;
    canvas.dataset.drawn = String(drawCount);
    canvas.dataset.view = view;
    canvas.dataset.zones = model.mode === "main" ? zonePaths.map((z) => z.key).join(" ") : "";
    canvas.dataset.rings = zonePaths.map((z) => z.id).join(" ");
    canvas.dataset.labels = placed.map((p) => p.id).join(" ");
    canvas.dataset.highlight = focus ?? "";
    canvas.dataset.lit = lit ? String(lit.size) : "";
    canvas.dataset.zoom = view === "close" ? String(close.radiusKm) : "";
    canvas.dataset.probe = model.probe ? model.probe.map((x) => x.toFixed(4)).join(",") : "";
    canvas.dataset.cursor = cursor ? cursor.map((x) => x.toFixed(4)).join(",") : "";
  }

  /** The impact point, the probe and the keyboard cursor; returns their boxes (kept free of labels). */
  function drawPoints() {
    const boxes = [];
    const at = (pt) => {
      if (view === "close") return [planeXY(proj().plane(pt))];
      const [, y] = toXY(pt);
      return (view === "world" ? [-360, 0, 360] : [0]).map((off) => [toXY(pt, off)[0], y]);
    };
    for (const [px, y] of at(model.point)) {
      if (px < -20 || px > cssW + 20) continue;
      ctx.lineWidth = 4;
      ctx.strokeStyle = colors.halo;
      ctx.beginPath();
      ctx.arc(px, y, 7, 0, Math.PI * 2);
      ctx.moveTo(px - 12, y);
      ctx.lineTo(px + 12, y);
      ctx.moveTo(px, y - 12);
      ctx.lineTo(px, y + 12);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = colors.point;
      ctx.stroke();
      boxes.push({ x: px - 14, y: y - 14, w: 28, h: 28 });
    }
    if (model.probe) {
      for (const [px, y] of at(model.probe)) {
        if (px < -20 || px > cssW + 20) continue;
        ctx.beginPath();
        ctx.moveTo(px, y - 9);
        ctx.lineTo(px + 7, y);
        ctx.lineTo(px, y + 9);
        ctx.lineTo(px - 7, y);
        ctx.closePath();
        ctx.lineWidth = 4;
        ctx.strokeStyle = colors.halo;
        ctx.stroke();
        ctx.fillStyle = colors.probe;
        ctx.fill();
        boxes.push({ x: px - 10, y: y - 11, w: 20, h: 22 });
      }
    }
    if (cursor && model.clickMode === "probe") {
      for (const [px, y] of at(cursor)) {
        if (px < -20 || px > cssW + 20) continue;
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = colors.probe;
        ctx.beginPath();
        ctx.arc(px, y, 11, 0, Math.PI * 2);
        ctx.moveTo(px - 16, y);
        ctx.lineTo(px + 16, y);
        ctx.moveTo(px, y - 16);
        ctx.lineTo(px, y + 16);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    return boxes;
  }

  /** Ring labels where they fit without covering each other, the markers or the city names. */
  function drawLabels(marks, focus, alphaOf) {
    if (!zonePaths.length) return [];
    ctx.font = `600 ${LABEL_FONT_PX}px system-ui, sans-serif`;
    const byId = new Map(zonePaths.map((z) => [z.id, z]));
    const items = [];
    const ordered = focus ? [byId.get(focus), ...zonePaths.filter((z) => z.id !== focus)] : zonePaths;
    for (const zp of ordered) {
      const text = model.labels[zp.id];
      if (!text) continue;
      const anchors = labelAnchors(model.point, zp.radius);
      if (!anchors.length) continue;
      items.push({ id: zp.id, w: ctx.measureText(text).width + 2, h: LABEL_FONT_PX + 3, anchors });
    }
    const placed = placeLabels(items, { width: cssW, height: cssH, obstacles: [...marks, ...cityBoxes] });
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    for (const p of placed) {
      const zp = byId.get(p.id);
      const x = p.x + p.w / 2;
      const y = p.y + p.h / 2;
      ctx.globalAlpha = Math.max(0.45, alphaOf(zp));
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = colors.halo;
      ctx.strokeText(model.labels[p.id], x, y);
      ctx.fillStyle = zp.labelColour;
      ctx.fillText(model.labels[p.id], x, y);
    }
    ctx.globalAlpha = 1;
    return placed;
  }

  /** The close-up's scale bar, bottom left. */
  function drawScale() {
    const k = cssW / (2 * proj().half); // px per m
    const metres = niceLength((Math.min(160, cssW * 0.35)) / k);
    if (!metres) return;
    const len = metres * k;
    const x = 10;
    const y = cssH - 12;
    const text = model.lengthText(metres);
    ctx.font = `600 ${LABEL_FONT_PX}px system-ui, sans-serif`;
    ctx.lineJoin = "round";
    ctx.strokeStyle = colors.halo;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x, y);
    ctx.lineTo(x + len, y);
    ctx.lineTo(x + len, y - 5);
    ctx.stroke();
    ctx.strokeStyle = colors.text;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = colors.halo;
    ctx.strokeText(text, x, y - 7);
    ctx.fillStyle = colors.text;
    ctx.fillText(text, x, y - 7);
    canvas.dataset.scale = String(metres);
  }

  function drawFrame(f) {
    const [x, y] = view === "close" ? planeXY(proj().plane(model.point)) : toXY(model.point);
    if (f.phase === "entry") {
      // A streak coming in from the upper left (the direction is not modelled).
      const len = Math.min(cssW, cssH) * 0.45;
      const sx = x - len * (1 - f.entry);
      const sy = y - len * (1 - f.entry) * 0.8;
      const grad = ctx.createLinearGradient(sx - 60, sy - 48, sx, sy);
      grad.addColorStop(0, "rgba(255,255,255,0)");
      grad.addColorStop(1, colors.point);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx - 60, sy - 48);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      return;
    }
    if (f.flash > 0) {
      const r = Math.max(cssW, cssH) * 0.35;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,250,230,${f.flash})`);
      g.addColorStop(1, "rgba(255,250,230,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cssW, cssH);
    }
    const ring = (radius, color, width) => {
      if (!(radius > 0)) return;
      const c = circlePath(model.point, radius);
      if (!c) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke(c.line);
    };
    ring(f.ejecta, colors.ejecta, 3);
    ring(f.seismic, colors.quake, 2);
    ring(f.blast, colors.blast, 3);
  }

  function draw() {
    pending = 0;
    if (document.hidden || !fit() || !colors) return;
    if (zonesDirty) buildZones();
    if (baseDirty) drawBase();
    if (anim.state === "playing" || anim.state === "waiting" || anim.state === "paused") drawOverlay(anim.frame);
    else drawOverlay(null);
  }

  function schedule() {
    if (!pending) pending = requestAnimationFrame(draw);
  }

  // --- Animation ---------------------------------------------------------------------------------

  function setAnim(state) {
    anim.state = state;
    canvas.dataset.anim = state;
    onAnim?.(state, anim.frame);
  }

  function tick(now) {
    anim.raf = 0;
    if (anim.state !== "playing") return;
    anim.elapsed = (now - anim.started) / 1000;
    anim.frame = frameAt(anim.tl, anim.elapsed);
    canvas.dataset.animTime = String(Math.round(anim.frame.time));
    if (anim.frame.phase === "done") {
      anim.frame = null;
      setAnim("done");
      draw();
      return;
    }
    onAnim?.("playing", anim.frame);
    draw();
    anim.raf = requestAnimationFrame(tick);
  }

  function canRun() {
    return !document.hidden && visible;
  }

  function start() {
    anim.started = performance.now() - anim.elapsed * 1000;
    setAnim("playing");
    if (!anim.raf) anim.raf = requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (anim.raf) cancelAnimationFrame(anim.raf);
    anim.raf = 0;
  }

  /** The largest distance (m) from the impact worth animating on the current map. */
  function extent() {
    if (view === "world") return HALF_EARTH;
    if (view === "close") return distance(model.point, proj().centre) + Math.SQRT2 * proj().half;
    const [minLon, maxLon, minLat, maxLat] = proj().box;
    const corners = [[minLon, minLat], [minLon, maxLat], [maxLon, minLat], [maxLon, maxLat]];
    return Math.max(...corners.map((c) => distance(model.point, c)));
  }

  /** Starts (or restarts after it ended) the animation; resumes if paused. */
  function play() {
    if (reduced || !model.result || !model.zones) return;
    if (anim.state === "paused" || anim.state === "waiting") {
      if (canRun()) start();
      else setAnim("waiting");
      return;
    }
    // In "All levels" the blast ring runs out to the largest blast ring drawn.
    const blastRings = model.mode === "all" ? model.levels.filter((l) => l.cat === "blast").map((l) => l.radius) : [];
    const zones = blastRings.length ? { ...model.zones, windows: Math.max(model.zones.windows, ...blastRings) } : model.zones;
    anim.tl = timeline(model.result, zones, extent());
    anim.elapsed = 0;
    anim.frame = frameAt(anim.tl, 0);
    canvas.dataset.animTime = "0";
    if (canRun()) start();
    else setAnim("waiting");
  }

  function pause() {
    if (anim.state !== "playing" && anim.state !== "waiting") return;
    stopLoop();
    setAnim("paused");
  }

  /** Stops the animation and returns to the still map (on any change of the scenario). */
  function reset() {
    stopLoop();
    anim.elapsed = 0;
    anim.frame = null;
    anim.tl = null;
    if (anim.state !== "idle") setAnim("idle");
    canvas.dataset.animTime = "0";
  }

  function suspendOrResume() {
    if (anim.state === "playing" && !canRun()) {
      stopLoop();
      setAnim("waiting");
    } else if (anim.state === "waiting" && canRun()) {
      start();
    }
  }

  document.addEventListener("visibilitychange", () => {
    suspendOrResume();
    if (!document.hidden) schedule();
  });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      for (const e of entries) visible = e.isIntersecting;
      suspendOrResume();
    }).observe(canvas);
  }
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", (e) => {
    reduced = e.matches;
    if (reduced) {
      reset();
      schedule();
    }
  });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    readColors();
    baseDirty = true;
    zonesDirty = true;
    schedule();
  });
  // The canvas takes its new size at once (the layout is already known here); the rings are
  // rebuilt and drawn at the next frame.
  const resized = () => {
    if (fit()) {
      zonesDirty = true;
      schedule();
    }
  };
  if ("ResizeObserver" in window) new ResizeObserver(resized).observe(wrap);
  window.addEventListener("resize", resized);

  // --- Input ---------------------------------------------------------------------------------------

  /** The point under a CSS-pixel position on the canvas, or null outside the map. */
  function pointAt(u, v) {
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;
    let [lon, lat] = proj().inverse([u, v]);
    lon = normLon(lon);
    lat = Math.max(-90, Math.min(90, lat));
    return [lon, lat];
  }

  canvas.addEventListener("click", (event) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const pt = pointAt((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
    if (!pt) return;
    if (model.clickMode === "probe") {
      cursor = pt;
      onProbe?.(pt);
    } else onPick?.(pt);
  });

  /** A step from `from` towards the arrow key's direction: degrees on the flat maps, km on the close-up. */
  function stepFrom(from, key, big) {
    if (view === "close") {
      const b = { ArrowUp: 0, ArrowRight: 90, ArrowDown: 180, ArrowLeft: 270 }[key];
      const [lon, lat] = destination(from, b, (close.radiusKm * 1000) / (big ? 4 : 20));
      return [normLon(lon), lat];
    }
    const s = big ? 1 : 0.1;
    const d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[key];
    return [normLon(from[0] + d[0]), Math.max(-90, Math.min(90, from[1] + d[1]))];
  }

  canvas.addEventListener("keydown", (event) => {
    const arrows = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
    if (view === "close" && (event.key === "+" || event.key === "=" || event.key === "-" || event.key === "−")) {
      event.preventDefault();
      onZoom?.(event.key === "+" || event.key === "=" ? 1 : -1);
      return;
    }
    if (model.clickMode === "probe") {
      if (arrows.includes(event.key)) {
        event.preventDefault();
        cursor = stepFrom(cursor ?? model.probe ?? model.point, event.key, event.shiftKey);
        draw(); // at once, so a fast key press is never lost behind a pending frame
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        const pt = cursor ?? model.probe ?? model.point;
        cursor = pt;
        onProbe?.(pt);
      }
      return;
    }
    if (!arrows.includes(event.key)) return;
    event.preventDefault();
    if (view === "close") {
      onNudgeTo?.(stepFrom(model.point, event.key, event.shiftKey));
      return;
    }
    const step = event.shiftKey ? 1 : 0.1;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const m = moves[event.key];
    onNudge?.(m[0], m[1]);
  });

  readColors();
  canvas.dataset.view = view;
  canvas.dataset.anim = anim.state;

  return {
    get view() {
      return view;
    },
    /** The close-up's centre and zoom (km from the centre to the edge). */
    get close() {
      return { centre: [...close.centre], radiusKm: close.radiusKm };
    },
    /** Switches the view; `closeView` ({ centre, radiusKm }) sets the close-up's centre and zoom. */
    setView(next, closeView = null) {
      const changedClose = closeView && (closeView.centre[0] !== close.centre[0] || closeView.centre[1] !== close.centre[1] || closeView.radiusKm !== close.radiusKm);
      if (closeView) close = { centre: [...closeView.centre], radiusKm: closeView.radiusKm };
      if (next === view && !(next === "close" && changedClose)) return;
      view = next;
      canvas.dataset.view = view;
      reset();
      baseDirty = true;
      zonesDirty = true;
      fit(); // the new view's size at once, so nothing below the map jumps a frame later
      schedule();
    },
    setData(next) {
      data = { ...data, ...next };
      baseDirty = true;
      schedule();
    },
    /**
     * point [lon, lat], zones (radii), layers, ring (m), result (for the animation), mode, levels
     * (drawn levels), labels, scales, clickMode, probe, lengthText(m).
     */
    update(next) {
      const layersChanged = next.layers && (next.layers.cities !== model.layers.cities || next.layers.craters !== model.layers.craters);
      // Keep a copy of the layers: the caller changes its object in place, and comparing against
      // that same object next time would never see a change.
      model = { ...model, ...next, layers: next.layers ? { ...next.layers } : model.layers };
      if (model.clickMode !== "probe") cursor = null;
      if (layersChanged) baseDirty = true;
      // The first time, the canvas takes its size at once. After that it is measured and the rings
      // rebuilt at the next frame: reading the layout here, right after the page changed, would
      // force a layout of the whole page on every slider step.
      if (!cssW) fit();
      zonesDirty = true;
      schedule();
    },
    /** Highlights one ring (a zone key or a level id) and dims the others; null for none. */
    setHighlight(id) {
      if (highlight === id) return;
      highlight = id;
      schedule();
    },
    /** Draws now (used after the language or the layout changed). */
    redraw() {
      readColors();
      fit();
      buildZones();
      draw();
    },
    play,
    pause,
    reset,
    get animState() {
      return anim.state;
    },
    get reducedMotion() {
      return reduced;
    },
    /** Does the current view show the point? */
    contains(pt) {
      if (view === "close") {
        const [u, v] = proj().forward(pt);
        return u >= 0 && u <= 1 && v >= 0 && v <= 1;
      }
      const [lon, lat] = pt;
      const [minLon, maxLon, minLat, maxLat] = proj().box;
      return lon >= minLon && lon <= maxLon && lat >= minLat && lat <= maxLat;
    },
  };
}
