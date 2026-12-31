// Canvas helpers. Sizes are in CSS pixels; the canvas itself follows the screen's density.
export const TAU = Math.PI * 2;

export function makePainter(canvas) {
  const g = canvas.getContext("2d");
  const p = { g, w: 0, h: 0, font: 14 };
  p.resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    Object.assign(p, { w, h, font: w < 520 ? 13 : 15 });
    return true;
  };
  p.clear = (colour) => {
    g.globalAlpha = 1;
    g.setLineDash([]);
    g.fillStyle = colour;
    g.fillRect(0, 0, p.w, p.h);
  };
  p.rect = (x, y, w, h, { fill, stroke, width = 1.5, r = 0, alpha = 1 } = {}) => {
    g.globalAlpha = alpha;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = width;
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  p.circle = (x, y, r, { fill, stroke, width = 1.5, alpha = 1 } = {}) => {
    if (!(r > 0)) return;
    g.globalAlpha = alpha;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = width;
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  p.path = (points, { stroke, fill, width = 2, dash = [], alpha = 1, close = false } = {}) => {
    if (points.length < 2) return;
    g.globalAlpha = alpha;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    if (close) g.closePath();
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke) {
      g.setLineDash(dash);
      g.strokeStyle = stroke;
      g.lineWidth = width;
      g.lineJoin = "round";
      g.lineCap = "round";
      g.stroke();
      g.setLineDash([]);
    }
    g.globalAlpha = 1;
  };
  /** Text with an edge in the background's colour, moved so that it stays inside the canvas. */
  p.label = (text, x, y, { color, edge = null, align = "center", size = p.font, bold = false } = {}) => {
    g.font = `${bold ? 600 : 400} ${size}px "Space Grotesk", system-ui, sans-serif`;
    const w = g.measureText(text).width;
    let left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
    left = Math.max(5, Math.min(left, p.w - w - 5));
    const top = Math.max(size * 0.6, Math.min(y, p.h - size * 0.6));
    g.textAlign = "left";
    g.textBaseline = "middle";
    if (edge) {
      g.lineWidth = 4;
      g.lineJoin = "round";
      g.strokeStyle = edge;
      g.strokeText(text, left, top);
    }
    g.fillStyle = color;
    g.fillText(text, left, top);
    return w;
  };
  return p;
}

/** Repeatable "random" numbers between 0 and 1, so that the same seed gives the same story. */
export function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
