// three.js rendering of the solar system. Only loaded when WebGL 2 works.
// Vendored three.js r187 (npm package three@0.187.0), MIT licence: see vendor/three/LICENSE.
import * as THREE from "./vendor/three/three.module.js";
import { BODIES, BODY_BY_ID, SUN_ORBITERS } from "./bodies.js";
import { BELTS, beltPositions, generateBelt } from "./belts.js";
import { BODY_ZOOM, CAMERA_DEFAULTS, cameraKey, cameraOffset, clampCamera, dragCamera, flightProgress, lookDirection, pinchCamera, zoomCamera } from "./camera.js";
import { COMETS, cometPosition, elementSet, semiMajorAxis, tailLengthAu } from "./comets.js";
import { heliocentric, moonAngle, moonOrbitFrame, orbitElements, spinAxis } from "./ephemeris.js";
import { layoutLabels, pickAt } from "./labels.js";
import { jwstPosition, lagrangePoints, LAGRANGE_IDS } from "./lagrange.js";
import { probePosition, transferPath } from "./mission.js";
import { AU_KM, DEG, J2000, orbitPolyline, rotateFromOrbitPlane, vec } from "./orbits.js";
import { clamp01, displayRadius, easeInOut, lerp, lerpLog, mapHeliocentric, mapSatelliteOffset, systemExtent, toScene, visibleDistance, trueDistance } from "./scale.js";
import { gmstDegrees } from "./seasons.js";
import { paintBody, paintEarthClouds, paintGlow, paintSaturnRings } from "./textures.js";

const TRANSITION_MS = 1600;
const FLIGHT_MS = 1400;
const MAX_SPIN_REV_PER_S = 0.4; // visual cap so fast time does not strobe
const FOV = 45;
const SKY_FOV = 60;
const LABEL_FONT = "600 12px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
const PLANET_LIKE = new Set(["planet", "dwarf"]);
const COMET_FOCUS = { visible: 0.35, true: 0.0006 };

