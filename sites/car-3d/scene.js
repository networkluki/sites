// three.js scene for the concept car. Only loaded once WebGL 2 is known to work.
// All shape numbers come from car-geometry.js; this file turns them into meshes.
import * as THREE from "./vendor/three/three.module.js";
import {
  DIMENSIONS,
  aeroVents,
  arches,
  bodyHalfWidth,
  bottomLine,
  explodeOffset,
  glassHalfWidth,
  gridSurface,
  quarterWindowOutline,
  rearWindowPoint,
  rimBarrelProfile,
  roofPoint,
  sideWindowOutline,
  smoothstep,
  spokeLayout,
  topLine,
  tyreProfile,
  wheelPositions,
  windscreenPoint,
} from "./car-geometry.js";
import { finishParams } from "./colour.js";
import { ackermann, steeringWheelAngle } from "./animation.js";
import { orbitPosition } from "./orbit.js";

const D = DIMENSIONS;
const SHOULDER = 0.07;
const CROWN = 0.025;
const DEG = Math.PI / 180;

export const ENVIRONMENTS = Object.freeze({
  studio: {
    background: 0xdfe3e8,
    floor: 0xc9ced6,
    floorRoughness: 0.42,
    reflect: 0.2,
    hemi: [0xffffff, 0x8d939b, 1.1],
    key: [0xffffff, 2.6],
    fog: [10, 26],
    exposure: 1,
    spot: 18,
  },
  night: {
    background: 0x070a12,
    floor: 0x151922,
    floorRoughness: 0.28,
    reflect: 0.42,
    hemi: [0x3a4a78, 0x0a0b10, 0.75],
    key: [0xa9bcff, 1.2],
    fog: [9, 24],
    exposure: 1.05,
    spot: 60,
  },
});

// ---------- Geometry helpers ----------

function bufferFromGrid(grid) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(grid.positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(grid.uvs, 2));
  g.setIndex(grid.indices);
  g.computeVertexNormals();
  return g;
}

/** Grid from a 2D array of points rows[i][j] = [x, y, z]. */
function gridFromRows(rows) {
  const nv = rows.length - 1;
  const nu = rows[0].length - 1;
  return bufferFromGrid(gridSurface(nu, nv, (u, v) => rows[Math.round(v * nv)][Math.round(u * nu)]));
}

function shapeFrom(points) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  return shape;
}

/** Stations along x, denser around the wheel arch edges so the notches stay crisp. */
function stations(x0, x1, step = 0.05) {
  const xs = [];
  const n = Math.max(2, Math.ceil((x1 - x0) / step));
  for (let i = 0; i <= n; i += 1) xs.push(x0 + ((x1 - x0) * i) / n);
  for (const a of arches()) {
    for (const edge of [a.x - a.r, a.x + a.r]) {
      for (const e of [edge - 0.0005, edge + 0.0005]) if (e > x0 && e < x1) xs.push(e);
    }
    for (let k = 1; k < 16; k += 1) {
      const x = a.x - a.r * Math.cos((Math.PI * k) / 16);
      if (x > x0 && x < x1) xs.push(x);
    }
  }
  return [...new Set(xs)].sort((p, q) => p - q);
}

const SIDE_N = 10;
const SHOULDER_N = 6;
const TOP_N = 8;

/**
 * Cross-section of the body at x, as points [x, y, z] from the bottom of the
 * left side, up and over the shoulder and the roofline of the deck, and down
 * the right side. Column ranges: side, shoulder, top half, mirrored.
 */
function sectionLoop(x, bottom = bottomLine(x)) {
  const top = topLine(x);
  const yShoulder = top - SHOULDER;
  const right = [];
  for (let i = 0; i <= SIDE_N; i += 1) {
    const y = bottom + ((yShoulder - bottom) * i) / SIDE_N;
    right.push([x, y, bodyHalfWidth(x, y)]);
  }
  const zEdge = bodyHalfWidth(x, yShoulder);
  const cz = zEdge - SHOULDER;
  for (let i = 1; i <= SHOULDER_N; i += 1) {
    const a = ((Math.PI / 2) * i) / SHOULDER_N;
    right.push([x, yShoulder + Math.sin(a) * SHOULDER, cz + Math.cos(a) * SHOULDER]);
  }
  for (let i = 1; i <= TOP_N; i += 1) {
    const z = cz * (1 - i / TOP_N);
    const t = cz > 0 ? z / cz : 0;
    right.push([x, top + CROWN * (1 - t * t), z]);
  }
  const left = right.slice(0, -1).map(([px, py, pz]) => [px, py, -pz]);
  return [...left, ...right.slice().reverse()];
}

const LOOP_COLUMNS = 2 * (SIDE_N + SHOULDER_N + TOP_N) + 1;
const TOP_START = SIDE_N + SHOULDER_N; // first top column on the left
const TOP_END = LOOP_COLUMNS - 1 - TOP_START; // last top column on the right

function loft(xs, columns = [0, LOOP_COLUMNS - 1], bottomFn) {
  const rows = xs.map((x) => sectionLoop(x, bottomFn ? bottomFn(x) : undefined).slice(columns[0], columns[1] + 1));
  return gridFromRows(rows);
}

/** Rounded (domed) or flat end cap closing the section loop at x. dir is +1 at the nose. */
function endCap(x, dir, bulge, rings = 6) {
  const loop = sectionLoop(x);
  // Close the loop along the underside.
  const closed = [...loop];
  const bottomY = loop[0][1];
  const n = 8;
  for (let i = 1; i < n; i += 1) {
    const z = loop[loop.length - 1][2] + ((loop[0][2] - loop[loop.length - 1][2]) * i) / n;
    closed.push([x, bottomY, z]);
  }
  let cy = 0;
  for (const p of closed) cy += p[1];
  cy /= closed.length;
  const rows = [];
  for (let k = 0; k <= rings; k += 1) {
    const s = 1 - k / rings;
    const off = bulge * Math.sqrt(Math.max(0, 1 - s * s));
    rows.push([...closed, closed[0]].map(([, y, z]) => [x + dir * off, cy + (y - cy) * s, z * s]));
  }
  return gridFromRows(rows);
}

