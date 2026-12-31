// A small WebGL painter: solid shapes, one light and matrices. Nothing else is needed for an engine.
const VERTEX = `attribute vec3 at, normal; uniform mat4 view, model; varying vec3 face; varying vec3 spot;
void main() { vec4 w = model * vec4(at, 1.0); face = mat3(model[0].xyz, model[1].xyz, model[2].xyz) * normal; spot = w.xyz; gl_Position = view * w; }`;
const FRAGMENT = `precision mediump float; varying vec3 face; varying vec3 spot; uniform vec4 colour; uniform float glow; uniform vec3 eye;
void main() { vec3 n = normalize(face); vec3 to = normalize(eye - spot); if (dot(n, to) < 0.0) n = -n;
vec3 sun = normalize(vec3(0.35, 0.8, 0.65)); float lit = 0.34 + 0.62 * max(dot(n, sun), 0.0) + 0.16 * max(dot(n, vec3(-0.7, 0.1, 0.5)), 0.0);
float shine = pow(max(dot(n, normalize(sun + to)), 0.0), 34.0) * 0.32;
gl_FragColor = vec4(mix(colour.rgb * lit + shine, colour.rgb, glow), colour.a); }`;

// Matrices are arrays of 16 numbers, column by column.
export const mul = (a, b) => {
  const out = new Array(16);
  for (let c = 0; c < 4; c += 1) for (let r = 0; r < 4; r += 1) out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return out;
};
export const move = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
export const scale = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
export const turnX = (a) => [1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1];
export const turnY = (a) => [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1];
export const turnZ = (a) => [Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export const chain = (...list) => list.reduce(mul);
export const lens = (wide, near = 0.5, far = 60, angle = 0.6) => {
  const f = 1 / Math.tan(angle / 2);
  return [f / wide, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
};
export const apply = (m, [x, y, z]) => {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  return [0, 1, 2].map((r) => (m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]) / w);
};

// ---- Shapes: lists of triangles with one normal per corner -----------------------------------------

const shape = () => {
  const at = [];
  const normal = [];
  const tri = (a, b, c, na, nb = na, nc = na) => {
    at.push(...a, ...b, ...c);
    normal.push(...na, ...nb, ...nc);
  };
  return { at, normal, tri, quad: (a, b, c, d, na, nb = na, nc = na, nd = na) => {
    tri(a, b, c, na, nb, nc);
    tri(a, c, d, na, nc, nd);
  } };
};
/** A box with sides of length 1 around the origin. */
export function box() {
  const s = shape();
  const h = 0.5;
  for (const [i, sign] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
    const put = (u, v) => {
      const p = [0, 0, 0];
      p[i] = sign * h;
      p[(i + 1) % 3] = u * h;
      p[(i + 2) % 3] = v * h;
      return p;
    };
    const n = [0, 0, 0];
    n[i] = sign;
    s.quad(put(-1, -1), put(1, -1), put(1, 1), put(-1, 1), n);
  }
  return s;
}
/** A flat outline [[z, y], …] made one unit thick along x. smooth: round sides instead of edges. */
export function slab(outline, smooth = true) {
  const s = shape();
  const n = outline.length;
  const normals = outline.map((_, i) => {
    const [a, b] = [outline[(i + n - 1) % n], outline[(i + 1) % n]];
    const [dz, dy] = [b[0] - a[0], b[1] - a[1]];
    const d = Math.hypot(dz, dy) || 1;
    return [0, -dz / d, dy / d];
  });
  const middle = outline.reduce(([a, b], [z, y]) => [a + z / n, b + y / n], [0, 0]);
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    const [[az, ay], [bz, by]] = [outline[i], outline[j]];
    const d = Math.hypot(bz - az, by - ay) || 1;
    const flat = [0, -(bz - az) / d, (by - ay) / d];
    s.quad([-0.5, ay, az], [0.5, ay, az], [0.5, by, bz], [-0.5, by, bz], smooth ? normals[i] : flat, smooth ? normals[i] : flat, smooth ? normals[j] : flat, smooth ? normals[j] : flat);
    for (const x of [-0.5, 0.5]) s.tri([x, middle[1], middle[0]], [x, ay, az], [x, by, bz], [Math.sign(x), 0, 0]);
  }
  return s;
}
export const round = (r = 1, parts = 40) => Array.from({ length: parts }, (_, i) => [Math.cos((i / parts) * 2 * Math.PI) * r, Math.sin((i / parts) * 2 * Math.PI) * r]);
/** Part of a pipe along x, one unit long, from one angle to another. */
export function pipe(inner, outer, from = 0, to = 2 * Math.PI, parts = 48) {
  const s = shape();
  const at = (r, a, x) => [x, Math.sin(a) * r, Math.cos(a) * r];
  for (let i = 0; i < parts; i += 1) {
    const [a, b] = [from + ((to - from) * i) / parts, from + ((to - from) * (i + 1)) / parts];
    const [na, nb] = [at(1, a, 0), at(1, b, 0)];
    s.quad(at(outer, a, -0.5), at(outer, a, 0.5), at(outer, b, 0.5), at(outer, b, -0.5), na, na, nb, nb);
    s.quad(at(inner, a, -0.5), at(inner, a, 0.5), at(inner, b, 0.5), at(inner, b, -0.5), na, na, nb, nb);
    for (const x of [-0.5, 0.5]) s.quad(at(inner, a, x), at(outer, a, x), at(outer, b, x), at(inner, b, x), [Math.sign(x), 0, 0]);
  }
  if (to - from < 6.28) for (const a of [from, to]) s.quad(at(inner, a, -0.5), at(outer, a, -0.5), at(outer, a, 0.5), at(inner, a, 0.5), [0, Math.cos(a), -Math.sin(a)]);
  return s;
}
export function ball(parts = 14) {
  const s = shape();
  const at = (u, v) => [Math.sin(u) * Math.cos(v), Math.cos(u), Math.sin(u) * Math.sin(v)];
  for (let i = 0; i < parts; i += 1) for (let j = 0; j < parts * 2; j += 1) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => at((a / parts) * Math.PI, (b / parts) * Math.PI));
    s.quad(...c, ...c);
  }
  return s;
}

