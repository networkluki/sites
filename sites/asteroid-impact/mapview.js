// The map: a canvas with the Nordic or the world map, the impact zones as geodesic circles, the
// cities, Sweden's impact structures and the impact point, plus the animation. The base map is
// drawn once into an offscreen canvas and reused; zones and the animation are drawn on top.
// Canvas pixels are capped at 2 per CSS pixel. Nothing is drawn while the tab is hidden.
import { frameAt, timeline } from "./anim.js?v=7b6a7d53ef";
import { PROJECTIONS, distance, geodesicCircle, normLon } from "./geo.js?v=7b6a7d53ef";
import { CITIES, SWEDISH_CRATERS } from "./places.js?v=7b6a7d53ef";

const MAX_DPR = 2;
export const ZONE_ORDER = Object.freeze(["shaking", "windows", "collapse", "burns", "fireball", "crater"]);
export const ZONE_DASH = Object.freeze({ shaking: [7, 4], windows: [2, 3], collapse: [], burns: [9, 3, 2, 3], fireball: [], crater: [] });
const LABEL_SUBSET = new Set(["stockholm", "goteborg", "malmo", "umea", "lulea", "kiruna", "ostersund", "visby"]);
// Where each city's name goes relative to its dot, chosen so that neighbouring names do not overlap.
const LABEL_SIDE = Object.freeze({ goteborg: "left", karlstad: "left", orebro: "below", ostersund: "left", jonkoping: "below", gavle: "left" });

/**
 * Creates the map. `canvas` sits in `wrap`. Callbacks:
 *   onPick([lon, lat])       the visitor clicked or tapped a point
 *   onNudge(dLon, dLat)      the visitor pressed an arrow key on the focused map
 *   onAnim(state, frame)     animation state ("idle", "playing", "paused", "waiting", "done")
 */
