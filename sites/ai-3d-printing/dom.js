// Small DOM helpers shared by the views: element building, safe storage, theme colours,
// reduced-motion state and high-DPI canvases that redraw only when needed and pause off-screen.

export const NS = "sites.ai-3d-printing";

export const $ = (id) => document.getElementById(id);

export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "text") node.textContent = value;
    else if (key === "className") node.className = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of [].concat(children)) if (child !== null && child !== undefined && child !== false) node.append(child);
  return node;
}

export function storageGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function storageSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false; // Storage disabled or full: the choice lasts for this visit only.
  }
}

// --- theme and motion -------------------------------------------------------------------------

const schemeQuery = window.matchMedia("(prefers-color-scheme: dark)");
const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const themeListeners = new Set();
const motionListeners = new Set();
schemeQuery.addEventListener("change", () => themeListeners.forEach((fn) => fn()));
motionQuery.addEventListener("change", () => motionListeners.forEach((fn) => fn(motionQuery.matches)));

export const reducedMotion = () => motionQuery.matches;
export const onThemeChange = (fn) => themeListeners.add(fn);
export const onMotionChange = (fn) => motionListeners.add(fn);

/** Read a CSS custom property from :root (colours for canvas drawing). */
export function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888";
}

export function themeColors() {
  const names = ["fg", "muted", "bg", "surface", "surface-2", "line", "accent", "accent-2", "ok", "warn", "bad", "c-outer", "c-inner", "c-infill", "c-solid", "c-travel", "c-open", "c-closed", "c-set", "plate"];
  return Object.fromEntries(names.map((n) => [n, cssVar(`--${n}`)]));
}

// --- canvases ---------------------------------------------------------------------------------

/**
 * Keep a canvas sharp on high-DPI screens and redraw only when asked, when resized or when the
 * colour scheme changes. Drawing waits while the canvas is off-screen.
 * draw(ctx, width, height, colors) receives CSS-pixel sizes.
 */
export function managedCanvas(canvas, draw, { aspect = 0.6, minHeight = 160, maxHeight = 520 } = {}) {
  const ctx = canvas.getContext("2d");
  const state = { width: 0, height: 0, visible: true, dirty: true, frame: 0, onVisible: null };
  const render = () => {
    state.frame = 0;
    if (!state.visible || !state.width) {
      state.dirty = true;
      return;
    }
    state.dirty = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const dpr = canvas.width / state.width;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, state.width, state.height, themeColors());
  };
  const request = () => {
    state.dirty = true;
    if (!state.frame) state.frame = requestAnimationFrame(render);
  };
  const resize = () => {
    const width = Math.max(1, Math.round(canvas.parentElement.clientWidth));
    // Keep the canvas within a short (landscape phone) viewport as well.
    const viewportCap = Math.max(minHeight, (window.innerHeight || maxHeight) * 0.8);
    const height = Math.round(Math.min(maxHeight, viewportCap, Math.max(minHeight, width * aspect)));
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (width === state.width && height === state.height && canvas.width === Math.round(width * dpr)) return;
    state.width = width;
    state.height = height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.setProperty("height", `${height}px`);
    request();
  };
  new ResizeObserver(resize).observe(canvas.parentElement);
  window.addEventListener("resize", resize);
  new IntersectionObserver((entries) => {
    for (const entry of entries) {
      state.visible = entry.isIntersecting;
      if (state.visible && state.dirty) request();
      state.onVisible?.(state.visible);
    }
  }).observe(canvas);
  onThemeChange(request);
  resize();
  return {
    request,
    /** Draw now (used after keyboard input so the next read sees the new frame). */
    flush: () => {
      if (state.frame) cancelAnimationFrame(state.frame);
      render();
    },
    get visible() {
      return state.visible;
    },
    set onVisible(fn) {
      state.onVisible = fn;
    },
    size: () => ({ width: state.width, height: state.height }),
  };
}

/** Map a pointer event to CSS-pixel coordinates inside an element. */
export function localPoint(event, element) {
  const r = element.getBoundingClientRect();
  return { x: event.clientX - r.left, y: event.clientY - r.top, width: r.width, height: r.height };
}

/** A tiny animation loop that runs only while `isActive()` and the page is visible. */
export function loop(stepFn) {
  let frame = 0;
  let last = 0;
  const tick = (now) => {
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    const keep = stepFn(dt);
    frame = keep ? requestAnimationFrame(tick) : 0;
    if (!keep) last = 0;
  };
  return {
    start() {
      if (!frame) {
        last = 0;
        frame = requestAnimationFrame(tick);
      }
    },
    stop() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    },
    get running() {
      return Boolean(frame);
    },
  };
}
