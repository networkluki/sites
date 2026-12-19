// Draws the scene (scene.js) on a 2D canvas. The picture is a function of the clock's time and of
// a motion phase that only runs while the simulation plays, so a paused picture stands still.
// Shapes carry the meaning (triangle, coil, disc with a plus, ring, spark, spiral); colour only helps.
import { backgroundColor, layers, neutronShare, progress } from "./scene.js?v=018340d604";

const TAU = Math.PI * 2;
const EDGE = "rgba(8, 10, 24, 0.9)";
const COLOR = Object.freeze({
  soup: "#f4f6ff",
  quark: "#ff8a5c",
  gluon: "#d6f07a",
  electron: "#8fdcff",
  photon: "#fff2a8",
  proton: "#ffa15e",
  neutron: "#c3c9da",
  ring: "#a8e4ff",
  matter: "#aebeff",
  star: "#fff6d2",
  galaxy: "#ead9ff",
  grid: "#c9cdfa",
  unknown: "#e3e3f2",
});

const rgb = ([r, g, b]) => `rgb(${r}, ${g}, ${b})`;
const mix = (a, b, f) => a + (b - a) * f;

// A cheap deterministic number in [0, 1) from two whole numbers (for the zigzag of scattered light).
function hash2(a, b) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function disc(ctx, x, y, r, fill, lineWidth) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = EDGE;
  ctx.stroke();
}

