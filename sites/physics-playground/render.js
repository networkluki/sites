// Draws a scene on a 2D canvas. Only drawing: no state and no physics here. The picture is dark in
// both colour schemes; the words on it are passed in, already translated.
import { RADIUS as CHARGE_RADIUS, FIELD } from "./charges.js?v=37965fda08";
import { BOX, RADIUS as GAS_RADIUS, V300 } from "./gas.js?v=37965fda08";
import { fronts } from "./light.js?v=37965fda08";
import { KMS, STAR_RADIUS } from "./orbit.js?v=37965fda08";
import { ROOM } from "./sandbox.js?v=37965fda08";
import { fit, toScreen } from "./view.js?v=37965fda08";

const TAU = 2 * Math.PI;
const INK = "#e9ebf5";
const DIM = "rgba(233, 235, 245, 0.55)";
const VELOCITY = "#7fe0a3";
const PULL = "#ffd27a";
const FONT = '600 13px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function disc(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.5, r), 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}
function line(ctx, x1, y1, x2, y2, colour, width = 1, dash = []) {
  ctx.beginPath();
  ctx.setLineDash(dash);
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.setLineDash([]);
}
/** An arrow from (x, y); nothing for very short ones. */
function arrow(ctx, x, y, dx, dy, colour) {
  let length = Math.hypot(dx, dy);
  if (length < 3) return;
  const most = 130;
  if (length > most) {
    dx *= most / length;
    dy *= most / length;
    length = most;
  }
  const ux = dx / length;
  const uy = dy / length;
  const head = Math.min(9, length * 0.5);
  line(ctx, x, y, x + dx - ux * head * 0.7, y + dy - uy * head * 0.7, colour, 2.5);
  ctx.beginPath();
  ctx.moveTo(x + dx, y + dy);
  ctx.lineTo(x + dx - ux * head - uy * head * 0.55, y + dy - uy * head + ux * head * 0.55);
  ctx.lineTo(x + dx - ux * head + uy * head * 0.55, y + dy - uy * head - ux * head * 0.55);
  ctx.closePath();
  ctx.fillStyle = colour;
  ctx.fill();
}
function words(ctx, text, x, y, { align = "center", colour = INK, width = 1e4 } = {}) {
  ctx.font = FONT;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  const w = Math.min(ctx.measureText(text).width, width);
  const left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  ctx.fillStyle = "rgba(9, 12, 24, 0.72)";
  ctx.fillRect(left - 4, y - 9, w + 8, 18);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y, width);
}

// --- Sandbox ------------------------------------------------------------------------------------------------

/** Each kind is drawn around (0, 0) with radius r, already turned by its angle. */
const THINGS = {
  ball(ctx, r) {
    disc(ctx, 0, 0, r, "#e9793a");
    ctx.strokeStyle = "#5b2508";
    ctx.lineWidth = Math.max(1, r * 0.08);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, TAU);
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.moveTo(0, -r);
    ctx.lineTo(0, r);
    ctx.stroke();
  },
  heavy(ctx, r) {
    disc(ctx, 0, 0, r, "#5a6bd6");
    disc(ctx, -r * 0.3, -r * 0.35, r * 0.13, "#141a3d");
    disc(ctx, r * 0.08, -r * 0.5, r * 0.13, "#141a3d");
    disc(ctx, r * 0.05, -r * 0.12, r * 0.13, "#141a3d");
  },
  beach(ctx, r) {
    const colours = ["#f4f4f4", "#e2475f", "#f4f4f4", "#3b9ddd", "#f4f4f4", "#f2c230"];
    colours.forEach((colour, i) => {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, (i * TAU) / 6, ((i + 1) * TAU) / 6);
      ctx.fillStyle = colour;
      ctx.fill();
    });
    disc(ctx, 0, 0, r * 0.16, "#f4f4f4");
  },
  bouncy(ctx, r) {
    disc(ctx, 0, 0, r, "#ff6fae");
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.6, 0.4, 2.6);
    ctx.strokeStyle = "#fff0f7";
    ctx.lineWidth = Math.max(1.5, r * 0.2);
    ctx.stroke();
  },
  stone(ctx, r) {
    disc(ctx, 0, 0, r, "#8d939e");
    disc(ctx, 0, 0, r * 0.72, "#a9aeb8");
    ctx.fillStyle = "#d5473f";
    ctx.fillRect(-r * 0.45, -r * 0.16, r * 0.9, r * 0.32);
  },
  pin(ctx, r) {
    disc(ctx, 0, 0, r, "#f2f0e8");
    ctx.fillStyle = "#d5473f";
    ctx.fillRect(-r * 0.92, -r * 0.18, r * 1.84, r * 0.36);
  },
  feather(ctx, r) {
    ctx.save();
    ctx.rotate(-0.5);
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.34, 0, 0, TAU);
    ctx.fillStyle = "#dfe9ff";
    ctx.fill();
    line(ctx, -r * 1.15, 0, r * 0.95, 0, "#7486ad", Math.max(1, r * 0.08));
    for (let i = -2; i <= 2; i += 1) line(ctx, i * r * 0.3, 0, i * r * 0.3 + r * 0.2, -r * 0.26, "#7486ad", 1);
    ctx.restore();
  },
  hammer(ctx, r) {
    ctx.fillStyle = "#b98046";
    ctx.fillRect(-r * 0.13, -r * 0.5, r * 0.26, r * 1.48);
    ctx.fillStyle = "#c3c9d6";
    ctx.fillRect(-r * 0.7, -r * 0.86, r * 1.4, r * 0.5);
  },
};
/** A thing for the legend and the select, on its own small canvas. */
export function drawThing(ctx, name, size) {
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size / 2, size / 2);
  THINGS[name]?.(ctx, size * 0.42);
  ctx.restore();
}

