// DOM wiring: search, geolocation, units, recent places and rendering.
// Fetched strings are only ever written with textContent / setAttribute.

import { ApiError, fetchJson, forecastUrl, geocodingUrl, normalizeQuery } from "./api.js";
import { buildChart, chartWidthFor, summarize } from "./chart.js";
import { createIcon, svgEl } from "./icons.js";
import { KEYS, addRecent, parseRecent, parseUnits, serializeRecent, serializeUnits } from "./storage.js";
import {
  clockOf,
  compass,
  compassName,
  formatCoords,
  formatDay,
  formatOffset,
  formatPercent,
  formatPrecip,
  formatTemp,
  formatWind,
  localTimeAt,
  placeArea,
} from "./units.js";
import { nextHours, validateForecast, validateGeocoding } from "./validate.js";
import { describeWeather } from "./wmo.js";

const DEBOUNCE_MS = 350;
const FORECAST_CACHE_MS = 10 * 60 * 1000;
const GEO_TIMEOUT_MS = 15_000;

const $ = (id) => document.getElementById(id);
const els = {
  form: $("search-form"),
  input: $("search-input"),
  results: $("search-results"),
  locate: $("locate"),
  status: $("status"),
  error: $("error"),
  errorTitle: $("error-title"),
  errorDetail: $("error-detail"),
  retry: $("retry"),
  recent: $("recent"),
  recentList: $("recent-list"),
  recentClear: $("recent-clear"),
  forecast: $("forecast"),
  placeName: $("place-name"),
  placeArea: $("place-area"),
  placeCoords: $("place-coords"),
  placeTime: $("place-time"),
  placeZone: $("place-zone"),
  nowIcon: $("now-icon"),
  nowTemp: $("now-temp"),
  nowDesc: $("now-desc"),
  nowFeels: $("now-feels"),
  nowHumidity: $("now-humidity"),
  nowWind: $("now-wind"),
  nowPrecip: $("now-precip"),
  nowSunrise: $("now-sunrise"),
  nowSunset: $("now-sunset"),
  updated: $("updated"),
  chart: $("chart"),
  summary: $("hours-summary"),
  tableBody: document.querySelector("#hours-table tbody"),
  dayList: $("day-list"),
};

// --- Storage -----------------------------------------------------------------

function readStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function removeStorage(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

let units = parseUnits(readStorage(KEYS.units));
const loadedRecent = parseRecent(readStorage(KEYS.recent));
let recent = loadedRecent.places;
if (loadedRecent.dropped > 0) writeStorage(KEYS.recent, serializeRecent(recent));

// --- State ---------------------------------------------------------------------

let searchController = null;
let forecastController = null;
let debounceTimer = 0;
let results = [];
let activeIndex = -1;
let shown = null; // { place, data, fetchedAt }
let retryAction = null;
const cache = new Map(); // "lat,lon" -> { data, fetchedAt }

// --- Status and errors ---------------------------------------------------------------

function setStatus(text) {
  els.status.textContent = text;
}

const ERROR_TEXT = {
  network: ["Could not reach Open-Meteo.", "Check your internet connection, then try again."],
  timeout: ["Open-Meteo did not answer in time.", "The service may be slow or unreachable right now."],
  "bad-data": ["Open-Meteo sent data this page could not use.", "The response did not have the expected shape or values."],
};

function showError(error, retry) {
  let [title, detail] = ERROR_TEXT[error.kind] ?? ["Something went wrong.", ""];
  if (error.kind === "http") {
    title = error.status === 429 ? "Open-Meteo is receiving too many requests." : `Open-Meteo answered with an error (HTTP ${error.status}).`;
    detail = error.reason ? `Reason given: ${error.reason}` : "Please try again in a moment.";
  } else if (error.kind === "bad-data" && error.message) {
    detail = `${detail} (${error.message})`;
  }
  els.errorTitle.textContent = title;
  els.errorDetail.textContent = detail;
  els.retry.hidden = !retry;
  retryAction = retry;
  els.error.hidden = false;
  setStatus("");
}

function clearError() {
  els.error.hidden = true;
  retryAction = null;
}

els.retry.addEventListener("click", () => {
  const action = retryAction;
  clearError();
  if (action) action();
});

// --- Search ---------------------------------------------------------------------------

function closeResults() {
  els.results.hidden = true;
  els.input.setAttribute("aria-expanded", "false");
  els.input.removeAttribute("aria-activedescendant");
  activeIndex = -1;
}

function setActive(index) {
  const options = els.results.querySelectorAll("[role=option]");
  if (!options.length) return;
  activeIndex = (index + options.length) % options.length;
  options.forEach((option, i) => option.setAttribute("aria-selected", String(i === activeIndex)));
  const active = options[activeIndex];
  els.input.setAttribute("aria-activedescendant", active.id);
  active.scrollIntoView({ block: "nearest" });
}

function renderResults(places) {
  results = places;
  els.results.replaceChildren();
  places.forEach((place, i) => {
    const li = document.createElement("li");
    li.id = `result-${i}`;
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", "false");
    const name = document.createElement("span");
    name.className = "result-name";
    name.textContent = place.name;
    const area = document.createElement("span");
    area.className = "result-area";
    area.textContent = placeArea(place) || formatCoords(place.latitude, place.longitude);
    li.append(name, area);
    // mousedown keeps focus in the input; click then selects.
    li.addEventListener("mousedown", (event) => event.preventDefault());
    li.addEventListener("click", () => selectResult(i));
    els.results.append(li);
  });
  els.results.hidden = false;
  els.input.setAttribute("aria-expanded", "true");
  activeIndex = -1;
}

function selectResult(index) {
  const place = results[index];
  if (!place) return;
  closeResults();
  els.input.value = place.name;
  loadForecast({ ...place, kind: "search" });
}

async function runSearch(rawQuery) {
  clearTimeout(debounceTimer);
  const query = normalizeQuery(rawQuery);
  if (!query) {
    closeResults();
    setStatus(rawQuery.trim() ? "Type at least two letters to search." : "");
    return;
  }
  searchController?.abort();
  const controller = new AbortController();
  searchController = controller;
  clearError();
  setStatus(`Searching for “${query}”…`);
  try {
    const json = await fetchJson(geocodingUrl(query), { signal: controller.signal });
    if (controller !== searchController) return;
    const checked = validateGeocoding(json);
    if (!checked.ok) throw new ApiError("bad-data", checked.error);
    if (!checked.places.length) {
      closeResults();
      setStatus(`No places found for “${query}”. Check the spelling or try a nearby larger town.`);
      return;
    }
    renderResults(checked.places);
    setStatus(`${checked.places.length} ${checked.places.length === 1 ? "place" : "places"} found. Use the arrow keys to choose.`);
  } catch (error) {
    if (controller !== searchController || error.kind === "aborted") return;
    closeResults();
    showError(error instanceof ApiError ? error : new ApiError("network", "Search failed."), () => runSearch(query));
  } finally {
    if (controller === searchController) searchController = null;
  }
}

els.input.addEventListener("input", () => {
  clearTimeout(debounceTimer);
  // Any edit makes a pending search and the listed results stale: drop them now,
  // not when the next debounced search starts.
  searchController?.abort();
  searchController = null;
  closeResults();
  const value = els.input.value;
  if (!normalizeQuery(value)) {
    setStatus("");
    return;
  }
  debounceTimer = window.setTimeout(() => runSearch(value), DEBOUNCE_MS);
});

els.input.addEventListener("keydown", (event) => {
  const open = !els.results.hidden && results.length > 0;
  if (event.key === "ArrowDown") {
    event.preventDefault();
    if (open) setActive(activeIndex + 1);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    if (open) setActive(activeIndex - 1);
  } else if (event.key === "Enter" && open && activeIndex >= 0) {
    event.preventDefault();
    selectResult(activeIndex);
  } else if (event.key === "Escape" && open) {
    event.preventDefault();
    closeResults();
  }
});

els.input.addEventListener("blur", () => {
  // Let a click on a result land before closing.
  window.setTimeout(() => {
    if (document.activeElement !== els.input) closeResults();
  }, 150);
});

els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!els.results.hidden && activeIndex >= 0) {
    selectResult(activeIndex);
    return;
  }
  runSearch(els.input.value);
});

// --- Geolocation -------------------------------------------------------------------------

