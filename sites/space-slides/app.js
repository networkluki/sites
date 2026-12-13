import { kelvinToRgb, rgbToCss } from "./color.js";
import { DECK_LENGTH, buildDeck, formatHash, parseHash } from "./deck.js";
import { SOURCES, allSources } from "./facts.js";
import { SlideRenderer } from "./renderer.js";
import { formatSeed, randomSeed } from "./rng.js";

const FULL = { width: 1280, height: 720 };
const THUMB = { width: 320, height: 180 };
const AUTOPLAY_MS = 6000;
const LOADING_DELAY_MS = 150;
const SWIPE_MIN_PX = 40;

const $ = (id) => document.getElementById(id);
const els = {
  deck: $("deck"),
  notice: $("notice"),
  noticeText: $("notice-text"),
  noticeClose: $("notice-close"),
  prev: $("prev"),
  next: $("next"),
  counter: $("counter"),
  play: $("play"),
  shuffle: $("shuffle"),
  gridOpen: $("grid-open"),
  notesToggle: $("notes-toggle"),
  fullscreen: $("fullscreen"),
  exportBtn: $("export"),
  progress: $("progress"),
  timer: $("autoplay-timer"),
  stage: $("stage"),
  slide: $("slide"),
  frame: $("frame"),
  canvas: $("canvas"),
  seedBadge: $("seed-badge"),
  loading: $("loading"),
  sourcesPanel: $("sources-panel"),
  sourcesList: $("sources-list"),
  kicker: $("kicker"),
  title: $("slide-title"),
  generatedNote: $("generated-note"),
  legend: $("legend"),
  fact: $("fact"),
  factText: $("fact-text"),
  factLinks: $("fact-links"),
  notes: $("notes"),
  notesSlide: $("notes-slide"),
  notesFact: $("notes-fact"),
  notesMethod: $("notes-method"),
  notesMeta: $("notes-meta"),
  notesNext: $("notes-next"),
  grid: $("grid"),
  gridList: $("grid-list"),
  gridClose: $("grid-close"),
  announcer: $("announcer"),
};

const ctx = els.canvas.getContext("2d");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const state = {
  deck: null,
  index: 0,
  playing: false,
  timer: 0,
  loadingTimer: 0,
  renderToken: 0,
  lastRender: null,
  pointer: null,
};

const renderer = new SlideRenderer({
  workerUrl: new URL("./render-worker.js", import.meta.url),
  onFallback: (reason) => {
    els.deck.dataset.renderVia = "main thread";
    showNotice(`Pictures are now drawn on the main page because ${reason}. The page may pause briefly while each one renders.`);
  },
});

// --- feedback ----------------------------------------------------------------------

function showNotice(text) {
  els.noticeText.textContent = text;
  els.notice.hidden = false;
}

function announce(text) {
  els.announcer.textContent = "";
  // A separate task makes screen readers notice repeated text too.
  setTimeout(() => {
    els.announcer.textContent = text;
  }, 30);
}

// --- deck and URL ---------------------------------------------------------------------

function current() {
  return state.deck.slides[state.index];
}

function writeHash() {
  const hash = formatHash(state.index + 1, state.deck.seed);
  if (window.location.hash !== hash) history.replaceState(null, "", hash);
}

function useDeck(seed, slideNumber) {
  if (state.deck && state.deck.seed !== seed) {
    // Prefetches and thumbnails of the old deck are no longer needed.
    renderer.drop((job) => job.priority > 0);
  }
  state.deck = buildDeck(seed);
  els.deck.dataset.deckSeed = formatSeed(seed);
  state.index = Math.min(DECK_LENGTH, Math.max(1, slideNumber)) - 1;
  if (els.grid.open) buildGrid();
}

function fromHash(initial) {
  const parsed = parseHash(window.location.hash);
  if (parsed.status === "ok") {
    if (!state.deck || parsed.seed !== state.deck.seed) useDeck(parsed.seed, parsed.slide);
    else state.index = parsed.slide - 1;
    return true;
  }
  if (parsed.status === "invalid") {
    showNotice(`The link was not valid (${parsed.reason}). ${initial ? "Showing a new random deck instead." : "Staying on the current slide."}`);
  }
  if (initial || !state.deck) useDeck(randomSeed(), 1);
  writeHash();
  return true;
}

// --- rendering ------------------------------------------------------------------------

function requestPicture(slide, size, priority) {
  return renderer.request(slide.kind, slide.seed, size.width, size.height, priority);
}

function drawPixels(target, result) {
  const image = new ImageData(result.pixels.slice(), result.width, result.height);
  target.getContext("2d").putImageData(image, 0, 0);
}

