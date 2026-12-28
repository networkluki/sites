// The map: a canvas with coastlines, towns, damage zones, fallout and a distance ring. Panning,
// zooming and picking a place. Colours come from the stylesheet's custom properties.
import { circle, clampToBox, plume, projection, SWEDEN_VIEW } from "./geo.js?v=2d2f7d4d1b";

const HEIGHT_KM = Object.freeze({ min: 2, max: 2400 });
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function createMap(canvas, { onPick }) {
  const ctx = canvas.getContext("2d");
  let view = { ...SWEDEN_VIEW };
  let data = null;
  let places = null;
  let scene = null;
  let size = { w: 0, h: 0 };
  let frame = 0;
  let glide = 0;
  let drawn = 0;

  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const proj = () => projection(view, size.w, size.h);
  const redraw = () => {
    if (!frame) frame = requestAnimationFrame(draw);
  };

  function setView(next) {
    view = {
      lat: Math.min(71, Math.max(53.5, next.lat)),
      lon: Math.min(32, Math.max(4, next.lon)),
      heightKm: Math.min(HEIGHT_KM.max, Math.max(HEIGHT_KM.min, next.heightKm)),
    };
    canvas.dataset.height = view.heightKm.toFixed(2);
    redraw();
  }

  function moveTo(target) {
    cancelAnimationFrame(glide);
    if (reduced() || !size.h) {
      setView(target);
      return;
    }
    const from = { ...view };
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / 350));
      const e = 1 - (1 - t) ** 3;
      setView({
        lat: from.lat + (target.lat - from.lat) * e,
        lon: from.lon + (target.lon - from.lon) * e,
        heightKm: from.heightKm * (target.heightKm / from.heightKm) ** e,
      });
      if (t < 1) glide = requestAnimationFrame(step);
    };
    glide = requestAnimationFrame(step);
  }

  const zoom = (factor) => moveTo({ ...view, heightKm: view.heightKm * factor });

  function tracePairs(p, ring) {
    for (let i = 0; i < ring.length; i += 2) {
      const [x, y] = p.toPx(ring[i + 1], ring[i]);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
  }
  function trace(p, points) {
    points.forEach(([la, lo], i) => {
      const [x, y] = p.toPx(la, lo);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.closePath();
  }

  function drawLabels(p) {
    if (!places) return;
    const limit = view.heightKm > 900 ? 90000 : view.heightKm > 350 ? 45000 : view.heightKm > 120 ? 12000 : view.heightKm > 45 ? 3000 : 0;
    const taken = [];
    ctx.font = `600 12px ${css("--font-body")}`;
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    for (const t of places.towns) {
      if (t.people < limit * (t.se ? 1 : 4)) continue;
      const [x, y] = p.toPx(t.lat, t.lon);
      if (x < 0 || y < 10 || x > size.w || y > size.h - 10) continue;
      const w = ctx.measureText(t.name).width;
      const here = scene ? p.toPx(scene.lat, scene.lon) : [-99, -99];
      const gap = Math.hypot(x - here[0], y - here[1]) < 12 ? 14 : 7; // clear of the cross
      const left = x + gap + w > size.w - 4 ? x - gap - w : x + gap;
      if (left < 2) continue;
      const box = [left - 2, y - 8, left + w + 2, y + 8];
      if (taken.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
      taken.push(box);
      ctx.fillStyle = css("--map-label");
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, 7);
      ctx.fill();
      ctx.strokeStyle = css("--map-halo");
      ctx.lineWidth = 3.5;
      ctx.strokeText(t.name, left, y);
      ctx.fillText(t.name, left, y);
      if (taken.length > 45) break;
    }
  }

  function drawScale(p) {
    const max = size.w * 0.32 * p.kmPerPx;
    const power = 10 ** Math.floor(Math.log10(max));
    const km = [5, 2, 1].map((m) => m * power).find((v) => v <= max) ?? power;
    const w = km / p.kmPerPx;
    const y = size.h - 14;
    const label = km < 1 ? `${Math.round(km * 1000)} m` : `${km} km`;
    ctx.lineCap = "butt";
    for (const [colour, width] of [[css("--map-halo"), 5], [css("--map-label"), 2]]) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(12, y - 5);
      ctx.lineTo(12, y);
      ctx.lineTo(12 + w, y);
      ctx.lineTo(12 + w, y - 5);
      ctx.stroke();
    }
    ctx.font = `600 12px ${css("--font-body")}`;
    ctx.textBaseline = "alphabetic";
    ctx.strokeStyle = css("--map-halo");
    ctx.lineWidth = 3.5;
    ctx.strokeText(label, 16, y - 8);
    ctx.fillStyle = css("--map-label");
    ctx.fillText(label, 16, y - 8);
  }

  function draw() {
    frame = 0;
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    size = { w: box.width, h: box.height };
    const [cw, ch] = [Math.round(box.width * dpr), Math.round(box.height * dpr)];
    if (canvas.width !== cw || canvas.height !== ch) Object.assign(canvas, { width: cw, height: ch });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const p = proj();
    ctx.fillStyle = css("--map-water");
    ctx.fillRect(0, 0, size.w, size.h);
    if (data) {
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = css("--map-coast");
      for (const c of data.land) {
        ctx.beginPath();
        for (const r of c.rings) tracePairs(p, r);
        ctx.fillStyle = css(c.code === "SE" ? "--map-sweden" : "--map-land");
        ctx.fill("evenodd");
        ctx.stroke();
      }
      ctx.beginPath();
      for (const r of data.lakes) tracePairs(p, r);
      ctx.fillStyle = css("--map-water");
      ctx.fill();
    }
    if (places) {
      ctx.fillStyle = css("--map-town");
      for (const t of places.towns) {
        const [x, y] = p.toPx(t.lat, t.lon);
        const r = t.r / p.kmPerPx;
        if (r < 0.7 || x < -r || y < -r || x > size.w + r || y > size.h + r) continue;
        ctx.globalAlpha = r > 160 ? 0.5 : 1; // a town that fills the map must not hide the coast
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (scene) {
      for (const f of scene.fallout) {
        ctx.beginPath();
        trace(p, plume(scene.lat, scene.lon, scene.towards, f.length, f.width));
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = css(`--z-${f.id}`);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = css(`--z-${f.id}`);
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      for (const z of [...scene.rings].sort((a, b) => b.km - a.km)) {
        const colour = css(`--z-${z.id}`);
        ctx.beginPath();
        trace(p, circle(scene.lat, scene.lon, z.km));
        const line = z.group === "heat" || z.group === "ray";
        if (!line) {
          ctx.globalAlpha = z.group === "core" ? 0.85 : 0.26;
          ctx.fillStyle = colour;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.setLineDash(z.group === "heat" ? [8, 5] : z.group === "ray" ? [2, 4] : []);
        ctx.strokeStyle = colour;
        ctx.lineWidth = z.id === scene.focus ? 5 : line ? 2.4 : 1.6;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    drawLabels(p);
    if (scene) {
      if (scene.probeKm > 0) {
        ctx.beginPath();
        trace(p, circle(scene.lat, scene.lon, scene.probeKm));
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = css("--map-label");
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const [x, y] = p.toPx(scene.lat, scene.lon);
      for (const [colour, width] of [[css("--map-halo"), 5], [css("--map-label"), 2]]) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x - 9, y);
        ctx.lineTo(x + 9, y);
        ctx.moveTo(x, y - 9);
        ctx.lineTo(x, y + 9);
        ctx.stroke();
      }
    }
    drawScale(p);
    drawn += 1;
    canvas.dataset.drawn = String(drawn);
  }

  // --- Pointer and keyboard ---
  const pointers = new Map();
  let start = null;
  let moved = false;
  const local = (e) => {
    const b = canvas.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  };
  const gesture = () => {
    const pts = [...pointers.values()];
    const x = pts.reduce((s, q) => s + q[0], 0) / pts.length;
    const y = pts.reduce((s, q) => s + q[1], 0) / pts.length;
    return { x, y, spread: pts.length > 1 ? Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]) : 0 };
  };
  const begin = () => {
    const g = gesture();
    const [lat, lon] = proj().toGeo(g.x, g.y);
    start = { ...g, lat, lon, heightKm: view.heightKm };
  };
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    cancelAnimationFrame(glide);
    if (!pointers.size) moved = false;
    pointers.set(e.pointerId, local(e));
    canvas.setPointerCapture(e.pointerId);
    begin();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, local(e));
    const g = gesture();
    if (Math.hypot(g.x - start.x, g.y - start.y) > 6 || pointers.size > 1) moved = true;
    // One finger scrolls the page; the mouse, a pen or two fingers move the map.
    if (!moved || (e.pointerType === "touch" && pointers.size < 2)) return;
    const heightKm = start.spread && g.spread ? (start.heightKm * start.spread) / g.spread : start.heightKm;
    // Keep the point that was grabbed under the pointer.
    const next = projection({ ...view, heightKm }, size.w, size.h);
    const [lat, lon] = next.toGeo(g.x, g.y);
    setView({ lat: view.lat + start.lat - lat, lon: view.lon + start.lon - lon, heightKm });
  });
  const end = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size) begin();
    else if (e.type === "pointerup" && !moved) onPick(...clampToBox(...proj().toGeo(...local(e))));
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  // Two fingers belong to the map, not to the page.
  const keepTwoFingers = (e) => {
    if (e.touches.length > 1 && e.cancelable) e.preventDefault();
  };
  canvas.addEventListener("touchstart", keepTwoFingers, { passive: false });
  canvas.addEventListener("touchmove", keepTwoFingers, { passive: false });
  canvas.addEventListener("wheel", (e) => {
    // Plain scrolling moves the page, as elsewhere; Ctrl/Cmd + wheel (or a pinch) zooms the map.
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    cancelAnimationFrame(glide);
    setView({ ...view, heightKm: view.heightKm * Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.005) });
  }, { passive: false });
  canvas.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "+" || e.key === "=") zoom(1 / 1.6);
    else if (e.key === "-") zoom(1.6);
    else {
      const step = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
      if (!step || !scene) return;
      const p = proj();
      const [x, y] = p.toPx(scene.lat, scene.lon);
      const px = size.h / 20;
      onPick(...clampToBox(...p.toGeo(x + step[0] * px, y + step[1] * px)));
    }
    e.preventDefault();
  });
  new ResizeObserver(redraw).observe(canvas);

  return {
    redraw,
    zoom,
    moveTo,
    setView,
    setData(d, p) {
      data = d;
      places = p;
      redraw();
    },
    setScene(s) {
      scene = s;
      redraw();
    },
    /** Pixel position of a point, for tests. */
    toPx: (lat, lon) => proj().toPx(lat, lon),
    get view() {
      return { ...view };
    },
  };
}
