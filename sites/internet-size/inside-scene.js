// "Inside" views: a stepped cut-away of a submarine cable, and a row of data-centre racks with
// cold and hot air flows. Schematic, not to scale. Loaded only when WebGL works.
import { THREE, attachTurn, createView } from "./three-kit.js";

export const CABLE_LAYER_IDS = ["armour", "sheath", "steel", "copper", "barrier", "tube", "fibres"];
export const DC_PART_IDS = ["racks", "servers", "cold", "hot", "cooling", "power", "network"];

const PARTICLES = 90;

function material(colour, extra = {}) {
  return new THREE.MeshPhongMaterial({ color: colour, shininess: 40, ...extra });
}

function buildCable() {
  const group = new THREE.Group();
  const parts = new Map();
  const axis = (mesh) => {
    mesh.rotation.z = Math.PI / 2;
    return mesh;
  };
  // [id, radius, length, colour]; inner layers stick out further to the right.
  const layers = [
    ["sheath", 0.82, 3.0, 0x1f2937],
    ["steel", 0.72, 3.5, 0x9ca3af],
    ["copper", 0.56, 4.0, 0xd97706],
    ["barrier", 0.46, 4.5, 0xcbd5e1],
    ["tube", 0.3, 5.0, 0xe0f2fe],
  ];
  const left = -2.6;
  for (const [id, r, length, colour] of layers) {
    const mesh = axis(new THREE.Mesh(new THREE.CylinderGeometry(r, r, length, 48, 1, false), material(colour)));
    mesh.position.x = left + length / 2;
    group.add(mesh);
    parts.set(id, [mesh]);
  }
  // Steel wires around the steel layer, instanced.
  const wireCount = 18;
  const wires = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.075, 0.075, 3.5, 10), material(0xb6bec9), wireCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < wireCount; i += 1) {
    const a = (i / wireCount) * Math.PI * 2;
    dummy.position.set(left + 1.75, Math.sin(a) * 0.66, Math.cos(a) * 0.66);
    dummy.rotation.set(0, 0, Math.PI / 2);
    dummy.updateMatrix();
    wires.setMatrixAt(i, dummy.matrix);
  }
  group.add(wires);
  parts.get("steel").push(wires);
  // Optical fibres, in pairs, sticking out of the tube.
  const fibreCount = 8;
  const fibres = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 5.8, 8), material(0x38bdf8, { emissive: 0x0c4a6e }), fibreCount);
  for (let i = 0; i < fibreCount; i += 1) {
    const a = (i / fibreCount) * Math.PI * 2;
    dummy.position.set(left + 2.9, Math.sin(a) * 0.13, Math.cos(a) * 0.13);
    dummy.rotation.set(0, 0, Math.PI / 2);
    dummy.updateMatrix();
    fibres.setMatrixAt(i, dummy.matrix);
  }
  group.add(fibres);
  parts.set("fibres", [fibres]);
  // Extra armour near the shore: thick wires outside the sheath.
  const armourCount = 22;
  const armour = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 10), material(0x6b7280), armourCount);
  for (let i = 0; i < armourCount; i += 1) {
    const a = (i / armourCount) * Math.PI * 2;
    dummy.position.set(left + 1.2, Math.sin(a) * 0.93, Math.cos(a) * 0.93);
    dummy.rotation.set(0, 0, Math.PI / 2);
    dummy.updateMatrix();
    armour.setMatrixAt(i, dummy.matrix);
  }
  armour.visible = false;
  group.add(armour);
  parts.set("armour", [armour]);
  group.position.x = -0.4;
  return { group, parts, armour };
}