function drawSandbox(ctx, w, h, f, world, laws, o) {
  const [left, bottom] = toScreen(f, 0, 0);
  const [right, top] = toScreen(f, ROOM.width, ROOM.height);
  for (let x = 1; x < ROOM.width; x += 1) line(ctx, left + x * f.scale, top, left + x * f.scale, bottom, "rgba(150, 165, 220, 0.1)");
  for (let y = 1; y < ROOM.height; y += 1) line(ctx, left, bottom - y * f.scale, right, bottom - y * f.scale, "rgba(150, 165, 220, 0.1)");
  // The room: solid lines, or thin dashes when nothing is solid.
  const solid = laws.solid.on;
  ctx.setLineDash(solid ? [] : [5, 7]);
  ctx.strokeStyle = solid ? "#8c97bd" : "rgba(140, 151, 189, 0.6)";
  ctx.lineWidth = solid ? 3 : 1.5;
  ctx.strokeRect(left - 1.5, top - 1.5, right - left + 3, bottom - top + 3);
  ctx.setLineDash([]);
  if (solid && laws.friction.on) for (let x = left + 6; x < right; x += 12) line(ctx, x, bottom + 1, x - 5, bottom + 7, "rgba(140, 151, 189, 0.7)");
  // The direction and strength of gravity.
  const g = laws.gravity.on ? laws.gravity.value : 0;
  const gx = right - 18;
  const gy = top + 34;
  if (g !== 0) arrow(ctx, gx, gy - Math.sign(g) * 20, 0, Math.sign(g) * (12 + Math.min(28, Math.abs(g) * 1.2)), PULL);
  words(ctx, g === 0 ? "g = 0" : "g", gx - (g === 0 ? 12 : 16), gy, { colour: PULL });

  for (const thing of world.objects) {
    const [x, y] = toScreen(f, thing.x, thing.y);
    const r = thing.r * f.scale;
    ctx.save();
    ctx.globalAlpha = solid ? 1 : 0.62;
    ctx.translate(x, y);
    ctx.rotate(-thing.angle);
    THINGS[thing.kind](ctx, r);
    ctx.restore();
    if (thing.id === o.selected) ring(ctx, x, y, r);
  }
  if (o.arrows) for (const thing of world.objects) arrow(ctx, ...toScreen(f, thing.x, thing.y), thing.vx * f.scale * 0.16, -thing.vy * f.scale * 0.16, VELOCITY);
}
function ring(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r + 4, 0, TAU);
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);
}

// --- Orbit ----------------------------------------------------------------------------------------------------

