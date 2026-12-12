// three.js rendering for "Digital world 3D".
// Vendored three.js r187 (npm package three@0.187.0), MIT licence: see vendor/three/LICENSE.
import * as THREE from "./vendor/three/three.module.js";

const FOG_GLSL = /* glsl */ `
  uniform vec3 uFog;
  uniform float uFogDensity;
  uniform vec3 uCam;
  vec3 applyFog(vec3 color, vec3 worldPos) {
    float d = distance(worldPos, uCam) * uFogDensity;
    float f = 1.0 - exp(-d * d);
    return mix(color, uFog, clamp(f, 0.0, 1.0));
  }
`;

const HASH_GLSL = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
`;

function sharedUniforms() {
  return {
    uTime: { value: 0 },
    uMotion: { value: 1 },
    uFog: { value: new THREE.Vector3() },
    uFogDensity: { value: 0.0085 },
    uCam: { value: new THREE.Vector3() },
    uGrid: { value: new THREE.Vector3() },
    uAccent: { value: new THREE.Vector3() },
  };
}

function skyMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      ...uniforms,
      uTop: { value: new THREE.Vector3() },
      uHorizon: { value: new THREE.Vector3() },
      uSunDir: { value: new THREE.Vector3(0, 0.3, -1).normalize() },
      uNight: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uFog;
      uniform vec3 uAccent;
      uniform vec3 uSunDir;
      uniform float uNight;
      uniform float uTime;
      varying vec3 vDir;
      ${HASH_GLSL}
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -1.0, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(smoothstep(0.0, 0.85, h), 0.7));
        col = mix(col, uFog, smoothstep(0.05, -0.08, h));
        // The "core": a ringed light that stands in for a sun.
        float c = dot(d, normalize(uSunDir));
        float ring = smoothstep(0.0015, 0.0, abs(c - 0.9965)) * 0.9;
        float disc = smoothstep(0.9975, 0.9995, c);
        float halo = pow(max(c, 0.0), 60.0) * 0.45;
        col += uAccent * (ring + halo) + vec3(1.0, 0.95, 1.0) * disc * 0.9;
        // Faint stars at night.
        vec2 cell = floor(vec2(atan(d.z, d.x) * 180.0, d.y * 260.0));
        float star = step(0.9965, hash21(cell)) * smoothstep(0.05, 0.4, h) * uNight;
        col += vec3(0.8, 0.9, 1.0) * star * 0.8;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function groundMaterial(uniforms, half) {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uHalf: { value: half } },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uGrid;
      uniform vec3 uAccent;
      uniform float uTime;
      uniform float uMotion;
      uniform float uHalf;
      varying vec3 vWorld;
      ${FOG_GLSL}
      float gridLine(vec2 p, float spacing, float width) {
        vec2 g = abs(fract(p / spacing - 0.5) - 0.5) * spacing;
        vec2 w = fwidth(p) * 0.75 + width;
        vec2 l = 1.0 - smoothstep(vec2(0.0), w, g);
        return max(l.x, l.y);
      }
      void main() {
        vec2 p = vWorld.xz;
        float minor = gridLine(p, 4.0, 0.02) * 0.45;
        float major = gridLine(p, 20.0, 0.05);
        float inside = step(abs(p.x), uHalf) * step(abs(p.y), uHalf);
        float r = length(p);
        float pulse = exp(-abs(fract(r / 80.0 - uTime * 0.08 * uMotion) - 0.5) * 18.0) * 0.6 * uMotion;
        vec3 col = vec3(0.01, 0.0, 0.03);
        col += uGrid * (minor + major) * (0.35 + 0.65 * inside) * (1.0 + pulse);
        // The firewall line where the walkable area ends.
        float edge = abs(max(abs(p.x), abs(p.y)) - uHalf);
        col += uAccent * (1.0 - smoothstep(0.0, 0.35 + fwidth(edge), edge)) * 1.4;
        gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
      }
    `,
  });
}

function towerMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aPhase;
      varying vec3 vColor;
      varying float vPhase;
      varying vec3 vWorld;
      varying vec3 vLocal;
      varying vec3 vNormalObj;
      varying vec3 vScale;
      void main() {
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vLocal = position;
        vNormalObj = normal;
        vScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vColor = aColor;
        vPhase = aPhase;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uMotion;
      varying vec3 vColor;
      varying float vPhase;
      varying vec3 vWorld;
      varying vec3 vLocal;
      varying vec3 vNormalObj;
      varying vec3 vScale;
      ${FOG_GLSL}
      ${HASH_GLSL}
      void main() {
        vec3 n = abs(vNormalObj);
        vec2 uv;
        vec2 size;
        float face;
        float isTop = step(0.5, n.y);
        if (n.y > 0.5) {
          uv = (vLocal.xz + 0.5) * vScale.xz; size = vScale.xz; face = 3.0;
        } else if (n.x > 0.5) {
          uv = vec2((vLocal.z + 0.5) * vScale.z, vLocal.y * vScale.y); size = vec2(vScale.z, vScale.y); face = sign(vNormalObj.x);
        } else {
          uv = vec2((vLocal.x + 0.5) * vScale.x, vLocal.y * vScale.y); size = vec2(vScale.x, vScale.y); face = 5.0 + sign(vNormalObj.z);
        }
        vec2 ed = min(uv, size - uv);
        float edge = min(ed.x, ed.y);
        float edgeGlow = (1.0 - smoothstep(0.0, 0.12 + fwidth(edge), edge)) + 0.3 * (1.0 - smoothstep(0.0, 0.8, edge));

        vec2 cellSize = vec2(0.9, 1.3);
        vec2 cell = floor(uv / cellSize);
        vec2 f = fract(uv / cellSize);
        float inCell = step(0.2, f.x) * step(f.x, 0.8) * step(0.3, f.y) * step(f.y, 0.7);
        float h = hash21(cell + vec2(vPhase * 91.0, face * 17.0));
        float tick = floor(uTime * 0.35 * uMotion + h * 13.0);
        float lit = step(0.6, hash21(cell + vec2(tick, vPhase * 7.0)));
        float windows = inCell * lit * (1.0 - isTop) * step(1.0, uv.y);

        float scan = 1.0 - smoothstep(0.0, 0.06, abs(fract(vWorld.y * 0.015 - uTime * 0.12 * uMotion + vPhase) - 0.5));

        vec3 col = vColor * 0.035;
        col += vColor * edgeGlow * 1.15;
        col += vColor * windows * 0.5;
        col += vColor * scan * 0.35;
        col += vColor * 0.18 * isTop;
        gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
      }
    `,
  });
}

function moteMaterial(uniforms, pixelRatio) {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uPixel: { value: pixelRatio } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aSpeed;
      uniform float uTime;
      uniform float uMotion;
      uniform vec3 uCam;
      uniform float uPixel;
      varying float vFade;
      void main() {
        vec3 p = position;
        p.xz = uCam.xz + mod(p.xz - uCam.xz + 60.0, 120.0) - 60.0;
        p.y = 0.4 + mod(p.y + uTime * aSpeed * 0.6 * uMotion, 40.0);
        p.x += sin(uTime * 0.3 * uMotion + p.y) * 0.4;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = -mv.z;
        gl_PointSize = clamp(90.0 * uPixel / max(dist, 0.1), 1.0, 10.0 * uPixel);
        vFade = (1.0 - smoothstep(30.0, 60.0, dist)) * smoothstep(0.0, 2.0, p.y);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uGrid;
      varying float vFade;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = (1.0 - smoothstep(0.1, 0.5, d)) * vFade;
        gl_FragColor = vec4(uGrid * a * 0.9, a);
      }
    `,
  });
}