function buildDatacentre() {
  const group = new THREE.Group();
  const parts = new Map(DC_PART_IDS.map((id) => [id, []]));
  const dummy = new THREE.Object3D();
  const floor = new THREE.Mesh(new THREE.BoxGeometry(7, 0.05, 4.6), material(0x334155));
  floor.position.y = -0.03;
  group.add(floor);
  const coldFloor = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.02, 0.9), material(0x1d4ed8, { transparent: true, opacity: 0.55 }));
  coldFloor.position.set(-0.4, 0.01, 0);
  group.add(coldFloor);
  parts.get("cold").push(coldFloor);

  const racksPerRow = 6;
  const rackW = 0.6;
  const rackH = 2.0;
  const rackD = 1.0;
  const rows = [-1.0, 1.0]; // z of each row; fronts face the cold aisle at z = 0
  const rackMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(rackW, rackH, rackD), material(0x111827), racksPerRow * rows.length);
  const serversPerRack = 12;
  const servers = new THREE.InstancedMesh(new THREE.BoxGeometry(rackW * 0.86, 0.1, 0.04), material(0x475569), racksPerRow * rows.length * serversPerRack);
  const leds = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.03, 0.02), new THREE.MeshBasicMaterial({ color: 0x22c55e }), racksPerRow * rows.length * serversPerRack);
  const switches = new THREE.InstancedMesh(new THREE.BoxGeometry(rackW * 0.9, 0.08, rackD * 0.9), material(0x0ea5e9, { emissive: 0x083344 }), racksPerRow * rows.length);
  let r = 0;
  let s = 0;
  rows.forEach((z, row) => {
    const face = row === 0 ? 1 : -1; // direction of the front
    for (let i = 0; i < racksPerRow; i += 1) {
      const x = -2.4 + i * (rackW + 0.08);
      dummy.position.set(x, rackH / 2, z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      rackMesh.setMatrixAt(r, dummy.matrix);
      dummy.position.set(x, rackH + 0.05, z);
      dummy.updateMatrix();
      switches.setMatrixAt(r, dummy.matrix);
      r += 1;
      for (let k = 0; k < serversPerRack; k += 1) {
        dummy.position.set(x, 0.2 + k * 0.14, z + face * (rackD / 2 + 0.01));
        dummy.updateMatrix();
        servers.setMatrixAt(s, dummy.matrix);
        dummy.position.set(x + rackW * 0.33, 0.2 + k * 0.14, z + face * (rackD / 2 + 0.035));
        dummy.updateMatrix();
        leds.setMatrixAt(s, dummy.matrix);
        s += 1;
      }
    }
  });
  group.add(rackMesh, servers, leds, switches);
  parts.get("racks").push(rackMesh);
  parts.get("servers").push(servers, leds);
  parts.get("network").push(switches);
  const tray = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.05, 0.25), material(0x0ea5e9));
  tray.position.set(-0.6, rackH + 0.35, 0);
  group.add(tray);
  parts.get("network").push(tray);

  // Cooling units at the end of the room, power equipment at the other end.
  const cooling = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 2.0, 0.9), material(0xe2e8f0), 2);
  [-1.1, 1.1].forEach((z, i) => {
    dummy.position.set(2.75, 1.0, z);
    dummy.updateMatrix();
    cooling.setMatrixAt(i, dummy.matrix);
  });
  group.add(cooling);
  parts.get("cooling").push(cooling);
  const power = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.4, 1.6), material(0xfacc15));
  power.position.set(-3.1, 0.7, 0);
  group.add(power);
  parts.get("power").push(power);

  // Air: cold particles rise in the cold aisle and enter the rack fronts; hot particles leave
  // the backs, rise and return to the cooling units along the ceiling.
  const coldPath = (t, lane) => {
    const x = -2.4 + lane * 0.68;
    const side = lane % 2 ? 1 : -1;
    if (t < 0.6) return new THREE.Vector3(x, 0.1 + (t / 0.6) * 1.6, 0);
    return new THREE.Vector3(x, 1.7 - (t - 0.6) * 1.2, side * ((t - 0.6) / 0.4) * 0.5);
  };
  const hotPath = (t, lane) => {
    const x = -2.4 + lane * 0.68;
    const side = lane % 2 ? 1 : -1;
    const z = side * 1.7;
    if (t < 0.4) return new THREE.Vector3(x, 0.5 + (t / 0.4) * 2.1, z);
    return new THREE.Vector3(x + ((t - 0.4) / 0.6) * (2.75 - x), 2.6, z * (1 - ((t - 0.4) / 0.6) * 0.35));
  };
  const cold = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: 0x60a5fa }), PARTICLES);
  const hot = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: 0xf97316 }), PARTICLES);
  cold.frustumCulled = false;
  hot.frustumCulled = false;
  group.add(cold, hot);
  parts.get("cold").push(cold);
  parts.get("hot").push(hot);
  const placeAir = (phase) => {
    for (let i = 0; i < PARTICLES; i += 1) {
      const lane = i % 8;
      const t = (phase + i / PARTICLES) % 1;
      dummy.position.copy(coldPath(t, lane));
      dummy.updateMatrix();
      cold.setMatrixAt(i, dummy.matrix);
      dummy.position.copy(hotPath(t, lane));
      dummy.updateMatrix();
      hot.setMatrixAt(i, dummy.matrix);
    }
    cold.instanceMatrix.needsUpdate = true;
    hot.instanceMatrix.needsUpdate = true;
  };
  placeAir(0);
  group.position.y = -1.0;
  return { group, parts, placeAir };
}

