// The 3D globe: procedural Earth texture from simplified outlines, example cable arcs with
// instanced traffic pulses, instanced markers, ITU region bars, and (in journey mode) the
// path of one request. Loaded only when WebGL works.
import { THREE, attachTurn, createView, easeInOut } from "./three-kit.js";
import { ARCS, LAND, MARKERS, WATER } from "./world.js";
import { greatCircle, toUnitVector } from "./geo.js";

const PULSES_PER_ARC = 3;
const PULSE_SPEED = 0.12; // share of an arc per second
const SPIN_SPEED = 0.06; // radians per second
const HOP_MS = 900;

/** Paints the Earth into an equirectangular canvas (land, inland seas, graticule). */
function paintEarth(dark) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const g = canvas.getContext("2d");
  const x = (lon) => ((lon + 180) / 360) * canvas.width;
  const y = (lat) => ((90 - lat) / 180) * canvas.height;
  g.fillStyle = dark ? "#0d2744" : "#2f6fa8";
  g.fillRect(0, 0, canvas.width, canvas.height);
  const fill = (polys, colour) => {
    g.fillStyle = colour;
    for (const poly of polys) {
      g.beginPath();
      poly.forEach(([lat, lon], i) => (i ? g.lineTo(x(lon), y(lat)) : g.moveTo(x(lon), y(lat))));
      g.closePath();
      g.fill();
    }
  };
  fill(LAND, dark ? "#3c6b4a" : "#7fae6a");
  fill(WATER, dark ? "#0d2744" : "#2f6fa8");
  g.strokeStyle = "rgba(255,255,255,0.12)";
  g.lineWidth = 1;
  for (let lon = -180; lon <= 180; lon += 30) {
    g.beginPath();
    g.moveTo(x(lon), 0);
    g.lineTo(x(lon), canvas.height);
    g.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    g.beginPath();
    g.moveTo(0, y(lat));
    g.lineTo(canvas.width, y(lat));
    g.stroke();
  }
  return canvas;
}

const vec = (lat, lon, r = 1) => {
  const [a, b, c] = toUnitVector(lat, lon);
  return new THREE.Vector3(a * r, b * r, c * r);
};

/** Points along a waypoint list, each piece a great circle. */
function arcPoints(waypoints, lift = 0.008) {
  const points = [];
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const [a, b] = [waypoints[i], waypoints[i + 1]];
    const piece = greatCircle({ lat: a[0], lon: a[1] }, { lat: b[0], lon: b[1] }, 24);
    for (let j = i ? 1 : 0; j < piece.length; j += 1) points.push(new THREE.Vector3(...piece[j]).multiplyScalar(1 + lift));
  }
  return points;
}

/** A raised arc for the journey path: higher in the middle. */
function liftedArc(from, to, segments = 96) {
  const base = greatCircle(from, to, segments);
  const span = Math.acos(Math.min(1, Math.max(-1, base[0][0] * base[segments][0] + base[0][1] * base[segments][1] + base[0][2] * base[segments][2])));
  const height = 0.04 + span * 0.12;
  return base.map((p, i) => new THREE.Vector3(...p).multiplyScalar(1.01 + Math.sin((Math.PI * i) / segments) * height));
}

const at = (curve, t) => {
  const f = Math.min(curve.length - 1, Math.max(0, t * (curve.length - 1)));
  const i = Math.floor(f);
  const j = Math.min(curve.length - 1, i + 1);
  return curve[i].clone().lerp(curve[j], f - i);
};

/**
 * mode: "overview" (cables, markers, bars) or "journey" (one request's path).
 * regions: [{ lat, lon, share }] where share is a number or { min, max } (per cent).
 */
