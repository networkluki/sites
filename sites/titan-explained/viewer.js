// Pointer, wheel and keyboard controls for a 3D viewer (see scene.js). The orbit maths
// is in orbit.js; this module only translates DOM events into orbit changes.
import { applyKey, drag, pinch, zoom } from "./orbit.js";

const CLICK_SLOP = 5; // px a pointer may move and still count as a click

export function attachControls(canvas, viewer, { onPick } = {}) {
  const pointers = new Map();
  let moved = 0;
  let pinchDistance = 0;

  const relative = (event) => {
    const rect = canvas.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  };

  const distance = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    canvas.setPointerCapture?.(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    moved = 0;
    if (pointers.size === 2) pinchDistance = distance();
  });

  canvas.addEventListener("pointermove", (event) => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const dx = event.clientX - previous.x;
    const dy = event.clientY - previous.y;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    moved += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 1) {
      viewer.setOrbit(drag(viewer.getOrbit(), dx, dy));
    } else if (pointers.size === 2) {
      const d = distance();
      if (pinchDistance > 0 && d > 0) viewer.setOrbit(pinch(viewer.getOrbit(), d / pinchDistance));
      pinchDistance = d;
    }
  });

  const release = (event) => {
    const wasSingle = pointers.size === 1;
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinchDistance = 0;
    if (event.type === "pointerup" && wasSingle && moved <= CLICK_SLOP && onPick) {
      const [x, y] = relative(event);
      onPick(viewer.pick(x, y));
    }
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const factor = Math.exp(Math.max(-1, Math.min(1, event.deltaY / 400)));
      viewer.setOrbit(zoom(viewer.getOrbit(), factor));
    },
    { passive: false },
  );

  canvas.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = applyKey(viewer.getOrbit(), event.key);
    if (!next) return;
    event.preventDefault();
    viewer.setOrbit(next);
  });
}