function extrude(points, depth, options = {}) {
  const geometry = new THREE.ExtrudeGeometry(shapeFrom(points), {
    depth,
    bevelEnabled: true,
    bevelThickness: options.bevel ?? 0.01,
    bevelSize: options.bevel ?? 0.01,
    bevelSegments: options.bevelSegments ?? 2,
    curveSegments: 12,
  });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

function roundedRect(w, h, r) {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

/** Flat polygon in the x-y plane placed on the glass plane at z = side * glassHalfWidth(y). */
function glassPanel(outline, side, inset = 0) {
  const geometry = new THREE.ShapeGeometry(shapeFrom(outline), 1);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    pos.setZ(i, side * (glassHalfWidth(y) - inset));
  }
  geometry.computeVertexNormals();
  return geometry;
}

function tube(points, radius, segments = 24) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, segments, radius, 8, false);
}

/** Rounded strip between two edge curves inner(t) and outer(t), bulging outwards. */
function ribbon(inner, outer, side, steps = 14, across = 5, bulge = 0.016) {
  const rows = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = inner(t);
    const b = outer(t);
    const row = [];
    for (let j = 0; j <= across; j += 1) {
      const w = j / across;
      const k = Math.sin(Math.PI * w) * bulge;
      row.push([a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w + k * 0.7, a[2] + (b[2] - a[2]) * w + side * k]);
    }
    rows.push(row);
  }
  return gridFromRows(rows);
}

const raycaster = new THREE.Raycaster();

function surfaceHit(target, origin, direction) {
  target.updateMatrixWorld(true);
  raycaster.set(origin, direction);
  return raycaster.intersectObject(target, false)[0] ?? null;
}

/**
 * A grid laid onto the surface of `target` (an end cap facing dir = +1 or -1
 * along x), lifted a little along the surface normal so it never z-fights.
 * fn(u, v) returns [y, z] for u, v in [0, 1].
 */
function decal(target, dir, fn, nu, nv, lift = 0.004) {
  const rows = [];
  const towards = new THREE.Vector3(-dir, 0, 0);
  for (let j = 0; j <= nv; j += 1) {
    const row = [];
    for (let i = 0; i <= nu; i += 1) {
      const [y, z] = fn(i / nu, j / nv);
      const hit = surfaceHit(target, new THREE.Vector3(dir > 0 ? D.frontEnd + 1 : D.rearEnd - 1, y, z), towards);
      if (!hit) {
        row.push([dir > 0 ? D.frontEnd + lift : D.rearEnd - lift, y, z]);
        continue;
      }
      const n = hit.face.normal.clone();
      if (n.x * dir < 0) n.negate();
      row.push([hit.point.x + n.x * lift, hit.point.y + n.y * lift, hit.point.z + n.z * lift]);
    }
    rows.push(row);
  }
  return gridFromRows(rows);
}

// ---------- Materials ----------

function createMaterials() {
  const paint = new THREE.MeshPhysicalMaterial({ color: 0xc8102e, side: THREE.DoubleSide });
  const m = {
    paint,
    glass: new THREE.MeshStandardMaterial({
      color: 0x0d141c,
      roughness: 0.04,
      metalness: 0,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMapIntensity: 1.4,
    }),
    trim: new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.55, side: THREE.DoubleSide }),
    under: new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.9, side: THREE.DoubleSide }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe8eaee, metalness: 1, roughness: 0.12 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xc9cdd3, metalness: 0.9, roughness: 0.26, side: THREE.DoubleSide }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.88, side: THREE.DoubleSide }),
    disc: new THREE.MeshStandardMaterial({ color: 0x7d8086, metalness: 0.8, roughness: 0.45 }),
    caliper: new THREE.MeshStandardMaterial({ color: 0xd9541e, roughness: 0.4 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x7a4a2c, roughness: 0.62 }),
    cabin: new THREE.MeshStandardMaterial({ color: 0x1c1d22, roughness: 0.8, side: THREE.DoubleSide }),
    screen: new THREE.MeshStandardMaterial({ color: 0x0a0d14, emissive: 0x2f6bff, emissiveIntensity: 0.35, roughness: 0.3 }),
    headlight: new THREE.MeshStandardMaterial({ color: 0xf4f6fa, emissive: 0xfff4e0, emissiveIntensity: 0.05, roughness: 0.15, metalness: 0.2 }),
    taillight: new THREE.MeshStandardMaterial({ color: 0x4a0007, emissive: 0xff1428, emissiveIntensity: 0.15, roughness: 0.25 }),
    lens: new THREE.MeshStandardMaterial({ color: 0x0c0f14, roughness: 0.08, metalness: 0.3 }),
  };
  return m;
}

// ---------- Car parts ----------

function mesh(geometry, material, { cast = true, receive = true } = {}) {
  const object = new THREE.Mesh(geometry, material);
  object.castShadow = cast;
  object.receiveShadow = receive;
  return object;
}

