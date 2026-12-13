// Pure state logic for the Mossbell prototype: plant validation, watering
// dates, storage parsing and the responsive layout rules. No DOM or storage
// access, so Node can unit-test it. Mossbell is a fictional app.

export const STORE_VERSION = 1;
export const ROOMS = Object.freeze(["Living room", "Bedroom", "Kitchen", "Office", "Bathroom", "Balcony"]);
export const LIGHTS = Object.freeze(["low", "medium", "bright"]);
export const LIGHT_LABELS = Object.freeze({ low: "Low light", medium: "Medium light", bright: "Bright light" });
export const TEXT_SIZES = Object.freeze(["default", "large"]);
export const THEMES = Object.freeze(["light", "dark"]);
export const SCREENS = Object.freeze(["today", "plants", "detail", "add", "edit", "settings"]);

export const LIMITS = Object.freeze({
  name: 40,
  species: 60,
  notes: 280,
  minDays: 1,
  maxDays: 60,
  plants: 200,
  historyDays: 365,
  userName: 30,
});

// Layout: one app, three navigation patterns chosen by the app's own width.
export const BREAKPOINTS = Object.freeze({ tablet: 600, web: 960 });
export const PRESETS = Object.freeze({ mobile: 375, tablet: 768, web: 1200 });
export const FRAME_HEIGHTS = Object.freeze({ mobile: 760, tablet: 960, web: 740 });
export const WIDTH_RANGE = Object.freeze({ min: 320, max: 1280 });
export const NAV_PATTERNS = Object.freeze({ mobile: "bottom tab bar", tablet: "navigation rail", web: "sidebar" });

const ID_RE = /^[A-Za-z0-9-]{8,64}$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DAY_MS = 86_400_000;
const MAX_DATE_MS = 8.64e15;

// --- layout ---------------------------------------------------------------

export function layoutFor(width) {
  if (!Number.isFinite(width)) return "mobile";
  if (width >= BREAKPOINTS.web) return "web";
  if (width >= BREAKPOINTS.tablet) return "tablet";
  return "mobile";
}

export function clampWidth(value, fallback = PRESETS.mobile) {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(WIDTH_RANGE.max, Math.max(WIDTH_RANGE.min, Math.round(n)));
}

export function frameSize(width) {
  const w = clampWidth(width);
  const kind = layoutFor(w);
  return { w, h: FRAME_HEIGHTS[kind], kind };
}

// Scale that fits a frame into the available space, never enlarging it.
export function fitScale(frameW, frameH, availW, availH, min = 0.2) {
  if (![frameW, frameH, availW, availH].every((n) => Number.isFinite(n) && n > 0)) return 1;
  const scale = Math.min(1, availW / frameW, availH / frameH);
  return Math.max(min, Math.floor(scale * 1000) / 1000);
}

// --- dates (local calendar days as YYYY-MM-DD) -------------------------------

export function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Day number since the epoch, or NaN when the string is not a real date.
export function dayNumber(iso) {
  if (typeof iso !== "string") return Number.NaN;
  const match = DATE_RE.exec(iso);
  if (!match) return Number.NaN;
  const [y, m, d] = match.slice(1).map(Number);
  const ms = Date.UTC(y, m - 1, d);
  const check = new Date(ms);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return Number.NaN;
  return Math.round(ms / DAY_MS);
}

export function isISODate(iso) {
  return Number.isFinite(dayNumber(iso));
}