const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export function createScene(canvas, overlay, { reduced = false, onSelect = () => {}, onInvalidate = () => {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x02040a, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1e-6, 2e5);
  scene.add(new THREE.AmbientLight(0xffffff, 0.09));
  const sunLight = new THREE.PointLight(0xffffff, 3.2, 0, 0);
  scene.add(sunLight);

  const sphere = new THREE.SphereGeometry(1, 64, 32);
  const smallSphere = new THREE.SphereGeometry(1, 32, 16);
  const glowTexture = new THREE.CanvasTexture(paintGlow(128));
  glowTexture.colorSpace = THREE.SRGBColorSpace;

  // --- stars --------------------------------------------------------------------------------
  const stars = (() => {
    const count = 2600;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    let s = 7;
    const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < count; i += 1) {
      const z = rand() * 2 - 1;
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(1 - z * z);
      pos.set([r * Math.cos(a) * 9000, z * 9000, r * Math.sin(a) * 9000], i * 3);
      const b = 0.45 + rand() * 0.55;
      col.set([b, b * (0.9 + rand() * 0.1), b * (0.85 + rand() * 0.15)], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const points = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
    points.renderOrder = -1;
    points.frustumCulled = false;
    scene.add(points);
    return points;
  })();

  // --- bodies ------------------------------------------------------------------------------
  const bodies = new Map();
  for (const body of BODIES) {
    const anchor = new THREE.Group();
    const tilt = new THREE.Group();
    anchor.add(tilt);
    const isSun = body.id === "sun";
    const material = isSun ? new THREE.MeshBasicMaterial({ color: 0xffd27a }) : new THREE.MeshStandardMaterial({ color: new THREE.Color(body.color), roughness: 1, metalness: 0 });
    const mesh = new THREE.Mesh(body.kind === "moon" ? smallSphere : sphere, material);
    mesh.userData.id = body.id;
    if (body.shapeKm) {
      const d = body.diameterKm;
      mesh.scale.set(body.shapeKm[0] / d, body.shapeKm[2] / d, body.shapeKm[1] / d);
    }
    tilt.add(mesh);
    if (!body.synchronous) tilt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v3(toScene(spinAxis(body.id))));
    scene.add(anchor);
    const entry = { body, anchor, tilt, mesh, material, spin: 0, scenePos: new THREE.Vector3(), radius: 1, orbitAngle: null };
    if (isSun) {
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0xffb648, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      anchor.add(glow);
      entry.glow = glow;
    }
    bodies.set(body.id, entry);
  }

  // Saturn's rings (radii from the NASA Saturnian Rings Fact Sheet).
  const rings = paintSaturnRings();
  {
    const geometry = new THREE.RingGeometry(rings.inner, rings.outer, 160, 1);
    const pos = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    for (let i = 0; i < pos.count; i += 1) {
      const r = Math.hypot(pos.getX(i), pos.getY(i));
      uv.setXY(i, (r - rings.inner) / (rings.outer - rings.inner), 0.5);
    }
    const texture = new THREE.CanvasTexture(rings.canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const ring = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: texture, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 1, metalness: 0 }));
    ring.rotation.x = -Math.PI / 2;
    bodies.get("saturn").tilt.add(ring);
  }

  // Earth's clouds.
  const clouds = new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.9, depthWrite: false, roughness: 1, metalness: 0, color: 0xffffff }));
  clouds.scale.setScalar(1.012);
  clouds.visible = false;
  bodies.get("earth").tilt.add(clouds);

  // --- orbit lines -----------------------------------------------------------------------------
  const lineMaterial = (color, opacity) => new THREE.LineBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity, depthWrite: false });
  const orbitLines = new Map();
  for (const id of SUN_ORBITERS) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(256 * 3), 3));
    const line = new THREE.LineLoop(geometry, lineMaterial(BODY_BY_ID.get(id).color, 0.42));
    line.frustumCulled = false;
    scene.add(line);
    orbitLines.set(id, line);
  }
  const moonLines = new Map();
  for (const body of BODIES.filter((b) => b.orbit)) {
    const frame = moonOrbitFrame(body.id);
    const pts = new Float32Array(128 * 3);
    for (let k = 0; k < 128; k += 1) {
      const a = (k / 128) * Math.PI * 2;
      pts.set(toScene(vec.add(vec.scale(frame.u, Math.cos(a)), vec.scale(frame.v, Math.sin(a)))), k * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(pts, 3));
    const line = new THREE.LineLoop(geometry, lineMaterial(body.color, 0.3));
    line.frustumCulled = false;
    scene.add(line);
    moonLines.set(body.id, line);
  }

  // --- belts ----------------------------------------------------------------------------------
  const belts = [];
  for (const [key, spec] of Object.entries(BELTS)) {
    const elements = generateBelt(spec);
    const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, flatShading: true }), spec.count);
    mesh.frustumCulled = false;
    const color = new THREE.Color();
    for (let i = 0; i < spec.count; i += 1) {
      const shade = 0.55 + 0.45 * elements[i * 7 + 6];
      color.setRGB(key === "kuiper" ? 0.62 * shade : 0.7 * shade, key === "kuiper" ? 0.68 * shade : 0.64 * shade, key === "kuiper" ? 0.78 * shade : 0.56 * shade);
      mesh.setColorAt(i, color);
    }
    scene.add(mesh);
    belts.push({ key, elements, mesh, positions: new Float64Array(spec.count * 3), size: key === "kuiper" ? [0.32, 0.16] : [0.14, 0.035] });
  }

  // --- comets -----------------------------------------------------------------------------------
  function tailGeometry(width) {
    const seg = 18;
    const positions = [0, 0, 0];
    const colors = [1, 1, 1, 0.55];
    for (let k = 0; k <= seg; k += 1) {
      const a = (k / seg) * Math.PI * 2;
      positions.push(Math.cos(a) * width, 1, Math.sin(a) * width);
      colors.push(1, 1, 1, 0);
    }
    const index = [];
    for (let k = 1; k <= seg; k += 1) index.push(0, k, k + 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
    g.setIndex(index);
    return g;
  }
  const comets = new Map();
  for (const comet of COMETS) {
    const anchor = new THREE.Group();
    const coma = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: new THREE.Color(comet.color), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    anchor.add(coma);
    const tails = [
      { color: 0x7fb8ff, width: 0.025, bend: 0 },
      { color: 0xd9c08a, width: 0.07, bend: 0.35 },
    ].map((spec) => {
      const holder = new THREE.Group();
      const mesh = new THREE.Mesh(tailGeometry(spec.width), new THREE.MeshBasicMaterial({ color: spec.color, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      mesh.frustumCulled = false;
      holder.add(mesh);
      anchor.add(holder);
      return { ...spec, holder, mesh };
    });
    scene.add(anchor);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(400 * 3), 3));
    const line = new THREE.Line(geometry, lineMaterial(comet.color, 0.35));
    line.frustumCulled = false;
    scene.add(line);
    comets.set(comet.id, { comet, anchor, coma, tails, line, scenePos: new THREE.Vector3(), lineSet: null, lineT: -1, r: 0 });
  }

  // --- probe and sky helpers ----------------------------------------------------------------------
  const probe = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0x7dffcf, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  probe.visible = false;
  scene.add(probe);
  const probeLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0x7dffcf, dashSize: 0.6, gapSize: 0.4, transparent: true, opacity: 0.8, depthWrite: false }));
  probeLine.frustumCulled = false;
  probeLine.visible = false;
  scene.add(probeLine);

  const ecliptic = (() => {
    const pts = [];
    for (let k = 0; k < 360; k += 1) pts.push(Math.cos(k * DEG) * 3000, 0, -Math.sin(k * DEG) * 3000);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const line = new THREE.LineLoop(g, new THREE.LineDashedMaterial({ color: 0xffd27a, dashSize: 40, gapSize: 30, transparent: true, opacity: 0.75, depthWrite: false }));
    line.computeLineDistances();
    line.frustumCulled = false;
    line.visible = false;
    scene.add(line);
    return line;
  })();

  // --- overlay (labels and markers) ------------------------------------------------------------------
  const measure = document.createElement("canvas").getContext("2d");
  measure.font = LABEL_FONT;
  const overlayItems = new Map();
  function overlayItem(id, kind) {
    const label = document.createElement("span");
    label.className = `label label-${kind}`;
    label.dataset.id = id;
    label.hidden = true;
    const marker = document.createElement("span");
    marker.className = `marker marker-${kind}`;
    marker.dataset.id = id;
    marker.hidden = true;
    overlay.append(marker, label);
    const item = { id, kind, label, marker, width: 40, labelShown: false, markerShown: false };
    overlayItems.set(id, item);
    label.addEventListener("click", () => onSelect(id));
    return item;
  }
  for (const body of BODIES) overlayItem(body.id, body.kind);
  for (const comet of COMETS) overlayItem(comet.id, "comet");
  overlayItem("probe", "probe");
  for (const id of LAGRANGE_IDS) overlayItem(id, "lagrange");
  overlayItem("jwst", "lagrange");
  for (let k = 0; k < 12; k += 1) overlayItem(`ecl-${k * 30}`, "tick");

  // --- state ------------------------------------------------------------------------------------------
  let jd = J2000;
  let t = 0;
  let transition = null;
  let options = { labels: true, orbits: true, highlight: false, lagrange: false };
  let selected = null;
  let cam = { ...CAMERA_DEFAULTS, focus: null };
  let sky = { on: false, yaw: 0, pitch: 0, fov: SKY_FOV, previousT: 0 };
  let flight = null;
  let clockRate = 0;
  let flightPlan = null;
  let width = 0;
  let height = 0;
  let dirty = true;
  let disposed = false;
  let lastUpdate = 0;
  let orbitsBuiltAt = { jd: -Infinity, t: -1 };
  let beltsBuiltAt = { jd: NaN, t: -1 };
  let projections = [];
  let lastFrameMs = 0;

  const invalidate = () => {
    dirty = true;
    onInvalidate();
  };

  // --- positions -----------------------------------------------------------------------------------
  const helio = new Map();
  function radiusOf(id, tt = t) {
    const body = BODY_BY_ID.get(id);
    if (body) return displayRadius(body.diameterKm / 2, tt);
    if (overlayItems.get(id)?.kind === "comet") return lerpLog(COMET_FOCUS.visible, COMET_FOCUS.true, tt);
    return 0.2;
  }

  function moonDisplayOffset(id) {
    const body = BODY_BY_ID.get(id);
    const frame = moonOrbitFrame(id);
    const entry = bodies.get(id);
    const angle = entry.orbitAngle ?? moonAngle(id, jd);
    const r = body.orbit.aKm / AU_KM;
    return vec.add(vec.scale(frame.u, r * Math.cos(angle)), vec.scale(frame.v, r * Math.sin(angle)));
  }

  function computePositions(dtReal) {
    for (const id of SUN_ORBITERS) helio.set(id, heliocentric(id, jd));
    helio.set("sun", [0, 0, 0]);
    for (const [id, entry] of bodies) {
      const body = entry.body;
      if (body.orbit) {
        // Visual cap on very fast moons (e.g. Phobos at 1 year per second).
        const exact = moonAngle(id, jd);
        const revPerSecond = Math.abs(clockRate) / (body.orbit.periodDays * 86400);
        if (revPerSecond > MAX_SPIN_REV_PER_S && entry.orbitAngle !== null && dtReal > 0) entry.orbitAngle += Math.sign(clockRate) * MAX_SPIN_REV_PER_S * 2 * Math.PI * dtReal;
        else entry.orbitAngle = exact;
      }
    }
    for (const [id, entry] of bodies) {
      const body = entry.body;
      if (body.orbit) {
        const parent = bodies.get(body.parent);
        const parentScene = v3(toScene(mapHeliocentric(helio.get(body.parent), t)));
        const offset = mapSatelliteOffset(moonDisplayOffset(id), parent.body.diameterKm / 2, body.diameterKm / 2, t);
        entry.scenePos.copy(parentScene).add(v3(toScene(offset)));
        helio.set(id, vec.add(helio.get(body.parent), moonDisplayOffset(id)));
      } else {
        entry.scenePos.copy(v3(toScene(mapHeliocentric(helio.get(id), t))));
      }
      entry.radius = radiusOf(id);
    }
    for (const [id, c] of comets) {
      const p = cometPosition(id, jd);
      helio.set(id, p);
      c.r = vec.length(p);
      c.scenePos.copy(v3(toScene(mapHeliocentric(p, t))));
    }
  }

  function scenePositionOf(id) {
    if (!id) return new THREE.Vector3();
    if (bodies.has(id)) return bodies.get(id).scenePos.clone();
    if (comets.has(id)) return comets.get(id).scenePos.clone();
    return new THREE.Vector3();
  }

  // --- spin --------------------------------------------------------------------------------------------
  function updateSpin(entry, dtReal) {
    const body = entry.body;
    if (body.synchronous) {
      entry.tilt.lookAt(bodies.get(body.parent).scenePos);
      return;
    }
    const hours = Math.abs(body.rotationHours);
    const exact = body.id === "earth" ? (gmstDegrees(jd) + 180) * DEG : (2 * Math.PI * (jd - J2000) * 24) / hours;
    const revPerSecond = Math.abs(clockRate) / (hours * 3600);
    if (revPerSecond > MAX_SPIN_REV_PER_S && dtReal > 0) entry.spin += Math.sign(clockRate) * MAX_SPIN_REV_PER_S * 2 * Math.PI * dtReal;
    else entry.spin = exact;
    entry.mesh.rotation.y = entry.spin;
    if (body.id === "earth") clouds.rotation.y = entry.spin * 1.05;
  }

  // --- orbit lines and belts -------------------------------------------------------------------------
  function rebuildOrbits() {
    for (const [id, line] of orbitLines) {
      const pts = orbitPolyline(orbitElements(id, jd), 256);
      const attr = line.geometry.attributes.position;
      for (let k = 0; k < pts.length; k += 1) attr.setXYZ(k, ...toScene(mapHeliocentric(pts[k], t)));
      attr.needsUpdate = true;
      line.geometry.computeBoundingSphere();
    }
    for (const [id, c] of comets) {
      const set = elementSet(c.comet, jd);
      const a = semiMajorAxis(set);
      const p = a * (1 - set.e * set.e);
      const rMax = Math.min(a * (1 + set.e) * 0.999, 70);
      const cosMax = Math.max(-1, Math.min(1, (p / rMax - 1) / set.e));
      const nuMax = Math.acos(cosMax);
      const attr = c.line.geometry.attributes.position;
      const n = attr.count;
      for (let k = 0; k < n; k += 1) {
        const nu = -nuMax + (2 * nuMax * k) / (n - 1);
        const r = p / (1 + set.e * Math.cos(nu));
        let q = rotateFromOrbitPlane(r * Math.cos(nu), r * Math.sin(nu), set.i, set.node, set.argPeri);
        if (set.frame === "equatorial") {
          const eps = 23.43928 * DEG;
          q = [q[0], Math.cos(eps) * q[1] + Math.sin(eps) * q[2], -Math.sin(eps) * q[1] + Math.cos(eps) * q[2]];
        }
        attr.setXYZ(k, ...toScene(mapHeliocentric(q, t)));
      }
      attr.needsUpdate = true;
      c.line.geometry.computeBoundingSphere();
      c.lineSet = set;
    }
    orbitsBuiltAt = { jd, t };
  }

  const matrix = new THREE.Matrix4();
  function rebuildBelts() {
    for (const belt of belts) {
      beltPositions(belt.elements, jd, belt.positions);
      const n = belt.positions.length / 3;
      const size = lerpLog(belt.size[0], belt.size[1], t);
      for (let i = 0; i < n; i += 1) {
        const p = toScene(mapHeliocentric([belt.positions[i * 3], belt.positions[i * 3 + 1], belt.positions[i * 3 + 2]], t));
        const s = size * belt.elements[i * 7 + 6];
        matrix.makeScale(s, s, s).setPosition(p[0], p[1], p[2]);
        belt.mesh.setMatrixAt(i, matrix);
      }
      belt.mesh.instanceMatrix.needsUpdate = true;
    }
    beltsBuiltAt = { jd, t };
  }

  // --- comets ---------------------------------------------------------------------------------------
  const up = new THREE.Vector3(0, 1, 0);
  function updateComets() {
    for (const [id, c] of comets) {
      c.anchor.position.copy(c.scenePos);
      const p = helio.get(id);
      const len = tailLengthAu(c.r);
      const dir = vec.normalize(p);
      const ahead = vec.normalize(vec.sub(cometPosition(id, jd + 1), p));
      const camDist = camera.position.distanceTo(c.scenePos) || 1;
      c.coma.scale.setScalar(Math.max(lerp(0.5, 0.004, t) * (1 + len * 4), camDist * 0.012));
      for (const tail of c.tails) {
        const d = vec.normalize(vec.sub(dir, vec.scale(ahead, tail.bend)));
        const endAu = vec.add(p, vec.scale(d, len));
        const start = toScene(mapHeliocentric(p, t));
        const end = toScene(mapHeliocentric(endAu, t));
        const along = new THREE.Vector3(end[0] - start[0], end[1] - start[1], end[2] - start[2]);
        const L = along.length();
        tail.holder.visible = L > 1e-6;
        if (!tail.holder.visible) continue;
        tail.holder.quaternion.setFromUnitVectors(up, along.clone().normalize());
        const w = Math.max(L, camDist * 0.004);
        tail.mesh.scale.set(w, L, w);
      }
      c.line.visible = options.orbits && !sky.on;
    }
  }

  // --- camera ------------------------------------------------------------------------------------------
  function focusScale(focus, tt = t) {
    if (!focus) return lerpLog(visibleDistance(30), trueDistance(30), tt);
    return radiusOf(focus, tt);
  }
  const limitsFor = (focus) => {
    const scale = focusScale(focus);
    return { minZoom: focus ? 1.4 : 0.004, maxZoom: (systemExtent(t) * 4) / scale };
  };
  const defaultZoom = (id) => {
    if (!id) return CAMERA_DEFAULTS.zoom;
    if (id === "sun") return 6;
    if (comets.has(id)) return 18;
    const hasMoons = BODIES.some((b) => b.parent === id);
    return hasMoons ? BODY_ZOOM * 1.9 : BODY_ZOOM;
  };

  function currentFocusPoint() {
    if (!flight) return scenePositionOf(cam.focus);
    const e = flightProgress(performance.now() - flight.start, flight.duration);
    const from = flight.fromFocus === "__point" ? flight.fromPoint : scenePositionOf(flight.fromFocus);
    return from.lerp(scenePositionOf(flight.toFocus), e);
  }

  function currentDistance() {
    if (!flight) return cam.zoom * focusScale(cam.focus);
    const e = flightProgress(performance.now() - flight.start, flight.duration);
    return lerpLog(flight.fromDistance, flight.toZoom * focusScale(flight.toFocus), e);
  }

  function updateCamera() {
    if (sky.on) {
      const earth = bodies.get("earth").scenePos;
      camera.position.copy(earth);
      const d = lookDirection(sky.yaw, sky.pitch);
      camera.up.set(0, 1, 0);
      camera.lookAt(earth.x + d[0], earth.y + d[1], earth.z + d[2]);
      camera.fov = sky.fov;
      camera.near = 1e-4;
      camera.far = 2e5;
    } else {
      const focus = currentFocusPoint();
      const distance = currentDistance();
      const o = cameraOffset(cam.yaw, cam.pitch, distance);
      camera.position.set(focus.x + o[0], focus.y + o[1], focus.z + o[2]);
      camera.up.set(0, 1, 0);
      camera.lookAt(focus);
      camera.fov = FOV;
      camera.near = Math.max(1e-7, distance * 1e-3);
      camera.far = 2e5;
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    stars.position.copy(camera.position);
    canvas.dataset.camera = sky.on ? `sky|${sky.yaw.toFixed(2)},${sky.pitch.toFixed(2)},${sky.fov.toFixed(0)}` : `${cam.focus ?? "overview"}|${cam.yaw.toFixed(2)},${cam.pitch.toFixed(2)},${cam.zoom.toFixed(3)}`;
  }

  function startFlight(toFocus, toZoom, instant) {
    if (instant || reduced) {
      flight = null;
      cam = clampCamera({ ...cam, focus: toFocus, zoom: toZoom }, limitsFor(toFocus));
      invalidate();
      return;
    }
    flight = {
      fromFocus: flight ? "__point" : cam.focus,
      fromPoint: currentFocusPoint(),
      fromDistance: currentDistance(),
      toFocus,
      toZoom,
      start: performance.now(),
      duration: FLIGHT_MS,
    };
    invalidate();
  }

  // --- overlay -----------------------------------------------------------------------------------------
  const projected = new THREE.Vector3();
  function project(pos) {
    projected.copy(pos).project(camera);
    const visible = projected.z > -1 && projected.z < 1 && Math.abs(projected.x) < 1.2 && Math.abs(projected.y) < 1.2;
    return { x: ((projected.x + 1) / 2) * width, y: ((1 - projected.y) / 2) * height, visible };
  }

  function pixelRadius(pos, radius) {
    const d = camera.position.distanceTo(pos);
    if (!(d > 0)) return 0;
    return (radius / d / Math.tan((camera.fov * DEG) / 2)) * (height / 2);
  }

  function setOverlay(item, labelPos, markerPos, markerSize) {
    if (labelPos) {
      item.label.hidden = false;
      item.label.style.setProperty("transform", `translate(${labelPos.x.toFixed(1)}px, ${labelPos.y.toFixed(1)}px)`);
    } else item.label.hidden = true;
    if (markerPos) {
      item.marker.hidden = false;
      item.marker.style.setProperty("--size", `${markerSize.toFixed(1)}px`);
      item.marker.style.setProperty("transform", `translate(${(markerPos.x - markerSize / 2).toFixed(1)}px, ${(markerPos.y - markerSize / 2).toFixed(1)}px)`);
    } else item.marker.hidden = true;
  }

  function updateOverlay() {
    const candidates = [];
    const points = new Map();
    const add = (id, pos, radius, priority, extra = {}) => {
      const p = project(pos);
      const r = radius ? pixelRadius(pos, radius) : 0;
      const depth = camera.position.distanceTo(pos);
      const item = overlayItems.get(id);
      points.set(id, { ...p, r, depth });
      candidates.push({ id, x: p.x, y: p.y, width: item.width, height: 18, visible: p.visible, priority, offset: Math.min(r, 40), ...extra });
    };
    const order = { star: 1, planet: 2, dwarf: 3, comet: 4, moon: 6 };
    for (const [id, entry] of bodies) {
      if (sky.on && id === "earth") continue;
      let priority = order[entry.body.kind];
      if (entry.body.kind === "moon") {
        const parent = project(bodies.get(entry.body.parent).scenePos);
        const me = project(entry.scenePos);
        if (Math.hypot(parent.x - me.x, parent.y - me.y) < 26 && selected !== id) priority = 99;
      }
      add(id, entry.scenePos, entry.radius, id === selected ? 0 : priority);
    }
    for (const [id, c] of comets) add(id, c.scenePos, 0, id === selected ? 0 : order.comet);
    if (probe.visible) add("probe", probe.position, 0, 5);
    const lagrangeOn = options.lagrange && !sky.on;
    if (lagrangeOn) {
      const earth = helio.get("earth");
      const L = lagrangePoints(earth);
      const earthScene = bodies.get("earth").scenePos;
      const earthR = BODY_BY_ID.get("earth").diameterKm / 2;
      for (const id of LAGRANGE_IDS) {
        let pos;
        if (id === "L1" || id === "L2") pos = earthScene.clone().add(v3(toScene(mapSatelliteOffset(vec.sub(L[id], earth), earthR, 0, t))));
        else pos = v3(toScene(mapHeliocentric(L[id], t)));
        add(id, pos, 0, 7);
      }
      const jw = jwstPosition(earth, jd);
      add("jwst", earthScene.clone().add(v3(toScene(mapSatelliteOffset(vec.sub(jw, earth), earthR, 0, t)))), 0, 8);
    }
    if (sky.on) {
      for (let k = 0; k < 12; k += 1) {
        const lon = k * 30 * DEG;
        const dir = toScene([Math.cos(lon), Math.sin(lon), 0]);
        add(`ecl-${k * 30}`, camera.position.clone().add(v3(dir).multiplyScalar(2900)), 0, 9);
      }
    }
    candidates.sort((a, b) => a.priority - b.priority);
    const shown = options.labels || sky.on ? layoutLabels(candidates.filter((c) => c.priority < 99), { width, height }) : new Map(selected ? layoutLabels(candidates.filter((c) => c.id === selected), { width, height }) : []);
    for (const [id, item] of overlayItems) {
      const p = points.get(id);
      if (!p) {
        setOverlay(item, null, null, 0);
        continue;
      }
      const isTick = item.kind === "tick";
      const isPoint = item.kind === "lagrange" || item.kind === "probe";
      const wantsMarker =
        p.visible &&
        ((id === selected && !sky.on) || isPoint || (options.highlight && (PLANET_LIKE.has(item.kind) || item.kind === "comet")) || (sky.on && !isTick && p.r < 3));
      const size = isPoint ? 8 : Math.max(14, Math.min(220, p.r * 2 + 12));
      setOverlay(item, shown.get(id) ?? null, wantsMarker ? p : null, size);
      item.marker.classList.toggle("selected", id === selected);
    }
    projections = [...points.entries()].filter(([id]) => bodies.has(id) || comets.has(id)).map(([id, p]) => ({ id, ...p }));
  }

  // --- textures (painted in the background, one per task) ----------------------------------------------
  const textureQueue = ["sun", "earth", "jupiter", "saturn", "mars", "moon", "venus", "mercury", "uranus", "neptune", "io", "europa", "ganymede", "callisto", "titan", "triton", "pluto", "charon", "ceres", "phobos", "deimos", "clouds"];
  let textureTimer = 0;
  function paintNext() {
    textureTimer = 0;
    if (disposed || !textureQueue.length) {
      canvas.dataset.textures = "done";
      return;
    }
    const id = textureQueue.shift();
    try {
      if (id === "clouds") {
        const tex = new THREE.CanvasTexture(paintEarthClouds());
        tex.colorSpace = THREE.SRGBColorSpace;
        clouds.material.map = tex;
        clouds.material.needsUpdate = true;
        clouds.visible = true;
      } else {
        const tex = new THREE.CanvasTexture(paintBody(id));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        const entry = bodies.get(id);
        entry.material.map = tex;
        entry.material.color.set(0xffffff);
        entry.material.needsUpdate = true;
      }
      invalidate();
    } catch {
      // A texture that fails to paint keeps its plain colour.
    }
    textureTimer = setTimeout(paintNext, 0);
  }
  textureTimer = setTimeout(paintNext, 30);

  // --- per-frame update --------------------------------------------------------------------------------
  function resize() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (w === width && h === height) return false;
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    return true;
  }

  /** Advance animations and render if anything changed. Returns true while animating. */
  function frame(now = performance.now()) {
    if (disposed) return false;
    const dtReal = lastFrameMs ? Math.min(0.25, (now - lastFrameMs) / 1000) : 0;
    lastFrameMs = now;
    let animating = false;
    if (transition) {
      const p = (now - transition.start) / transition.duration;
      t = lerp(transition.from, transition.to, easeInOut(p));
      if (p >= 1) {
        t = transition.to;
        transition = null;
      } else animating = true;
      dirty = true;
    }
    if (flight) {
      if (now - flight.start >= flight.duration) {
        cam = clampCamera({ ...cam, focus: flight.toFocus, zoom: flight.toZoom }, limitsFor(flight.toFocus));
        flight = null;
      } else animating = true;
      dirty = true;
    }
    if (resize()) dirty = true;
    if (!dirty) return animating;
    dirty = false;
    computePositions(dtReal);
    for (const entry of bodies.values()) {
      entry.anchor.position.copy(entry.scenePos);
      entry.tilt.scale.setScalar(entry.radius);
      updateSpin(entry, dtReal);
      entry.anchor.visible = !(sky.on && entry.body.id === "earth");
    }
    if (Math.abs(orbitsBuiltAt.jd - jd) > 60 || orbitsBuiltAt.t !== t) rebuildOrbits();
    if (beltsBuiltAt.jd !== jd || beltsBuiltAt.t !== t) rebuildBelts();
    for (const line of orbitLines.values()) line.visible = options.orbits && !sky.on;
    for (const [id, line] of orbitLines) line.material.opacity = id === selected ? 0.9 : 0.42;
    for (const [id, line] of moonLines) {
      const body = BODY_BY_ID.get(id);
      const parent = bodies.get(body.parent);
      line.visible = options.orbits && !sky.on;
      line.position.copy(parent.scenePos);
      const d = Math.hypot(...mapSatelliteOffset([body.orbit.aKm / AU_KM, 0, 0], parent.body.diameterKm / 2, body.diameterKm / 2, t));
      line.scale.setScalar(d);
    }
    updateCamera();
    const sunEntry = bodies.get("sun");
    sunEntry.glow.scale.setScalar(Math.max(sunEntry.radius * 7, camera.position.distanceTo(sunEntry.scenePos) * 0.05));
    updateComets();
    updateProbe();
    ecliptic.visible = sky.on;
    if (sky.on) ecliptic.position.copy(camera.position);
    renderer.render(scene, camera);
    updateOverlay();
    canvas.dataset.t = t.toFixed(2);
    lastUpdate = now;
    return animating;
  }

  function updateProbe() {
    const pos = flightPlan ? probePosition(flightPlan, jd) : null;
    probe.visible = Boolean(pos) && !sky.on;
    probeLine.visible = Boolean(flightPlan) && options.orbits && !sky.on;
    if (pos) {
      probe.position.copy(v3(toScene(mapHeliocentric(pos, t))));
      probe.scale.setScalar(Math.max(lerp(0.8, 0.01, t), camera.position.distanceTo(probe.position) * 0.02));
    }
    if (flightPlan && (probeLine.userData.t !== t || probeLine.userData.launch !== flightPlan.launchJd)) {
      const pts = transferPath(flightPlan).map((p) => toScene(mapHeliocentric(p, t)));
      probeLine.geometry.setFromPoints(pts.map((p) => v3(p)));
      probeLine.computeLineDistances();
      probeLine.material.dashSize = lerp(0.8, 0.5, t);
      probeLine.material.gapSize = lerp(0.6, 0.35, t);
      probeLine.userData = { t, launch: flightPlan.launchJd };
    }
  }

  // --- public API ----------------------------------------------------------------------------------------
  return {
    frame,
    invalidate,
    setTime(nextJd, rate = 0) {
      if (nextJd !== jd || rate !== clockRate) {
        jd = nextJd;
        clockRate = rate;
        dirty = true;
      }
    },
    setScale(mode, { instant = false } = {}) {
      const to = mode === "true" ? 1 : 0;
      if (sky.on) {
        sky.previousT = to;
        return;
      }
      if (instant || reduced) {
        transition = null;
        t = to;
      } else transition = { from: t, to, start: performance.now(), duration: TRANSITION_MS };
      invalidate();
    },
    setOptions(next) {
      options = { ...options, ...next };
      invalidate();
    },
    setReduced(value) {
      reduced = Boolean(value);
    },
    select(id, { instant = false } = {}) {
      selected = id;
      if (sky.on) {
        // Turn to look at the body instead of flying. Aim from the true heliocentric
        // positions: right after switching to the sky view the cached scene positions
        // can still hold the compressed visible-scale layout until the next frame.
        const from = helio.get("earth");
        const to = helio.get(id);
        const target = from && to ? v3(toScene(vec.sub(to, from))).normalize() : scenePositionOf(id).sub(bodies.get("earth").scenePos).normalize();
        sky.pitch = -Math.asin(Math.max(-1, Math.min(1, target.y)));
        sky.yaw = Math.atan2(-target.x, -target.z);
        invalidate();
        return;
      }
      startFlight(id, defaultZoom(id), instant);
    },
    overview({ instant = false } = {}) {
      selected = null;
      if (sky.on) return;
      startFlight(null, defaultZoom(null), instant);
    },
    setSky(on) {
      if (on === sky.on) return;
      if (on) {
        sky = { on: true, yaw: cam.yaw, pitch: -0.05, fov: SKY_FOV, previousT: transition ? transition.to : t };
        transition = null;
        t = 1;
        flight = null;
      } else {
        const back = sky.previousT;
        sky = { ...sky, on: false };
        t = back;
      }
      invalidate();
    },
    setLabels(names) {
      for (const [id, item] of overlayItems) {
        const text = names[id] ?? "";
        item.label.textContent = text;
        item.width = Math.ceil(measure.measureText(text).width) + 12;
      }
      invalidate();
    },
    setFlight(plan) {
      flightPlan = plan;
      invalidate();
    },
    drag(dx, dy) {
      if (sky.on) {
        sky.yaw += dx * 0.004 * (sky.fov / SKY_FOV);
        sky.pitch = Math.max(-1.5, Math.min(1.5, sky.pitch - dy * 0.004 * (sky.fov / SKY_FOV)));
      } else cam = dragCamera(cam, dx, dy, limitsFor(cam.focus));
      invalidate();
    },
    zoom(factor) {
      if (sky.on) sky.fov = Math.max(10, Math.min(100, sky.fov * factor));
      else if (!flight) cam = zoomCamera(cam, factor, limitsFor(cam.focus));
      invalidate();
    },
    pinch(ratio) {
      if (sky.on) sky.fov = Math.max(10, Math.min(100, sky.fov / ratio));
      else if (!flight) cam = pinchCamera(cam, ratio, limitsFor(cam.focus));
      invalidate();
    },
    key(key) {
      if (sky.on) {
        const step = 0.08;
        const map = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
        if (map[key]) {
          sky.yaw += map[key][0];
          sky.pitch = Math.max(-1.5, Math.min(1.5, sky.pitch - map[key][1]));
        } else if (key === "+" || key === "=") sky.fov = Math.max(10, sky.fov / 1.2);
        else if (key === "-" || key === "_") sky.fov = Math.min(100, sky.fov * 1.2);
        else return false;
        invalidate();
        return true;
      }
      if (flight) return false;
      const next = cameraKey(cam, key, limitsFor(cam.focus));
      if (!next) return false;
      cam = next;
      invalidate();
      return true;
    },
    pick(x, y) {
      return pickAt(projections, x, y);
    },
    get state() {
      return { t, jd, selected, sky: sky.on, camera: { ...cam }, flying: Boolean(flight), transitioning: Boolean(transition) };
    },
    dispose() {
      disposed = true;
      clearTimeout(textureTimer);
      renderer.dispose();
    },
  };
}