function flowMaterial(uniforms, pixelRatio) {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uPixel: { value: pixelRatio } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aDir;
      attribute float aSpeed;
      attribute float aOffset;
      attribute float aRange;
      attribute float aSize;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uMotion;
      uniform float uPixel;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        float t = mod(uTime * aSpeed * mix(0.25, 1.0, uMotion) + aOffset, aRange);
        vec3 p = position + aDir * t;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * 120.0 * uPixel / max(-mv.z, 0.1), 1.5, 18.0 * uPixel);
        vColor = aColor;
        vFade = smoothstep(0.0, 0.08, t / aRange) * (1.0 - smoothstep(0.85, 1.0, t / aRange));
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vFade;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = (1.0 - smoothstep(0.05, 0.5, d)) * vFade;
        gl_FragColor = vec4(vColor * a * 1.3, a);
      }
    `,
  });
}

function wallMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying float vHeight;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vHeight = position.y;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uAccent;
      uniform float uTime;
      uniform float uMotion;
      varying vec3 vWorld;
      varying float vHeight;
      void main() {
        float fade = 1.0 - smoothstep(0.0, 7.0, vHeight);
        float lines = step(0.5, fract(vHeight * 2.0 - uTime * 0.6 * uMotion));
        float near = 1.0 - smoothstep(4.0, 40.0, distance(vWorld.xz, cameraPosition.xz));
        float a = fade * (0.12 + 0.25 * lines) * (0.25 + 0.75 * near);
        gl_FragColor = vec4(uAccent * a, a);
      }
    `,
  });
}

function setInstanceAttributes(geometry, boxes) {
  const colors = new Float32Array(boxes.length * 3);
  const phases = new Float32Array(boxes.length);
  boxes.forEach((b, i) => {
    colors.set(b.color, i * 3);
    phases[i] = b.phase;
  });
  geometry.setAttribute("aColor", new THREE.InstancedBufferAttribute(colors, 3));
  geometry.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phases, 1));
}