export function createGlobe(canvas, { mode = "overview", reduced = false, dark = false, hops = [], regions = [] } = {}) {
  const state = {
    spin: mode === "overview" && !reduced,
    reduced,
    yaw: -0.3,
    pitch: 0.35,
    layers: { cables: true, pulses: true, ixps: true, dcs: true, users: true },
    pulseT: 0,
    journey: null, // { curve, hopIndex, from, to, t, target, start }
    playing: false,
  };

  const view = createView(canvas, { fov: 35, clear: dark ? 0x060b14 : 0x0b1626, tick });
  const { scene, camera } = view;
  camera.position.set(0, 0, mode === "journey" ? 3.6 : 3.3);

  scene.add(new THREE.AmbientLight(0xffffff, 1.3));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(4, 2, 5);
  scene.add(sun);

  const globe = new THREE.Group();
  scene.add(globe);

  const texture = new THREE.CanvasTexture(paintEarth(dark));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.MeshPhongMaterial({ map: texture, shininess: 8 }));
  // SphereGeometry puts texture longitude 0 on +x; toUnitVector() puts it on +z. Turn the
  // sphere so the painted map and the markers agree.
  earth.rotation.y = -Math.PI / 2;
  globe.add(earth);

  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(1.06, 48, 32),
    new THREE.MeshBasicMaterial({ color: 0x6fb7ff, transparent: true, opacity: 0.12, side: THREE.BackSide, depthWrite: false }),
  );
  scene.add(glow);

  // Cable arcs and pulses (overview only).
  const cableGroup = new THREE.Group();
  const curves = mode === "overview" ? ARCS.map((w) => arcPoints(w)) : [];
  const cableMaterial = new THREE.LineBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0.9 });
  for (const points of curves) cableGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), cableMaterial));
  globe.add(cableGroup);

  const pulseCount = curves.length * PULSES_PER_ARC;
  const pulses = new THREE.InstancedMesh(new THREE.SphereGeometry(0.012, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.max(1, pulseCount));
  pulses.count = pulseCount;
  pulses.frustumCulled = false;
  globe.add(pulses);
  const dummy = new THREE.Object3D();

  function placePulses() {
    let k = 0;
    curves.forEach((curve, i) => {
      for (let p = 0; p < PULSES_PER_ARC; p += 1) {
        const t = (state.pulseT + p / PULSES_PER_ARC + i * 0.13) % 1;
        dummy.position.copy(at(curve, t));
        dummy.updateMatrix();
        pulses.setMatrixAt(k, dummy.matrix);
        k += 1;
      }
    });
    pulses.instanceMatrix.needsUpdate = true;
  }
  if (pulseCount) placePulses();

  // Markers: instanced cones for exchange points, instanced boxes for data-centre hubs.
  const ixpList = mode === "overview" ? MARKERS.filter((m) => m.type === "ixp") : [];
  const dcList = mode === "overview" ? MARKERS.filter((m) => m.type === "dc") : [];
  const up = new THREE.Vector3(0, 1, 0);
  const placeOnSurface = (mesh, list, lift) => {
    list.forEach((m, i) => {
      const n = vec(m.lat, m.lon);
      dummy.position.copy(n).multiplyScalar(1 + lift);
      dummy.quaternion.setFromUnitVectors(up, n);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  const ixps = new THREE.InstancedMesh(new THREE.ConeGeometry(0.022, 0.06, 12), new THREE.MeshPhongMaterial({ color: 0xff5ea8, emissive: 0x551133 }), Math.max(1, ixpList.length));
  ixps.count = ixpList.length;
  placeOnSurface(ixps, ixpList, 0.03);
  globe.add(ixps);
  const dcs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), new THREE.MeshPhongMaterial({ color: 0x46e0d0, emissive: 0x0b3b36 }), Math.max(1, dcList.length));
  dcs.count = dcList.length;
  placeOnSurface(dcs, dcList, 0.016);
  globe.add(dcs);

  // Region bars: height proportional to the share online (ITU 2026).
  const bars = new THREE.Group();
  if (mode === "overview") {
    const barMaterial = new THREE.MeshPhongMaterial({ color: 0x9b8cff, emissive: 0x241a66 });
    const capMaterial = new THREE.MeshPhongMaterial({ color: 0xd8d0ff, emissive: 0x3a2f80, transparent: true, opacity: 0.75 });
    const scale = 0.0028; // scene units per percentage point
    for (const region of regions) {
      const share = region.share;
      const n = vec(region.lat, region.lon);
      const add = (from, to, material) => {
        const h = (to - from) * scale;
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, h, 16), material);
        mesh.quaternion.setFromUnitVectors(up, n);
        mesh.position.copy(n).multiplyScalar(1 + from * scale + h / 2);
        bars.add(mesh);
      };
      if (share && typeof share === "object") {
        add(0, share.min, barMaterial);
        add(share.min, share.max, capMaterial);
      } else if (Number.isFinite(share)) {
        add(0, share, barMaterial);
      }
    }
  }
  globe.add(bars);

  // Journey path.
  const journeyGroup = new THREE.Group();
  globe.add(journeyGroup);
  const packet = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  packet.visible = false;
  globe.add(packet);
  const hopMarkers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.018, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffc857 }), Math.max(1, hops.length));
  hopMarkers.count = 0;
  globe.add(hopMarkers);

  function orient() {
    globe.rotation.set(state.pitch, state.yaw, 0, "XYZ");
  }
  orient();

  function setJourney(from, to) {
    for (const child of [...journeyGroup.children]) {
      journeyGroup.remove(child);
      child.geometry.dispose();
      child.material.dispose();
    }
    const curve = liftedArc(from, to);
    journeyGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve), new THREE.LineBasicMaterial({ color: 0xffc857 })));
    hops.forEach((hop, i) => {
      dummy.position.copy(at(curve, hop.at));
      dummy.quaternion.identity();
      dummy.scale.setScalar(hop.at === 0 && i > 0 ? 0.001 : 1);
      dummy.updateMatrix();
      hopMarkers.setMatrixAt(i, dummy.matrix);
    });
    hopMarkers.count = hops.length;
    hopMarkers.instanceMatrix.needsUpdate = true;
    // Turn the globe so the middle of the path faces the camera.
    const mid = curve[Math.floor(curve.length / 2)].clone().normalize();
    state.yaw = -Math.atan2(mid.x, mid.z);
    state.pitch = Math.asin(Math.max(-1, Math.min(1, mid.y))) * 0.9;
    orient();
    state.journey = { curve, t: 0, target: 0, start: null, from: 0 };
    packet.visible = true;
    packet.position.copy(curve[0]);
    canvas.dataset.hop = "0";
    view.invalidate();
  }

  /** Moves the packet to a position along the round trip (0 → 1 out, 1 → 2 back). */
  function setProgress(target) {
    const j = state.journey;
    if (!j) return;
    j.from = j.t;
    j.target = target;
    j.start = null;
    if (state.reduced) {
      j.t = target;
      j.start = undefined;
    }
    view.invalidate();
  }

  function packetPosition(t) {
    const j = state.journey;
    return at(j.curve, t <= 1 ? t : 2 - t);
  }

  function tick(dt, now) {
    let more = false;
    if (state.spin) {
      state.yaw += SPIN_SPEED * dt;
      orient();
      more = true;
    }
    if (state.layers.pulses && pulseCount && !state.reduced) {
      state.pulseT = (state.pulseT + PULSE_SPEED * dt) % 1;
      placePulses();
      more = true;
    }
    const j = state.journey;
    if (j) {
      if (j.start === null) j.start = now;
      if (j.start !== undefined && j.t !== j.target) {
        const span = Math.abs(j.target - j.from);
        const duration = HOP_MS * Math.max(0.6, span * 2.5);
        const k = easeInOut((now - j.start) / duration);
        j.t = j.from + (j.target - j.from) * k;
        if (k >= 1) j.t = j.target;
        more = more || j.t !== j.target;
      }
      packet.position.copy(packetPosition(j.t));
      if (j.t === j.target) canvas.dataset.progress = j.target.toFixed(2);
    }
    return more;
  }

  const detach = mode === "overview"
    ? attachTurn(canvas, (dx, dy) => {
        state.yaw += dx;
        state.pitch = Math.max(-1.2, Math.min(1.2, state.pitch + dy));
        orient();
        view.invalidate();
      })
    : () => {};

  view.invalidate();
  return {
    view,
    setLayer(name, on) {
      state.layers[name] = on;
      cableGroup.visible = state.layers.cables;
      pulses.visible = state.layers.pulses && state.layers.cables;
      ixps.visible = state.layers.ixps;
      dcs.visible = state.layers.dcs;
      bars.visible = state.layers.users;
      view.invalidate();
    },
    setSpin(on) {
      state.spin = on && !state.reduced;
      view.invalidate();
    },
    setReduced(on) {
      state.reduced = on;
      if (on) state.spin = false;
      view.invalidate();
    },
    setJourney,
    setProgress,
    dispose() {
      detach();
      view.dispose();
    },
  };
}