function drawOrbit(ctx, w, h, f, world, laws, o) {
  const [cx, cy] = toScreen(f, 0, 0);
  ctx.beginPath();
  ctx.arc(cx, cy, f.scale, 0, TAU);
  ctx.setLineDash([3, 6]);
  ctx.strokeStyle = "rgba(233, 235, 245, 0.22)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.setLineDash([]);
  words(ctx, "1 AU", cx, cy + f.scale, { colour: DIM });
  const { trail } = world;
  const n = trail.length / 2;
  // The trail in a few pieces, older ones fainter.
  const pieces = 8;
  for (let p = 0; p < pieces; p += 1) {
    const from = Math.floor((p * (n - 1)) / pieces);
    const to = Math.floor(((p + 1) * (n - 1)) / pieces);
    if (to <= from) continue;
    ctx.beginPath();
    for (let i = from; i <= to; i += 1) ctx.lineTo(cx + trail[2 * i] * f.scale, cy - trail[2 * i + 1] * f.scale);
    ctx.strokeStyle = `rgba(140, 184, 255, ${(0.18 + (0.72 * (p + 1)) / pieces).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  const on = laws.gravity.on;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, STAR_RADIUS * f.scale * 3);
  glow.addColorStop(0, on ? "rgba(255, 214, 120, 0.9)" : "rgba(255, 214, 120, 0.35)");
  glow.addColorStop(1, "rgba(255, 180, 80, 0)");
  disc(ctx, cx, cy, STAR_RADIUS * f.scale * 3, glow);
  disc(ctx, cx, cy, Math.max(5, STAR_RADIUS * f.scale), "#ffe3a0");
  if (world.status === "crashed") return;
  let [x, y] = toScreen(f, world.x, world.y);
  // Outside the picture: a marker at the edge shows where the planet went.
  const inside = x > 0 && x < w && y > 0 && y < h;
  if (!inside) {
    const k = Math.min((w / 2 - 16) / Math.abs(x - cx || 1), (h / 2 - 16) / Math.abs(y - cy || 1));
    x = cx + (x - cx) * k;
    y = cy + (y - cy) * k;
  }
  disc(ctx, x, y, inside ? 9 : 5, "#5fb4ff");
  disc(ctx, x - 2.5, y - 2.5, inside ? 3 : 1.5, "#d9efff");
  if (inside) ring(ctx, x, y, 9);
  if (!o.arrows) return;
  arrow(ctx, x, y, world.vx * KMS * 2.2, -world.vy * KMS * 2.2, VELOCITY);
  const r = Math.hypot(world.x, world.y);
  if (on && r > 0) {
    const n0 = laws.inverse.on ? 2 : laws.inverse.value;
    const size = Math.min(80, (34 * laws.gravity.value) / r ** n0);
    arrow(ctx, x, y, (-world.x / r) * size, (world.y / r) * size, PULL);
  }
}

// --- Gas -------------------------------------------------------------------------------------------------------

/** Slow: blue, middling: near white, fast: orange. */
export function speedColour(v) {
  const s = Math.max(0, Math.min(1, v / (V300 * 2.2)));
  const mix = (a, b, k) => Math.round(a + (b - a) * k);
  const [a, b, k] = s < 0.5 ? [[74, 144, 255], [236, 238, 246], s * 2] : [[236, 238, 246], [255, 122, 46], s * 2 - 1];
  return `rgb(${mix(a[0], b[0], k)}, ${mix(a[1], b[1], k)}, ${mix(a[2], b[2], k)})`;
}
function drawGas(ctx, w, h, f, world, laws, o) {
  const [left, bottom] = toScreen(f, 0, 0);
  const [right, top] = toScreen(f, BOX.width, BOX.height);
  const mid = (left + right) / 2;
  ctx.strokeStyle = "#8c97bd";
  ctx.lineWidth = 3;
  ctx.strokeRect(left - 1.5, top - 1.5, right - left + 3, bottom - top + 3);
  const demon = !laws.second.on;
  if (demon) {
    line(ctx, mid, top, mid, bottom, "#ff7aa8", 3, [9, 6]);
    // The demon itself: a small figure on top of its gate.
    const y = top + 16;
    ctx.fillStyle = "#ff7aa8";
    ctx.beginPath();
    ctx.moveTo(mid - 9, y - 4);
    ctx.lineTo(mid - 7, y - 15);
    ctx.lineTo(mid - 2, y - 7);
    ctx.lineTo(mid + 2, y - 7);
    ctx.lineTo(mid + 7, y - 15);
    ctx.lineTo(mid + 9, y - 4);
    ctx.fill();
    disc(ctx, mid, y, 9, "#ff7aa8");
    disc(ctx, mid - 3.5, y - 1, 1.8, "#2b0614");
    disc(ctx, mid + 3.5, y - 1, 1.8, "#2b0614");
    words(ctx, o.labels.demon, mid + 14, y, { align: "left", colour: "#ffb3cc" });
  } else if (world.wallOpen) line(ctx, mid, top, mid, bottom, "rgba(140, 151, 189, 0.45)", 1, [2, 8]);
  else line(ctx, mid, top, mid, bottom, "#c9d2f0", 5);
  const r = Math.max(2.5, GAS_RADIUS * f.scale);
  for (const p of world.particles) {
    const [x, y] = toScreen(f, p.x, p.y);
    const colour = speedColour(Math.hypot(p.vx, p.vy));
    if (p.from === 0) disc(ctx, x, y, r, colour);
    else {
      // Those that started on the right are rings, so that the mixing can be seen.
      ctx.beginPath();
      ctx.arc(x, y, r - 0.6, 0, TAU);
      ctx.strokeStyle = colour;
      ctx.lineWidth = Math.max(1.6, r * 0.45);
      ctx.stroke();
    }
  }
}

// --- Charges ----------------------------------------------------------------------------------------------------

function drawCharges(ctx, w, h, f, world, laws, o) {
  const [left, bottom] = toScreen(f, 0, 0);
  const [right, top] = toScreen(f, FIELD.width, FIELD.height);
  ctx.strokeStyle = "#8c97bd";
  ctx.lineWidth = 3;
  ctx.strokeRect(left - 1.5, top - 1.5, right - left + 3, bottom - top + 3);
  const { objects } = world;
  if (laws.electric.on) {
    // A bond between neighbours that attract each other.
    for (let i = 0; i < objects.length; i += 1) {
      for (let j = i + 1; j < objects.length; j += 1) {
        const a = objects[i];
        const b = objects[j];
        if (a.q * b.q * world.sign >= 0 || Math.hypot(a.x - b.x, a.y - b.y) > 1.5) continue;
        line(ctx, ...toScreen(f, a.x, a.y), ...toScreen(f, b.x, b.y), "rgba(255, 210, 122, 0.55)", 3);
      }
    }
  }
  for (const p of objects) {
    const [x, y] = toScreen(f, p.x, p.y);
    const r = Math.max(6, CHARGE_RADIUS * f.scale * (p.m > 1 ? 1.3 : 1));
    disc(ctx, x, y, r, p.q > 0 ? "#f0605f" : "#3f8bea");
    const s = r * 0.5;
    line(ctx, x - s, y, x + s, y, "#ffffff", Math.max(2, r * 0.22));
    if (p.q > 0) line(ctx, x, y - s, x, y + s, "#ffffff", Math.max(2, r * 0.22));
    if (p.id === o.selected) ring(ctx, x, y, r);
  }
  if (o.arrows) for (const p of objects) arrow(ctx, ...toScreen(f, p.x, p.y), p.vx * f.scale * 1.1, -p.vy * f.scale * 1.1, VELOCITY);
}

// --- Light --------------------------------------------------------------------------------------------------------

const BODIES = { Moon: ["#c9ccd6", 13], Earth: ["#4d9be6", 16], Sun: ["#ffd76a", 24], Star: ["#ff9a72", 20] };
const ENDS = { moon: ["Earth", "Moon"], sun: ["Sun", "Earth"], star: ["Star", "Earth"] };
function drawLight(ctx, w, h, f, world, laws, o) {
  const x0 = w * 0.13;
  const x1 = w * 0.87;
  const y = h / 2;
  line(ctx, x0, y, x1, y, "rgba(233, 235, 245, 0.28)", 1, [2, 7]);
  let arrived = 0;
  for (const d of fronts(world, laws)) {
    if (d >= 1) arrived = Math.max(arrived, d < 1.12 || d === Infinity ? 1 : 0);
    if (d <= 0 || d > 1.45) continue;
    const r = d * (x1 - x0);
    ctx.beginPath();
    ctx.arc(x0, y, r, -Math.PI, Math.PI);
    ctx.strokeStyle = `rgba(255, 236, 170, ${(0.75 - 0.42 * Math.min(1, d)).toFixed(2)})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    if (d < 1) disc(ctx, x0 + r, y, 4.5, "#fff6d8");
  }
  if (!laws.light.on) line(ctx, x0, y, x1, y, "#fff0bf", 3);
  const [a, b] = ENDS[world.setup];
  for (const [name, x, text, role] of [[a, x0, o.labels.places[0], o.labels.source], [b, x1, o.labels.places[1], o.labels.observer]]) {
    const [colour, r] = BODIES[name];
    if (x === x1 && arrived) disc(ctx, x, y, r + 8, "rgba(255, 236, 170, 0.35)");
    disc(ctx, x, y, r, colour);
    words(ctx, text, x, y + 40, { width: w * 0.24 });
    words(ctx, role, x, y - 40, { colour: DIM, width: w * 0.24 });
  }
}

const DRAW = { sandbox: drawSandbox, orbit: drawOrbit, gas: drawGas, charges: drawCharges, light: drawLight };

/**
 * Draws the world on a canvas of w × h CSS pixels. o: { selected, arrows, labels } with
 * labels: { demon, source, observer, places: [source, observer] }.
 */
export function drawWorld(ctx, w, h, world, laws, o) {
  ctx.fillStyle = "#0b1022";
  ctx.fillRect(0, 0, w, h);
  DRAW[world.scene](ctx, w, h, fit(world, w, h), world, laws, o);
}
