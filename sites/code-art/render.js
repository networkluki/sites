// Draws a scene on a 2D canvas. The scene's items are described in svg.js, which turns the same
// scene into an SVG file, so the canvas and the export always show the same picture.

function smoothPath(ctx, p) {
  const count = p.length / 2;
  ctx.moveTo(p[0], p[1]);
  if (count < 3) {
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
    return;
  }
  for (let i = 1; i < count - 1; i++) {
    const x = p[i * 2];
    const y = p[i * 2 + 1];
    ctx.quadraticCurveTo(x, y, (x + p[i * 2 + 2]) / 2, (y + p[i * 2 + 3]) / 2);
  }
  ctx.lineTo(p[p.length - 2], p[p.length - 1]);
}

function polyline(ctx, p, close) {
  ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  if (close) ctx.closePath();
}

/**
 * Draws `scene` onto a canvas of `pixelWidth` x `pixelHeight` device pixels.
 * `palette` maps colour keys to hex colours.
 */
export function drawScene(ctx, scene, palette, pixelWidth, pixelHeight) {
  const color = (key) => palette[key] ?? "#000000";
  const kx = pixelWidth / scene.width;
  const ky = pixelHeight / scene.height;
  ctx.save();
  ctx.setTransform(kx, 0, 0, ky, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  const bg = scene.background;
  const gradient = ctx.createRadialGradient(bg.cx, bg.cy, 0, bg.cx, bg.cy, bg.r);
  gradient.addColorStop(0, color(bg.inner));
  gradient.addColorStop(1, color(bg.outer));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, scene.width, scene.height);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const stroke = (item) => {
    if (!item.s) return;
    ctx.globalAlpha = item.a ?? 1;
    ctx.strokeStyle = color(item.s);
    ctx.lineWidth = item.w;
    ctx.stroke();
  };
  const fill = (item) => {
    if (!item.f) return;
    ctx.globalAlpha = item.fa ?? 1;
    ctx.fillStyle = color(item.f);
    ctx.fill();
  };

  for (const item of scene.items) {
    ctx.beginPath();
    switch (item.t) {
      case "L":
        ctx.moveTo(item.x1, item.y1);
        ctx.lineTo(item.x2, item.y2);
        stroke(item);
        break;
      case "P":
        if (item.q) smoothPath(ctx, item.p);
        else polyline(ctx, item.p, item.z);
        fill(item);
        stroke(item);
        break;
      case "C":
        ctx.arc(item.x, item.y, item.r, 0, Math.PI * 2);
        fill(item);
        stroke(item);
        break;
      case "R":
        if (item.rr > 0 && ctx.roundRect) ctx.roundRect(item.x, item.y, item.rw, item.rh, item.rr);
        else ctx.rect(item.x, item.y, item.rw, item.rh);
        fill(item);
        break;
      case "M":
        for (const p of item.ls) if (p.length >= 4) polyline(ctx, p, false);
        stroke(item);
        break;
      case "S":
        for (let i = 0; i + 3 < item.seg.length; i += 4) {
          ctx.moveTo(item.seg[i], item.seg[i + 1]);
          ctx.lineTo(item.seg[i + 2], item.seg[i + 3]);
        }
        stroke(item);
        break;
      case "CS":
        for (let i = 0; i < item.c.length; i += 3) {
          ctx.moveTo(item.c[i] + item.c[i + 2], item.c[i + 1]);
          ctx.arc(item.c[i], item.c[i + 1], item.c[i + 2], 0, Math.PI * 2);
        }
        fill(item);
        stroke(item);
        break;
      default:
        break;
    }
  }
  ctx.restore();
}