function buildFront(m) {
  const group = new THREE.Group();
  group.name = "front";
  const xs = stations(D.doorFront, D.frontEnd, 0.045);
  group.add(mesh(loft(xs), m.paint));
  // Underside: a dark panel that also forms the roof of the wheel well.
  const under = xs.map((x) => {
    const y = bottomLine(x) + 0.002;
    const half = bodyHalfWidth(x, y) - 0.002;
    return [[x, y, -half], [x, y, 0], [x, y, half]];
  });
  group.add(mesh(gridFromRows(under), m.under, { cast: false }));
  const nose = mesh(endCap(D.frontEnd, 1, 0.05), m.paint);
  group.add(nose);
  group.add(mesh(endCap(D.doorFront, -1, 0), m.paint));

  // Lower intake (no badge) and splitter, laid onto the curved nose.
  group.add(mesh(decal(nose, 1, (u, v) => [0.31 + v * 0.12, (u * 2 - 1) * (0.5 - 0.05 * v)], 24, 3), m.trim, { cast: false }));

  // Headlights: slim slanted light bars inside a dark lens.
  const lights = [];
  for (const side of [-1, 1]) {
    const slant = (u) => u * 0.035;
    const zAt = (u) => side * (0.27 + u * 0.4);
    group.add(mesh(decal(nose, 1, (u, v) => [0.5 + v * 0.07 + slant(u), zAt(u)], 12, 2, 0.004), m.lens, { cast: false }));
    group.add(mesh(decal(nose, 1, (u, v) => [0.525 + v * 0.02 + slant(u), zAt(0.04 + u * 0.92)], 12, 1, 0.007), m.headlight, { cast: false }));
    const hit = surfaceHit(nose, new THREE.Vector3(D.frontEnd + 1, 0.54, side * 0.47), new THREE.Vector3(-1, 0, 0));
    const at = hit ? hit.point.clone() : new THREE.Vector3(D.frontEnd + 0.03, 0.54, side * 0.47);
    at.x += 0.03;
    lights.push({ side, position: at });
  }
  group.userData.headlights = lights;
  return group;
}

function buildRear(m) {
  const group = new THREE.Group();
  group.name = "rear";
  const shelfStart = D.rearWindowBase - 0.03;
  const all = [...new Set([...stations(D.rearEnd, D.doorRear, 0.045), D.bootRear, D.bootFront, shelfStart])].sort((p, q) => p - q);
  const within = (x0, x1) => all.filter((x) => x >= x0 - 1e-9 && x <= x1 + 1e-9);
  // Sides and shoulders everywhere; the top is split into body, boot opening and parcel shelf.
  group.add(mesh(loft(all, [0, TOP_START]), m.paint));
  group.add(mesh(loft(all, [TOP_END, LOOP_COLUMNS - 1]), m.paint));
  group.add(mesh(loft(within(D.rearEnd, D.bootRear), [TOP_START, TOP_END]), m.paint));
  group.add(mesh(loft(within(D.bootFront, shelfStart), [TOP_START, TOP_END]), m.paint));
  group.add(mesh(loft(within(shelfStart, D.doorRear), [TOP_START, TOP_END]), m.cabin));

  const under = all.map((x) => {
    const y = bottomLine(x) + 0.002;
    const half = bodyHalfWidth(x, y) - 0.002;
    return [[x, y, -half], [x, y, 0], [x, y, half]];
  });
  group.add(mesh(gridFromRows(under), m.under, { cast: false }));
  const tailCap = mesh(endCap(D.rearEnd, -1, 0.07), m.paint);
  group.add(tailCap);
  group.add(mesh(endCap(D.doorRear, 1, 0), m.paint));

  // Boot well, visible when the lid is open.
  const wellLength = D.bootFront - D.bootRear - 0.06;
  const well = new THREE.Mesh(new THREE.BoxGeometry(wellLength, 0.34, 1.3), m.cabin);
  well.position.set((D.bootFront + D.bootRear) / 2, topLine(-1.75) - 0.2, 0);
  group.add(well);

  // Full-width tail light in a dark lens band, a diffuser and twin exhausts.
  group.add(mesh(decal(tailCap, -1, (u, v) => [0.675 + v * 0.095, (u * 2 - 1) * 0.74], 32, 2, 0.004), m.lens, { cast: false }));
  group.add(mesh(decal(tailCap, -1, (u, v) => [0.713 + v * 0.022, (u * 2 - 1) * 0.72], 32, 1, 0.007), m.taillight, { cast: false }));
  const diffuser = mesh(extrude([[-2.2, 0.24], [-1.95, 0.205], [-1.95, 0.225], [-2.18, 0.29]], 1.2, { bevel: 0.008 }), m.trim);
  group.add(diffuser);
  for (const side of [-1, 1]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.14, 20, 1, true), m.chrome);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(D.rearEnd - 0.01, 0.3, side * 0.42);
    group.add(pipe);
  }
  return group;
}

function buildBoot(m) {
  const pivot = new THREE.Group();
  pivot.name = "boot";
  const hingeX = D.bootFront;
  const hingeY = topLine(D.bootFront);
  pivot.position.set(hingeX, hingeY, 0);
  const xs = stations(D.bootRear, D.bootFront, 0.04);
  const lid = mesh(loft(xs, [TOP_START, TOP_END]), m.paint);
  lid.position.set(-hingeX, -hingeY, 0);
  pivot.add(lid);
  return pivot;
}

const DOOR_THICKNESS = 0.075;

/** Door cross-section at x: outer skin from the sill to the shoulder, then the inner trim. */
function doorLoop(x) {
  const top = topLine(x) - 0.003;
  const yShoulder = top - SHOULDER;
  const pts = [];
  for (let i = 0; i <= SIDE_N; i += 1) {
    const y = D.sillTop + ((yShoulder - D.sillTop) * i) / SIDE_N;
    pts.push([x, y, bodyHalfWidth(x, y)]);
  }
  const zEdge = bodyHalfWidth(x, yShoulder);
  const cz = zEdge - SHOULDER;
  for (let i = 1; i <= SHOULDER_N; i += 1) {
    const a = ((Math.PI / 2) * i) / SHOULDER_N;
    pts.push([x, yShoulder + Math.sin(a) * SHOULDER, cz + Math.cos(a) * SHOULDER]);
  }
  const innerZ = zEdge - DOOR_THICKNESS;
  pts.push([x, top, innerZ]);
  const outerCount = pts.length;
  for (let i = 1; i <= 6; i += 1) {
    const y = top - ((top - (D.sillTop + 0.02)) * i) / 6;
    pts.push([x, y, innerZ + 0.01 * Math.sin((Math.PI * i) / 6)]);
  }
  return { pts, outerCount };
}