const GEO_ERRORS = {
  1: "Location permission was denied. You can still search for a place by name.",
  2: "Your location could not be determined. Try searching by name instead.",
  3: "Finding your location took too long. Try again or search by name.",
};

els.locate.addEventListener("click", () => {
  clearError();
  if (!("geolocation" in navigator)) {
    setStatus("This browser cannot share its location. Search for a place by name instead.");
    return;
  }
  setStatus("Waiting for your location…");
  els.locate.disabled = true;
  navigator.geolocation.getCurrentPosition(
    (position) => {
      els.locate.disabled = false;
      const { latitude, longitude } = position.coords;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
        setStatus(GEO_ERRORS[2]);
        return;
      }
      const round = (n) => Math.round(n * 100) / 100;
      loadForecast({
        id: null,
        name: "Your location",
        admin1: null,
        country: null,
        countryCode: null,
        latitude: round(latitude),
        longitude: round(longitude),
        timezone: null,
        kind: "geo",
      });
    },
    (error) => {
      els.locate.disabled = false;
      setStatus(GEO_ERRORS[error.code] ?? GEO_ERRORS[2]);
    },
    { enableHighAccuracy: false, timeout: GEO_TIMEOUT_MS, maximumAge: 10 * 60 * 1000 },
  );
});

// --- Forecast ------------------------------------------------------------------------------

const cacheKey = (place) => `${place.latitude.toFixed(4)},${place.longitude.toFixed(4)}`;

async function loadForecast(place) {
  forecastController?.abort();
  clearError();
  const key = cacheKey(place);
  const cached = cache.get(key);
  if (cached && Date.now() - cached.fetchedAt < FORECAST_CACHE_MS) {
    show(place, cached.data, cached.fetchedAt);
    return;
  }
  const controller = new AbortController();
  forecastController = controller;
  setStatus(`Loading the forecast for ${place.name}…`);
  els.forecast.setAttribute("aria-busy", "true");
  try {
    const json = await fetchJson(forecastUrl(place.latitude, place.longitude), { signal: controller.signal });
    if (controller !== forecastController) return;
    const checked = validateForecast(json);
    if (!checked.ok) throw new ApiError("bad-data", checked.error);
    const fetchedAt = Date.now();
    cache.set(key, { data: checked.data, fetchedAt });
    show(place, checked.data, fetchedAt);
  } catch (error) {
    if (controller !== forecastController || error.kind === "aborted") return;
    showError(error instanceof ApiError ? error : new ApiError("network", "Loading failed."), () => loadForecast(place));
  } finally {
    if (controller === forecastController) {
      forecastController = null;
      els.forecast.removeAttribute("aria-busy");
    }
  }
}

function show(place, data, fetchedAt) {
  shown = { place, data, fetchedAt };
  recent = addRecent(recent, place);
  writeStorage(KEYS.recent, serializeRecent(recent));
  renderRecent();
  render();
  setStatus(`Showing the forecast for ${place.name}.`);
}

function text(el, value) {
  el.textContent = value;
}

function render() {
  if (!shown) return;
  const { place, data, fetchedAt } = shown;
  const { current, daily } = data;
  els.forecast.hidden = false;

  text(els.placeName, place.name);
  text(els.placeArea, placeArea(place));
  text(els.placeCoords, formatCoords(place.latitude, place.longitude));
  renderClock();
  text(els.placeZone, `${data.timezone}${data.abbreviation ? ` (${data.abbreviation})` : ""}, ${formatOffset(data.offset)}`);

  els.nowIcon.replaceChildren(createIcon(current.code, current.isDay, "icon icon-large"));
  text(els.nowTemp, formatTemp(current.temperature, units.temp));
  text(els.nowDesc, describeWeather(current.code));
  text(els.nowFeels, formatTemp(current.apparent, units.temp));
  text(els.nowHumidity, formatPercent(current.humidity));
  renderWind(current.windSpeed, current.windDirection);
  const minutes = current.interval ? Math.round(current.interval / 60) : null;
  text(els.nowPrecip, `${formatPrecip(current.precipitation)}${minutes ? ` in the last ${minutes} min` : ""}`);
  text(els.nowSunrise, daily.sunrise[0] ? clockOf(daily.sunrise[0]) : "None today");
  text(els.nowSunset, daily.sunset[0] ? clockOf(daily.sunset[0]) : "None today");
  const fetched = new Date(fetchedAt);
  const pad = (n) => String(n).padStart(2, "0");
  text(els.updated, `Updated at ${pad(fetched.getHours())}:${pad(fetched.getMinutes())} your time, with conditions for ${clockOf(current.time)} local time.`);

  const hours = nextHours(data.hourly, current.time, 24);
  renderChart(hours);
  text(els.summary, summarize(hours, units.temp));
  renderTable(hours);
  renderDays(daily);
}

