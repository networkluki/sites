// The picture of the base: one place for every kind of part, the crew at work, the sky and the dust.
import { BUILDS, energy, PARTS, sunlight, working } from "./model.js?v=af8c828c98";

export const INK = Object.freeze({
  text: "#fdf4ee", dim: "#e3c9bc", edge: "#1b0f0c", bad: "#ff8f86", good: "#8fe3ad", lamp: "#ffe08a", metal: "#d9dde4", shade: "#8f97a5",
  dark: "#4a4f5b", panel: "#3d6fb8", panelDust: "#a5714f", glass: "#bfe6c9", leaf: "#5dbb6d", dead: "#9a7b4c", suit: "#ffffff", gold: "#f1b24a",
});
const mix = (a, b, k) => {
  const n = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [x, y] = [n(a), n(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * Math.max(0, Math.min(1, k))).toString(16).padStart(2, "0")).join("")}`;
};
const ORDER = ["solar", "battery", "reactor", "greenhouse", "habitat", "recycler", "water", "oxygen", "workshop"];

/** Where every part stands. Wide pictures get two rows, narrow ones three. */
export function places(w, h) {
  const cols = w > 620 ? 5 : 3;
  const rows = Math.ceil(ORDER.length / cols);
  const top = h * (cols === 5 ? 0.3 : 0.2);
  const cw = w / cols;
  const ch = (h - top - 8) / rows;
  return Object.fromEntries(ORDER.map((id, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, ORDER.length - row * cols);
    return [id, { x: ((i % cols) + 0.5 + (cols - inRow) / 2) * cw, y: top + (row + 0.62) * ch, s: Math.min(cw * 0.8, ch * 0.72) }];
  }));
}

function sky(p, b, t) {
  const { g } = p;
  const day = 0.5 + 0.5 * Math.sin(t * 0.35);
  const light = 0.35 + 0.65 * day * Math.min(1, sunlight(b));
  const ground = p.h * (p.w > 620 ? 0.3 : 0.2);
  const air = g.createLinearGradient(0, 0, 0, ground + 30);
  air.addColorStop(0, mix("#160c14", b.storm ? "#7a4a30" : "#b58a72", light));
  air.addColorStop(1, mix("#4b2a24", b.storm ? "#a0643e" : "#e8b995", light));
  g.fillStyle = air;
  g.fillRect(0, 0, p.w, ground + 30);
  if (!b.storm?.big) {
    const x = p.w * (0.15 + 0.7 * day);
    p.circle(x, ground * (0.9 - 0.65 * day), 16, { fill: "#fff6dc", alpha: 0.25 });
    p.circle(x, ground * (0.9 - 0.65 * day), 8, { fill: "#fff6dc" });
  }
  for (const [base, amp, colour, f] of [[0.92, 0.2, "#7d4230", 3.1], [1, 0.12, "#8f4b33", 5.3]]) {
    const points = [[0, p.h]];
    for (let i = 0; i <= 24; i += 1) points.push([(i / 24) * p.w, ground * (base - amp * (0.5 + 0.5 * Math.sin(i * 0.26 * f + f)))]);
    points.push([p.w, p.h]);
    p.path(points, { fill: mix("#2a1512", colour, light), close: true });
  }
  const soil = g.createLinearGradient(0, ground, 0, p.h);
  soil.addColorStop(0, mix("#331a14", "#a85a3a", light));
  soil.addColorStop(1, mix("#24120e", "#7c3f2a", light));
  g.fillStyle = soil;
  g.fillRect(0, ground, p.w, p.h);
  for (let i = 0; i < 40; i += 1) {
    const [x, y] = [((i * 7919) % 997) / 997, ((i * 6101) % 991) / 991];
    p.circle(x * p.w, ground + 12 + y * (p.h - ground - 12), 1 + (i % 4), { fill: "#5a2c1e", alpha: 0.6 });
  }
}
const DRAW = {
  habitat(p, x, y, s, { lit }) {
    p.path([[x - s * 0.5, y], ...Array.from({ length: 13 }, (_, i) => [x - Math.cos((i / 12) * Math.PI) * s * 0.42, y - Math.sin((i / 12) * Math.PI) * s * 0.42]), [x + s * 0.5, y]], { fill: INK.metal, stroke: INK.dark, close: true });
    p.rect(x - s * 0.08, y - s * 0.2, s * 0.16, s * 0.2, { fill: INK.shade, r: 3 });
    for (const dx of [-0.24, 0.24]) p.circle(x + dx * s, y - s * 0.15, s * 0.055, { fill: lit > 0.9 ? INK.lamp : lit > 0.4 ? "#b08a4a" : INK.dark });
  },
  solar(p, x, y, s, { n, dust }) {
    const cols = Math.min(4, Math.max(2, Math.ceil(n / 3)));
    const rows = Math.ceil(n / cols);
    const [w, h] = [(s * 0.96) / cols, Math.min(s * 0.24, (s * 0.7) / rows)];
    for (let i = 0; i < n; i += 1) {
      const [px, py] = [x - s * 0.48 + (i % cols) * w, y - h * (rows - Math.floor(i / cols)) - 2];
      p.path([[px + 5, py + h * 0.75], [px + w - 3, py + h * 0.75], [px + w - 7, py + h * 0.12], [px + 9, py + h * 0.12]], { fill: mix(INK.panel, INK.panelDust, dust * 1.4), stroke: INK.metal, width: 1, close: true });
      p.path([[px + w / 2, py + h * 0.12], [px + w / 2, py + h * 0.75]], { stroke: INK.metal, width: 0.8, alpha: 0.6 });
    }
  },
  battery(p, x, y, s, { n }) {
    const w = Math.min(s * 0.2, (s * 0.94) / n);
    for (let i = 0; i < n; i += 1) {
      const px = x + (i - n / 2) * w;
      p.rect(px + 1, y - s * 0.32, w - 3, s * 0.32, { fill: INK.shade, stroke: INK.dark, r: 2, width: 1 });
      p.rect(px + w * 0.3, y - s * 0.37, w * 0.35, s * 0.05, { fill: INK.metal });
    }
  },
  reactor(p, x, y, s, { n }) {
    for (let i = 0; i < n; i += 1) {
      const px = x + (i - (n - 1) / 2) * s * 0.36;
      p.rect(px - s * 0.05, y - s * 0.3, s * 0.1, s * 0.3, { fill: INK.shade });
      p.path([[px - s * 0.2, y - s * 0.52], [px + s * 0.2, y - s * 0.52], [px + s * 0.07, y - s * 0.27], [px - s * 0.07, y - s * 0.27]], { fill: INK.metal, stroke: INK.dark, close: true });
      p.circle(px, y - s * 0.12, s * 0.04, { fill: INK.good });
    }
  },
  greenhouse(p, x, y, s, { n, lit, grown }) {
    const w = Math.min(s * 0.45, (s * 0.96) / n);
    for (let i = 0; i < n; i += 1) {
      const px = x + (i - n / 2) * w;
      p.rect(px + 2, y - s * 0.3, w - 4, s * 0.3, { fill: lit > 0.5 ? INK.glass : "#66786c", stroke: INK.metal, r: s * 0.09, alpha: 0.85 });
      for (let j = 0; j < 4; j += 1) {
        const q = px + 6 + ((w - 12) * (j + 0.5)) / 4;
        p.path([[q, y - 3], [q, y - 4 - s * 0.2 * grown]], { stroke: grown > 0.3 ? INK.leaf : INK.dead, width: 3 });
      }
    }
  },
  recycler(p, x, y, s, { lit }, t) {
    p.rect(x - s * 0.27, y - s * 0.32, s * 0.54, s * 0.32, { fill: INK.metal, stroke: INK.dark, r: 4 });
    p.circle(x, y - s * 0.16, s * 0.1, { stroke: "#4a90c8", width: 4 });
    p.circle(x + Math.cos(t * 3 * lit) * s * 0.1, y - s * 0.16 + Math.sin(t * 3 * lit) * s * 0.1, 3.5, { fill: "#1f5f94" });
  },
  water(p, x, y, s, { n, lit }, t) {
    for (let i = 0; i < n; i += 1) {
      const px = x + (i - (n - 1) / 2) * s * 0.36;
      p.path([[px - s * 0.13, y], [px, y - s * 0.52], [px + s * 0.13, y]], { stroke: INK.metal, width: 3 });
      const down = (0.5 + 0.5 * Math.sin(t * 4)) * lit * s * 0.14;
      p.path([[px, y - s * 0.45 + down], [px, y - s * 0.08 + down * 0.5]], { stroke: "#7fc4f0", width: 4 });
    }
  },
  oxygen(p, x, y, s, { n, lit }, t) {
    const w = Math.min(s * 0.3, (s * 0.96) / n);
    for (let i = 0; i < n; i += 1) {
      const px = x + (i - (n - 1) / 2) * w;
      p.rect(px - w * 0.38, y - s * 0.34, w * 0.76, s * 0.34, { fill: INK.gold, stroke: INK.dark, r: 3 });
      p.rect(px - w * 0.12, y - s * 0.44, w * 0.24, s * 0.1, { fill: INK.shade });
      if (lit > 0.2) for (let j = 0; j < 2; j += 1) {
        const up = (t * 0.6 + j / 2 + i / 3) % 1;
        p.circle(px, y - s * 0.46 - up * s * 0.2, 2 + up * 5, { fill: "#ffffff", alpha: 0.4 * (1 - up) });
      }
    }
  },
  workshop(p, x, y, s, { lit }) {
    p.path([[x - s * 0.36, y], [x - s * 0.36, y - s * 0.26], [x, y - s * 0.4], [x + s * 0.36, y - s * 0.26], [x + s * 0.36, y]], { fill: "#c2a18f", stroke: INK.dark, close: true });
    p.rect(x - s * 0.13, y - s * 0.19, s * 0.26, s * 0.19, { fill: lit > 0.5 ? INK.lamp : INK.dark });
  },
};
function person(p, x, y, t, i) {
  const bob = Math.abs(Math.sin(t * 3 + i)) * 2;
  p.path([[x - 2.5, y], [x - 2, y - 6]], { stroke: INK.suit, width: 3 });
  p.path([[x + 2.5, y], [x + 2, y - 6]], { stroke: INK.suit, width: 3 });
  p.rect(x - 4.5, y - 14 - bob, 9, 9, { fill: INK.suit, stroke: INK.edge, width: 1, r: 3 });
  p.circle(x, y - 17 - bob, 4.8, { fill: INK.suit, stroke: INK.edge, width: 1 });
  p.rect(x - 2.8, y - 19 - bob, 5.6, 3.6, { fill: INK.gold, r: 1.5 });
}
export function drawBase(p, b, w, t) {
  p.clear(INK.edge);
  sky(p, b, t);
  const at = places(p.w, p.h);
  const { share } = energy(b);
  for (const id of ORDER) {
    const { x, y, s } = at[id];
    const part = b.parts[id];
    const ok = working(b, id);
    p.path([[x - s * 0.55, y + 1], [x + s * 0.55, y + 1]], { stroke: "#3a1c13", width: 3, alpha: 0.7 });
    if (part.n) DRAW[id](p, x, y, s, { n: part.n, lit: part.on && ok ? (share[id] ?? 1) : 0, dust: b.dust, grown: part.grown }, t);
    else p.rect(x - s * 0.3, y - s * 0.28, s * 0.6, s * 0.28, { stroke: INK.dim, alpha: 0.45, r: 4 });
    if (part.broken) {
      for (let i = 0; i < 3; i += 1) {
        const up = (t * 0.4 + i / 3) % 1;
        p.circle(x + s * 0.2 + Math.sin(up * 6 + i) * 5, y - s * 0.3 - up * s * 0.4, 5 + up * 10, { fill: "#2b2322", alpha: 0.5 * (1 - up) });
      }
    }
    const size = Math.min(p.font, 14);
    p.label(`${w.short[id]}${part.n > 1 ? ` ×${part.n}` : ""}`, x, y + size + 5, { color: INK.text, edge: INK.edge, size });
    if (part.broken) p.label(w.broken.replace("{n}", part.broken), x, y + size * 2 + 7, { color: INK.bad, edge: INK.edge, size: size - 1, bold: true });
    else if (BUILDS.includes(id) && b.queue[0]?.id === id) p.label(w.building.replace("{n}", Math.round(100 * (1 - Math.max(0, b.queue[0].left) / PARTS[id].cost))), x, y + size * 2 + 7, { color: INK.lamp, edge: INK.edge, size: size - 1 });
  }
  if (b.leak > 0) {
    const { x, y, s } = at.habitat;
    for (let i = 0; i < 6; i += 1) {
      const out = (t * 1.4 + i / 6) % 1;
      p.circle(x + s * 0.4 + out * 46, y - s * 0.25 - out * 14 + i * 2, 2 + out * 6, { fill: "#ffffff", alpha: 0.6 * (1 - out) });
    }
  }
  if (!b.hiding) {
    const broken = ORDER.find((id) => b.parts[id].broken) ?? "workshop";
    const spots = { repair: b.leak ? "habitat" : broken, sweep: "solar", build: b.queue[0]?.id ?? "workshop", science: "habitat" };
    let i = 0;
    for (const [job, id] of Object.entries(spots)) {
      for (let k = 0; k < b.jobs[job] && i < b.crew; k += 1, i += 1) {
        const { x, y, s } = at[id];
        const side = job === "science" ? -0.72 : 0.34;
        person(p, x + side * s + k * 13 + Math.sin(t * 0.7 + i * 2) * 7, y + 4, t, i);
      }
    }
  }
  if (b.storm) {
    p.rect(0, 0, p.w, p.h, { fill: "#a8623a", alpha: b.storm.big ? 0.42 : 0.2 });
    for (let i = 0; i < (b.storm.big ? 70 : 30); i += 1) {
      const x = (((i * 137.5 + t * (260 + (i % 7) * 40)) % (p.w + 80)) + p.w + 80) % (p.w + 80) - 40;
      const y = ((i * 89.7) % p.h) + Math.sin(t * 2 + i) * 6;
      p.path([[x, y], [x + 16 + (i % 5) * 6, y - 2]], { stroke: "#f2c39d", width: 1.4, alpha: 0.5 });
    }
  }
}
