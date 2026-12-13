// Pointer, wheel, touch and keyboard controls for the 3D view (see scene.js). The camera
// maths is in camera.js; this module only translates DOM events.
import { wheelFactor } from "./camera.js";

const CLICK_SLOP = 6; // px a pointer may move and still count as a click

export function attachControls(canvas, view, { onPick, onKey } = {}) {
  const pointers = new Map();
  let moved = 0;
  let pinchDistance = 0;

  const distance = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  canvas.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    canvas.setPointerCapture?.(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) moved = 0;
    if (pointers.size === 2) pinchDistance = distance();
  });

  canvas.addEventListener("pointermove", (event) => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const dx = event.clientX - previous.x;
    const dy = event.clientY - previous.y;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    moved += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 1) view.drag(dx, dy);
    else if (pointers.size === 2) {
      const d = distance();
      if (pinchDistance > 0 && d > 0) view.pinch(d / pinchDistance);
      pinchDistance = d;
    }
  });

  const release = (event) => {
    const wasSingle = pointers.size === 1;
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinchDistance = 0;
    if (event.type === "pointerup" && wasSingle && moved <= CLICK_SLOP && onPick) {
      const rect = canvas.getBoundingClientRect();
      onPick(view.pick(event.clientX - rect.left, event.clientY - rect.top));
    }
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      view.zoom(wheelFactor(event.deltaMode === 1 ? event.deltaY * 30 : event.deltaY));
    },
    { passive: false },
  );

  canvas.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (view.key(event.key)) {
      event.preventDefault();
      return;
    }
    if (onKey?.(event.key)) event.preventDefault();
  });
}