function buildDoor(m, side) {
  const pivot = new THREE.Group();
  pivot.name = side > 0 ? "doorRight" : "doorLeft";
  const hingeX = D.doorFront - 0.01;
  const hingeZ = side * bodyHalfWidth(hingeX, 0.6);
  pivot.position.set(hingeX, 0, hingeZ);
  const inner = new THREE.Group();
  inner.position.set(-hingeX, 0, -hingeZ);
  pivot.add(inner);

  const xs = stations(D.doorRear + 0.008, D.doorFront - 0.008, 0.05);
  const mirrorZ = (p) => [p[0], p[1], p[2] * side];
  const loops = xs.map((x) => doorLoop(x));
  const outerCount = loops[0].outerCount;
  const outer = loops.map((l) => l.pts.slice(0, outerCount).map(mirrorZ));
  const trim = loops.map((l) => l.pts.slice(outerCount - 1).map(mirrorZ));
  inner.add(mesh(gridFromRows(outer), m.paint));
  inner.add(mesh(gridFromRows(trim), m.cabin));
  // Close the front and rear edges of the door.
  for (const x of [xs[0], xs[xs.length - 1]]) {
    const { pts } = doorLoop(x);
    const shape = shapeFrom(pts.map(([, y, z]) => [z, y]));
    const cap = new THREE.ShapeGeometry(shape, 1);
    const pos = cap.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const z = pos.getX(i);
      const y = pos.getY(i);
      pos.setXYZ(i, x, y, z * side);
    }
    cap.computeVertexNormals();
    inner.add(mesh(cap, m.paint));
  }

  // Frameless door glass.
  inner.add(mesh(glassPanel(sideWindowOutline(), side), m.glass, { cast: false, receive: false }));

  // Flush door handle.
  const handle = new THREE.Mesh(new THREE.ShapeGeometry(roundedRect(0.16, 0.026, 0.012), 4), m.chrome);
  handle.position.set(-0.42, 0.79, side * (bodyHalfWidth(-0.42, 0.79) + 0.003));
  if (side < 0) handle.rotation.y = Math.PI;
  inner.add(handle);

  // Wing mirror on a short stalk.
  const mirror = new THREE.Group();
  mirror.position.set(0.58, 0.98, side * (bodyHalfWidth(0.58, 0.9) + 0.02));
  // Half-ellipsoid housing: the dome faces forward, the mirror glass faces back.
  const shell = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  shell.rotateZ(-Math.PI / 2);
  const housing = mesh(shell, m.paint);
  housing.scale.set(0.06, 0.046, 0.095);
  housing.position.set(0, 0.02, side * 0.1);
  mirror.add(housing);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(1, 28), m.chrome);
  glass.scale.set(0.088, 0.041, 1);
  glass.rotation.y = -Math.PI / 2;
  glass.position.set(-0.002, 0.02, side * 0.1);
  mirror.add(glass);
  const stalk = mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.1, 10), m.trim);
  stalk.rotation.x = Math.PI / 2;
  stalk.position.set(0, -0.005, side * 0.04);
  mirror.add(stalk);
  inner.add(mirror);
  return pivot;
}

function buildTub(m) {
  const group = new THREE.Group();
  group.name = "tub";
  const xs = stations(D.doorRear, D.doorFront, 0.06);
  // Sills below the doors.
  for (const side of [-1, 1]) {
    const rows = xs.map((x) => {
      const row = [];
      for (let i = 0; i <= 4; i += 1) {
        const y = D.clearance + ((D.sillTop - D.clearance) * i) / 4;
        row.push([x, y, side * bodyHalfWidth(x, y)]);
      }
      row.push([x, D.sillTop, side * (bodyHalfWidth(x, D.sillTop) - DOOR_THICKNESS)]);
      return row;
    });
    group.add(mesh(gridFromRows(rows), m.paint));
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(D.doorFront - D.doorRear, 1.68), m.cabin);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((D.doorFront + D.doorRear) / 2, D.sillTop, 0);
  floor.receiveShadow = true;
  group.add(floor);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(D.doorFront - D.doorRear, 1.8), m.under);
  under.rotation.x = Math.PI / 2;
  under.position.set((D.doorFront + D.doorRear) / 2, D.clearance + 0.002, 0);
  group.add(under);
  return group;
}

function buildGreenhouse(m) {
  const group = new THREE.Group();
  group.name = "greenhouse";
  group.add(mesh(bufferFromGrid(gridSurface(16, 10, windscreenPoint)), m.glass, { cast: false, receive: false }));
  group.add(mesh(bufferFromGrid(gridSurface(16, 10, rearWindowPoint)), m.glass, { cast: false, receive: false }));
  group.add(mesh(bufferFromGrid(gridSurface(16, 10, roofPoint)), m.paint));
  for (const side of [-1, 1]) {
    group.add(mesh(glassPanel(quarterWindowOutline(), side), m.glass, { cast: false, receive: false }));
    const u = side > 0 ? 1 : 0;
    // Body-coloured pillars and roof rails: rounded ribbons bridging the glass edges.
    const lift = (p, out) => [p[0], p[1], p[2] + side * out];
    group.add(mesh(ribbon((t) => lift(windscreenPoint(u, t), -0.004), (t) => {
      const p = windscreenPoint(u, t);
      return [p[0] - 0.1, p[1], side * (glassHalfWidth(p[1]) + 0.006)];
    }, side), m.paint));
    group.add(mesh(ribbon((t) => lift(roofPoint(u, t), -0.004), (t) => {
      const p = roofPoint(u, t);
      return [p[0], D.roofHeight - 0.065, side * (glassHalfWidth(D.roofHeight - 0.065) + 0.006)];
    }, side), m.paint));
    group.add(mesh(ribbon((t) => lift(rearWindowPoint(u, t), -0.004), (t) => {
      const p = rearWindowPoint(u, t);
      return [p[0] + 0.09, p[1], side * (glassHalfWidth(p[1]) + 0.006)];
    }, side), m.paint));
    // Sail panel between the quarter window and the rear window.
    const q = quarterWindowOutline();
    const rw = Array.from({ length: 6 }, (_, i) => rearWindowPoint(u, i / 5));
    const sail = [[q[3][0], q[3][1]], [rw[0][0] - 0.02, rw[0][1]], ...rw.slice(1).map((p) => [p[0], p[1]]), [q[1][0], q[1][1]], [q[2][0], q[2][1]]];
    group.add(mesh(glassPanel(sail, side, -0.004), m.paint));
  }
  return group;
}

