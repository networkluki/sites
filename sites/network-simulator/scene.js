// The 3D view: devices on a floor, cables, moving traffic and labels. Drawn with three.js r187
// (npm package three@0.187.0, MIT licence: vendor/three/LICENSE). It renders only when something
// moves or changes, and stops when it is off screen or the tab is hidden.
import * as THREE from "./vendor/three/three.module.js";
import { AREA, isOutside, lans, nodeById, works } from "./net.js?v=f20a57e8e7";

const MAX_DOTS = 700;
const SPEED = 5; // floor units a second
const SCALE = 1.35;
// How tall each model stands, before SCALE.
const TALL = { internet: 2.6, visitor: 1.5, cloud: 2, attacker: 1.9, firewall: 1.9, router: 0.9, switch: 0.6, server: 2.2, pc: 1.3, iot: 1.2 };
const height = (kind) => TALL[kind] * SCALE;
const TAU = Math.PI * 2;

const css = (name) => new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888888");

export function createScene(canvas, labels, { onPick, onMove }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x445566, 2.1);
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(8, 18, 10);
  scene.add(hemi, sun);

  const world = new THREE.Group();
  scene.add(world);
  const geo = {
    box: new THREE.BoxGeometry(1, 1, 1),
    tube: new THREE.CylinderGeometry(0.5, 0.5, 1, 24),
    ball: new THREE.SphereGeometry(0.5, 24, 16),
    wire: new THREE.IcosahedronGeometry(1, 2),
    spike: new THREE.OctahedronGeometry(1, 0),
    cone: new THREE.ConeGeometry(0.5, 1, 20),
    ring: new THREE.RingGeometry(0.92, 1.08, 48),
    dot: new THREE.SphereGeometry(0.13, 10, 8),
    foe: new THREE.OctahedronGeometry(0.2, 0),
  };
  const dummy = new THREE.Object3D();
  let paint = {};
  let net = null;
  let status = {};
  let flows = [];
  let tracks = [];
  let selected = null;
  let trace = null;
  let editable = false;
  let still = false;
  let clock = 0;
  let disposed = false;

  const mat = (color, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.15, ...more });
  function readPaint() {
    for (const m of Object.values(paint)) if (m.isMaterial) m.dispose();
    const c = Object.fromEntries(["floor", "grid", "body", "body2", "good", "bad", "warn", "info", "cable", "off", "accent", "zone-out", "zone-dmz", "zone-in", "screen"].map((n) => [n, css(`--s-${n}`)]));
    const flat = (color, more) => new THREE.MeshBasicMaterial({ color, ...more });
    paint = {
      c,
      body: mat(c.body), body2: mat(c.body2), off: mat(c.off), bad: mat(c.bad, { emissive: c.bad, emissiveIntensity: 0.25 }), accent: mat(c.accent),
      good: flat(c.good), warn: flat(c.warn), info: flat(c.info), screen: flat(c.screen), alarm: flat(c.bad), dark: flat(c.off),
      wire: flat(c.info, { wireframe: true, transparent: true, opacity: 0.55 }),
      cable: mat(c.cable), busy: flat(c.warn), full: flat(c.bad), path: flat(c.accent), broken: flat(c.off),
      ring: flat(c.accent, { side: THREE.DoubleSide }), pick: flat(c.accent, { visible: false }),
      zoneOut: flat(c["zone-out"], { transparent: true, opacity: 0.16, depthWrite: false }),
      zoneDmz: flat(c["zone-dmz"], { transparent: true, opacity: 0.2, depthWrite: false }),
      zoneIn: flat(c["zone-in"], { transparent: true, opacity: 0.16, depthWrite: false }),
    };
    renderer.setClearColor(c.floor, 1);
    scene.fog = new THREE.Fog(c.floor, 45, 120);
  }

  /* ---- Devices ---- */
  const part = (group, g, m, [x, y, z], [sx, sy, sz], turn) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    if (turn) mesh.rotation.set(...turn);
    group.add(mesh);
    return mesh;
  };
  const MODELS = {
    internet(g, p) {
      part(g, geo.ball, p.body2, [0, 1.35, 0], [1.9, 1.9, 1.9]);
      part(g, geo.wire, paint.wire, [0, 1.35, 0], [1.2, 1.2, 1.2]).userData.spin = 0.15;
    },
    cloud(g, p) {
      for (const [x, y, s] of [[-0.6, 0.95, 1], [0.1, 1.2, 1.4], [0.75, 0.95, 1]]) part(g, geo.ball, p.body, [x, y, 0], [s, s * 0.85, s]);
      part(g, geo.box, p.body, [0.05, 0.65, 0], [1.6, 0.45, 0.8]);
    },
    visitor(g, p) {
      for (const [x, z] of [[-0.55, 0.15], [0, -0.25], [0.55, 0.15]]) {
        part(g, geo.cone, p.body, [x, 0.4, z], [0.75, 0.8, 0.75]);
        part(g, geo.ball, paint.info, [x, 1, z], [0.45, 0.45, 0.45]);
      }
    },
    attacker(g) {
      part(g, geo.spike, paint.bad, [0, 1.1, 0], [0.8, 1.05, 0.8]).userData.spin = 0.8;
      part(g, geo.tube, paint.body2, [0, 0.08, 0], [1.5, 0.16, 1.5]);
    },
    firewall(g, p) {
      // A brick wall with a glowing top edge.
      for (let row = 0; row < 4; row += 1) for (let i = 0; i < 3; i += 1) part(g, geo.box, (row + i) % 2 ? p.body : p.body2, [-0.7 + i * 0.7 + (row % 2 ? 0.12 : -0.12), 0.2 + row * 0.38, 0], [0.64, 0.33, 0.5]);
      part(g, geo.box, p.on ? paint.warn : paint.dark, [0, 1.62, 0], [2, 0.07, 0.54]);
    },
    router(g, p) {
      part(g, geo.tube, p.body, [0, 0.35, 0], [1.7, 0.55, 1.7]);
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2;
        part(g, geo.cone, p.on ? paint.info : paint.dark, [Math.cos(a) * 0.5, 0.66, Math.sin(a) * 0.5], [0.3, 0.42, 0.3], [Math.sin(a) * 1.57, 0, -Math.cos(a) * 1.57]);
      }
    },
    switch(g, p) {
      part(g, geo.box, p.body, [0, 0.26, 0], [2, 0.42, 1]);
      for (let i = 0; i < 6; i += 1) part(g, geo.box, p.on ? paint.good : paint.dark, [-0.75 + i * 0.3, 0.26, 0.51], [0.16, 0.14, 0.03]);
    },
    server(g, p) {
      part(g, geo.box, p.body2, [0, 1, 0], [1.15, 2, 1.15]);
      for (let i = 0; i < 5; i += 1) {
        part(g, geo.box, p.body, [0, 0.3 + i * 0.36, 0.55], [1, 0.28, 0.12]);
        part(g, geo.box, p.lamp, [0.36, 0.3 + i * 0.36, 0.62], [0.12, 0.1, 0.03]);
      }
    },
    pc(g, p) {
      part(g, geo.box, p.body, [0, 0.8, 0], [1.3, 0.85, 0.12]);
      part(g, geo.box, p.on ? (p.sick ? paint.alarm : paint.screen) : paint.dark, [0, 0.8, 0.07], [1.15, 0.7, 0.02]);
      part(g, geo.box, p.body2, [0, 0.22, 0], [0.16, 0.4, 0.12]);
      part(g, geo.box, p.body2, [0, 0.04, 0.15], [1.2, 0.08, 0.7]);
    },
    iot(g, p) {
      part(g, geo.tube, p.body2, [0, 0.35, 0], [0.2, 0.7, 0.2]);
      part(g, geo.ball, p.body, [0, 0.85, 0], [0.8, 0.7, 0.8]);
      part(g, geo.ball, p.lamp, [0, 0.85, 0.34], [0.24, 0.24, 0.2]);
    },
  };

  let devices = new Map(); // id → group
  let cables = new Map(); // link id → mesh
  let picks = [];
  let spinners = [];
  let ring = null;
  let marker = null;
  let dots = null;
  let foes = null;

  function clear(group) {
    group.traverse((o) => o.isInstancedMesh && o.dispose());
    group.clear();
  }

  function rebuild() {
    clear(world);
    devices = new Map();
    cables = new Map();
    picks = [];
    spinners = [];
    const grid = new THREE.GridHelper(AREA * 2 + 8, (AREA * 2 + 8) / 2, paint.c.grid, paint.c.grid);
    grid.position.y = -0.02;
    world.add(grid);
    zones();
    for (const n of net.nodes) {
      const g = new THREE.Group();
      const sick = Boolean(status.infected?.includes(n.id) || status.broken?.includes(n.id));
      const on = n.on;
      MODELS[n.kind](g, { body: on ? paint.body : paint.off, body2: on ? paint.body2 : paint.off, lamp: !on ? paint.dark : sick ? paint.alarm : paint.good, on, sick });
      if (sick) {
        const b = part(g, geo.spike, paint.bad, [0, TALL[n.kind] + 0.55, 0], [0.32, 0.42, 0.32]);
        b.userData.spin = 2;
      }
      g.position.set(n.x, 0, n.z);
      g.scale.setScalar(SCALE);
      g.rotation.y = home().turn; // devices face the starting view
      g.traverse((o) => o.userData.spin && spinners.push(o));
      const hit = part(g, geo.box, paint.pick, [0, TALL[n.kind] / 2, 0], [2.1, Math.max(1.1, TALL[n.kind]), 1.7]);
      hit.userData.id = n.id;
      picks.push(hit);
      devices.set(n.id, g);
      world.add(g);
    }
    for (const l of net.links) {
      const mesh = new THREE.Mesh(geo.tube, paint.cable);
      cables.set(l.id, mesh);
      world.add(mesh);
    }
    placeCables();
    ring = new THREE.Mesh(geo.ring, paint.ring);
    ring.rotation.x = -Math.PI / 2;
    marker = new THREE.Mesh(geo.ball, paint.path);
    marker.scale.setScalar(0.75);
    dots = new THREE.InstancedMesh(geo.dot, new THREE.MeshBasicMaterial(), MAX_DOTS);
    foes = new THREE.InstancedMesh(geo.foe, new THREE.MeshBasicMaterial({ color: paint.c.bad }), MAX_DOTS);
    for (const m of [dots, foes]) {
      m.frustumCulled = false;
      m.count = 0;
    }
    world.add(ring, marker, dots, foes);
    buildTracks();
    buildLabels();
    placeRing();
  }

  function zones() {
    const areas = lans(net).map((l) => ({ ids: l.nodes, m: l.id.startsWith("203.") ? paint.zoneDmz : paint.zoneIn }));
    areas.push({ ids: net.nodes.filter(isOutside).map((n) => n.id), m: paint.zoneOut });
    areas.forEach(({ ids, m }, i) => {
      const list = ids.map((id) => nodeById(net, id));
      if (!list.length) return;
      const [x0, x1] = [Math.min(...list.map((n) => n.x)) - 1.7, Math.max(...list.map((n) => n.x)) + 1.7];
      const [z0, z1] = [Math.min(...list.map((n) => n.z)) - 1.5, Math.max(...list.map((n) => n.z)) + 1.7];
      part(world, geo.box, m, [(x0 + x1) / 2, 0.01 + i * 0.004, (z0 + z1) / 2], [x1 - x0, 0.02, z1 - z0]);
    });
  }

  function placeCables() {
    for (const l of net.links) {
      const mesh = cables.get(l.id);
      const [a, b] = [nodeById(net, l.a), nodeById(net, l.b)];
      const length = Math.hypot(b.x - a.x, b.z - a.z) || 0.01;
      const onPath = trace?.links.has(l.id);
      const busy = status.load?.[l.id] ?? 0;
      const ok = works(net, l);
      mesh.material = onPath ? paint.path : !ok ? paint.broken : busy > 1 ? paint.full : busy > 0.7 ? paint.busy : paint.cable;
      const thick = onPath ? 0.2 : ok ? 0.1 + Math.min(0.14, busy * 0.12) : 0.05;
      mesh.scale.set(thick, length, thick);
      mesh.position.set((a.x + b.x) / 2, 0.16, (a.z + b.z) / 2);
      mesh.rotation.set(Math.PI / 2, 0, 0);
      mesh.rotation.z = -Math.atan2(b.x - a.x, b.z - a.z);
    }
  }
  function placeRing() {
    const n = selected && nodeById(net, selected);
    ring.visible = Boolean(n);
    if (n) {
      ring.position.set(n.x, 0.09, n.z);
      ring.scale.setScalar(1.9);
    }
  }

  /* ---- Traffic ---- */
  /** Turns every flow into tracks of points; a share of the dots stops where traffic is thinned out. */
  function buildTracks() {
    tracks = [];
    const at = (id) => nodeById(net, id);
    for (const f of flows) {
      const hops = f.probe.hops;
      if (!hops.length || hops.some((h) => !at(h.from) || !at(h.to))) continue;
      const count = f.cls === "pipeflood" ? 26 : f.cls === "httpflood" ? 20 : f.legit ? (f.cls === "web" ? 6 : 2) : 3;
      for (let i = 0; i < count; i += 1) {
        const part01 = (i + 0.5) / count;
        let end = hops.findIndex((h, k) => (f.keep?.[k] ?? 1) < part01);
        if (end < 0) end = hops.length;
        if (f.banned) end = Math.min(end, hops.findIndex((h) => h.leg === "back"));
        const points = [hops[0].from, ...hops.slice(0, end).map((h) => h.to)].map((id) => [at(id).x, at(id).z]);
        if (points.length < 2) continue;
        const lengths = points.slice(1).map((p, k) => Math.hypot(p[0] - points[k][0], p[1] - points[k][1]));
        const total = lengths.reduce((s, x) => s + x, 0);
        const turn = hops.findIndex((h) => h.leg === "back");
        const out = turn < 0 ? total : lengths.slice(0, turn).reduce((s, x) => s + x, 0);
        tracks.push({ points, lengths, total, out, offset: part01 * total, legit: f.legit, lost: !f.probe.ok || end < hops.length });
      }
    }
    tracks.length = Math.min(tracks.length, MAX_DOTS);
  }
  function placeDots() {
    const n = [0, 0];
    for (const t of tracks) {
      const s = (t.offset + clock * SPEED) % t.total;
      let k = 0;
      let rest = s;
      while (k < t.lengths.length - 1 && rest > t.lengths[k]) {
        rest -= t.lengths[k];
        k += 1;
      }
      const u = t.lengths[k] ? Math.min(1, rest / t.lengths[k]) : 0;
      const [a, b] = [t.points[k], t.points[k + 1]];
      // Traffic keeps to one side of the cable, so that questions and answers do not collide.
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const len = Math.hypot(dx, dz) || 1;
      dummy.position.set(a[0] + dx * u - (dz / len) * 0.22, 0.42, a[1] + dz * u + (dx / len) * 0.22);
      const left = t.total - s;
      dummy.scale.setScalar(t.lost && left < 0.9 ? 1 + (0.9 - left) * 1.6 : 1);
      dummy.updateMatrix();
      const kind = t.legit ? 0 : 1;
      const mesh = kind ? foes : dots;
      mesh.setMatrixAt(n[kind], dummy.matrix);
      if (!kind) mesh.setColorAt(n[0], s > t.out ? paint.c.info : paint.c.good);
      n[kind] += 1;
    }
    dots.count = n[0];
    foes.count = n[1];
    dots.instanceMatrix.needsUpdate = true;
    foes.instanceMatrix.needsUpdate = true;
    if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
  }
  function placeMarker() {
    marker.visible = Boolean(trace?.at);
    if (!marker.visible) return;
    const to = nodeById(net, trace.at);
    const from = nodeById(net, trace.from ?? trace.at) ?? to;
    if (!to) return;
    const u = still ? 1 : trace.u;
    marker.position.set(from.x + (to.x - from.x) * u, 0.75 + Math.sin(u * Math.PI) * 0.5, from.z + (to.z - from.z) * u);
  }

  /* ---- Labels ---- */
  let tags = [];
  function buildLabels() {
    tags = net.nodes.map((n) => {
      const el = document.createElement("span");
      el.textContent = n.name;
      el.className = `tag3d${status.infected?.includes(n.id) || status.broken?.includes(n.id) ? " sick" : ""}${n.on ? "" : " off"}`;
      return { id: n.id, el, w: 0, order: { internet: 0, firewall: 1, attacker: 1, server: 2, router: 3, cloud: 3, visitor: 3, pc: 4, iot: 4, switch: 5 }[n.kind] };
    });
    labels.replaceChildren(...tags.map((t) => t.el));
    for (const t of tags) t.w = t.el.offsetWidth;
    tags.sort((a, b) => a.order - b.order);
  }
  const v = new THREE.Vector3();
  function placeLabels() {
    const boxes = [];
    const first = tags.filter((t) => t.id === selected);
    for (const t of [...first, ...tags.filter((x) => x.id !== selected)]) {
      const n = nodeById(net, t.id);
      if (!n) continue;
      v.set(n.x, height(n.kind) + 0.35, n.z).project(camera);
      const x = Math.round(((v.x + 1) / 2) * size.w - t.w / 2);
      const y = Math.round(((1 - v.y) / 2) * size.h - 22);
      const hidden = v.z > 1 || x < 2 || y < 2 || x + t.w > size.w - 2 || y > size.h - 24 || boxes.some((b) => x < b.x + b.w + 4 && x + t.w + 4 > b.x && y < b.y + 23 && y + 23 > b.y);
      t.el.classList.toggle("hide", hidden);
      t.el.classList.toggle("sel", t.id === selected);
      if (hidden) continue;
      boxes.push({ x, y, w: t.w });
      t.el.style.setProperty("transform", `translate(${x}px, ${y}px)`);
    }
  }

  /* ---- Camera ---- */
  const size = { w: 0, h: 0 };
  const eye = { turn: 0.42, tilt: 0.82, far: 40, x: 0, z: 0 };
  // In a wide view the Internet is on the left and the inside of the network on the right.
  const wide = () => size.w > size.h * 1.15;
  const home = () => (wide() ? { turn: -1.2, tilt: 0.8 } : { turn: 0.2, tilt: 1.02 });
  function aim() {
    camera.position.set(eye.x + eye.far * Math.sin(eye.turn) * Math.cos(eye.tilt), eye.far * Math.sin(eye.tilt), eye.z + eye.far * Math.cos(eye.turn) * Math.cos(eye.tilt));
    camera.lookAt(eye.x, 0.4, eye.z);
    camera.updateMatrixWorld();
    canvas.dataset.turn = eye.turn.toFixed(3);
    canvas.dataset.far = eye.far.toFixed(2);
  }
  /** Moves the camera so that every device is in view. */
  function fit() {
    if (!net?.nodes.length || !size.w) return;
    const [xs, zs] = [net.nodes.map((n) => n.x), net.nodes.map((n) => n.z)];
    eye.x = (Math.min(...xs) + Math.max(...xs)) / 2;
    eye.z = (Math.min(...zs) + Math.max(...zs)) / 2;
    for (eye.far = 10; eye.far < 110; eye.far *= 1.05) {
      aim();
      const inside = net.nodes.every((n) => [0, height(n.kind) + 1].every((y) => {
        v.set(n.x, y, n.z).project(camera);
        return Math.abs(v.x) < 0.88 && Math.abs(v.y) < 0.9;
      }));
      if (inside) break;
    }
    aim();
  }
  function turnBy(dx, dy) {
    eye.turn = (eye.turn - dx) % TAU;
    eye.tilt = Math.max(0.18, Math.min(1.54, eye.tilt + dy));
    aim();
    draw();
  }
  function zoomBy(f) {
    eye.far = Math.max(7, Math.min(110, eye.far * f));
    aim();
    draw();
  }

  /* ---- Drawing ---- */
  let raf = 0;
  let dirty = true;
  let seen = true;
  let last = 0;
  const moving = () => !still && ((status.running && tracks.length > 0) || (trace?.at && trace.u < 1));
  function frame(now) {
    raf = 0;
    if (disposed || !seen || document.hidden || !size.w || !net) {
      last = 0;
      return;
    }
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    last = now;
    const more = moving();
    if (more) {
      if (status.running) clock += dt * Math.min(2, status.speed ?? 1);
      for (const s of spinners) s.rotation.y += dt * s.userData.spin;
      if (trace?.at) trace.u = Math.min(1, trace.u + dt / 0.45);
    }
    if (dirty || more) {
      dirty = false;
      placeDots();
      placeMarker();
      placeLabels();
      renderer.render(scene, camera);
      canvas.dataset.frames = String(Number(canvas.dataset.frames ?? 0) + 1);
    }
    if (more) raf = requestAnimationFrame(frame);
    else last = 0;
  }
  function draw() {
    dirty = true;
    if (!raf) raf = requestAnimationFrame(frame);
  }

  const resize = () => {
    const box = canvas.getBoundingClientRect();
    const [w, h] = [Math.round(box.width), Math.round(box.height)];
    if (!w || !h || (w === size.w && h === size.h)) return;
    const first = !size.w;
    const before = home().turn;
    Object.assign(size, { w, h });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.matchMedia("(pointer: coarse)").matches ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (first || home().turn !== before) {
      Object.assign(eye, home());
      if (net) rebuild();
    }
    fit();
    draw();
  };
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const eyes = new IntersectionObserver((entries) => {
    seen = entries.at(-1).isIntersecting;
    if (seen) draw();
  }, { rootMargin: "80px" });
  eyes.observe(canvas);
  document.addEventListener("visibilitychange", draw);

  /* ---- Pointer and keyboard ---- */
  const ray = new THREE.Raycaster();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const aimRay = (e) => {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
  };
  const hitAt = (e) => {
    aimRay(e);
    return ray.intersectObjects(picks, false)[0]?.object.userData.id ?? null;
  };
  const down = new Map();
  let gesture = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture(e.pointerId);
    if (down.size === 2) {
      const [a, b] = [...down.values()];
      gesture = { type: "pinch", d: Math.hypot(a.x - b.x, a.y - b.y) };
    } else gesture = { type: "press", x: e.clientX, y: e.clientY, id: hitAt(e) };
  });
  canvas.addEventListener("pointermove", (e) => {
    const p = down.get(e.pointerId);
    if (!p || !gesture) return;
    const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture.type === "pinch") {
      if (down.size < 2) return;
      const [a, b] = [...down.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > 0) zoomBy(gesture.d / d);
      gesture.d = d;
      return;
    }
    if (gesture.type === "press" && Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) > 5) gesture.type = editable && gesture.id ? "move" : "turn";
    if (gesture.type === "turn") turnBy((dx * 3.2) / Math.max(300, size.w), (dy * 2.4) / Math.max(300, size.h));
    if (gesture.type === "move") {
      aimRay(e);
      const spot = ray.ray.intersectPlane(floor, v);
      if (spot) onMove(gesture.id, spot.x, spot.z, false);
    }
  });
  const release = (e) => {
    if (!down.delete(e.pointerId) || !gesture) return;
    if (gesture.type === "press" && e.type === "pointerup" && gesture.id) onPick(gesture.id);
    if (gesture.type === "move") onMove(gesture.id, null, null, true);
    if (down.size === 0) gesture = null;
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("wheel", (e) => {
    if (!e.ctrlKey && !e.metaKey) return; // plain scrolling belongs to the page
    e.preventDefault();
    zoomBy(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.006));
  }, { passive: false });
  canvas.addEventListener("keydown", (e) => {
    const act = { ArrowLeft: () => turnBy(-0.12, 0), ArrowRight: () => turnBy(0.12, 0), ArrowUp: () => turnBy(0, 0.08), ArrowDown: () => turnBy(0, -0.08), "+": () => zoomBy(0.85), "=": () => zoomBy(0.85), "-": () => zoomBy(1.18), 0: () => { fit(); draw(); } }[e.key];
    if (!act || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    act();
  });

  readPaint();

  return {
    setNet(next, { refit = false } = {}) {
      net = next;
      rebuild();
      resize();
      if (refit) fit();
      draw();
    },
    /** What the last second looked like: { load, infected, broken, running, speed }. */
    setStatus(next, nextFlows) {
      const sick = (s) => JSON.stringify([s.infected ?? [], s.broken ?? []]);
      const changed = sick(status) !== sick(next);
      status = next;
      if (nextFlows) flows = nextFlows;
      if (!net) return;
      if (changed) rebuild();
      else {
        placeCables();
        buildTracks();
      }
      draw();
    },
    /** Marks a test packet on its way: { hops, index } or null. */
    setTrace(next) {
      if (!next) trace = null;
      else {
        const done = next.hops.slice(0, next.index);
        const hop = done.at(-1);
        trace = { links: new Set(done.map((h) => h.link)), at: hop ? hop.to : next.start, from: hop?.from, u: 0 };
      }
      if (net) placeCables();
      draw();
    },
    select(id) {
      selected = id;
      if (ring) placeRing();
      draw();
    },
    setEditable(on) {
      editable = on;
    },
    setStill(on) {
      still = on;
      draw();
    },
    repaint() {
      readPaint();
      if (net) rebuild();
      draw();
    },
    turnBy, zoomBy,
    top() {
      eye.tilt = 1.54;
      eye.turn = wide() ? -Math.PI / 2 : 0;
      fit();
      draw();
    },
    reset() {
      Object.assign(eye, home());
      fit();
      draw();
    },
    /** Where a device is on the canvas, in CSS pixels. */
    toPx(id) {
      const n = nodeById(net, id);
      v.set(n.x, height(n.kind) / 2, n.z).project(camera);
      return [((v.x + 1) / 2) * size.w, ((1 - v.y) / 2) * size.h];
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      sizes.disconnect();
      eyes.disconnect();
      document.removeEventListener("visibilitychange", draw);
      clear(world);
      for (const g of Object.values(geo)) g.dispose();
      renderer.dispose();
    },
  };
}