function boxesMesh(boxes, material) {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  geometry.translate(0, 0.5, 0);
  setInstanceAttributes(geometry, boxes);
  const mesh = new THREE.InstancedMesh(geometry, material, boxes.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  boxes.forEach((b, i) => {
    pos.set(b.x, 0, b.z);
    scale.set(b.hw * 2, b.h, b.hd * 2);
    mesh.setMatrixAt(i, m.compose(pos, q, scale));
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

function flowPoints(world, material) {
  const items = [];
  for (const s of world.streams) {
    for (let k = 0; k < 18; k += 1) {
      items.push({ start: [s.x, s.base, s.z], dir: [0, 1, 0], speed: s.speed, offset: (k / 18) * 70, range: 70, size: 0.5, color: s.color });
    }
  }
  for (const pk of world.packets) {
    const sign = pk.speed < 0 ? -1 : 1;
    const startEdge = -sign * world.half;
    const start = pk.alongX ? [startEdge, 0.12, pk.line] : [pk.line, 0.12, startEdge];
    const dir = pk.alongX ? [sign, 0, 0] : [0, 0, sign];
    items.push({ start, dir, speed: Math.abs(pk.speed), offset: pk.offset, range: world.size, size: 0.9, color: pk.color });
  }
  const n = items.length;
  const position = new Float32Array(n * 3);
  const dir = new Float32Array(n * 3);
  const color = new Float32Array(n * 3);
  const speed = new Float32Array(n);
  const offset = new Float32Array(n);
  const range = new Float32Array(n);
  const size = new Float32Array(n);
  items.forEach((it, i) => {
    position.set(it.start, i * 3);
    dir.set(it.dir, i * 3);
    color.set(it.color, i * 3);
    speed[i] = it.speed;
    offset[i] = it.offset;
    range[i] = it.range;
    size[i] = it.size;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("aDir", new THREE.BufferAttribute(dir, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(color, 3));
  geometry.setAttribute("aSpeed", new THREE.BufferAttribute(speed, 1));
  geometry.setAttribute("aOffset", new THREE.BufferAttribute(offset, 1));
  geometry.setAttribute("aRange", new THREE.BufferAttribute(range, 1));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

function motePoints(world, material) {
  const n = world.motes.length;
  const position = new Float32Array(n * 3);
  const speed = new Float32Array(n);
  world.motes.forEach((m, i) => {
    position[i * 3] = m.x;
    position[i * 3 + 1] = m.y;
    position[i * 3 + 2] = m.z;
    speed[i] = m.speed;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("aSpeed", new THREE.BufferAttribute(speed, 1));
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

function wallMesh(half, material) {
  const h = 8;
  const s = half;
  const corners = [
    [-s, -s],
    [s, -s],
    [s, s],
    [-s, s],
  ];
  const positions = [];
  for (let i = 0; i < 4; i += 1) {
    const [ax, az] = corners[i];
    const [bx, bz] = corners[(i + 1) % 4];
    positions.push(ax, 0, az, bx, 0, bz, bx, h, bz, ax, 0, az, bx, h, bz, ax, h, az);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

/** Create the renderer and scene. Throws if WebGL cannot be initialised. */
export function createScene(canvas, { reducedMotion = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x05010a, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1500);
  camera.rotation.order = "YXZ";

  const uniforms = sharedUniforms();
  uniforms.uMotion.value = reducedMotion ? 0 : 1;
  const materials = [];
  const track = (m) => {
    materials.push(m);
    return m;
  };

  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), track(skyMaterial(uniforms)));
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);

  let worldGroup = null;
  let worldMaterials = [];
  let groundMat = null;
  let pixelRatio = 1;

  function disposeWorld() {
    if (!worldGroup) return;
    worldGroup.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
    });
    for (const m of worldMaterials) m.dispose();
    scene.remove(worldGroup);
    worldGroup = null;
    worldMaterials = [];
  }

  function setWorld(world) {
    disposeWorld();
    const group = new THREE.Group();
    const own = (m) => {
      worldMaterials.push(m);
      return m;
    };
    groundMat = own(groundMaterial(uniforms, world.half));
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(world.size + 1400, world.size + 1400), groundMat);
    ground.rotation.x = -Math.PI / 2;
    group.add(ground);

    group.add(boxesMesh([...world.towers, ...world.crates], own(towerMaterial(uniforms))));

    const horizonUniforms = { ...uniforms, uFogDensity: { value: 0.0028 } };
    group.add(boxesMesh(world.horizon, own(towerMaterial(horizonUniforms))));

    group.add(motePoints(world, own(moteMaterial(uniforms, pixelRatio))));
    group.add(flowPoints(world, own(flowMaterial(uniforms, pixelRatio))));
    group.add(wallMesh(world.half, own(wallMaterial(uniforms))));
    worldGroup = group;
    scene.add(group);
  }

  function setPalette(palette, phase) {
    uniforms.uFog.value.fromArray(palette.fog);
    uniforms.uGrid.value.fromArray(palette.grid);
    uniforms.uAccent.value.fromArray(palette.accent);
    const skyU = sky.material.uniforms;
    skyU.uTop.value.fromArray(palette.skyTop);
    skyU.uHorizon.value.fromArray(palette.skyHorizon);
    // The core rises at dawn (0.25) and sets at dusk (0.75).
    const angle = (phase - 0.25) * Math.PI * 2;
    skyU.uSunDir.value.set(Math.cos(angle) * 0.35, Math.max(-0.2, Math.sin(angle)) * 0.8 + 0.12, -1).normalize();
    skyU.uNight.value = Math.max(0, Math.cos(phase * Math.PI * 2));
    renderer.setClearColor(new THREE.Color().fromArray(palette.fog), 1);
  }

  function render(player, seconds, { bob = 0, fov = 70 } = {}) {
    uniforms.uTime.value = seconds;
    camera.position.set(player.x, player.y + 1.7 + bob, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    uniforms.uCam.value.copy(camera.position);
    sky.position.copy(camera.position);
    renderer.render(scene, camera);
  }

  function resize(width, height, dpr) {
    pixelRatio = dpr;
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
    for (const m of worldMaterials) if (m.uniforms.uPixel) m.uniforms.uPixel.value = dpr;
  }

  function setReducedMotion(reduced) {
    uniforms.uMotion.value = reduced ? 0 : 1;
  }

  function dispose() {
    disposeWorld();
    for (const m of materials) m.dispose();
    sky.geometry.dispose();
    renderer.dispose();
  }

  return { setWorld, setPalette, render, resize, setReducedMotion, dispose, renderer };
}