function triangle(ctx, x, y, r, angle) {
  ctx.beginPath();
  for (let k = 0; k < 3; k += 1) {
    const a = angle + (k * TAU) / 3;
    const px = x + r * Math.cos(a);
    const py = y + r * Math.sin(a);
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

// A stroke with a dark line underneath, so that it shows on bright and on dark backgrounds.
function haloStroke(ctx, color, width) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = width * 2.3;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function wave(ctx, x, y, length, angle, amplitude, shift) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  ctx.beginPath();
  const steps = 12;
  for (let k = 0; k <= steps; k += 1) {
    const along = (k / steps - 0.5) * length;
    const across = Math.sin((k / steps) * TAU * 1.5 + shift) * amplitude;
    const px = x + along * cos - across * sin;
    const py = y + along * sin + across * cos;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
}

function coil(ctx, x, y, length, angle, radius) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  ctx.beginPath();
  const steps = 30;
  for (let k = 0; k <= steps; k += 1) {
    const f = k / steps;
    const along = (f - 0.5) * length + Math.cos(f * TAU * 3) * radius * 0.7;
    const across = Math.sin(f * TAU * 3) * radius;
    const px = x + along * cos - across * sin;
    const py = y + along * sin + across * cos;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
}

function plus(ctx, x, y, r, lineWidth, vertical = true) {
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  ctx.lineTo(x + r, y);
  if (vertical) {
    ctx.moveTo(x, y - r);
    ctx.lineTo(x, y + r);
  }
  ctx.lineCap = "butt";
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = EDGE;
  ctx.stroke();
}

function drawQuark(ctx, x, y, u, angle) {
  triangle(ctx, x, y, u * 1.05, angle);
  ctx.fillStyle = COLOR.quark;
  ctx.fill();
  ctx.lineWidth = Math.max(1, u * 0.22);
  ctx.strokeStyle = EDGE;
  ctx.stroke();
}

function drawGluon(ctx, x, y, u, angle) {
  coil(ctx, x, y, u * 4.2, angle, u * 0.75);
  haloStroke(ctx, COLOR.gluon, Math.max(1, u * 0.3));
}

function drawElectron(ctx, x, y, u) {
  disc(ctx, x, y, u * 0.95, COLOR.electron, Math.max(1, u * 0.2));
  plus(ctx, x, y, u * 0.5, Math.max(1, u * 0.24), false);
}

function drawPhoton(ctx, x, y, u, angle, shift) {
  wave(ctx, x, y, u * 4.4, angle, u * 0.7, shift);
  haloStroke(ctx, COLOR.photon, Math.max(1, u * 0.32));
}

/** A nucleon: neutron (share 1: plain disc with a double edge) or proton (share 0: disc with a plus). */
function drawNucleon(ctx, x, y, u, share) {
  const r = u * 2.1;
  const line = Math.max(1, u * 0.24);
  if (share >= 0.5) {
    disc(ctx, x, y, r, COLOR.neutron, line);
    ctx.beginPath();
    ctx.arc(x, y, r * 0.66, 0, TAU);
    ctx.lineWidth = line;
    ctx.strokeStyle = EDGE;
    ctx.stroke();
  } else {
    disc(ctx, x, y, r, COLOR.proton, line);
    plus(ctx, x, y, r * 0.5, Math.max(1.2, u * 0.34));
  }
}

function drawRing(ctx, x, y, r, u) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  haloStroke(ctx, COLOR.ring, Math.max(1, u * 0.22));
}

function drawStar(ctx, x, y, r) {
  ctx.beginPath();
  for (let k = 0; k < 8; k += 1) {
    const a = (k * TAU) / 8;
    const rr = k % 2 === 0 ? r : r * 0.3;
    const px = x + rr * Math.sin(a);
    const py = y - rr * Math.cos(a);
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = COLOR.star;
  ctx.fill();
}

function drawGalaxy(ctx, x, y, r, angle, turn) {
  ctx.beginPath();
  for (const arm of [0, Math.PI]) {
    for (let k = 0; k <= 14; k += 1) {
      const f = k / 14;
      const a = angle + arm + turn * f * 3.3;
      const px = x + r * f * Math.cos(a);
      const py = y + r * f * Math.sin(a) * 0.62;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = COLOR.galaxy;
  ctx.lineWidth = Math.max(1, r * 0.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, Math.max(1, r * 0.2), 0, TAU);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
}

function drawQuestion(ctx, x, y, size) {
  ctx.font = `600 ${Math.round(size)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = COLOR.unknown;
  ctx.fillText("?", x, y);
}

function drawGrid(ctx, w, h, spacing, lineWidth) {
  ctx.beginPath();
  // Lines on both sides of the middle of the picture; which point is "the middle" makes no
  // difference to a uniform stretch.
  for (let x = w / 2 + spacing / 2; x < w; x += spacing) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.moveTo(w - x, 0);
    ctx.lineTo(w - x, h);
  }
  for (let y = h / 2 + spacing / 2; y < h; y += spacing) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.moveTo(0, h - y);
    ctx.lineTo(w, h - y);
  }
  ctx.setLineDash([lineWidth * 4, lineWidth * 3]);
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = COLOR.grid;
  ctx.stroke();
  ctx.setLineDash([]);
}

/**
 * Draws the whole picture. w and h: the size in CSS pixels (the context is already scaled for the
 * screen's pixel density). logT: the clock. motion: seconds of animation played so far.
 */
export function drawScene(ctx, w, h, scene, logT, motion) {
  const L = layers(logT);
  const u = Math.max(1.6, Math.sqrt(w * h) / 110); // the unit all sizes are given in
  const X = (v) => v * w;
  const Y = (v) => v * h;
  ctx.globalAlpha = 1;
  ctx.fillStyle = rgb(backgroundColor(logT));
  ctx.fillRect(0, 0, w, h);

  // --- Nothing known: only a question mark ----------------------------------------------------------
  if (L.unknown > 0.01) {
    ctx.globalAlpha = L.unknown * 0.85;
    drawQuestion(ctx, w / 2, h / 2, Math.min(w, h) * 0.42);
  }

  // --- Inflation (hypothesis): a dashed grid that stretches faster and faster -----------------------
  if (L.grid > 0.01) {
    ctx.globalAlpha = L.grid * 0.8;
    const spacing = u * 3 * Math.exp(L.stretch * 3.6);
    drawGrid(ctx, w, h, spacing, Math.max(1, u * 0.28));
  }

  // --- The glowing haze of the opaque plasma --------------------------------------------------------
  if (L.glow > 0.01) {
    for (const blob of scene.glow) {
      const bx = X(blob.x + 0.05 * Math.sin(motion * blob.rate + blob.phase));
      const by = Y(blob.y + 0.05 * Math.cos(motion * blob.rate * 0.8 + blob.phase));
      const r = blob.r * Math.max(w, h);
      const gradient = ctx.createRadialGradient(bx, by, 0, bx, by, r);
      gradient.addColorStop(0, "rgba(255, 244, 214, 0.34)");
      gradient.addColorStop(1, "rgba(255, 244, 214, 0)");
      ctx.globalAlpha = L.glow;
      ctx.fillStyle = gradient;
      ctx.fillRect(bx - r, by - r, r * 2, r * 2);
    }
  }

  // --- The late universe: specks of matter, stars and galaxies ---------------------------------------
  if (L.matter > 0.01) {
    const grow = L.growth;
    ctx.fillStyle = COLOR.matter;
    ctx.globalAlpha = L.matter * 0.8;
    ctx.beginPath();
    for (const speck of scene.matter) {
      const px = X(mix(speck.x, speck.tx, grow));
      const py = Y(mix(speck.y, speck.ty, grow));
      const r = Math.max(0.7, u * 0.42 * speck.size);
      ctx.moveTo(px + r, py);
      ctx.arc(px, py, r, 0, TAU);
    }
    ctx.fill();
    for (const star of scene.stars) {
      const lit = progress(logT, star.lightsAt, 0.12);
      if (lit <= 0.01) continue;
      const speck = scene.matter[star.speck];
      const twinkle = 1 + 0.12 * Math.sin(motion * 2.2 + star.phase);
      ctx.globalAlpha = L.matter * lit;
      drawStar(ctx, X(mix(speck.x, speck.tx, grow)), Y(mix(speck.y, speck.ty, grow)), u * 1.9 * star.size * twinkle);
    }
    for (const galaxy of scene.galaxies) {
      const formed = progress(logT, galaxy.formsAt, 0.2);
      if (formed <= 0.01) continue;
      ctx.globalAlpha = L.matter * formed;
      drawGalaxy(ctx, X(galaxy.x), Y(galaxy.y), u * 3.4 * galaxy.size * (0.6 + 0.4 * formed), galaxy.angle + motion * 0.12 * galaxy.turn, galaxy.turn);
    }
  }

  // --- The anonymous particle soup -------------------------------------------------------------------
  if (L.soup > 0.01) {
    ctx.globalAlpha = L.soup;
    for (const dot of scene.soup) {
      const px = X(dot.x + 0.035 * Math.sin(motion * dot.rate + dot.phase));
      const py = Y(dot.y + 0.045 * Math.cos(motion * dot.rate * 1.3 + dot.phase * 2));
      disc(ctx, px, py, u * 0.75 * dot.size, COLOR.soup, Math.max(1, u * 0.18));
    }
  }

  // --- Light: zigzag while the plasma is opaque, straight once it is released -----------------------
  if (L.photons > 0.01) {
    for (const photon of scene.photons) {
      const free = progress(logT, photon.releasedAt - 0.05, 0.1);
      let px;
      let py;
      let angle;
      if (free < 0.5) {
        // Scattering: a new random direction a few times a second.
        const beat = motion * 2.2 + photon.phase;
        const k = Math.floor(beat);
        const f = beat - k;
        const ax = hash2(photon.seed, k) - 0.5;
        const ay = hash2(photon.seed + 7, k) - 0.5;
        const bx = hash2(photon.seed, k + 1) - 0.5;
        const by = hash2(photon.seed + 7, k + 1) - 0.5;
        px = X(photon.x + 0.09 * mix(ax, bx, f));
        py = Y(photon.y + 0.12 * mix(ay, by, f));
        angle = Math.atan2((by - ay) * h * 0.12, (bx - ax) * w * 0.09);
      } else {
        const travel = motion * 0.11;
        px = X((((photon.x + Math.cos(photon.angle) * travel) % 1) + 1) % 1);
        py = Y((((photon.y + Math.sin(photon.angle) * travel * (w / h)) % 1) + 1) % 1);
        angle = photon.angle;
      }
      ctx.globalAlpha = L.photons * Math.abs(2 * free - 1);
      drawPhoton(ctx, px, py, u, angle, motion * 5 + photon.phase * TAU);
    }
  }

  // --- Gluons -----------------------------------------------------------------------------------------
  if (L.gluons > 0.01) {
    ctx.globalAlpha = L.gluons;
    for (const gluon of scene.gluons) {
      const px = X(gluon.x + 0.03 * Math.sin(motion * gluon.rate + gluon.phase));
      const py = Y(gluon.y + 0.04 * Math.cos(motion * gluon.rate * 1.2 + gluon.phase));
      drawGluon(ctx, px, py, u, gluon.angle + 0.5 * Math.sin(motion * gluon.rate * 0.7 + gluon.phase));
    }
  }

  // --- Nucleons, helium nuclei and atoms -------------------------------------------------------------
  // Where every nucleon is: drifting a little around its place, or on its way into a helium nucleus.
  const place = scene.nucleons.map((n) => ({
    x: n.x + 0.012 * Math.sin(motion * n.rate + n.phase),
    y: n.y + 0.016 * Math.cos(motion * n.rate * 0.9 + n.phase),
  }));
  const offset = u * 2.0;
  for (const nucleus of scene.helium) {
    const joined = progress(logT, nucleus.formsAt, 0.6);
    if (joined <= 0) continue;
    const centre = place[nucleus.members[0]];
    const cx = centre.x;
    const cy = centre.y;
    nucleus.members.forEach((index, k) => {
      const ox = (k % 2 === 0 ? -1 : 1) * offset;
      const oy = (k < 2 ? -1 : 1) * offset * (k % 2 === 0 ? 1 : -1);
      place[index] = { x: mix(place[index].x, cx + ox / w, joined), y: mix(place[index].y, cy + oy / h, joined) };
    });
  }

  if (L.quarks > 0.01) {
    ctx.globalAlpha = L.quarks;
    scene.nucleons.forEach((n, i) => {
      n.quarks.forEach((q, k) => {
        const freeX = n.x + q.dx + 0.02 * Math.sin(motion * q.rate + q.phase);
        const freeY = n.y + q.dy + 0.025 * Math.cos(motion * q.rate * 1.1 + q.phase);
        const a = (k * TAU) / 3 + motion * 1.5 + n.phase;
        const boundX = place[i].x + (u * 1.05 * Math.cos(a)) / w;
        const boundY = place[i].y + (u * 1.05 * Math.sin(a)) / h;
        drawQuark(ctx, X(mix(freeX, boundX, L.bind)), Y(mix(freeY, boundY, L.bind)), u, a);
      });
    });
  }

  if (L.nucleons > 0.01) {
    ctx.globalAlpha = L.nucleons * (L.quarks > 0.01 ? 0.72 : 1); // the quarks show through at first
    scene.nucleons.forEach((n, i) => drawNucleon(ctx, X(place[i].x), Y(place[i].y), u, neutronShare(n, logT)));
  }

  if (L.electrons > 0.01) {
    const heliumOf = new Map();
    scene.helium.forEach((nucleus) => nucleus.members.forEach((index) => heliumOf.set(index, nucleus)));
    for (const electron of scene.electrons) {
      const bound = progress(logT, electron.bindsAt, 0.08);
      const nucleus = heliumOf.get(electron.nucleon);
      const home = nucleus ? place[nucleus.members[0]] : place[electron.nucleon];
      const ringRadius = u * (nucleus ? 6.6 : 4.3);
      const a = electron.phase + motion * electron.rate;
      const freeX = X(electron.x + 0.03 * Math.sin(motion * electron.rate + electron.phase));
      const freeY = Y(electron.y + 0.04 * Math.cos(motion * electron.rate * 1.2 + electron.phase));
      const boundX = X(home.x) + ringRadius * Math.cos(a);
      const boundY = Y(home.y) + ringRadius * Math.sin(a);
      if (bound > 0.01) {
        ctx.globalAlpha = L.electrons * L.rings * bound;
        drawRing(ctx, X(home.x), Y(home.y), ringRadius, u);
      }
      ctx.globalAlpha = L.electrons;
      drawElectron(ctx, mix(freeX, boundX, bound), mix(freeY, boundY, bound), u);
    }
  }
  ctx.globalAlpha = 1;
}

/** Draws the legend's symbol for one kind of thing, centred in a box of `size` CSS pixels. */
export function drawKind(ctx, kind, size) {
  const c = size / 2;
  const u = size / 9;
  ctx.clearRect(0, 0, size, size);
  ctx.globalAlpha = 1;
  ctx.fillStyle = kind === "glow" ? "rgb(178, 96, 40)" : "rgb(22, 24, 44)";
  ctx.fillRect(0, 0, size, size);
  switch (kind) {
    case "unknown":
      drawQuestion(ctx, c, c * 1.05, size * 0.8);
      break;
    case "grid":
      drawGrid(ctx, size, size, size / 2.6, Math.max(1, u * 0.4));
      break;
    case "particle":
      for (const [dx, dy] of [[-2, -1.5], [1.6, -2], [0, 1], [2.4, 2]]) disc(ctx, c + dx * u, c + dy * u, u * 0.8, COLOR.soup, 1);
      break;
    case "quark":
      drawQuark(ctx, c, c + u * 0.4, u * 2.6, -Math.PI / 2);
      break;
    case "gluon":
      drawGluon(ctx, c, c, u * 1.6, 0);
      break;
    case "electron":
      drawElectron(ctx, c, c, u * 2.6);
      break;
    case "photon":
      drawPhoton(ctx, c, c, u * 1.6, 0, 0);
      break;
    case "proton":
      drawNucleon(ctx, c, c, u * 1.6, 0);
      break;
    case "neutron":
      drawNucleon(ctx, c, c, u * 1.6, 1);
      break;
    case "helium":
      [[-1, -1, 0], [1, 1, 0], [1, -1, 1], [-1, 1, 1]].forEach(([dx, dy, share]) => drawNucleon(ctx, c + dx * u * 1.9, c + dy * u * 1.9, u * 0.95, share));
      break;
    case "glow": {
      const gradient = ctx.createRadialGradient(c, c, 0, c, c, size * 0.6);
      gradient.addColorStop(0, "rgba(255, 244, 214, 0.75)");
      gradient.addColorStop(1, "rgba(255, 244, 214, 0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, size, size);
      break;
    }
    case "atom":
      drawRing(ctx, c, c, u * 3.6, u * 1.4);
      drawNucleon(ctx, c, c, u * 0.9, 0);
      break;
    case "matter":
      ctx.fillStyle = COLOR.matter;
      for (const [dx, dy] of [[-2.5, -2], [-1, 1.5], [0.5, -0.8], [2.2, -2.4], [2.6, 1.8], [-2.8, 2.6], [1, 2.9]]) {
        ctx.beginPath();
        ctx.arc(c + dx * u, c + dy * u, Math.max(1, u * 0.5), 0, TAU);
        ctx.fill();
      }
      break;
    case "star":
      drawStar(ctx, c, c, u * 3.6);
      break;
    case "galaxy":
      drawGalaxy(ctx, c, c, u * 3.8, 0.4, 1);
      break;
    default:
      break;
  }
}