function seatGeometry() {
  // Side profile of a sports seat: cushion and backrest in one rounded outline.
  const shape = new THREE.Shape();
  shape.moveTo(0.28, 0.0);
  shape.quadraticCurveTo(0.33, 0.0, 0.33, 0.06);
  shape.lineTo(0.32, 0.12);
  shape.quadraticCurveTo(0.3, 0.16, 0.24, 0.15);
  shape.lineTo(0.02, 0.12);
  shape.lineTo(-0.1, 0.62);
  shape.quadraticCurveTo(-0.12, 0.68, -0.18, 0.66);
  shape.lineTo(-0.22, 0.64);
  shape.quadraticCurveTo(-0.26, 0.62, -0.25, 0.56);
  shape.lineTo(-0.12, 0.04);
  shape.quadraticCurveTo(-0.1, 0.0, -0.05, 0.0);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.44, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 4, curveSegments: 10 });
  g.translate(0, 0, -0.22);
  return g;
}

function buildInterior(m) {
  const group = new THREE.Group();
  group.name = "interior";
  const seat = seatGeometry();
  const headrest = new THREE.ExtrudeGeometry(roundedRect(0.1, 0.16, 0.04), { depth: 0.2, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 3 });
  headrest.translate(0, 0, -0.1);
  for (const z of [-0.37, 0.37]) {
    const s = mesh(seat, m.leather);
    s.position.set(-0.12, D.sillTop + 0.04, z);
    group.add(s);
    const h = mesh(headrest, m.leather);
    h.position.set(-0.34, D.sillTop + 0.8, z);
    h.rotation.z = -0.25;
    group.add(h);
  }
  // Dashboard with a centre screen.
  const dash = mesh(
    extrude(
      [
        [0.82, 0.62],
        [0.82, 0.9],
        [0.62, 0.935],
        [0.46, 0.9],
        [0.42, 0.82],
        [0.5, 0.74],
        [0.58, 0.62],
      ],
      1.56,
      { bevel: 0.02, bevelSegments: 3 },
    ),
    m.cabin,
  );
  group.add(dash);
  const screen = new THREE.Mesh(new THREE.ShapeGeometry(roundedRect(0.26, 0.15, 0.02), 4), m.screen);
  screen.position.set(0.5, 0.86, 0);
  screen.rotation.y = -Math.PI / 2;
  screen.rotation.x = 0;
  screen.rotateX(-0.35);
  group.add(screen);
  const centre = mesh(
    extrude(
      [
        [0.5, 0.33],
        [0.52, 0.72],
        [0.4, 0.74],
        [0.1, 0.52],
        [-0.42, 0.5],
        [-0.42, 0.33],
      ],
      0.2,
      { bevel: 0.015 },
    ),
    m.cabin,
  );
  group.add(centre);

  // Steering wheel on its column, driver on the left.
  const column = new THREE.Group();
  column.position.set(0.46, 0.83, -0.37);
  column.rotation.z = 0.42;
  const shaft = mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.26, 14), m.cabin);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = 0.1;
  column.add(shaft);
  const wheel = new THREE.Group();
  wheel.position.x = -0.04;
  wheel.rotation.y = Math.PI / 2;
  const rimRing = mesh(new THREE.TorusGeometry(0.175, 0.022, 14, 48), m.cabin);
  wheel.add(rimRing);
  const hub = mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.04, 24), m.cabin);
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  for (const a of [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]) {
    const spoke = mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.13, 8), m.chrome);
    spoke.position.set(Math.cos(a - Math.PI / 2) * 0.1, Math.sin(a - Math.PI / 2) * 0.1, 0);
    spoke.rotation.z = a;
    wheel.add(spoke);
  }
  column.add(wheel);
  group.add(column);
  group.userData.steeringWheel = wheel;
  // Interior parts receive shadows from the roof but do not need to cast them.
  group.traverse((o) => {
    if (o.isMesh) o.castShadow = false;
  });
  return group;
}

// ---------- Wheels ----------

function latheAroundZ(profile, segments = 48) {
  const g = new THREE.LatheGeometry(profile.map(([r, a]) => new THREE.Vector2(r, a)), segments);
  g.rotateX(Math.PI / 2);
  return g;
}

function dish(geometry, depth = 0.022) {
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const r = Math.hypot(pos.getX(i), pos.getY(i));
    pos.setZ(i, pos.getZ(i) + depth * (1 - smoothstep(0.05, 0.22, r)));
  }
  geometry.computeVertexNormals();
  return geometry;
}

function spokeShape({ angle, hubWidth, rimWidth, sweep }) {
  const hubR = 0.05;
  const rimR = D.rimRadius - 0.012;
  const left = [];
  const right = [];
  const n = 8;
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const r = hubR + (rimR - hubR) * t;
    const a = angle + sweep * t;
    const w = (hubWidth + (rimWidth - hubWidth) * t) / 2;
    const cx = Math.cos(a) * r;
    const cy = Math.sin(a) * r;
    const nx = -Math.sin(a);
    const ny = Math.cos(a);
    left.push([cx + nx * w, cy + ny * w]);
    right.push([cx - nx * w, cy - ny * w]);
  }
  return [...left, ...right.reverse()];
}