export function addDays(iso, days) {
  const n = dayNumber(iso);
  if (!Number.isFinite(n)) throw new RangeError(`Invalid date ${JSON.stringify(iso)}`);
  return new Date((n + days) * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(fromIso, toIso) {
  return dayNumber(toIso) - dayNumber(fromIso);
}

export function nextWatering(plant) {
  return addDays(plant.lastWatered, plant.everyDays);
}

// Negative when overdue, 0 when due today.
export function dueIn(plant, today) {
  return daysBetween(today, nextWatering(plant));
}

export function dueLabel(days) {
  if (!Number.isFinite(days)) return "Unknown";
  if (days < 0) return `Overdue by ${-days} ${-days === 1 ? "day" : "days"}`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `In ${days} days`;
}

export function formatDate(iso, locale = "en-GB") {
  const n = dayNumber(iso);
  if (!Number.isFinite(n)) return "Unknown";
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(n * DAY_MS);
}

// --- plants ---------------------------------------------------------------

export function newId(cryptoImpl = globalThis.crypto) {
  if (typeof cryptoImpl?.randomUUID === "function") {
    try {
      return cryptoImpl.randomUUID();
    } catch {
      // fall through (insecure context)
    }
  }
  const bytes = cryptoImpl.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function parseDays(raw) {
  const text = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  if (!/^\d{1,3}$/.test(text)) return Number.NaN;
  return Number(text);
}

// Validate a draft from the form or from storage.
// Returns { ok: true, value } or { ok: false, errors: { field: message } }.
export function validatePlantDraft(draft, { today }) {
  const src = draft && typeof draft === "object" ? draft : {};
  const errors = {};
  const name = typeof src.name === "string" ? src.name.trim().replace(/\s+/g, " ") : "";
  const species = typeof src.species === "string" ? src.species.trim().replace(/\s+/g, " ") : "";
  const notes = typeof src.notes === "string" ? src.notes.replace(/\r\n?/g, "\n").trim() : "";
  const everyDays = parseDays(src.everyDays);
  const lastWatered = typeof src.lastWatered === "string" ? src.lastWatered.trim() : "";

  if (!name) errors.name = "Give the plant a name.";
  else if (name.length > LIMITS.name) errors.name = `Use at most ${LIMITS.name} characters.`;
  if (species.length > LIMITS.species) errors.species = `Use at most ${LIMITS.species} characters.`;
  if (!ROOMS.includes(src.room)) errors.room = "Choose a room.";
  if (!Number.isInteger(everyDays) || everyDays < LIMITS.minDays || everyDays > LIMITS.maxDays) {
    errors.everyDays = `Enter a whole number of days from ${LIMITS.minDays} to ${LIMITS.maxDays}.`;
  }
  if (!LIGHTS.includes(src.light)) errors.light = "Choose how much light it gets.";
  if (notes.length > LIMITS.notes) errors.notes = `Use at most ${LIMITS.notes} characters.`;
  const age = daysBetween(lastWatered, today);
  if (!isISODate(lastWatered)) errors.lastWatered = "Enter the date it was last watered.";
  else if (age < 0) errors.lastWatered = "The date cannot be in the future.";
  else if (age > LIMITS.historyDays) errors.lastWatered = `Pick a date within the last ${LIMITS.historyDays} days.`;

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { name, species, room: src.room, everyDays, light: src.light, notes, lastWatered } };
}

export function createPlant(draft, { today, id = newId(), now = Date.now() }) {
  const checked = validatePlantDraft(draft, { today });
  if (!checked.ok) throw new Error(Object.values(checked.errors)[0]);
  return { id, ...checked.value, createdAt: now };
}

export function addPlant(plants, draft, opts) {
  if (plants.length >= LIMITS.plants) throw new Error(`You can keep at most ${LIMITS.plants} plants in this prototype.`);
  const plant = createPlant(draft, opts);
  return { plants: [...plants, plant], plant };
}

export function updatePlant(plants, id, draft, { today }) {
  const checked = validatePlantDraft(draft, { today });
  if (!checked.ok) throw new Error(Object.values(checked.errors)[0]);
  if (!plants.some((p) => p.id === id)) throw new Error("That plant no longer exists.");
  return plants.map((p) => (p.id === id ? { ...p, ...checked.value } : p));
}

export function deletePlant(plants, id) {
  return plants.filter((p) => p.id !== id);
}

export function waterPlant(plants, id, today) {
  if (!isISODate(today)) throw new RangeError("today must be a YYYY-MM-DD date");
  return plants.map((p) => (p.id === id ? { ...p, lastWatered: today } : p));
}

export function findPlant(plants, id) {
  return plants.find((p) => p.id === id) || null;
}

function byDueThenName(today) {
  return (a, b) => dueIn(a, today) - dueIn(b, today) || a.name.localeCompare(b.name);
}

export function dueToday(plants, today) {
  return plants.filter((p) => dueIn(p, today) <= 0).sort(byDueThenName(today));
}

export function comingUp(plants, today, horizon = 7) {
  return plants
    .filter((p) => {
      const d = dueIn(p, today);
      return d >= 1 && d <= horizon;
    })
    .sort(byDueThenName(today));
}

export function summary(plants, today) {
  return {
    total: plants.length,
    due: dueToday(plants, today).length,
    overdue: plants.filter((p) => dueIn(p, today) < 0).length,
    week: comingUp(plants, today).length,
  };
}

export function searchPlants(plants, query = "", room = "all") {
  const terms = String(query).toLowerCase().split(/\s+/).filter(Boolean);
  return plants
    .filter((p) => room === "all" || p.room === room)
    .filter((p) => {
      if (!terms.length) return true;
      const hay = `${p.name}\n${p.species}\n${p.room}\n${p.notes}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

// Sample data: pet names and made-up intervals for a demo, not care advice.
export function samplePlants(today) {
  const rows = [
    { name: "Gus", species: "Monstera deliciosa", room: "Living room", everyDays: 7, light: "medium", notes: "Likes a wipe of the leaves on Sundays.", ago: 8 },
    { name: "Pip", species: "Epipremnum aureum", room: "Kitchen", everyDays: 6, light: "low", notes: "Trailing over the fridge.", ago: 6 },
    { name: "Spike", species: "Dracaena trifasciata", room: "Bedroom", everyDays: 14, light: "low", notes: "", ago: 3 },
    { name: "Fern Gully", species: "Nephrolepis exaltata", room: "Bathroom", everyDays: 3, light: "medium", notes: "Enjoys the steam after showers.", ago: 1 },
    { name: "Figaro", species: "Ficus lyrata", room: "Office", everyDays: 9, light: "bright", notes: "Do not move it again.", ago: 4 },
  ];
  return rows.map((row, i) => {
    const { ago, ...draft } = row;
    return createPlant({ ...draft, lastWatered: addDays(today, -ago) }, { today, id: `sample-plant-${i + 1}`, now: 1_700_000_000_000 + i });
  });
}

// --- storage --------------------------------------------------------------

function isTimestamp(value) {
  return Number.isSafeInteger(value) && value > 0 && value <= MAX_DATE_MS;
}

export function normalizePlant(raw, { today }) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (typeof raw.id !== "string" || !ID_RE.test(raw.id)) return null;
  if (!isTimestamp(raw.createdAt)) return null;
  // Stored dates may be older than the form allows; only reject the future.
  if (!isISODate(raw.lastWatered) || daysBetween(raw.lastWatered, today) < 0) return null;
  const checked = validatePlantDraft({ ...raw, lastWatered: today }, { today });
  if (!checked.ok) return null;
  return { id: raw.id, ...checked.value, lastWatered: raw.lastWatered, createdAt: raw.createdAt };
}

export function serializePlants(plants) {
  return JSON.stringify({ version: STORE_VERSION, plants });
}

// Never throws. error is set when the stored text is unusable as a whole.
export function parsePlants(text, { today }) {
  if (text === null || text === undefined) return { plants: null, dropped: 0, error: null };
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { plants: [], dropped: 0, error: "not valid JSON" };
  }
  if (!data || typeof data !== "object" || !Array.isArray(data.plants)) return { plants: [], dropped: 0, error: "no plant list" };
  if (data.version !== STORE_VERSION) return { plants: [], dropped: 0, error: `unsupported version ${JSON.stringify(data.version)}` };
  const seen = new Set();
  const plants = [];
  let dropped = 0;
  for (const raw of data.plants) {
    const clean = normalizePlant(raw, { today });
    if (!clean || seen.has(clean.id) || plants.length >= LIMITS.plants) {
      dropped += 1;
      continue;
    }
    seen.add(clean.id);
    plants.push(clean);
  }
  return { plants, dropped, error: null };
}

export const DEFAULT_SETTINGS = Object.freeze({ userName: "Sam", textSize: "default", reminders: true, reminderTime: "08:30" });

export function validateUserName(raw) {
  const name = typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
  if (name.length > LIMITS.userName) return { ok: false, error: `Use at most ${LIMITS.userName} characters.` };
  return { ok: true, value: name };
}

// Field by field: a bad field falls back to its default, the rest is kept.
export function parseSettings(text) {
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  const src = data && typeof data === "object" && !Array.isArray(data) ? data : {};
  const name = validateUserName(src.userName);
  return {
    userName: typeof src.userName === "string" && name.ok ? name.value : DEFAULT_SETTINGS.userName,
    textSize: TEXT_SIZES.includes(src.textSize) ? src.textSize : DEFAULT_SETTINGS.textSize,
    reminders: typeof src.reminders === "boolean" ? src.reminders : DEFAULT_SETTINGS.reminders,
    reminderTime: typeof src.reminderTime === "string" && TIME_RE.test(src.reminderTime) ? src.reminderTime : DEFAULT_SETTINGS.reminderTime,
  };
}

export const DEFAULT_UI = Object.freeze({ width: PRESETS.mobile, theme: "light", guides: false });

export function parseUi(text) {
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  const src = data && typeof data === "object" && !Array.isArray(data) ? data : {};
  const width = Number.isFinite(src.width) ? clampWidth(src.width) : DEFAULT_UI.width;
  return {
    width,
    theme: THEMES.includes(src.theme) ? src.theme : DEFAULT_UI.theme,
    guides: typeof src.guides === "boolean" ? src.guides : DEFAULT_UI.guides,
  };
}

export function isTime(value) {
  return typeof value === "string" && TIME_RE.test(value);
}

export function greeting(settings) {
  return settings.userName ? `Hello, ${settings.userName}` : "Hello";
}
