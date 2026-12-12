// three.js rendering of the simplified Titan model. Only loaded when WebGL 2 works.
// Vendored three.js r187 (npm package three@0.187.0), MIT licence: see vendor/three/LICENSE.
import * as THREE from "./vendor/three/three.module.js";
import {
  CUTAWAY_ONLY,
  CUT_PARTS,
  DIMENSIONS,
  PARTS,
  PIECES,
  anchorPosition,
  collapseFactor,
  debrisPosition,
  explodedPosition,
  shakeAmplitude,
  waterFill,
} from "./model.js";
import { cameraPosition, createOrbit } from "./orbit.js";

const COLORS = {
  hull: 0x2f343c,
  rings: 0xb4bac3,
  domes: 0xc6ccd4,
  viewport: 0x9cd2ff,
  tail: 0xd9dde3,
  thruster: 0x3d4552,
  frame: 0x5b6470,
  ballast: 0x7b8592,
  cabin: 0x8c8172,
  water: 0x3a86c8,
};

const RADIAL = 96;

/**
 * Revolve polylines of [r, y] points around the y axis. Each polyline gets its own
 * smooth normals, so corners between polylines stay sharp. A closed profile walked
 * counter-clockwise in the r–y plane gives outward normals and front-facing triangles.
 */
function revolve(polylines, radial = RADIAL) {
  const positions = [];
  const normals = [];
  const indices = [];
  for (const line of polylines) {
    const start = positions.length / 3;
    const m = line.length;
    const profileNormals = line.map((_, j) => {
      const a = line[Math.max(0, j - 1)];
      const b = line[Math.min(m - 1, j + 1)];
      const dr = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dr, dy) || 1;
      return [dy / len, -dr / len];
    });
    for (let i = 0; i <= radial; i += 1) {
      const theta = (i / radial) * Math.PI * 2;
      const s = Math.sin(theta);
      const c = Math.cos(theta);
      for (let j = 0; j < m; j += 1) {
        const [r, y] = line[j];
        const [nr, ny] = profileNormals[j];
        positions.push(r * s, y, r * c);
        normals.push(nr * s, ny, nr * c);
      }
    }
    for (let i = 0; i < radial; i += 1) {
      for (let j = 0; j < m - 1; j += 1) {
        const a = start + i * m + j;
        const b = start + (i + 1) * m + j;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

function line(r0, y0, r1, y1, n = 1) {
  const pts = [];
  for (let i = 0; i <= n; i += 1) pts.push([r0 + ((r1 - r0) * i) / n, y0 + ((y1 - y0) * i) / n]);
  return pts;
}

function arc(radius, fromAngle, toAngle, n) {
  const pts = [];
  for (let i = 0; i <= n; i += 1) {
    const a = fromAngle + ((toAngle - fromAngle) * i) / n;
    pts.push([radius * Math.cos(a), radius * Math.sin(a)]);
  }
  return pts;
}

// Along the y axis; rotated onto the x axis afterwards.
function tubeGeometry({ inner, outer, length, segments = 1 }) {
  const h = length / 2;
  return revolve([
    line(outer, -h, outer, h, segments),
    line(outer, h, inner, h),
    line(inner, h, inner, -h, segments),
    line(inner, -h, outer, -h),
  ]);
}

function domeGeometry({ inner, outer, hole }) {
  const outerTop = Math.asin(Math.min(1, hole / outer));
  const innerTop = Math.asin(Math.min(1, hole / inner));
  const lines = [arc(outer, 0, Math.PI / 2 - outerTop, 24)];
  if (hole > 0) lines.push(line(hole, Math.sqrt(outer ** 2 - hole ** 2), hole, Math.sqrt(inner ** 2 - hole ** 2)));
  lines.push(arc(inner, Math.PI / 2 - innerTop, 0, 24), line(inner, 0, outer, 0));
  return revolve(lines);
}

function frustumGeometry({ outer, inner, thickness }) {
  const h = thickness / 2;
  return revolve([line(0, -h, inner, -h), line(inner, -h, outer, h), line(outer, h, 0, h)], 64);
}

function coneGeometry({ from, to, length }) {
  return revolve([line(0, 0, from, 0), line(from, 0, to, length, 6), line(to, length, 0, length)]);
}

function pieceGeometry(piece) {
  const p = piece.params;
  let geometry;
  switch (piece.shape) {
    case "tube":
      geometry = tubeGeometry(p);
      geometry.rotateZ(-Math.PI / 2);
      break;
    case "dome":
      geometry = domeGeometry(p);
      geometry.rotateZ(p.facing > 0 ? -Math.PI / 2 : Math.PI / 2);
      break;
    case "frustum":
      geometry = frustumGeometry(p);
      geometry.rotateZ(-Math.PI / 2);
      break;
    case "cone":
      geometry = coneGeometry(p);
      geometry.rotateZ(Math.PI / 2);
      break;
    case "thruster":
      geometry = tubeGeometry({ inner: p.radius * 0.8, outer: p.radius, length: p.length, segments: 1 });
      if (p.axis === "x") geometry.rotateZ(-Math.PI / 2);
      break;
    case "box":
      geometry = new THREE.BoxGeometry(...p.size);
      break;
    default:
      throw new Error(`unknown shape ${piece.shape}`);
  }
  return geometry;
}

function materialFor(piece) {
  const key = piece.shape === "thruster" ? "thruster" : piece.part;
  const options = {
    color: COLORS[key],
    roughness: piece.part === "hull" ? 0.6 : 0.5,
    metalness: piece.part === "rings" || piece.part === "domes" ? 0.45 : 0.1,
    side: THREE.DoubleSide,
  };
  if (piece.part === "viewport") Object.assign(options, { transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0 });
  return new THREE.MeshStandardMaterial(options);
}

/**
 * Create a viewer on a canvas. mode "explore" (exploded view, cut-away, hotspots) or
 * "implosion" (idealised collapse). Throws if WebGL cannot be initialised.
 */
export function createViewer(canvas, { mode = "explore" } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.localClippingEnabled = true;
  renderer.setClearColor(0x07131f, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  scene.add(new THREE.HemisphereLight(0xdbe9ff, 0x1b2430, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(4, 7, 6);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x8fb8ff, 0.9);
  rim.position.set(-6, 2, -5);
  scene.add(rim);

  const cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0); // hides z > 0
  const meshes = [];
  const byPart = new Map();
  for (const piece of PIECES) {
    const mesh = new THREE.Mesh(pieceGeometry(piece), materialFor(piece));
    mesh.userData.part = piece.part;
    mesh.position.fromArray(piece.base);
    scene.add(mesh);
    const entry = { piece, mesh, spin: null };
    meshes.push(entry);
    if (!byPart.has(piece.part)) byPart.set(piece.part, []);
    byPart.get(piece.part).push(entry);
  }

  // Keep the undeformed hull positions for the collapse.
  const hullEntry = byPart.get("hull")[0];
  const hullPositions = hullEntry.mesh.geometry.getAttribute("position");
  const hullRest = Float32Array.from(hullPositions.array);
  const halfLength = DIMENSIONS.cylinderLength / 2;

  // Water: a cylinder inside the hull that grows during the collapse (implosion mode only).
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(DIMENSIONS.hullInnerRadius * 0.62, DIMENSIONS.hullInnerRadius * 0.62, DIMENSIONS.cylinderLength * 0.96, 48, 1),
    new THREE.MeshStandardMaterial({ color: COLORS.water, transparent: true, opacity: 0.6, roughness: 0.2, side: THREE.DoubleSide }),
  );
  water.geometry.rotateZ(-Math.PI / 2);
  water.visible = false;
  scene.add(water);

  // Deterministic spins for separating pieces.
  meshes.forEach((entry, i) => {
    entry.spin = [Math.sin(i * 12.9898) * 0.6, Math.sin(i * 78.233) * 0.6, Math.sin(i * 39.425) * 0.6];
  });

  const initialOrbit = () => createOrbit(mode === "implosion" ? { yaw: 0.55, pitch: 0.28, distance: 8.6 } : {});
  let orbit = initialOrbit();
  let explode = 0;
  let cutaway = mode === "implosion";
  let selected = null;
  let collapse = 0;
  let shake = 0;
  let width = 0;
  let height = 0;
  let frame = 0;
  let disposed = false;

  function applyClipping() {
    for (const { piece, mesh } of meshes) {
      mesh.material.clippingPlanes = cutaway && CUT_PARTS.has(piece.part) && piece.shape !== "thruster" ? [cutPlane] : [];
      mesh.visible = cutaway || !CUTAWAY_ONLY.has(piece.part);
      mesh.material.needsUpdate = true;
    }
    water.material.clippingPlanes = cutaway ? [cutPlane] : [];
    water.material.needsUpdate = true;
  }

  function applyPositions() {
    for (const { piece, mesh, spin } of meshes) {
      if (mode === "implosion") {
        mesh.position.fromArray(debrisPosition(piece, collapse));
        const s = piece.part === "hull" || piece.part === "cabin" ? 0 : Math.max(0, (collapse - 0.6) / 0.4);
        mesh.rotation.set(spin[0] * s, spin[1] * s, spin[2] * s);
      } else {
        mesh.position.fromArray(explodedPosition(piece, explode));
        mesh.rotation.set(0, 0, 0);
      }
    }
  }

  function applyCollapse() {
    const arr = hullPositions.array;
    for (let i = 0; i < arr.length; i += 3) {
      const x = hullRest[i];
      const y = hullRest[i + 1];
      const z = hullRest[i + 2];
      const k = collapse > 0 ? 1 - collapseFactor(collapse, Math.atan2(z, y), x / halfLength) : 1;
      arr[i] = x;
      arr[i + 1] = y * k;
      arr[i + 2] = z * k;
    }
    hullPositions.needsUpdate = true;
    hullEntry.mesh.geometry.computeBoundingSphere();
    const fill = waterFill(collapse);
    water.visible = mode === "implosion" && fill > 0.001;
    water.scale.set(1, Math.max(0.001, fill), Math.max(0.001, fill));
  }

  function applyHighlight() {
    for (const { piece, mesh } of meshes) {
      mesh.material.emissive.setHex(piece.part === selected ? 0x1e4fa8 : 0x000000);
      mesh.material.emissiveIntensity = piece.part === selected ? 0.55 : 0;
    }
  }

  function updateCamera() {
    const target = [-0.2, -0.2, 0];
    // Step back on narrow (portrait or square) views and as the parts move apart, so the
    // long vessel and the exploded view stay in frame.
    const narrow = Math.max(1, 1.45 / (camera.aspect || 1.45)) ** 0.6;
    const spread = mode === "explore" ? 1 + 0.22 * explode : 1;
    const view = { ...orbit, distance: orbit.distance * narrow * spread };
    const position = cameraPosition(view, target);
    if (shake) {
      position[0] += shake * Math.sin(collapse * 211);
      position[1] += shake * Math.sin(collapse * 157 + 1.3);
    }
    camera.position.fromArray(position);
    camera.lookAt(...target);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (w === width && h === height) return false;
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    return true;
  }

  function render() {
    frame = 0;
    if (disposed) return;
    resize();
    updateCamera();
    renderer.render(scene, camera);
    canvas.dispatchEvent(new CustomEvent("viewer-render"));
  }

  function invalidate() {
    if (!frame && !disposed) frame = requestAnimationFrame(render);
  }

  // Expose the camera state for tests and debugging (yaw, pitch, distance).
  function publishOrbit() {
    canvas.dataset.orbit = [orbit.yaw, orbit.pitch, orbit.distance].map((v) => v.toFixed(2)).join(",");
  }

  publishOrbit();
  applyClipping();
  applyPositions();
  applyCollapse();
  applyHighlight();

  return {
    mode,
    render,
    invalidate,
    getOrbit: () => orbit,
    setOrbit(next) {
      orbit = next;
      publishOrbit();
      invalidate();
    },
    resetOrbit() {
      orbit = initialOrbit();
      publishOrbit();
      invalidate();
    },
    setExplode(amount) {
      explode = Math.min(1, Math.max(0, Number(amount) || 0));
      canvas.dataset.explode = explode.toFixed(2);
      applyPositions();
      invalidate();
    },
    setCutaway(on) {
      cutaway = Boolean(on);
      canvas.dataset.cutaway = String(cutaway);
      applyClipping();
      invalidate();
    },
    setSelected(partId) {
      selected = partId;
      applyHighlight();
      invalidate();
    },
    /** Collapse progress t ∈ [0, 1]; reduced motion disables the camera shake. */
    setCollapse(t, { reduced = false } = {}) {
      collapse = Math.min(1, Math.max(0, Number(t) || 0));
      shake = shakeAmplitude(collapse, reduced);
      canvas.dataset.collapse = collapse.toFixed(3);
      if (shake !== 0) canvas.dataset.shaken = "true";
      applyPositions();
      applyCollapse();
      invalidate();
    },
    /** Screen positions (CSS px, relative to the canvas) of each part's label anchor. */
    anchors() {
      updateCamera();
      camera.updateMatrixWorld();
      const v = new THREE.Vector3();
      return PARTS.filter((p) => cutaway || !CUTAWAY_ONLY.has(p.id)).map((p) => {
        v.fromArray(anchorPosition(p.id, explode)).project(camera);
        return { id: p.id, x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height, visible: v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 };
      });
    },
    /** The part under a point in CSS px relative to the canvas, or null. */
    pick(x, y) {
      if (!width || !height) return null;
      updateCamera();
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
      const visible = meshes.filter((e) => e.mesh.visible).map((e) => e.mesh);
      for (const hit of raycaster.intersectObjects(visible, false)) {
        // Ignore hits on the cut-away half, which is not drawn.
        if (hit.object.material.clippingPlanes?.length && hit.point.z > 0) continue;
        return hit.object.userData.part;
      }
      return null;
    },
    dispose() {
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      for (const { mesh } of meshes) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      water.geometry.dispose();
      water.material.dispose();
      renderer.dispose();
    },
  };
}