export function createMap({ canvas, wrap, onPick, onNudge, onAnim }) {
  const ctx = canvas.getContext("2d");
  const base = document.createElement("canvas");
  const baseCtx = base.getContext("2d");
  let view = "nordic";
  let data = { nordic: null, world: null, counties: null };
  let model = { point: [18.1, 59.35], zones: null, layers: {}, ring: 0, result: null };
  let cssW = 0;
  let cssH = 0;
  let colors = null;
  let baseDirty = true;
  let pending = 0;
  let zonePaths = [];
  let drawCount = 0;
  const anim = { state: "idle", elapsed: 0, started: 0, tl: null, raf: 0, frame: null };
  let visible = true; // map on screen
  let reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const proj = () => PROJECTIONS[view];

  function readColors() {
    const cs = getComputedStyle(canvas);
    const v = (name) => cs.getPropertyValue(name).trim() || "#888";
    colors = {
      sea: v("--map-sea"), land: v("--map-land"), sweden: v("--map-sweden"), border: v("--map-border"), county: v("--map-county"),
      grid: v("--map-grid"), text: v("--map-text"), halo: v("--map-halo"), point: v("--map-point"), ring: v("--map-ring"),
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
    }
    return true;
  }

  const toXY = ([lon, lat], off = 0) => {
    const [u, v] = proj().forward([lon + off, lat]);
    return [u * cssW, v * cssH];
  };

  function ringPath(path, ring, off) {
    ring.forEach((pt, i) => {
      const [x, y] = toXY(pt, off);
      if (i) path.lineTo(x, y);
      else path.moveTo(x, y);
    });
    path.closePath();
  }

  /**
   * Path2D objects for a geodesic circle, with copies across the antimeridian: `path` to fill
   * (closed round a pole where needed) and `line` to stroke (the circle itself, without the
   * closing segments along the pole, which would show as lines at the map's top edge).
   */
  function circlePath(centre, radius) {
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
    const fontPx = cssW < 420 ? 11 : 12;
    g.font = `600 ${fontPx}px system-ui, sans-serif`;
    g.textBaseline = "middle";
    g.lineJoin = "round";
    if (view === "nordic" && model.layers.craters) {
      for (const s of SWEDISH_CRATERS) {
        const [x, y] = toXY([s.lon, s.lat]);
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
    if (view === "nordic" && model.layers.cities) {
      for (const c of CITIES) {
        const [x, y] = toXY([c.lon, c.lat]);
        g.beginPath();
        g.arc(x, y, 2.6, 0, Math.PI * 2);
        g.fillStyle = colors.text;
        g.fill();
        if (cssW >= 420 || LABEL_SUBSET.has(c.id)) {
          const side = LABEL_SIDE[c.id] ?? "right";
          g.textAlign = side === "left" ? "right" : side === "below" ? "center" : "left";
          const lx = side === "left" ? x - 5 : side === "below" ? x : x + 5;
          const ly = side === "below" ? y + fontPx * 0.95 : y;
          g.lineWidth = 3;
          g.strokeStyle = colors.halo;
          g.strokeText(c.name, lx, ly);
          g.fillText(c.name, lx, ly);
        }
      }
    }
    baseDirty = false;
  }

  function buildZones() {
    zonePaths = [];
    const z = model.zones;
    if (!z) return;
    for (const key of ZONE_ORDER) {
      if (!model.layers[key] || !(z[key] > 0)) continue;
      const c = circlePath(model.point, z[key]);
      if (c) zonePaths.push({ key, ...c });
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
    for (const zp of zonePaths) {
      ctx.globalAlpha = zp.key === "crater" ? 0.75 : zp.key === "fireball" ? 0.4 : 0.16;
      ctx.fillStyle = colors[zp.key];
      ctx.fill(zp.path, "evenodd");
      ctx.globalAlpha = 1;
      ctx.setLineDash(ZONE_DASH[zp.key]);
      ctx.strokeStyle = colors[zp.key];
      ctx.lineWidth = 2;
      ctx.stroke(zp.line);
    }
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
    // Impact point.
    const [, y] = toXY(model.point);
    for (const off of view === "world" ? [-360, 0, 360] : [0]) {
      const [px] = toXY(model.point, off);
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
    }
    ctx.restore();
    drawCount += 1;
    canvas.dataset.drawn = String(drawCount);
    canvas.dataset.view = view;
    canvas.dataset.zones = zonePaths.map((z) => z.key).join(" ");
  }

  function drawFrame(f) {
    const [x, y] = toXY(model.point);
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

  /** Starts (or restarts after it ended) the animation; resumes if paused. */
  function play() {
    if (reduced || !model.result || !model.zones) return;
    if (anim.state === "paused" || anim.state === "waiting") {
      if (canRun()) start();
      else setAnim("waiting");
      return;
    }
    const p = proj();
    const [minLon, maxLon, minLat, maxLat] = p.box;
    const corners = [[minLon, minLat], [minLon, maxLat], [maxLon, minLat], [maxLon, maxLat]];
    const extent = view === "world" ? Math.PI * 6.371e6 : Math.max(...corners.map((c) => distance(model.point, c)));
    anim.tl = timeline(model.result, model.zones, extent);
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
    buildZones();
    schedule();
  });
  if ("ResizeObserver" in window) {
    new ResizeObserver(() => {
      if (fit()) {
        buildZones();
        schedule();
      }
    }).observe(wrap);
  }
  window.addEventListener("resize", () => {
    if (fit()) {
      buildZones();
      schedule();
    }
  });

  // --- Input ---------------------------------------------------------------------------------------

  canvas.addEventListener("click", (event) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const u = (event.clientX - rect.left) / rect.width;
    const v = (event.clientY - rect.top) / rect.height;
    if (u < 0 || u > 1 || v < 0 || v > 1) return;
    let [lon, lat] = proj().inverse([u, v]);
    lon = normLon(lon);
    lat = Math.max(-90, Math.min(90, lat));
    onPick?.([lon, lat]);
  });
  canvas.addEventListener("keydown", (event) => {
    const step = event.shiftKey ? 1 : 0.1;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const m = moves[event.key];
    if (!m) return;
    event.preventDefault();
    onNudge?.(m[0], m[1]);
  });

  readColors();
  canvas.dataset.view = view;
  canvas.dataset.anim = anim.state;

  return {
    get view() {
      return view;
    },
    setView(next) {
      if (next === view) return;
      view = next;
      canvas.dataset.view = view;
      reset();
      baseDirty = true;
      fit();
      buildZones();
      schedule();
    },
    setData(next) {
      data = { ...data, ...next };
      baseDirty = true;
      schedule();
    },
    /** point [lon, lat], zones (radii), layers, ring (m), result (for the animation). */
    update(next) {
      const layersChanged = next.layers && (next.layers.cities !== model.layers.cities || next.layers.craters !== model.layers.craters);
      // Keep a copy of the layers: the caller changes its object in place, and comparing against
      // that same object next time would never see a change.
      model = { ...model, ...next, layers: next.layers ? { ...next.layers } : model.layers };
      if (layersChanged) baseDirty = true;
      fit();
      buildZones();
      schedule();
    },
    /** Draws now (used after the language or the layout changed). */
    redraw() {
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
    /** Does the projected view contain the point? */
    contains([lon, lat]) {
      const [minLon, maxLon, minLat, maxLat] = proj().box;
      return lon >= minLon && lon <= maxLon && lat >= minLat && lat <= maxLat;
    },
  };
}
