// The scale explorer: data sizes on a logarithmic helix, from one byte to a year of data.
// Every grid ring is a power of ten; labelled rings are powers of 1000 (kB, MB, GB ...).
// The camera flies between steps, or jumps when reduced motion is on.
import { THREE, createView, easeInOut } from "./three-kit.js";

const UNIT_PER_DECADE = 0.55;
const RADIUS = 1.5;
const TURN = 0.8; // radians between steps
const FLIGHT_MS = 1200;
const PREFIX_LABELS = ["B", "kB", "MB", "GB", "TB", "PB", "EB", "ZB", "YB"];
const BASIS_COLOURS = { exact: 0x7dd3fc, standard: 0x93c5fd, computed: 0xa7f3d0, illustrative: 0xfde68a, fact: 0xf9a8d4 };

export function stepPosition(index, bytes) {
  const angle = index * TURN;
  return new THREE.Vector3(Math.sin(angle) * RADIUS, Math.log10(bytes) * UNIT_PER_DECADE, Math.cos(angle) * RADIUS);
}

export function createScale(canvas, overlay, { steps, reduced = false, dark = false }) {
  const state = { index: 0, reduced, flight: null };
  const view = createView(canvas, { fov: 45, clear: dark ? 0x070b14 : 0x0e1a2b, tick });
  const { scene, camera } = view;
  scene.add(new THREE.AmbientLight(0xffffff, 1.4));
  const light = new THREE.DirectionalLight(0xffffff, 1.4);
  light.position.set(3, 10, 6);
  scene.add(light);

  const top = Math.log10(steps[steps.length - 1].bytes) * UNIT_PER_DECADE;
  const positions = steps.map((s, i) => stepPosition(i, s.bytes));

  // Central pole.
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, top + 1, 12), new THREE.MeshPhongMaterial({ color: 0x4b5d7a }));
  pole.position.y = top / 2;
  scene.add(pole);

  // Decade rings: one line loop per power of ten; brighter for powers of 1000.
  const ringGeometry = new THREE.BufferGeometry().setFromPoints(
    Array.from({ length: 65 }, (_, i) => new THREE.Vector3(Math.sin((i / 64) * Math.PI * 2) * (RADIUS + 0.35), 0, Math.cos((i / 64) * Math.PI * 2) * (RADIUS + 0.35))),
  );
  const minor = new THREE.LineBasicMaterial({ color: 0x3b4f6b, transparent: true, opacity: 0.6 });
  const major = new THREE.LineBasicMaterial({ color: 0x8fb3e8 });
  const decades = Math.ceil(Math.log10(steps[steps.length - 1].bytes));
  for (let d = 0; d <= decades; d += 1) {
    const ring = new THREE.Line(ringGeometry, d % 3 === 0 ? major : minor);
    ring.position.y = d * UNIT_PER_DECADE;
    scene.add(ring);
  }

  // Path through the steps.
  const path = new THREE.Line(new THREE.BufferGeometry().setFromPoints(positions), new THREE.LineBasicMaterial({ color: 0x6b7f9e }));
  scene.add(path);

  // Step markers, instanced; colour by basis.
  const markers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), new THREE.MeshPhongMaterial({ color: 0xffffff }), steps.length);
  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();
  steps.forEach((s, i) => {
    dummy.position.copy(positions[i]);
    dummy.rotation.set(0.5, i * TURN, 0.3);
    dummy.updateMatrix();
    markers.setMatrixAt(i, dummy.matrix);
    markers.setColorAt(i, colour.setHex(BASIS_COLOURS[s.basis] ?? 0xffffff));
  });
  markers.instanceMatrix.needsUpdate = true;
  if (markers.instanceColor) markers.instanceColor.needsUpdate = true;
  scene.add(markers);

  // Highlight around the selected step.
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.018, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  scene.add(halo);

  // HTML labels for B, kB, MB ... (decorative; the step list carries the information).
  const labels = PREFIX_LABELS.slice(0, Math.floor(decades / 3) + 1).map((text, k) => {
    const el = document.createElement("span");
    el.className = "scale-label";
    el.textContent = text;
    overlay.append(el);
    return { el, y: k * 3 * UNIT_PER_DECADE };
  });
  const right = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const current = document.createElement("span");
  current.className = "scale-label scale-current";
  overlay.append(current);
  const projected = new THREE.Vector3();
  view.onRender = () => {
    projected.copy(positions[state.index]).project(camera);
    current.style.setProperty("--x", `${((projected.x + 1) / 2) * view.width}px`);
    current.style.setProperty("--y", `${((1 - projected.y) / 2) * view.height - 34}px`);
    // Each prefix label sits at the right-hand edge of its ring as the camera sees it.
    right.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
    for (const { el, y } of labels) {
      pos.copy(right).multiplyScalar(RADIUS + 0.5).setY(y);
      projected.copy(pos).project(camera);
      const visible = projected.z < 1 && Math.abs(projected.x) < 1.1 && Math.abs(projected.y) < 1.1;
      el.hidden = !visible;
      if (!visible) continue;
      el.style.setProperty("--x", `${((projected.x + 1) / 2) * view.width}px`);
      el.style.setProperty("--y", `${((1 - projected.y) / 2) * view.height}px`);
    }
  };

  function cameraFor(index) {
    const p = positions[index];
    const out = new THREE.Vector3(p.x, 0, p.z).normalize();
    const eye = p.clone().add(out.multiplyScalar(6.2));
    // Turn a little sideways and look slightly down, so the steps above and below stay visible.
    eye.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.3).setY(p.y + 0.5);
    // Look a little above the step to show the bigger sizes, less so near the top.
    const above = Math.min(1.1, Math.max(0.25, top - p.y));
    return { eye, look: new THREE.Vector3(0, p.y, 0).lerp(p, 0.5).add(new THREE.Vector3(0, above, 0)) };
  }

  const start = cameraFor(0);
  camera.position.copy(start.eye);
  camera.lookAt(start.look);
  const look = start.look.clone();

  function placeHalo(index) {
    halo.position.copy(positions[index]);
    halo.lookAt(camera.position);
  }

  function tick(_dt, now) {
    const f = state.flight;
    if (!f) {
      placeHalo(state.index);
      return false;
    }
    if (f.start === null) f.start = now;
    const k = state.reduced || f.instant ? 1 : easeInOut((now - f.start) / FLIGHT_MS);
    camera.position.lerpVectors(f.fromEye, f.to.eye, k);
    look.lerpVectors(f.fromLook, f.to.look, k);
    camera.lookAt(look);
    placeHalo(state.index);
    if (k >= 1) {
      state.flight = null;
      canvas.dataset.cameraStep = steps[state.index].id;
      return false;
    }
    return true;
  }

  function setStep(index, { instant = false } = {}) {
    state.index = index;
    canvas.dataset.targetStep = steps[index].id;
    state.flight = { start: null, instant, fromEye: camera.position.clone(), fromLook: look.clone(), to: cameraFor(index) };
    view.invalidate();
  }
  canvas.dataset.cameraStep = steps[0].id;

  return {
    view,
    setStep,
    setLabel(text) {
      current.textContent = text;
    },
    setReduced(on) {
      state.reduced = on;
    },
    dispose() {
      for (const { el } of labels) el.remove();
      current.remove();
      view.dispose();
    },
  };
}