function renderClock() {
  if (!shown) return;
  text(els.placeTime, localTimeAt(shown.data.timezone, shown.data.offset));
}

function renderWind(speed, direction) {
  els.nowWind.replaceChildren();
  // The arrow points where the wind blows to; the text says where it comes from.
  const svg = svgEl("svg", { viewBox: "0 0 24 24", class: "wind-arrow", "aria-hidden": "true", focusable: "false" });
  svgEl("path", { d: "M12 3 L17 13 L13 12 L13 21 L11 21 L11 12 L7 13 Z", transform: `rotate(${(direction + 180) % 360} 12 12)` }, svg);
  const label = document.createElement("span");
  label.textContent = `${formatWind(speed, units.wind)} from ${compass(direction)}`;
  label.title = `From the ${compassName(direction)} (${Math.round(direction)}°)`;
  els.nowWind.append(svg, label);
}

let chartHours = [];
let chartWidth = 0;

function renderChart(hours) {
  chartHours = hours;
  chartWidth = chartWidthFor(els.chart.clientWidth);
  const chart = buildChart(hours, units.temp, { width: chartWidth });
  const svg = svgEl("svg", {
    viewBox: `0 0 ${chart.width} ${chart.height}`,
    class: "chart-svg",
    role: "img",
    "aria-labelledby": "chart-title chart-desc",
    preserveAspectRatio: "xMidYMid meet",
  });
  const title = svgEl("title", { id: "chart-title" }, svg);
  title.textContent = "Temperature and precipitation for the next 24 hours";
  const desc = svgEl("desc", { id: "chart-desc" }, svg);
  desc.textContent = summarize(hours, units.temp);

  const grid = svgEl("g", { class: "grid" }, svg);
  for (const tick of chart.yTicks) {
    svgEl("line", { x1: chart.plot.left, x2: chart.plot.right, y1: tick.y, y2: tick.y }, grid);
    const label = svgEl("text", { x: chart.plot.left - 8, y: tick.y + 4, "text-anchor": "end", class: "axis" }, grid);
    label.textContent = tick.label;
  }
  for (const tick of chart.xTicks) {
    const label = svgEl("text", { x: tick.x, y: chart.height - 10, "text-anchor": "middle", class: "axis" }, grid);
    label.textContent = tick.label;
  }
  const precipLabel = svgEl("text", {
    x: chart.width - 2,
    y: chart.plot.bottom - (chart.plot.bottom - chart.plot.top) * 0.38 + 4,
    "text-anchor": "end",
    class: "axis axis-precip",
  }, grid);
  precipLabel.textContent = `${formatPrecip(chart.precipMax)}`;

  const bars = svgEl("g", { class: "bars" }, svg);
  chart.bars.forEach((bar, i) => {
    if (bar.height <= 0) return;
    const rect = svgEl("rect", { x: bar.x, y: bar.y, width: bar.width, height: bar.height, rx: 1.5 }, bars);
    const tip = svgEl("title", {}, rect);
    const prob = hours[i].probability;
    tip.textContent = `${clockOf(hours[i].time)}: ${formatPrecip(bar.value)}${prob === null ? "" : `, ${prob}% chance`}`;
  });

  svgEl("path", { d: chart.path, class: "temp-line" }, svg);
  const dots = svgEl("g", { class: "temp-dots" }, svg);
  chart.points.forEach((point, i) => {
    if (point.y === null) return;
    const dot = svgEl("circle", { cx: point.x, cy: point.y, r: 3 }, dots);
    const tip = svgEl("title", {}, dot);
    tip.textContent = `${clockOf(hours[i].time)}: ${formatTemp(hours[i].temperature, units.temp)}`;
  });
  els.chart.replaceChildren(svg);
}

