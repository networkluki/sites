// A canvas that is as sharp as the screen, and one shared animation loop that rests when nothing moves,
// when the part is off screen and when the tab is hidden.

/** Sets the canvas to its size on the page and returns { ctx, width, height } in CSS pixels. */
export function surface(canvas) {
  const width = Math.max(40, Math.round(canvas.clientWidth));
  const height = Math.max(40, Math.round(canvas.clientHeight));
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { ctx, width, height };
}

const parts = [];
let frame = 0;
let last = null;
const runnable = (part) => part.seen && !document.hidden && part.active();
function tick(now) {
  frame = 0;
  const ms = last === null ? 0 : now - last;
  last = now;
  for (const part of parts) if (runnable(part)) part.frame(ms);
  wake();
}
/** Starts the loop if some part wants to move. */
export function wake() {
  if (frame) return;
  if (parts.some(runnable)) frame = window.requestAnimationFrame(tick);
  else last = null;
}
/** Adds a part: its canvas, active() → boolean, frame(ms) and draw(). */
export function addPart({ canvas, active = () => false, frame: onFrame = () => {}, draw }) {
  const part = { active, frame: onFrame, seen: true };
  parts.push(part);
  new IntersectionObserver((entries) => {
    part.seen = entries[entries.length - 1].isIntersecting;
    wake();
  }).observe(canvas);
  new ResizeObserver(() => draw()).observe(canvas);
  return part;
}
document.addEventListener("visibilitychange", wake);

/**
 * Turns a drag across a canvas into moves. onMove(dx, dy, event) gets the distance since the last call;
 * onTap(x, y) is called for a press that hardly moved. Vertical swipes on a touch screen scroll the page.
 */
export function dragging(canvas, { onStart = () => {}, onMove, onTap = () => {}, onEnd = () => {} }) {
  let from = null;
  const place = (event) => {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || from) return;
    const p = place(event);
    from = { id: event.pointerId, start: p, last: p, moved: false };
    canvas.setPointerCapture(event.pointerId);
    onStart(p, event);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!from || event.pointerId !== from.id) return;
    const p = place(event);
    if (!from.moved && Math.hypot(p.x - from.start.x, p.y - from.start.y) < 6) return;
    from.moved = true;
    onMove(p.x - from.last.x, p.y - from.last.y, event);
    from.last = p;
  });
  const end = (event) => {
    if (!from || event.pointerId !== from.id) return;
    const { moved, start } = from;
    from = null;
    if (!moved && event.type === "pointerup") onTap(start.x, start.y);
    onEnd();
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
}
