// Shared three.js plumbing for every 3D view on the page: a renderer sized by a
// ResizeObserver with a capped device pixel ratio, rendering only on demand or while
// something animates, pausing when the canvas is off-screen or the tab is hidden, drag and
// keyboard rotation, and full disposal of GPU resources on teardown.
// Vendored three.js r187 (npm package three@0.187.0), MIT licence: see vendor/three/LICENSE.
import * as THREE from "./vendor/three/three.module.js";

export { THREE };

/** Highest device pixel ratio used: sharp on desktops, lighter on phones. */
export function pixelRatio() {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  return Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);
}

/**
 * Creates a view on a canvas. `tick(dt, now)` runs before each frame and returns true while
 * it needs more frames (an animation or camera flight). Rendering otherwise happens only
 * after invalidate().
 */
export function createView(canvas, { fov = 40, near = 0.05, far = 200, clear = 0x000000, tick = () => false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "default" });
  renderer.setPixelRatio(pixelRatio());
  renderer.setClearColor(clear, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, near, far);
  const view = { renderer, scene, camera, width: 0, height: 0, frames: 0, disposed: false, onRender: null };

  let raf = 0;
  let dirty = true;
  let onScreen = true;
  let pageVisible = !document.hidden;
  let last = 0;

  function frame(now) {
    raf = 0;
    if (view.disposed || !onScreen || !pageVisible || view.width === 0) {
      last = 0;
      return;
    }
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    last = now;
    const more = tick(dt, now) === true;
    if (dirty || more) {
      dirty = false;
      renderer.render(scene, camera);
      view.frames += 1;
      canvas.dataset.frames = String(view.frames);
      view.onRender?.();
    }
    if (more) raf = requestAnimationFrame(frame);
    else last = 0;
  }

  view.schedule = () => {
    if (!raf && !view.disposed && onScreen && pageVisible) raf = requestAnimationFrame(frame);
  };
  view.invalidate = () => {
    dirty = true;
    view.schedule();
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    if (width === view.width && height === view.height) return;
    view.width = width;
    view.height = height;
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    view.invalidate();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();

  const intersection = new IntersectionObserver(
    (entries) => {
      onScreen = entries.some((e) => e.isIntersecting);
      canvas.dataset.paused = String(!onScreen);
      if (onScreen) view.invalidate();
    },
    { rootMargin: "120px" },
  );
  intersection.observe(canvas);

  const onVisibility = () => {
    pageVisible = !document.hidden;
    if (pageVisible) view.invalidate();
  };
  document.addEventListener("visibilitychange", onVisibility);

  view.dispose = () => {
    if (view.disposed) return;
    view.disposed = true;
    if (raf) cancelAnimationFrame(raf);
    resizeObserver.disconnect();
    intersection.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    disposeTree(scene);
    renderer.dispose();
    canvas.dataset.disposed = "true";
  };
  return view;
}

/** Frees geometries, materials and textures below an object. */
export function disposeTree(root) {
  const seen = new Set();
  root.traverse((obj) => {
    if (obj.geometry && !seen.has(obj.geometry)) {
      seen.add(obj.geometry);
      obj.geometry.dispose();
    }
    const materials = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const m of materials) {
      if (seen.has(m)) continue;
      seen.add(m);
      for (const value of Object.values(m)) if (value && value.isTexture && !seen.has(value)) (seen.add(value), value.dispose());
      m.dispose();
    }
  });
}

/**
 * Drag (mouse, pen, touch) and arrow keys turn a target. `onTurn(dx, dy)` gets radians.
 * Vertical page scrolling stays possible on touch screens (touch-action: pan-y on the canvas).
 */
export function attachTurn(canvas, onTurn, { keyStep = 0.15 } = {}) {
  let pointer = null;
  const down = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture?.(e.pointerId);
  };
  const move = (e) => {
    if (!pointer || e.pointerId !== pointer.id) return;
    const dx = e.clientX - pointer.x;
    const dy = e.clientY - pointer.y;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    const scale = 2.5 / Math.max(200, canvas.clientWidth);
    onTurn(dx * scale, dy * scale);
  };
  const up = (e) => {
    if (pointer && e.pointerId === pointer.id) pointer = null;
  };
  const key = (e) => {
    const map = { ArrowLeft: [-keyStep, 0], ArrowRight: [keyStep, 0], ArrowUp: [0, -keyStep], ArrowDown: [0, keyStep] };
    const d = map[e.key];
    if (!d) return;
    e.preventDefault();
    onTurn(d[0], d[1]);
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("keydown", key);
  return () => {
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    canvas.removeEventListener("keydown", key);
  };
}

/** Smooth start and stop, 0 → 1. */
export const easeInOut = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Reads a CSS custom property as a three.js colour. */
export function cssColor(name, fallback = "#888888") {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return new THREE.Color(value || fallback);
}
