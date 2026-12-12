// Canvas 2D renderer: textured walls by ray casting, floor and ceiling casting,
// light from the world's light map and distance fog. Draws into an ImageData
// at a low internal resolution; CSS scales the canvas up with crisp pixels.

import { castRay } from "./raycast.js";
import { TEX } from "./textures.js";
import { CHUNK, FLOOR, LIGHT_OFF, LIGHT_ON, PILLAR, flickerValue } from "./world.js";

export const VIEW_DIST = 20;
const R = 26; // radius of the tile window copied from the world each frame
const N = R * 2 + 1;
const FOG_R = 24;
const FOG_G = 20;
const FOG_B = 10;
const FOG_K = 0.14;
const FOG_END = Math.exp(-FOG_K * VIEW_DIST);

// 1 near the camera, falling smoothly to exactly 0 at VIEW_DIST.
export function fogFactor(d) {
  if (d >= VIEW_DIST) return 0;
  return (Math.exp(-FOG_K * d) - FOG_END) / (1 - FOG_END);
}

// Horizontal field of view as the camera-plane half-width, wider on wide screens.
export function planeLength(aspect) {
  return Math.min(0.9, Math.max(0.5, 0.42 * aspect));
}

export function createRenderer(canvas, textures) {
  const ctx = canvas.getContext("2d", { alpha: false });
  let width = 0;
  let height = 0;
  let image = null;
  let data = null;

  const solid = new Uint8Array(N * N);
  const variant = new Uint8Array(N * N);
  const light = new Float32Array(N * N);
  const floorShade = new Float32Array(N * N);
  const ceilShade = new Float32Array(N * N);
  const panel = new Uint8Array(N * N);
  const panelBright = new Float32Array(N * N);
  let ox = 0;
  let oy = 0;
  const hit = {};

  const isSolidInWindow = (x, y) => {
    const wx = x - ox;
    const wy = y - oy;
    if (wx < 0 || wy < 0 || wx >= N || wy >= N) return false;
    return solid[wy * N + wx] !== FLOOR;
  };

  function resize(w, h) {
    if (w === width && h === height) return;
    width = w;
    height = h;
    canvas.width = w;
    canvas.height = h;
    image = ctx.createImageData(w, h);
    data = image.data;
    for (let i = 3; i < data.length; i += 4) data[i] = 255;
  }

  // Copies tiles, light and texture variants around the camera into flat arrays.
  function buildWindow(world, px, py, time, flicker) {
    ox = Math.floor(px) - R;
    oy = Math.floor(py) - R;
    for (let wy = 0; wy < N; wy += 1) {
      const ty = oy + wy;
      const cy = Math.floor(ty / CHUNK);
      const ly = ty - cy * CHUNK;
      let cachedCx = NaN;
      let chunk = null;
      let lit = null;
      for (let wx = 0; wx < N; wx += 1) {
        const tx = ox + wx;
        const cx = Math.floor(tx / CHUNK);
        if (cx !== cachedCx) {
          chunk = world.chunk(cx, cy);
          lit = world.lighting(chunk);
          cachedCx = cx;
        }
        const li = ly * CHUNK + (tx - cx * CHUNK);
        const wi = wy * N + wx;
        solid[wi] = chunk.tiles[li];
        variant[wi] = chunk.variant[li];
        let level = lit.base[li];
        if (lit.flick[li] > 0) level += lit.flick[li] * flickerValue(time, lit.flickSeed[li], flicker);
        light[wi] = level;
        const state = lit.panel[li];
        panel[wi] = state;
        if (state === LIGHT_ON) panelBright[wi] = 1;
        else if (state === LIGHT_OFF) panelBright[wi] = 0.14;
        else if (state) panelBright[wi] = flickerValue(time, lit.panelSeed[li], flicker) === 1 ? 1 : 0.22;
      }
    }
    // Soft contact shadows near walls, and damp patches in the carpet.
    for (let wy = 0; wy < N; wy += 1) {
      for (let wx = 0; wx < N; wx += 1) {
        const wi = wy * N + wx;
        let near = 0;
        if (wx > 0 && wy > 0 && wx < N - 1 && wy < N - 1) {
          near =
            (solid[wi - 1] !== FLOOR) + (solid[wi + 1] !== FLOOR) + (solid[wi - N] !== FLOOR) + (solid[wi + N] !== FLOOR) +
            0.5 * ((solid[wi - N - 1] !== FLOOR) + (solid[wi - N + 1] !== FLOOR) + (solid[wi + N - 1] !== FLOOR) + (solid[wi + N + 1] !== FLOOR));
        }
        const ao = 1 - 0.07 * near;
        const v = solid[wi] === FLOOR ? variant[wi] : 0;
        const damp = v === 1 ? 0.74 : v === 2 ? 0.58 : 1;
        floorShade[wi] = light[wi] * ao * damp;
        ceilShade[wi] = light[wi] * 0.78 * (1 - 0.04 * near);
      }
    }
  }

  function bilinear(arr, x, y) {
    const gx = x - ox - 0.5;
    const gy = y - oy - 0.5;
    let ix = Math.floor(gx);
    let iy = Math.floor(gy);
    const ax = gx - ix;
    const ay = gy - iy;
    if (ix < 0) ix = 0;
    else if (ix > N - 2) ix = N - 2;
    if (iy < 0) iy = 0;
    else if (iy > N - 2) iy = N - 2;
    const i = iy * N + ix;
    const top = arr[i] + (arr[i + 1] - arr[i]) * ax;
    const bottom = arr[i + N] + (arr[i + N + 1] - arr[i + N]) * ax;
    return top + (bottom - top) * ay;
  }

  function render(world, camera, time, flicker) {
    if (!data) return;
    const { x: px, y: py, angle } = camera;
    buildWindow(world, px, py, time, flicker);

    const W = width;
    const H = height;
    const plane = planeLength(W / H);
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    const planeX = -dirY * plane;
    const planeY = dirX * plane;
    const focal = W / 2 / plane;
    const horizon = H / 2 + camera.pitch * H + (camera.bob || 0);
    const { carpet, ceiling, walls, panel: panelTex, panelMask } = textures;

    // Floor and ceiling, one screen row at a time.
    for (let y = 0; y < H; y += 1) {
      const isFloor = y + 0.5 >= horizon;
      const p = isFloor ? y + 0.5 - horizon : horizon - (y + 0.5);
      const rowDist = p > 0 ? (focal * 0.5) / p : Infinity;
      let o = y * W * 4;
      if (rowDist >= VIEW_DIST) {
        for (let x = 0; x < W; x += 1, o += 4) {
          data[o] = FOG_R;
          data[o + 1] = FOG_G;
          data[o + 2] = FOG_B;
        }
        continue;
      }
      const att = fogFactor(rowDist);
      const fr = FOG_R * (1 - att);
      const fg = FOG_G * (1 - att);
      const fb = FOG_B * (1 - att);
      const stepX = (rowDist * 2 * planeX) / W;
      const stepY = (rowDist * 2 * planeY) / W;
      let fx = px + rowDist * (dirX - planeX) + stepX * 0.5;
      let fy = py + rowDist * (dirY - planeY) + stepY * 0.5;
      const shadeArr = isFloor ? floorShade : ceilShade;
      for (let x = 0; x < W; x += 1, o += 4, fx += stepX, fy += stepY) {
        const tx = Math.floor(fx);
        const ty = Math.floor(fy);
        const ti = ((((fy - ty) * TEX) | 0) * TEX + (((fx - tx) * TEX) | 0)) * 3;
        const s = bilinear(shadeArr, fx, fy) * att;
        let tex = isFloor ? carpet : ceiling;
        let k = s;
        if (!isFloor) {
          const wx = tx - ox;
          const wy = ty - oy;
          const wi = wy * N + wx;
          if (wx >= 0 && wy >= 0 && wx < N && wy < N && panel[wi]) {
            tex = panelTex;
            if (panelMask[ti / 3]) k = panelBright[wi] * att * 1.05;
          }
        }
        data[o] = tex[ti] * k + fr;
        data[o + 1] = tex[ti + 1] * k + fg;
        data[o + 2] = tex[ti + 2] * k + fb;
      }
    }

    // Walls, one screen column at a time.
    for (let x = 0; x < W; x += 1) {
      const camX = (2 * (x + 0.5)) / W - 1;
      const rdx = dirX + planeX * camX;
      const rdy = dirY + planeY * camX;
      castRay(isSolidInWindow, px, py, rdx, rdy, VIEW_DIST, hit);
      if (!hit.hit) continue;
      const dist = Math.max(hit.dist, 0.02);
      const lineH = focal / dist;
      const top = horizon - lineH * 0.5;
      const y0 = Math.max(0, Math.floor(top));
      const y1 = Math.min(H, Math.ceil(top + lineH));
      let u = (hit.wallX * TEX) | 0;
      if ((hit.side === 0 && rdx > 0) || (hit.side === 1 && rdy < 0)) u = TEX - 1 - u;
      const wi = (hit.mapY - oy) * N + (hit.mapX - ox);
      const tex = solid[wi] === PILLAR ? walls[0] : walls[variant[wi]] || walls[0];
      // Light just in front of the face that was hit.
      let hx = px + rdx * dist;
      let hy = py + rdy * dist;
      if (hit.side === 0) hx -= hit.stepX * 0.05;
      else hy -= hit.stepY * 0.05;
      const att = fogFactor(dist);
      // Capped so walls right under a lamp do not burn out to flat yellow.
      const s = Math.min(1.25, bilinear(light, hx, hy)) * 0.95 * att * (hit.side === 1 ? 0.8 : 1);
      const fr = FOG_R * (1 - att);
      const fg = FOG_G * (1 - att);
      const fb = FOG_B * (1 - att);
      const texStep = TEX / lineH;
      let texPos = (y0 + 0.5 - top) * texStep;
      let o = (y0 * W + x) * 4;
      const rowStride = W * 4;
      for (let y = y0; y < y1; y += 1, o += rowStride, texPos += texStep) {
        let v = texPos | 0;
        if (v < 0) v = 0;
        else if (v >= TEX) v = TEX - 1;
        const ti = (v * TEX + u) * 3;
        data[o] = tex[ti] * s + fr;
        data[o + 1] = tex[ti + 1] * s + fg;
        data[o + 2] = tex[ti + 2] * s + fb;
      }
    }

    ctx.putImageData(image, 0, 0);
  }

  return { resize, render, size: () => ({ width, height }) };
}