function prefetch() {
  const slides = state.deck.slides;
  for (const offset of [1, -1, 2]) {
    const slide = slides[state.index + offset];
    if (slide && slide.type === "picture") requestPicture(slide, FULL, 1).catch(() => {});
  }
}

function renderCurrent() {
  const slide = current();
  const token = ++state.renderToken;
  clearTimeout(state.timer);
  clearTimeout(state.loadingTimer);
  els.loading.hidden = true;
  if (slide.type !== "picture") {
    els.canvas.dataset.state = "none";
    return;
  }
  els.canvas.dataset.state = "loading";
  delete els.canvas.dataset.seed;
  els.exportBtn.disabled = true;
  state.loadingTimer = setTimeout(() => {
    if (token === state.renderToken) els.loading.hidden = false;
  }, LOADING_DELAY_MS);
  requestPicture(slide, FULL, 0).then(
    (result) => {
      if (token !== state.renderToken) return;
      clearTimeout(state.loadingTimer);
      els.loading.hidden = true;
      drawPixels(els.canvas, result);
      state.lastRender = result;
      els.canvas.dataset.state = "ready";
      els.canvas.dataset.seed = formatSeed(slide.seed);
      els.canvas.dataset.kind = slide.kind;
      els.canvas.dataset.via = result.via;
      els.exportBtn.disabled = false;
      if (!reducedMotion.matches) {
        els.frame.classList.remove("entering");
        void els.frame.offsetWidth; // restart the fade animation
        els.frame.classList.add("entering");
      }
      updateNotesMeta(slide, result);
      prefetch();
      if (state.playing) scheduleAutoplay();
    },
    (error) => {
      if (token !== state.renderToken || error?.name === "AbortError") return;
      clearTimeout(state.loadingTimer);
      els.loading.hidden = true;
      els.canvas.dataset.state = "error";
      showNotice(`This picture could not be rendered (${error?.message || "unknown error"}).`);
    },
  );
}

// --- slide content --------------------------------------------------------------------

function sourceLinks(container, ids) {
  container.replaceChildren();
  ids.forEach((id, i) => {
    const source = SOURCES[id];
    if (!source) return;
    if (i > 0) container.append("; ");
    const a = document.createElement("a");
    a.href = source.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = source.title;
    container.append(a);
  });
}

function buildSourcesList() {
  els.sourcesList.replaceChildren();
  for (const source of allSources()) {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = source.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = source.title;
    li.append(a);
    els.sourcesList.append(li);
  }
}

function updateNotesMeta(slide, result) {
  if (slide.type !== "picture") {
    els.notesMeta.textContent = `Deck seed ${formatSeed(state.deck.seed)}.`;
    return;
  }
  const where = result ? ` Rendered in ${Math.round(result.ms)} ms ${result.via === "worker" ? "in a background worker" : "on the main thread"}${result.cached ? " (from the cache)" : ""}.` : "";
  els.notesMeta.textContent = `Picture seed ${formatSeed(slide.seed)}, deck seed ${formatSeed(state.deck.seed)}.${where}`;
}

function updateSlide() {
  const slide = current();
  const n = slide.number;
  const total = state.deck.slides.length;
  const isPicture = slide.type === "picture";

  els.counter.textContent = `${n} / ${total}`;
  els.slide.setAttribute("aria-label", `Slide ${n} of ${total}`);
  els.progress.setAttribute("aria-valuemax", String(total));
  els.progress.setAttribute("aria-valuenow", String(n));
  els.progress.setAttribute("aria-valuetext", `Slide ${n} of ${total}: ${slide.title}`);
  els.progress.style.setProperty("--progress", String(n / total));
  els.prev.disabled = state.index === 0;
  els.next.disabled = state.index === total - 1;

  els.title.textContent = slide.title;
  els.canvas.hidden = !isPicture;
  els.sourcesPanel.hidden = isPicture;
  els.seedBadge.hidden = !isPicture;
  els.frame.classList.toggle("is-sources", !isPicture);
  els.fact.hidden = !isPicture;
  els.legend.hidden = slide.kind !== "starfield";
  els.frame.querySelector(".badge-generated").hidden = !isPicture;

  if (isPicture) {
    const seedText = formatSeed(slide.seed);
    els.kicker.textContent = `Slide ${n} of ${total} · generated picture`;
    els.seedBadge.textContent = `seed ${seedText}`;
    els.generatedNote.textContent = `Generated by code from seed ${seedText}. This is not a photograph, and it does not show a real object.`;
    els.canvas.setAttribute("aria-label", `Generated picture: ${slide.title.toLowerCase()}, seed ${seedText}. Not a photograph.`);
    els.factText.textContent = slide.fact.text;
    sourceLinks(els.factLinks, slide.fact.sources);
    els.notesFact.textContent = slide.fact.text;
    els.notesMethod.textContent = slide.method;
    els.exportBtn.disabled = true;
  } else {
    els.kicker.textContent = `Slide ${n} of ${total}`;
    els.generatedNote.textContent = "Where the facts in this deck come from.";
    els.notesFact.textContent = "Thank the audience, and point out that every fact links to its NASA or ESA source.";
    els.notesMethod.textContent = "No picture on this slide.";
    els.exportBtn.disabled = true;
  }
  els.notesSlide.textContent = `Slide ${n} of ${total}: ${slide.title}`;
  const following = state.deck.slides[state.index + 1];
  els.notesNext.textContent = following ? following.title : "end of the deck";
  updateNotesMeta(slide, null);
  els.deck.dataset.index = String(n);
  markGridCurrent();
}

