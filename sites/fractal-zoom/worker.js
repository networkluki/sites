/* Fraktalzoomen worker: escape-time iteration in float64 with a smooth (continuous) iteration count.
   Message in: { job, x0, y0, d, w, y1, y2, step, max, julia, cx, cy }  (x0,y0 = complex value of the top-left pixel corner,
   d = size of one pixel). Message out: { job, y1, y2, step, cols, data: Float32Array } where -1 means "inside". */
"use strict";
self.onmessage = e => {
  const { job, x0, y0, d, w, y1, y2, step, max, julia, cx, cy } = e.data;
  const cols = Math.ceil(w / step), rows = Math.ceil((y2 - y1) / step), out = new Float32Array(rows * cols);
  let k = 0;
  for (let py = y1; py < y2; py += step) {
    const im = y0 - (py + step / 2) * d;
    for (let px = 0; px < w; px += step) {
      const re = x0 + (px + step / 2) * d;
      let zr, zi, cr, ci;
      if (julia) { zr = re; zi = im; cr = cx; ci = cy; }
      else {
        zr = 0; zi = 0; cr = re; ci = im;
        const q = (cr - 0.25) * (cr - 0.25) + ci * ci; // main cardioid and period-2 bulb are inside: skip them
        if (q * (q + (cr - 0.25)) <= 0.25 * ci * ci || (cr + 1) * (cr + 1) + ci * ci <= 0.0625) { out[k++] = -1; continue; }
      }
      let n = 0, zr2 = zr * zr, zi2 = zi * zi, pr = 0, pi = 0, per = 0;
      while (n < max && zr2 + zi2 <= 65536) {
        zi = 2 * zr * zi + ci; zr = zr2 - zi2 + cr; zr2 = zr * zr; zi2 = zi * zi; n++;
        if (zr === pr && zi === pi) { n = max; break; } // periodic orbit: inside
        if (++per === 20) { per = 0; pr = zr; pi = zi; }
      }
      out[k++] = n >= max ? -1 : n + 1 - Math.log2(0.5 * Math.log(zr2 + zi2));
    }
  }
  self.postMessage({ job, y1, y2, step, cols, data: out }, [out.buffer]);
};