/** Merge geometries (already transformed) into one non-indexed geometry with positions and normals. */
function mergeGeometries(list) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let count = 0;
  for (const g of parts) count += g.attributes.position.count;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  let offset = 0;
  for (const g of parts) {
    if (!g.attributes.normal) g.computeVertexNormals();
    position.set(g.attributes.position.array, offset * 3);
    normal.set(g.attributes.normal.array, offset * 3);
    offset += g.attributes.position.count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(position, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  for (const g of new Set([...list, ...parts])) g.dispose();
  return merged;
}

function rimFace(style, m) {
  const group = new THREE.Group();
  const faceZ = D.tyreWidth / 2 - 0.045;
  const metal = [];
  let spokes = 0;
  if (style === "aero") {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, D.rimRadius - 0.008, 0, Math.PI * 2, false);
    for (const v of aeroVents()) {
      const hole = new THREE.Path();
      hole.absarc(Math.cos(v.angle) * v.radius, Math.sin(v.angle) * v.radius, v.size, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 40 });
    metal.push(dish(g, 0.015));
  } else {
    for (const spoke of spokeLayout(style)) {
      const g = new THREE.ExtrudeGeometry(shapeFrom(spokeShape(spoke)), { depth: 0.02, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 1 });
      metal.push(dish(g));
      spokes += 1;
    }
  }
  metal.push(latheAroundZ([[0, 0.05], [0.04, 0.048], [0.062, 0.03], [0.066, 0]], 32));
  const face = mesh(mergeGeometries(metal), m.rim);
  face.name = "rim-face";
  group.add(face);
  const nuts = [];
  for (let i = 0; i < 5; i += 1) {
    const a = (i * 2 * Math.PI) / 5;
    const nut = new THREE.CylinderGeometry(0.009, 0.009, 0.02, 6);
    nut.rotateX(Math.PI / 2);
    nut.translate(Math.cos(a) * 0.045, Math.sin(a) * 0.045, 0.055);
    nuts.push(nut);
  }
  group.add(mesh(mergeGeometries(nuts), m.chrome, { cast: false }));
  group.position.z = faceZ;
  group.name = `rim-${style}`;
  group.userData.spokes = spokes;
  group.userData.vents = style === "aero" ? aeroVents().length : 0;
  return group;
}

function buildWheel(m, wheel, style) {
  const pivot = new THREE.Group();
  pivot.position.set(wheel.x, wheel.y, wheel.z);
  const flip = new THREE.Group();
  if (wheel.side < 0) flip.rotation.y = Math.PI;
  pivot.add(flip);
  const spin = new THREE.Group();
  flip.add(spin);
  spin.add(mesh(latheAroundZ(tyreProfile(6), 44), m.tyre));
  spin.add(mesh(latheAroundZ(rimBarrelProfile(), 44), m.rim));
  const face = rimFace(style, m);
  spin.add(face);
  const disc = mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.026, 40), m.disc);
  disc.rotation.x = Math.PI / 2;
  disc.position.z = -0.01;
  flip.add(disc);
  const caliperShape = new THREE.Shape();
  caliperShape.absarc(0, 0, 0.19, 0.35 * Math.PI, 0.65 * Math.PI, false);
  caliperShape.absarc(0, 0, 0.13, 0.65 * Math.PI, 0.35 * Math.PI, true);
  const caliper = mesh(new THREE.ExtrudeGeometry(caliperShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 }), m.caliper);
  caliper.position.z = -0.04;
  caliper.rotation.z = wheel.x > 0 ? -0.5 : 0.5;
  flip.add(caliper);
  return { pivot, spin, face, wheel };
}

// ---------- Environment ----------

function environmentScene(name) {
  const scene = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(30, 14, 30), new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: name === "studio" ? 0x9aa1aa : 0x05070c }));
  room.position.y = 6;
  scene.add(room);
  const panel = (w, h, color, intensity, position, rotation) => {
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    mat.color.multiplyScalar(intensity);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    p.position.set(...position);
    p.rotation.set(...rotation);
    scene.add(p);
  };
  if (name === "studio") {
    panel(10, 4, 0xffffff, 6, [0, 12.5, 0], [Math.PI / 2, 0, 0]);
    panel(3, 10, 0xffffff, 3.5, [-14.5, 5, 0], [0, Math.PI / 2, 0]);
    panel(3, 10, 0xffffff, 3.5, [14.5, 5, 0], [0, -Math.PI / 2, 0]);
    panel(12, 2, 0xfff1e0, 2.5, [0, 4, -14.5], [0, 0, 0]);
    panel(12, 2, 0xe8f0ff, 2.5, [0, 4, 14.5], [0, Math.PI, 0]);
  } else {
    panel(8, 1.2, 0xffb26b, 3, [-14.5, 3, -6], [0, Math.PI / 2, 0]);
    panel(6, 1, 0x6ba8ff, 3, [14.5, 2.5, 4], [0, -Math.PI / 2, 0]);
    panel(14, 0.6, 0xffd9a8, 2, [0, 1.5, -14.5], [0, 0, 0]);
    panel(3, 3, 0xdfe8ff, 4, [6, 12.5, -8], [Math.PI / 2, 0, 0]);
  }
  return scene;
}

function contactShadowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, "rgba(0,0,0,0.62)");
  g.addColorStop(0.55, "rgba(0,0,0,0.32)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Floor material: lit, shadow-receiving, with a planar reflection mixed in. */
function reflectiveFloorMaterial(uniforms) {
  const material = new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.4, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tReflect = uniforms.tReflect;
    shader.uniforms.uTextureMatrix = uniforms.uTextureMatrix;
    shader.uniforms.uReflect = uniforms.uReflect;
    shader.uniforms.uTexel = uniforms.uTexel;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform mat4 uTextureMatrix;\nvarying vec4 vReflectCoord;\nvarying vec3 vFloorWorld;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvec4 floorWorld = modelMatrix * vec4( transformed, 1.0 );\nvFloorWorld = floorWorld.xyz;\nvReflectCoord = uTextureMatrix * floorWorld;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform sampler2D tReflect;\nuniform float uReflect;\nuniform vec2 uTexel;\nvarying vec4 vReflectCoord;\nvarying vec3 vFloorWorld;",
      )
      .replace(
        "#include <opaque_fragment>",
        [
          "vec2 ruv = vReflectCoord.xy / vReflectCoord.w;",
          "vec3 refl = texture2D( tReflect, ruv ).rgb * 0.4;",
          "refl += texture2D( tReflect, ruv + vec2( uTexel.x, 0.0 ) * 2.0 ).rgb * 0.15;",
          "refl += texture2D( tReflect, ruv - vec2( uTexel.x, 0.0 ) * 2.0 ).rgb * 0.15;",
          "refl += texture2D( tReflect, ruv + vec2( 0.0, uTexel.y ) * 2.0 ).rgb * 0.15;",
          "refl += texture2D( tReflect, ruv - vec2( 0.0, uTexel.y ) * 2.0 ).rgb * 0.15;",
          "if ( any( isnan( refl ) ) || any( isinf( refl ) ) ) refl = vec3( 0.0 );",
          "refl = clamp( refl, vec3( 0.0 ), vec3( 2.5 ) );",
          "float fade = 1.0 - smoothstep( 2.6, 7.0, length( vFloorWorld.xz ) );",
          "outgoingLight = mix( outgoingLight, outgoingLight + refl, uReflect * fade );",
          "#include <opaque_fragment>",
        ].join("\n"),
      );
  };
  material.customProgramCacheKey = () => "car-floor-reflect";
  return material;
}