function go(index, { announceIt = true, fromAutoplay = false } = {}) {
  const total = state.deck.slides.length;
  const target = Math.min(total - 1, Math.max(0, index));
  const changed = target !== state.index;
  state.index = target;
  writeHash();
  updateSlide();
  renderCurrent();
  if (announceIt && changed && !fromAutoplay) announce(`Slide ${target + 1} of ${total}: ${current().title}`);
  // While playing, the next step is timed from when this slide is ready.
  if (state.playing && current().type !== "picture") scheduleAutoplay();
}

// --- autoplay -------------------------------------------------------------------------

function scheduleAutoplay() {
  clearTimeout(state.timer);
  els.timer.classList.remove("running");
  if (!state.playing) return;
  if (!reducedMotion.matches) {
    void els.timer.offsetWidth;
    els.timer.classList.add("running");
  }
  state.timer = setTimeout(() => {
    go((state.index + 1) % state.deck.slides.length, { fromAutoplay: true });
  }, AUTOPLAY_MS);
}

function setPlaying(playing) {
  state.playing = playing;
  els.play.setAttribute("aria-pressed", String(playing));
  els.play.textContent = playing ? "Pause" : "Play";
  els.deck.classList.toggle("is-playing", playing);
  if (playing) scheduleAutoplay();
  else {
    clearTimeout(state.timer);
    els.timer.classList.remove("running");
  }
}

// --- notes, fullscreen, export ------------------------------------------------------------

function toggleNotes(force) {
  const show = typeof force === "boolean" ? force : els.notes.hidden;
  els.notes.hidden = !show;
  els.notesToggle.setAttribute("aria-expanded", String(show));
  els.deck.classList.toggle("with-notes", show);
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (els.deck.requestFullscreen) await els.deck.requestFullscreen();
    else showNotice("Fullscreen is not available in this browser.");
  } catch {
    showNotice("Fullscreen was not allowed by the browser.");
  }
}

function onFullscreenChange() {
  const active = document.fullscreenElement === els.deck;
  els.fullscreen.setAttribute("aria-pressed", String(active));
  els.fullscreen.textContent = active ? "Exit fullscreen" : "Fullscreen";
}

function exportPng() {
  const slide = current();
  if (slide.type !== "picture" || els.canvas.dataset.state !== "ready") return;
  const name = `space-slide-${slide.number}-${slide.kind}-${formatSeed(slide.seed)}.png`;
  els.canvas.toBlob((blob) => {
    if (!blob) {
      showNotice("The picture could not be exported.");
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.hidden = true;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    announce(`Downloaded ${name}`);
  }, "image/png");
}

// --- grid overview --------------------------------------------------------------------

function buildGrid() {
  els.gridList.replaceChildren();
  for (const slide of state.deck.slides) {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "grid-item";
    button.dataset.index = String(slide.index);
    const label = document.createElement("span");
    label.className = "grid-label";
    label.textContent = `${slide.number}. ${slide.title}`;
    if (slide.type === "picture") {
      const thumb = document.createElement("canvas");
      thumb.width = THUMB.width;
      thumb.height = THUMB.height;
      thumb.className = "grid-thumb";
      thumb.setAttribute("aria-hidden", "true");
      button.append(thumb);
      requestPicture(slide, THUMB, 2).then(
        (result) => {
          if (thumb.isConnected) {
            drawPixels(thumb, result);
            thumb.dataset.state = "ready";
          }
        },
        () => {},
      );
    } else {
      const card = document.createElement("span");
      card.className = "grid-thumb grid-card";
      card.setAttribute("aria-hidden", "true");
      card.textContent = "Sources";
      button.append(card);
    }
    button.append(label);
    button.addEventListener("click", () => {
      closeGrid();
      go(slide.index);
    });
    li.append(button);
    els.gridList.append(li);
  }
  markGridCurrent();
}

function markGridCurrent() {
  for (const button of els.gridList.querySelectorAll(".grid-item")) {
    if (Number(button.dataset.index) === state.index) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  }
}

function openGrid() {
  if (els.grid.open) return;
  setPlaying(false);
  buildGrid();
  els.grid.showModal();
  els.gridList.querySelector(`[data-index="${state.index}"]`)?.focus();
}

function closeGrid() {
  if (els.grid.open) els.grid.close();
}

function gridKeys(event) {
  const items = [...els.gridList.querySelectorAll(".grid-item")];
  const at = items.indexOf(document.activeElement);
  if (at < 0) return;
  const top = items[0].offsetTop;
  let columns = items.findIndex((item) => item.offsetTop !== top);
  if (columns <= 0) columns = items.length;
  const moves = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns };
  let target = null;
  if (event.key in moves) target = at + moves[event.key];
  else if (event.key === "Home") target = 0;
  else if (event.key === "End") target = items.length - 1;
  if (target === null) return;
  event.preventDefault();
  items[Math.min(items.length - 1, Math.max(0, target))].focus();
}