function renderTable(hours) {
  const rows = hours.map((hour) => {
    const tr = document.createElement("tr");
    const cells = [
      clockOf(hour.time),
      hour.code === null ? "–" : describeWeather(hour.code),
      hour.temperature === null ? "–" : formatTemp(hour.temperature, units.temp),
      hour.precipitation === null ? "–" : formatPrecip(hour.precipitation),
      formatPercent(hour.probability ?? NaN),
    ];
    cells.forEach((value, i) => {
      const cell = document.createElement(i === 0 ? "th" : "td");
      if (i === 0) cell.scope = "row";
      cell.textContent = value;
      tr.append(cell);
    });
    return tr;
  });
  els.tableBody.replaceChildren(...rows);
}

function renderDays(daily) {
  const items = daily.time.map((date, i) => {
    const li = document.createElement("li");
    li.className = "day";
    const name = document.createElement("span");
    name.className = "day-name";
    name.textContent = i === 0 ? "Today" : formatDay(date);
    const iconWrap = document.createElement("span");
    iconWrap.className = "day-icon";
    if (daily.code[i] !== null) iconWrap.append(createIcon(daily.code[i], true, "icon icon-small"));
    const desc = document.createElement("span");
    desc.className = "day-desc";
    desc.textContent = daily.code[i] === null ? "–" : describeWeather(daily.code[i]);
    const temps = document.createElement("span");
    temps.className = "day-temps";
    const max = document.createElement("span");
    max.className = "day-max";
    max.textContent = daily.max[i] === null ? "–" : formatTemp(daily.max[i], units.temp, { withUnit: false });
    const min = document.createElement("span");
    min.className = "day-min";
    min.textContent = daily.min[i] === null ? "–" : formatTemp(daily.min[i], units.temp, { withUnit: false });
    const sr = document.createElement("span");
    sr.className = "visually-hidden";
    sr.textContent = "High and low: ";
    temps.append(sr, max, document.createTextNode(" / "), min);
    const precip = document.createElement("span");
    precip.className = "day-precip";
    const prob = daily.probability[i];
    precip.textContent = `${daily.precipitation[i] === null ? "–" : formatPrecip(daily.precipitation[i])}${prob === null ? "" : ` · ${prob}%`}`;
    li.append(name, iconWrap, desc, temps, precip);
    return li;
  });
  els.dayList.replaceChildren(...items);
}

// --- Recent places ------------------------------------------------------------------------------

function renderRecent() {
  els.recent.hidden = recent.length === 0;
  const items = recent.map((place) => {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chip";
    const area = placeArea(place);
    button.textContent = area ? `${place.name}, ${area}` : place.name;
    button.addEventListener("click", () => {
      els.input.value = place.kind === "geo" ? "" : place.name;
      loadForecast(place);
    });
    li.append(button);
    return li;
  });
  els.recentList.replaceChildren(...items);
}

els.recentClear.addEventListener("click", () => {
  recent = [];
  removeStorage(KEYS.recent);
  renderRecent();
  setStatus("Recent places cleared.");
  els.input.focus();
});

// --- Units ----------------------------------------------------------------------------------------

function syncUnitInputs() {
  for (const input of document.querySelectorAll('input[name="temp"]')) input.checked = input.value === units.temp;
  for (const input of document.querySelectorAll('input[name="wind"]')) input.checked = input.value === units.wind;
}

document.querySelector(".units").addEventListener("change", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  if (input.name === "temp") units = { ...units, temp: input.value };
  if (input.name === "wind") units = { ...units, wind: input.value };
  units = parseUnits(serializeUnits(units)); // re-validate
  writeStorage(KEYS.units, serializeUnits(units));
  render();
});

// Redraw the chart when its container changes size enough to need another layout.
new ResizeObserver(() => {
  if (!shown || els.forecast.hidden) return;
  if (chartWidthFor(els.chart.clientWidth) !== chartWidth) renderChart(chartHours);
}).observe(els.chart);

// --- Start ------------------------------------------------------------------------------------------

syncUnitInputs();
renderRecent();
window.setInterval(renderClock, 30_000);
if (recent.length) loadForecast(recent[0]);