/** Returns null when the browser has no WebGL. */
export function makeStage(canvas, shapes) {
  const gl = canvas.getContext("webgl", { antialias: true, preserveDrawingBuffer: true, alpha: false });
  if (!gl) return null;
  const meshes = {};
  const place = {};
  const ready = () => {
    const made = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const part = gl.createShader(type);
      gl.shaderSource(part, source);
      gl.compileShader(part);
      gl.attachShader(made, part);
    }
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) return false;
    gl.useProgram(made);
    for (const name of ["view", "model", "colour", "glow", "eye"]) place[name] = gl.getUniformLocation(made, name);
    for (const name of ["at", "normal"]) {
      place[name] = gl.getAttribLocation(made, name);
      gl.enableVertexAttribArray(place[name]);
    }
    for (const [name, s] of Object.entries(shapes)) {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      const data = new Float32Array(s.at.length * 2);
      for (let i = 0; i < s.at.length / 3; i += 1) for (let k = 0; k < 3; k += 1) {
        data[i * 6 + k] = s.at[i * 3 + k];
        data[i * 6 + 3 + k] = s.normal[i * 3 + k];
      }
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      meshes[name] = [buffer, s.at.length / 3];
    }
    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    return true;
  };
  let works = ready();
  if (!works) return null;
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    works = false;
  });
  canvas.addEventListener("webglcontextrestored", () => {
    works = ready();
  });
  return {
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const [w, h] = [Math.round(canvas.clientWidth * dpr), Math.round(canvas.clientHeight * dpr)];
      if (!w || !h) return false;
      [canvas.width, canvas.height] = [w, h];
      gl.viewport(0, 0, w, h);
      return true;
    },
    /** items: [shape, matrix, [r, g, b, a], glow]. See-through ones are drawn last. */
    draw(view, eye, items, back) {
      if (!works) return;
      gl.clearColor(...back, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(place.view, false, view);
      gl.uniform3fv(place.eye, eye);
      for (const clear of [false, true]) {
        (clear ? gl.enable : gl.disable).call(gl, gl.BLEND);
        gl.depthMask(!clear);
        for (const [name, model, colour, glow = 0] of items) {
          if (colour[3] < 1 !== clear) continue;
          const [buffer, count] = meshes[name];
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.vertexAttribPointer(place.at, 3, gl.FLOAT, false, 24, 0);
          gl.vertexAttribPointer(place.normal, 3, gl.FLOAT, false, 24, 12);
          gl.uniformMatrix4fv(place.model, false, model);
          gl.uniform4fv(place.colour, colour);
          gl.uniform1f(place.glow, glow);
          gl.drawArrays(gl.TRIANGLES, 0, count);
        }
      }
      gl.depthMask(true);
    },
  };
}