// ---------- Scene ----------

/** Create the renderer and the car. Throws if WebGL cannot be initialised. */
export function createCarScene(canvas, { rimStyle = "five" } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.autoClear = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);
  const mirrorCamera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);
  const m = createMaterials();
  const allMaterials = Object.values(m);

  // Environment maps for reflections on paint, glass and chrome.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMaps = {
    studio: pmrem.fromScene(environmentScene("studio"), 0.04).texture,
    night: pmrem.fromScene(environmentScene("night"), 0.04).texture,
  };
  pmrem.dispose();

  // Lighting.
  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 2.5);
  key.position.set(3.5, 7, 2.5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -4;
  key.shadow.camera.right = 4;
  key.shadow.camera.top = 4;
  key.shadow.camera.bottom = -4;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 16;
  key.shadow.radius = 5;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  scene.add(key);

  // Floor with a planar reflection.
  const reflectTarget = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType });
  const floorUniforms = {
    tReflect: { value: reflectTarget.texture },
    uTextureMatrix: { value: new THREE.Matrix4() },
    uReflect: { value: 0.2 },
    uTexel: { value: new THREE.Vector2(1 / 512, 1 / 512) },
  };
  const floorMat = reflectiveFloorMaterial(floorUniforms);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // The car.
  const root = new THREE.Group();
  root.name = "car";
  scene.add(root);
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 2.7),
    new THREE.MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, depthWrite: false }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.004;
  contact.renderOrder = 1;
  root.add(contact);

  const front = buildFront(m);
  const rear = buildRear(m);
  const boot = buildBoot(m);
  const tub = buildTub(m);
  const doorLeft = buildDoor(m, -1);
  const doorRight = buildDoor(m, 1);
  const greenhouse = buildGreenhouse(m);
  const interior = buildInterior(m);
  const parts = { front, rear, boot, tub, doorLeft, doorRight, greenhouse, interior };
  const partHome = {};
  for (const [name, part] of Object.entries(parts)) {
    root.add(part);
    partHome[name] = part.position.clone();
  }

  // Lamps: two headlight spots, parented to the car. The tail light is emissive only.
  const spots = front.userData.headlights.map(({ side, position }) => {
    const spot = new THREE.SpotLight(0xfff2dc, 0, 30, 0.42, 0.55, 1.6);
    spot.position.copy(position);
    spot.target.position.set(position.x + 6, 0, position.z + side * 0.6);
    front.add(spot);
    front.add(spot.target);
    return spot;
  });

  // Wheels.
  let currentRims = rimStyle;
  const wheels = wheelPositions().map((w) => {
    const built = buildWheel(m, w, rimStyle);
    root.add(built.pivot);
    built.home = built.pivot.position.clone();
    return built;
  });

  const state = {
    env: "studio",
    lights: false,
    wireframe: false,
    finish: "gloss",
    explode: 0,
    yaw: 0,
    spin: 0,
    steer: 0,
    doors: 0,
    boot: 0,
  };

  function setPaint(hex) {
    m.paint.color.set(hex);
  }

  function setFinish(finish) {
    const params = finishParams(finish);
    if (!params) return;
    state.finish = finish;
    Object.assign(m.paint, params);
    m.paint.needsUpdate = true;
  }

  function setRims(style) {
    if (style === currentRims) return;
    for (const w of wheels) {
      w.spin.remove(w.face);
      w.face.traverse((o) => o.geometry?.dispose());
      w.face = rimFace(style, m);
      w.spin.add(w.face);
      if (state.wireframe) setWireframe(true);
    }
    currentRims = style;
  }

  function setWireframe(on) {
    state.wireframe = on;
    for (const mat of allMaterials) mat.wireframe = on;
    contact.visible = !on;
  }

  function applyLights() {
    const env = ENVIRONMENTS[state.env];
    m.headlight.emissiveIntensity = state.lights ? 3.2 : 0.05;
    m.taillight.emissiveIntensity = state.lights ? 2.4 : 0.15;
    for (const spot of spots) spot.intensity = state.lights ? env.spot : 0;
  }

  function setLights(on) {
    state.lights = on;
    applyLights();
  }

  function setEnvironment(name) {
    const env = ENVIRONMENTS[name];
    if (!env) return;
    state.env = name;
    scene.background = new THREE.Color(env.background);
    scene.environment = envMaps[name];
    scene.fog = new THREE.Fog(env.background, env.fog[0], env.fog[1]);
    floorMat.color.set(env.floor);
    floorMat.roughness = env.floorRoughness;
    floorUniforms.uReflect.value = QUALITY[quality].reflection > 0 ? env.reflect : 0;
    hemi.color.set(env.hemi[0]);
    hemi.groundColor.set(env.hemi[1]);
    hemi.intensity = env.hemi[2];
    key.color.set(env.key[0]);
    key.intensity = env.key[1];
    renderer.toneMappingExposure = env.exposure;
    m.screen.emissiveIntensity = name === "night" ? 0.9 : 0.35;
    applyLights();
  }

  /** Apply animation state: { doors, boot (degrees), explode (0..1), spin (rad), steer (deg), yaw (rad) }. */
  function setPose(pose) {
    state.doors = pose.doors;
    state.boot = pose.boot;
    state.explode = pose.explode;
    state.spin = pose.spin;
    state.steer = pose.steer;
    state.yaw = pose.yaw;
    root.rotation.y = pose.yaw;
    doorLeft.rotation.y = -pose.doors * DEG;
    doorRight.rotation.y = pose.doors * DEG;
    boot.rotation.z = -pose.boot * DEG;
    for (const [name, part] of Object.entries(parts)) {
      const [dx, dy, dz] = explodeOffset(name, pose.explode);
      part.position.set(partHome[name].x + dx, partHome[name].y + dy, partHome[name].z + dz);
    }
    const angles = ackermann(pose.steer, D.frontAxle - D.rearAxle, D.track);
    for (const w of wheels) {
      const [dx, dy, dz] = explodeOffset("wheels", pose.explode, w.wheel.side);
      w.pivot.position.set(w.home.x + dx, w.home.y + dy, w.home.z + dz);
      w.spin.rotation.z = w.wheel.side > 0 ? -pose.spin : pose.spin;
      if (w.wheel.steers) w.pivot.rotation.y = (w.wheel.side < 0 ? angles.left : angles.right) * DEG;
    }
    interior.userData.steeringWheel.rotation.z = -steeringWheelAngle(pose.steer) * DEG;
  }

  // Quality levels: 2 = full, 1 = lower resolution, 0 = lowest resolution without the floor reflection.
  const QUALITY = [
    { maxRatio: 0.6, reflection: 0 },
    { maxRatio: 1, reflection: 0.35 },
    { maxRatio: 1.75, reflection: 0.5 },
  ];
  let quality = 2;
  let width = 1;
  let height = 1;
  let deviceRatio = 1;

  function resize(w, h, dpr) {
    width = Math.max(1, Math.floor(w));
    height = Math.max(1, Math.floor(h));
    deviceRatio = dpr || 1;
    const q = QUALITY[quality];
    const ratio = Math.min(deviceRatio, q.maxRatio);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Keep the whole car in view on tall, narrow screens.
    const minHorizontal = Math.tan((46 * DEG) / 2);
    camera.fov = Math.min(70, Math.max(36, (2 * Math.atan(minHorizontal / camera.aspect)) / DEG));
    camera.updateProjectionMatrix();
    if (q.reflection > 0) {
      const rw = Math.max(64, Math.round(width * ratio * q.reflection));
      const rh = Math.max(64, Math.round(height * ratio * q.reflection));
      reflectTarget.setSize(rw, rh);
      floorUniforms.uTexel.value.set(1 / rw, 1 / rh);
    }
  }

  function setQuality(level) {
    const next = Math.max(0, Math.min(QUALITY.length - 1, Math.round(level)));
    if (next === quality) return;
    quality = next;
    floorUniforms.uReflect.value = QUALITY[quality].reflection > 0 ? ENVIRONMENTS[state.env].reflect : 0;
    resize(width, height, deviceRatio);
  }

  const target = new THREE.Vector3(0, 0.62, 0);
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  function render(orbit) {
    const p = orbitPosition(orbit, [target.x, target.y, target.z]);
    camera.position.set(p[0], p[1], p[2]);
    camera.lookAt(target);
    camera.updateMatrixWorld();

    // Reflection pass: the same scene seen from a camera mirrored in the floor.
    mirrorCamera.copy(camera);
    mirrorCamera.position.set(p[0], -p[1], p[2]);
    mirrorCamera.up.set(0, -1, 0);
    mirrorCamera.lookAt(target.x, -target.y, target.z);
    mirrorCamera.updateMatrixWorld();
    mirrorCamera.updateProjectionMatrix();
    floorUniforms.uTextureMatrix.value.copy(bias).multiply(mirrorCamera.projectionMatrix).multiply(mirrorCamera.matrixWorldInverse);

    renderer.shadowMap.needsUpdate = true;
    if (QUALITY[quality].reflection > 0) {
      floor.visible = false;
      contact.visible = false;
      renderer.setRenderTarget(reflectTarget);
      renderer.clear();
      renderer.render(scene, mirrorCamera);
      renderer.setRenderTarget(null);
      floor.visible = true;
      contact.visible = !state.wireframe;
    }

    renderer.clear();
    renderer.render(scene, camera);
  }

  function info() {
    return {
      paint: `#${m.paint.color.getHexString()}`,
      finish: state.finish,
      roughness: m.paint.roughness,
      metalness: m.paint.metalness,
      clearcoat: m.paint.clearcoat,
      rims: currentRims,
      rimSpokes: wheels[0].face.userData.spokes,
      rimVents: wheels[0].face.userData.vents,
      doorLeft: Math.round(-doorLeft.rotation.y / DEG),
      doorRight: Math.round(doorRight.rotation.y / DEG),
      boot: Math.round(-boot.rotation.z / DEG),
      spin: Math.round(((wheels[1].spin.rotation.z / DEG) % 360) * -1),
      steerLeft: Math.round((wheels[0].pivot.rotation.y / DEG) * 10) / 10,
      steerRight: Math.round((wheels[1].pivot.rotation.y / DEG) * 10) / 10,
      steeringWheel: Math.round(-interior.userData.steeringWheel.rotation.z / DEG),
      explode: Math.round((greenhouse.position.y - partHome.greenhouse.y) * 100) / 100,
      wireframe: m.paint.wireframe,
      env: state.env,
      headlights: Math.round(spots[0].intensity * 10) / 10,
      yaw: Math.round((root.rotation.y / DEG) * 10) / 10,
      quality,
    };
  }

  setFinish("gloss");
  setEnvironment("studio");
  setPose({ doors: 0, boot: 0, explode: 0, spin: 0, steer: 0, yaw: 0 });

  return { renderer, setPaint, setFinish, setRims, setWireframe, setLights, setEnvironment, setPose, setQuality, resize, render, info, get quality() { return quality; } };
}