// Top-down map around the player, north up.
export function createMinimap(canvas, radius = 20) {
  const span = radius * 2 + 1;
  const scratch = document.createElement("canvas");
  scratch.width = span;
  scratch.height = span;
  const sctx = scratch.getContext("2d");
  const ctx = canvas.getContext("2d");
  const image = sctx.createImageData(span, span);

  function draw(world, px, py, angle) {
    const cx = Math.floor(px) - radius;
    const cy = Math.floor(py) - radius;
    const d = image.data;
    for (let y = 0; y < span; y += 1) {
      for (let x = 0; x < span; x += 1) {
        const o = (y * span + x) * 4;
        const tile = world.tileAt(cx + x, cy + y);
        if (tile === FLOOR) {
          const level = Math.min(1, world.lightAt(cx + x, cy + y) / 1.2);
          d[o] = 70 + 120 * level;
          d[o + 1] = 60 + 105 * level;
          d[o + 2] = 30 + 50 * level;
        } else {
          d[o] = 28;
          d[o + 1] = 24;
          d[o + 2] = 16;
        }
        d[o + 3] = 255;
      }
    }
    sctx.putImageData(image, 0, 0);
    const size = canvas.width;
    const scale = size / span;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(scratch, 0, 0, size, size);
    // Player arrow at its exact position inside the centre tile.
    const ax = (px - cx) * scale;
    const ay = (py - cy) * scale;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(scale * 2.2, 0);
    ctx.lineTo(-scale * 1.3, scale * 1.4);
    ctx.lineTo(-scale * 0.6, 0);
    ctx.lineTo(-scale * 1.3, -scale * 1.4);
    ctx.closePath();
    ctx.fillStyle = "#ff5a36";
    ctx.strokeStyle = "#1a1408";
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  return { draw };
}
