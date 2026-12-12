// DOM layer of the image gallery: loads images.json, renders the grid and the
// filter chips, keeps the filter in the query string and runs the <dialog>
// lightbox (buttons, arrow keys, swipe, deep links via #photo=<id>).
import {
  ALL,
  categoryLabel,
  countByCategory,
  counterText,
  filterImages,
  neighbours,
  parseCategory,
  parseGallery,
  parsePhotoHash,
  photoHash,
  srcsetFor,
  stepIndex,
  swipeDirection,
  thumbSizes,
  withCategory,
} from "./gallery.js";

const DATA_URL = "images.json";
const FETCH_TIMEOUT_MS = 10_000;
const MAX_DATA_BYTES = 1_000_000;
const MAX_PRELOADED = 24;

const $ = (id) => document.getElementById(id);
const els = {
  filters: $("filters"),
  status: $("status"),
  notice: $("notice"),
  noticeText: $("notice-text"),
  retry: $("retry"),
  grid: $("grid"),
  dialog: $("lightbox"),
  stage: $("lb-stage"),
  img: $("lb-img"),
  caption: $("lb-caption"),
  counter: $("lb-counter"),
  live: $("lb-live"),
  prev: $("lb-prev"),
  next: $("lb-next"),
  close: $("lb-close"),
};

const state = {
  images: [],
  byId: new Map(),
  categories: [],
  category: ALL,
  visible: [],
  index: -1,
  opener: null,
  dropped: 0,
};
const preloaded = new Map();

class LoadError extends Error {}

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

async function fetchGallery() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    let response;
    try {
      response = await fetch(DATA_URL, {
        signal: controller.signal,
        cache: "no-cache",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
    } catch {
      throw new LoadError(controller.signal.aborted ? "the request timed out" : "the network request failed");
    }
    if (!response.ok) throw new LoadError(`the server answered ${response.status}`);
    const text = await response.text();
    if (text.length > MAX_DATA_BYTES) throw new LoadError("the photo list is too large");
    try {
      return JSON.parse(text);
    } catch {
      throw new LoadError("the photo list is not valid JSON");
    }
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function makeTile(image) {
  const li = document.createElement("li");
  li.className = "tile";
  li.dataset.id = image.id;
  li.dataset.category = image.category;
  li.style.setProperty("--ratio", String(image.thumb.width / image.thumb.height));
  if (image.color) li.style.setProperty("--placeholder", image.color);

  const link = document.createElement("a");
  link.className = "thumb";
  link.href = image.large.src; // works as a plain link without the lightbox
  link.dataset.id = image.id;
  link.setAttribute("aria-haspopup", "dialog");

  const img = document.createElement("img");
  img.loading = "lazy"; // set before src so the request is deferred
  img.decoding = "async";
  img.width = image.thumb.width;
  img.height = image.thumb.height;
  img.alt = image.alt;
  img.sizes = thumbSizes(image);
  img.srcset = srcsetFor(image);
  img.src = image.thumb.src;

  link.append(img);
  li.append(link);
  return li;
}

function renderGrid() {
  els.grid.replaceChildren(...state.images.map(makeTile));
  els.grid.setAttribute("aria-busy", "false");
}

function renderFilters() {
  const chips = [{ id: ALL, label: "All", count: state.images.length }, ...state.categories];
  els.filters.replaceChildren(
    ...chips.map((chip) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "chip";
      button.dataset.category = chip.id ?? "";
      const label = document.createElement("span");
      label.textContent = chip.label;
      const count = document.createElement("span");
      count.className = "count";
      count.textContent = String(chip.count);
      const unit = document.createElement("span");
      unit.className = "visually-hidden";
      unit.textContent = chip.count === 1 ? " picture" : " pictures";
      count.append(unit);
      button.append(label, " ", count);
      return button;
    }),
  );
}

function statusText() {
  const n = state.visible.length;
  const noun = n === 1 ? "picture" : "pictures";
  const base = state.category ? `${n} ${noun} in ${categoryLabel(state.category)}` : `${n} ${noun}`;
  if (!state.dropped) return base;
  const skipped = state.dropped === 1 ? "1 invalid entry" : `${state.dropped} invalid entries`;
  return `${base} (skipped ${skipped} in images.json)`;
}

function replaceUrl({ search = location.search, hash = location.hash } = {}) {
  history.replaceState(history.state, "", `${location.pathname}${search}${hash}`);
}

function setCategory(category, { updateUrl = true } = {}) {
  state.category = category;
  state.visible = filterImages(state.images, category);
  const shown = new Set(state.visible.map((image) => image.id));
  for (const tile of els.grid.children) tile.hidden = !shown.has(tile.dataset.id);
  for (const chip of els.filters.children) {
    chip.setAttribute("aria-pressed", String((chip.dataset.category || ALL) === category));
  }
  els.status.textContent = statusText();
  if (updateUrl) replaceUrl({ search: withCategory(location.search, category) });
}

// ---------------------------------------------------------------------------
// Lightbox
// ---------------------------------------------------------------------------

function tileLink(id) {
  return els.grid.querySelector(`a.thumb[data-id="${CSS.escape(id)}"]`);
}

function preload(images) {
  for (const image of images) {
    if (preloaded.has(image.large.src)) continue;
    const img = new Image();
    img.decoding = "async";
    img.src = image.large.src;
    preloaded.set(image.large.src, img);
    if (preloaded.size > MAX_PRELOADED) preloaded.delete(preloaded.keys().next().value);
  }
}

function show(index) {
  const total = state.visible.length;
  state.index = index;
  const image = state.visible[index];
  els.img.classList.add("is-loading");
  els.img.width = image.large.width;
  els.img.height = image.large.height;
  els.img.alt = image.alt;
  els.img.src = image.large.src;
  if (els.img.complete) els.img.classList.remove("is-loading");
  els.caption.textContent = image.caption;
  els.caption.hidden = !image.caption;
  els.counter.textContent = counterText(index, total);
  els.live.textContent = `Picture ${index + 1} of ${total}${image.caption ? `: ${image.caption}` : ""}`;
  const single = total < 2;
  els.prev.hidden = single;
  els.next.hidden = single;
  els.dialog.dataset.id = image.id;
  replaceUrl({ hash: photoHash(image.id) });
  preload(neighbours(state.visible, index));
}

function openPhoto(id, opener = null) {
  if (!state.byId.has(id)) return false;
  let index = state.visible.findIndex((image) => image.id === id);
  if (index === -1) {
    // A deep link to a picture outside the active filter: show all pictures.
    setCategory(ALL);
    index = state.visible.findIndex((image) => image.id === id);
  }
  if (!els.dialog.open) state.opener = opener;
  show(index);
  if (!els.dialog.open) els.dialog.showModal();
  return true;
}

function step(delta) {
  if (!els.dialog.open || state.visible.length < 2) return;
  show(stepIndex(state.index, delta, state.visible.length));
}

function onDialogClose() {
  replaceUrl({ hash: "" });
  const current = state.visible[state.index];
  const target = state.opener?.isConnected ? state.opener : current && tileLink(current.id);
  state.opener = null;
  state.index = -1;
  delete els.dialog.dataset.id;
  if (target && !target.closest("[hidden]")) target.focus();
}

function bindLightbox() {
  els.prev.addEventListener("click", () => step(-1));
  els.next.addEventListener("click", () => step(1));
  els.close.addEventListener("click", () => els.dialog.close());
  els.dialog.addEventListener("close", onDialogClose);
  els.img.addEventListener("load", () => els.img.classList.remove("is-loading"));
  els.img.addEventListener("error", () => els.img.classList.remove("is-loading"));

  els.dialog.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const actions = { ArrowLeft: () => step(-1), ArrowRight: () => step(1), Home: () => show(0), End: () => show(state.visible.length - 1) };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  });

  // Swipe with touch or pen; mouse users have the buttons and keys.
  let swipe = null;
  els.stage.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  els.stage.addEventListener("pointerup", (event) => {
    if (!swipe || event.pointerId !== swipe.id) return;
    const direction = swipeDirection(event.clientX - swipe.x, event.clientY - swipe.y);
    swipe = null;
    if (direction) step(direction);
  });
  els.stage.addEventListener("pointercancel", () => {
    swipe = null;
  });
}