export function createInside(canvas, { reduced = false, dark = false } = {}) {
  const state = { mode: "cable", yaw: -0.6, pitch: 0.3, reduced, air: 0, highlight: null };
  const view = createView(canvas, { fov: 40, clear: dark ? 0x070b14 : 0x0e1a2b, tick });
  const { scene, camera } = view;
  scene.add(new THREE.AmbientLight(0xffffff, 1.2));
  const key = new THREE.DirectionalLight(0xffffff, 1.8);
  key.position.set(4, 6, 5);
  scene.add(key);
  const pivot = new THREE.Group();
  scene.add(pivot);

  const cable = buildCable();
  const dc = buildDatacentre();
  pivot.add(cable.group, dc.group);

  function frame() {
    pivot.rotation.set(state.pitch, state.yaw, 0, "XYZ");
    const distance = state.mode === "cable" ? 6.2 : 8.4;
    camera.position.set(0, 0.6, distance);
    camera.lookAt(0, 0, 0);
  }

  function applyMode() {
    cable.group.visible = state.mode === "cable";
    dc.group.visible = state.mode === "datacentre";
    canvas.dataset.mode = state.mode;
    applyHighlight();
    frame();
    view.invalidate();
  }

  function applyHighlight() {
    const parts = state.mode === "cable" ? cable.parts : dc.parts;
    for (const [id, meshes] of parts) {
      for (const mesh of meshes) {
        const m = mesh.material;
        if (!m.emissive) continue;
        m.userData.baseEmissive ??= m.emissive.getHex();
        m.emissive.setHex(id === state.highlight ? 0x5b4a00 : m.userData.baseEmissive);
      }
    }
    view.invalidate();
  }

  function tick(dt) {
    if (state.mode !== "datacentre" || state.reduced) return false;
    state.air = (state.air + dt * 0.12) % 1;
    dc.placeAir(state.air);
    return true;
  }

  const detach = attachTurn(canvas, (dx, dy) => {
    state.yaw += dx;
    state.pitch = Math.max(-0.6, Math.min(1.1, state.pitch + dy));
    frame();
    view.invalidate();
  });

  applyMode();
  return {
    view,
    setMode(mode) {
      state.mode = mode === "datacentre" ? "datacentre" : "cable";
      state.highlight = null;
      applyMode();
    },
    setArmour(on) {
      cable.armour.visible = on;
      canvas.dataset.armour = String(on);
      view.invalidate();
    },
    setHighlight(id) {
      state.highlight = id;
      if (id === "armour") cable.armour.visible = true;
      applyHighlight();
    },
    setReduced(on) {
      state.reduced = on;
      view.invalidate();
    },
    dispose() {
      detach();
      view.dispose();
    },
  };
}