// --- input ----------------------------------------------------------------------------

function isTyping(target) {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

function onKeyDown(event) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (els.grid.open) {
    if (key === "g") {
      event.preventDefault();
      closeGrid();
    }
    return;
  }
  const total = state.deck.slides.length;
  const actions = {
    ArrowRight: () => go(state.index + 1),
    PageDown: () => go(state.index + 1),
    ArrowLeft: () => go(state.index - 1),
    PageUp: () => go(state.index - 1),
    Home: () => go(0),
    End: () => go(total - 1),
    f: () => toggleFullscreen(),
    s: () => toggleNotes(),
    g: () => openGrid(),
    p: () => setPlaying(!state.playing),
  };
  const action = actions[key];
  if (!action) return;
  event.preventDefault();
  action();
}

function onPointerDown(event) {
  if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
  state.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, t: event.timeStamp };
}

function onPointerUp(event) {
  const start = state.pointer;
  state.pointer = null;
  if (!start || start.id !== event.pointerId) return;
  const dx = event.clientX - start.x;
  const dy = event.clientY - start.y;
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5 || event.timeStamp - start.t > 1000) return;
  go(state.index + (dx < 0 ? 1 : -1));
}

function shuffle() {
  const old = state.deck.seed;
  let seed = randomSeed();
  if (seed === old) seed = (seed + 1) >>> 0;
  useDeck(seed, 1);
  go(0, { announceIt: false });
  announce(`New deck with seed ${formatSeed(seed)}. Slide 1 of ${state.deck.slides.length}: ${current().title}`);
}

function legendGradient() {
  const stops = [2600, 3500, 4500, 5500, 6500, 8000, 10000, 15000, 30000].map((k, i, all) => `${rgbToCss(kelvinToRgb(k))} ${Math.round((i / (all.length - 1)) * 100)}%`);
  els.legend.style.setProperty("--legend", `linear-gradient(to right, ${stops.join(", ")})`);
}

function init() {
  buildSourcesList();
  legendGradient();
  fromHash(true);
  updateSlide();
  renderCurrent();
  if (!document.fullscreenEnabled) els.fullscreen.disabled = true;

  els.prev.addEventListener("click", () => go(state.index - 1));
  els.next.addEventListener("click", () => go(state.index + 1));
  els.play.addEventListener("click", () => setPlaying(!state.playing));
  els.shuffle.addEventListener("click", shuffle);
  els.gridOpen.addEventListener("click", openGrid);
  els.gridClose.addEventListener("click", closeGrid);
  els.grid.addEventListener("close", () => els.gridOpen.focus());
  els.grid.addEventListener("click", (event) => {
    if (event.target === els.grid) closeGrid(); // click on the backdrop
  });
  els.gridList.addEventListener("keydown", gridKeys);
  els.notesToggle.addEventListener("click", () => toggleNotes());
  els.fullscreen.addEventListener("click", toggleFullscreen);
  els.exportBtn.addEventListener("click", exportPng);
  els.noticeClose.addEventListener("click", () => {
    els.notice.hidden = true;
  });
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("fullscreenchange", onFullscreenChange);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state.playing) setPlaying(false);
  });
  window.addEventListener("hashchange", () => {
    fromHash(false);
    updateSlide();
    renderCurrent();
  });
  els.stage.addEventListener("pointerdown", onPointerDown);
  els.stage.addEventListener("pointerup", onPointerUp);
  els.stage.addEventListener("pointercancel", () => {
    state.pointer = null;
  });
  reducedMotion.addEventListener("change", () => {
    if (state.playing) scheduleAutoplay();
  });
}

init();