// ---------------------------------------------------------------------------
// Start-up
// ---------------------------------------------------------------------------

function showError(message) {
  els.noticeText.textContent = `Sorry, the pictures could not be loaded: ${message}. Check your connection and try again.`;
  els.notice.hidden = false;
  els.status.textContent = "";
  els.grid.setAttribute("aria-busy", "false");
}

async function load() {
  els.notice.hidden = true;
  els.retry.disabled = true;
  els.status.textContent = "Loading pictures…";
  els.grid.setAttribute("aria-busy", "true");
  try {
    const result = parseGallery(await fetchGallery());
    if (result.error) throw new LoadError(result.error);
    if (!result.images.length) throw new LoadError("the photo list contains no valid pictures");
    start(result);
  } catch (error) {
    showError(error instanceof LoadError ? error.message : "an unexpected error occurred");
  } finally {
    els.retry.disabled = false;
  }
}

function start({ images, dropped }) {
  state.images = images;
  state.dropped = dropped;
  state.byId = new Map(images.map((image) => [image.id, image]));
  state.categories = countByCategory(images);
  renderGrid();
  renderFilters();
  const category = parseCategory(location.search, state.categories.map((c) => c.id));
  // Drop an unknown ?category= from the address bar; keep everything else.
  setCategory(category, { updateUrl: new URLSearchParams(location.search).has("category") && !category });
  const id = parsePhotoHash(location.hash, state.byId);
  if (id) openPhoto(id);
}

els.grid.addEventListener("click", (event) => {
  const link = event.target.closest("a.thumb");
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (openPhoto(link.dataset.id, link)) event.preventDefault();
});

els.filters.addEventListener("click", (event) => {
  const chip = event.target.closest("button.chip");
  if (chip) setCategory(chip.dataset.category || ALL);
});

els.retry.addEventListener("click", load);

window.addEventListener("hashchange", () => {
  if (!state.images.length) return;
  const id = parsePhotoHash(location.hash, state.byId);
  if (id) {
    if (els.dialog.dataset.id !== id) openPhoto(id);
  } else if (els.dialog.open && !location.hash) {
    els.dialog.close();
  }
});

bindLightbox();
load();
