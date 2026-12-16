// World dashboard: DOM wiring, storage, the refresh scheduler and rendering.
// Fetched strings are only ever written with textContent or as attribute values; links
// come from validate.js, which accepts https only.

import { ApiError, cryptoUrl, fetchJson, geocodingUrl, newsUrl, normalizeQuery, quoteUrl, ratesUrl, weatherUrl } from "./api.js";
import * as F from "./format.js";
import { basePerUnit, convert, unitsPerBase } from "./fx.js";
import { UI, pickLang } from "./i18n.js";
import { icon } from "./icons.js";
import {
  COINS,
  ECB_CURRENCIES,
  KEYS,
  LIMITS,
  WIDGETS,
  addUnique,
  coinLabel,
  defaultSettings,
  isApiKey,
  isPlainObject,
  move,
  normalizeCoinId,
  normalizeStockSymbol,
  parseCache,
  parseLive,
  parseSettings,
  sameCity,
  serializeCache,
  serializeSettings,
} from "./storage.js";
import { dateKey, describeNow, formatOffsetDiff, formatUtcOffset, isDaytimeHour, localTimeZone, monthWeeks, msToNextSecond, utcDatePath, worldClock } from "./time.js";
import { MAX_NEWS, validateCrypto, validateGeocoding, validateNews, validateQuote, validateRates, validateWeather } from "./validate.js";
import { describeWeather, iconKind } from "./wmo.js";

const $ = (id) => document.getElementById(id);
const MIN = 60_000;
const SETTINGS_DEBOUNCE_MS = 1500;
// Each source has two gaps: `minGap` between a manual refresh and the request before it,
// `changeGap` between a request caused by a settings change and the request before it.
const NEWS_SHOWN = 8;

// --- Storage (every call may throw in a locked-down browser) ---------------------------------

const stores = { local: () => window.localStorage, session: () => window.sessionStorage };

function read(kind, key) {
  try {
    return stores[kind]().getItem(key);
  } catch {
    return null;
  }
}

function write(kind, key, value) {
  try {
    stores[kind]().setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function forget(kind, key) {
  try {
    stores[kind]().removeItem(key);
  } catch {
    // Nothing to do: the value cannot be read either.
  }
}

// --- State ---------------------------------------------------------------------------------

const state = {
  lang: pickLang(read("local", KEYS.lang), navigator.languages),
  settings: defaultSettings(),
  saveBlocked: false,
  live: parseLive(read("local", KEYS.live)),
  zone: localTimeZone(),
  online: navigator.onLine !== false,
  visible: document.visibilityState !== "hidden",
  apiKey: null,
  apiKeyWhere: null,
  clockTimer: 0,
  lastMinute: "",
  lastDay: "",
  lastAges: 0,
  convert: { amount: "100", from: null, to: null },
  notice: null,
};
const T = () => UI[state.lang];

// --- Data sources ----------------------------------------------------------------------------
// Each source: key() identifies the request (a change means "fetch again"), enabled() says
// whether there is anything to ask, fetch(signal) returns the raw JSON to keep (and cache),
// parse(raw) validates it into what the renderer needs.

const coordKey = (c) => `${c.lat.toFixed(4)},${c.lon.toFixed(4)}`;
const tomorrowUtc = () => {
  const { yyyy, mm, dd } = utcDatePath(Date.now() + 86_400_000);
  return `${yyyy}-${mm}-${dd}`;
};
const invalid = (error) => ({ ok: false, error });

async function fetchNews(lang, signal, now) {
  const json = await fetchJson(newsUrl(lang, now), { signal });
  const check = validateNews(json);
  if (!check.ok) throw new ApiError("bad-data", check.error);
  return { json, items: check.items };
}

const SOURCES = {
  news: {
    interval: 30 * MIN,
    minGap: 30_000,
    changeGap: 3000,
    key: () => `news|${state.lang}`,
    enabled: () => true,
    async fetch(signal) {
      const lang = state.lang;
      const now = Date.now();
      const first = await fetchNews(lang, signal, now);
      if (lang === "sv" && first.items.length === 0) {
        const en = await fetchNews("en", signal, now);
        return { lang: "en", fallback: true, news: en.json.news ?? [] };
      }
      return { lang, fallback: false, news: first.json.news ?? [] };
    },
    parse(raw) {
      if (!isPlainObject(raw) || (raw.lang !== "sv" && raw.lang !== "en") || typeof raw.fallback !== "boolean") return invalid("cache shape");
      const check = validateNews({ news: raw.news });
      return check.ok ? { ok: true, data: { lang: raw.lang, fallback: raw.fallback, items: check.items } } : check;
    },
  },
  weather: {
    interval: 15 * MIN,
    minGap: 30_000,
    changeGap: 3000,
    key: () => `weather|${state.settings.cities.map(coordKey).join(";")}`,
    enabled: () => state.settings.cities.length > 0,
    fetch: (signal) => fetchJson(weatherUrl(state.settings.cities), { signal }),
    parse(raw) {
      const cities = state.settings.cities;
      const check = validateWeather(raw, cities);
      if (!check.ok) return check;
      const byPlace = {};
      cities.forEach((city, i) => {
        byPlace[coordKey(city)] = check.places[i];
      });
      return { ok: true, data: byPlace };
    },
  },
  rates: {
    interval: 60 * MIN,
    minGap: 30_000,
    changeGap: 3000,
    key: () => `rates|${state.settings.base}`,
    enabled: () => true,
    fetch: (signal) => fetchJson(ratesUrl(state.settings.base), { signal }),
    parse: (raw) => {
      const check = validateRates(raw, state.settings.base, tomorrowUtc());
      return check.ok ? { ok: true, data: check } : check;
    },
  },
  crypto: {
    interval: 5 * MIN,
    minGap: 60_000,
    changeGap: 60_000,
    key: () => `crypto|${state.settings.base}|${state.settings.coins.join(",")}`,
    enabled: () => state.settings.coins.length > 0,
    fetch: (signal) => fetchJson(cryptoUrl(state.settings.coins, state.settings.base), { signal }),
    parse: (raw) => {
      const check = validateCrypto(raw, state.settings.coins, state.settings.base);
      return check.ok ? { ok: true, data: check.prices } : check;
    },
  },
  stocks: {
    interval: 5 * MIN,
    minGap: 30_000,
    changeGap: 15_000,
    key: () => `stocks|${state.settings.stocks.join(",")}|${state.apiKey ? "key" : "none"}`,
    enabled: () => state.settings.stocks.length > 0 && Boolean(state.apiKey),
    async fetch(signal) {
      const symbols = state.settings.stocks;
      const headers = { "X-Finnhub-Token": state.apiKey };
      const results = await Promise.allSettled(symbols.map((symbol) => fetchJson(quoteUrl(symbol), { signal, headers })));
      const quotes = {};
      let firstError = null;
      results.forEach((result, i) => {
        if (result.status === "fulfilled") quotes[symbols[i]] = result.value;
        else firstError ??= result.reason;
      });
      // A refused key or the rate limit concerns every symbol: report it as such.
      const fatal = results.find((r) => r.status === "rejected" && r.reason?.kind === "http" && [401, 403, 429].includes(r.reason.status));
      if (fatal) throw fatal.reason;
      if (Object.keys(quotes).length === 0 && firstError) throw firstError;
      return quotes;
    },
    parse(raw) {
      if (!isPlainObject(raw)) return invalid("quotes");
      const quotes = {};
      for (const symbol of state.settings.stocks) {
        if (!Object.hasOwn(raw, symbol)) {
          quotes[symbol] = { state: "failed" };
          continue;
        }
        const check = validateQuote(raw[symbol]);
        quotes[symbol] = !check.ok ? { state: "bad" } : check.quote ? { state: "ok", ...check.quote } : { state: "missing" };
      }
      return { ok: true, data: quotes };
    },
  },
};

const feeds = Object.fromEntries(
  WIDGETS.map((name) => [
    name,
    {
      name,
      status: "idle", // idle | loading | ok | error
      data: null,
      dataKey: null,
      fetchedAt: 0,
      error: null,
      controller: null,
      requestKey: null,
      nextAt: 0,
      lastAttempt: 0,
      failures: 0,
      note: "",
    },
  ]),
);

function canFetch(name) {
  return state.live && state.online && state.visible && state.settings.widgets[name] && SOURCES[name].enabled();
}

/** Data that belongs to the current settings (weather keeps per-place data across changes). */
function currentData(name) {
  const feed = feeds[name];
  if (!feed.data) return null;
  if (name === "weather") return feed.data;
  return feed.dataKey === SOURCES[name].key() ? feed.data : null;
}

function saveCache(name, key, raw, savedAt) {
  const text = serializeCache(key, raw, savedAt);
  if (text) write("local", KEYS.cache(name), text);
}

function loadCaches() {
  const now = Date.now();
  for (const name of WIDGETS) {
    const raw = read("local", KEYS.cache(name));
    if (raw === null) continue;
    const cached = parseCache(raw, now);
    if (!cached) {
      forget("local", KEYS.cache(name));
      continue;
    }
    const source = SOURCES[name];
    if (cached.key !== source.key()) continue;
    const parsed = source.parse(cached.body);
    if (!parsed.ok) {
      forget("local", KEYS.cache(name));
      continue;
    }
    const feed = feeds[name];
    Object.assign(feed, { data: parsed.data, dataKey: cached.key, fetchedAt: cached.savedAt, status: "ok", requestKey: cached.key, nextAt: cached.savedAt + source.interval });
  }
}

async function refresh(name) {
  const feed = feeds[name];
  const source = SOURCES[name];
  if (!canFetch(name)) {
    renderWidget(name);
    return;
  }
  feed.controller?.abort();
  const controller = new AbortController();
  feed.controller = controller;
  const key = source.key();
  feed.requestKey = key;
  feed.status = "loading";
  feed.lastAttempt = Date.now();
  feed.note = "";
  renderWidget(name);
  try {
    const raw = await source.fetch(controller.signal);
    if (controller.signal.aborted || key !== source.key()) return;
    const parsed = source.parse(raw);
    if (!parsed.ok) throw new ApiError("bad-data", parsed.error);
    const now = Date.now();
    Object.assign(feed, { data: parsed.data, dataKey: key, fetchedAt: now, error: null, status: "ok", failures: 0, nextAt: now + source.interval });
    saveCache(name, key, raw, now);
  } catch (error) {
    if (controller.signal.aborted && error?.kind !== "timeout") return;
    const err = error instanceof ApiError ? error : new ApiError("bad-data", "unexpected");
    feed.failures += 1;
    feed.error = err;
    feed.status = "error";
    // Back off: 1, 2, 4 ... minutes, never sooner than the provider asks or more often than the interval.
    let wait = Math.min(source.interval, MIN * 2 ** (feed.failures - 1));
    if (err.kind === "http" && err.status === 429) wait = Math.max(wait, source.interval, (err.retryAfterS ?? 0) * 1000);
    feed.nextAt = Date.now() + wait;
  } finally {
    if (feed.controller === controller) feed.controller = null;
    renderWidget(name);
  }
}

/** Fetch soon after a settings change, but never closer than changeGap to the last request. */
function refreshSoon(name) {
  const feed = feeds[name];
  feed.nextAt = Math.max(Date.now() + SETTINGS_DEBOUNCE_MS, feed.lastAttempt + SOURCES[name].changeGap);
  if (feed.controller) {
    feed.controller.abort();
    feed.controller = null;
    feed.status = feed.data ? "ok" : "idle";
  }
}

/** After any change: re-request every source whose request is no longer what was asked. */
function syncFeeds() {
  for (const name of WIDGETS) {
    const key = SOURCES[name].key();
    if (key !== feeds[name].requestKey) {
      feeds[name].requestKey = key;
      feeds[name].failures = 0;
      refreshSoon(name);
    }
  }
}

function checkDue() {
  const now = Date.now();
  for (const name of WIDGETS) {
    const feed = feeds[name];
    if (feed.status !== "loading" && now >= feed.nextAt && canFetch(name)) refresh(name);
  }
}

// --- The one timer: clocks every second, data checks and ages riding along -----------------------

function tick() {
  const now = Date.now();
  renderClock(now);
  checkDue();
  if (now - state.lastAges >= 15_000) {
    state.lastAges = now;
    for (const name of WIDGETS) renderMeta(name);
  }
  state.clockTimer = setTimeout(tick, msToNextSecond(Date.now()));
}

function startTimer() {
  clearTimeout(state.clockTimer);
  state.lastAges = 0;
  tick();
}

function stopTimer() {
  clearTimeout(state.clockTimer);
  state.clockTimer = 0;
}

// --- Small DOM helpers ---------------------------------------------------------------------------

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "text") node.textContent = value;
    else if (key === "className") node.className = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (key === "on") for (const [type, handler] of Object.entries(value)) node.addEventListener(type, handler);
    else if (value === true) node.setAttribute(key, "");
    else node.setAttribute(key, String(value));
  }
  for (const child of [].concat(children)) if (child !== null && child !== undefined && child !== false) node.append(child);
  return node;
}

function setText(node, text) {
  if (node && node.textContent !== text) node.textContent = text;
}

const hiddenText = (text) => el("span", { className: "visually-hidden", text });

// --- Clocks ----------------------------------------------------------------------------------------

const clockEls = {
  barTime: $("bar-time"),
  barDate: $("bar-date"),
  barWeek: $("bar-week"),
  time: $("t-time"),
  date: $("t-date"),
  week: $("t-week"),
  doy: $("t-doy"),
  zone: $("t-zone"),
  list: $("clock-list"),
};

function renderClock(now) {
  const t = T();
  const lang = state.lang;
  const zone = state.zone;
  const info = describeNow(now, zone);
  const time = F.clockTime(now, lang, zone, { seconds: true });
  setText(clockEls.barTime, time);
  setText(clockEls.barDate, F.shortDate(now, lang, zone));
  setText(clockEls.barWeek, t.weekShort(info.week));
  setText(clockEls.time, time);
  const p = info.parts;
  const iso = `${dateKey(p)}T${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}:${String(p.second).padStart(2, "0")}`;
  if (clockEls.time.getAttribute("datetime") !== iso) clockEls.time.setAttribute("datetime", iso);
  setText(clockEls.date, F.longDate(now, lang, zone));
  setText(clockEls.week, info.weekYear === p.year ? String(info.week) : `${info.week} (${info.weekYear})`);
  setText(clockEls.doy, t.dayOfYearValue(info.dayOfYear, info.daysInYear));
  setText(clockEls.zone, `${zone} (${formatUtcOffset(info.offset)})`);
  const day = `${dateKey(p)}|${lang}`;
  if (day !== state.lastDay) {
    state.lastDay = day;
    renderCalendar(now, info);
  }
  const minute = `${iso.slice(0, 16)}|${lang}|${state.settings.cities.map((c) => c.id).join(",")}`;
  if (minute !== state.lastMinute) {
    state.lastMinute = minute;
    renderWorldClocks(now);
  }
}

/** The current month with ISO week numbers; today and this week are marked. */
function renderCalendar(now, info) {
  const t = T();
  const lang = state.lang;
  const { year, month, day } = info.parts;
  const monthName = new Intl.DateTimeFormat(F.LOCALES[lang], { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(Date.UTC(year, month - 1, 1)));
  setText($("month-caption"), monthName);
  // 14 December 2026 was a Monday: name the weekdays from there.
  const weekdays = Array.from({ length: 7 }, (_, i) => F.weekdayName(Date.UTC(2026, 11, 14 + i, 12), lang, "UTC", "short"));
  $("month-head").replaceChildren(
    el("th", { scope: "col" }, el("abbr", { title: t.weekColumn, text: t.weekAbbr })),
    ...weekdays.map((name, i) => el("th", { scope: "col", "aria-label": F.weekdayName(Date.UTC(2026, 11, 14 + i, 12), lang, "UTC", "long"), text: name })),
  );
  $("month-body").replaceChildren(
    ...monthWeeks(year, month).map((week) =>
      el("tr", { className: week.week === info.week && week.weekYear === info.weekYear ? "this-week" : null }, [
        el("th", { scope: "row", text: String(week.week) }),
        ...week.days.map((d) => {
          const today = d.year === year && d.month === month && d.day === day;
          return el("td", { className: d.inMonth ? null : "out", "aria-current": today ? "date" : null }, el("span", { text: String(d.day) }));
        }),
      ]),
    ),
  );
}

function isDayAt(city, now, parts) {
  const weather = feeds.weather.data?.[coordKey(city)];
  // The weather's own day/night flag is good while the data is under an hour old.
  if (weather && now - feeds.weather.fetchedAt < 60 * MIN) return weather.current.isDay;
  return isDaytimeHour(parts.hour);
}

function renderWorldClocks(now = Date.now()) {
  const t = T();
  const lang = state.lang;
  const cities = state.settings.cities;
  if (!cities.length) {
    clockEls.list.replaceChildren(el("li", { className: "empty", text: t.noCities }));
    return;
  }
  const rows = cities.map((city) => {
    const clock = worldClock(now, city.tz, state.zone);
    const day = isDayAt(city, now, clock.parts);
    const country = F.regionName(city.cc, lang) ?? city.country;
    const diff = clock.diffMinutes === 0 ? t.sameAsYou : t.diffFromYou(formatOffsetDiff(clock.diffMinutes));
    return el("li", { className: "clock-row", dataset: { day: day ? "day" : "night" } }, [
      el("span", { className: "cr-icon" }, icon(day ? "clear" : "night", day ? t.day : t.night)),
      el("span", { className: "cr-place" }, [el("span", { className: "cr-name", text: city.name }), country ? el("span", { className: "cr-country", text: country }) : null]),
      el("span", { className: "cr-when" }, [
        el("time", { className: "cr-time", text: F.clockTime(now, lang, city.tz) }),
        el("span", { className: "cr-sub" }, [
          el("span", { className: "cr-day", text: F.weekdayName(now, lang, city.tz, "short") }),
          clock.dayShift ? el("span", { className: "cr-shift", title: t.dayShiftLong(clock.dayShift), text: t.dayShift(clock.dayShift) }) : null,
          el("span", { className: "cr-diff" }, [el("span", { "aria-hidden": "true", text: formatOffsetDiff(clock.diffMinutes) }), hiddenText(diff)]),
        ]),
      ]),
    ]);
  });
  clockEls.list.replaceChildren(...rows);
  // The weather tiles show each place's local time too.
  for (const node of document.querySelectorAll(".wx-local[data-tz]")) setText(node, t.localTime(F.clockTime(now, lang, node.dataset.tz)));
}

// --- Widgets: shared parts -------------------------------------------------------------------------

const cards = Object.fromEntries(WIDGETS.map((name) => [name, $(`w-${name}`)]));
const metaOf = (name) => cards[name].querySelector("[data-meta]");
const msgOf = (name) => cards[name].querySelector("[data-msg]");
const refreshOf = (name) => cards[name].querySelector("[data-refresh]");

function isStale(name) {
  const feed = feeds[name];
  return Boolean(feed.fetchedAt) && (Date.now() - feed.fetchedAt > SOURCES[name].interval * 1.5 || feed.status === "error" || !state.online);
}

function renderMeta(name) {
  const meta = metaOf(name);
  const feed = feeds[name];
  const data = currentData(name);
  if (!state.live || !data || !feed.fetchedAt || !state.settings.widgets[name]) {
    setText(meta, "");
    meta.classList.remove("is-stale");
    return;
  }
  const t = T();
  const time = F.clockTime(feed.fetchedAt, state.lang, state.zone);
  const ago = F.relativeAge(Date.now() - feed.fetchedAt, state.lang);
  const stale = isStale(name);
  setText(meta, !state.online ? t.offlineData(time, ago) : stale ? t.staleSince(time, ago) : t.updated(time, ago));
  meta.classList.toggle("is-stale", stale);
  cards[name].dataset.stale = String(stale);
}

function errorText(name, error) {
  const t = T();
  const provider = t.providers[name];
  if (error.kind === "http" && error.status === 429) return [t.errors.rateLimited(provider), t.errorHints.rateLimited];
  if (error.kind === "http" && name === "stocks" && (error.status === 401 || error.status === 403)) return [t.errors.auth(provider), t.errorHints.auth];
  if (error.kind === "http") return [t.errors.http(provider, error.status), t.errorHints.http];
  if (error.kind === "timeout") return [t.errors.timeout(provider), t.errorHints.timeout];
  if (error.kind === "bad-data") return [t.errors.badData(provider), t.errorHints.badData];
  return [t.errors.network(provider), t.errorHints.network];
}

function liveOnButton() {
  return el("button", { type: "button", className: "primary", text: T().liveOn, on: { click: turnLiveOn } });
}

function renderMsg(name) {
  const t = T();
  const feed = feeds[name];
  const msg = msgOf(name);
  const card = cards[name];
  const data = currentData(name);
  const parts = [];
  let kind = "";
  if (!state.live) {
    kind = "off";
    parts.push(el("p", { text: t.liveOff }), liveOnButton());
  } else if (feed.status === "error") {
    kind = "error";
    const [title, hint] = errorText(name, feed.error);
    parts.push(el("p", { className: "msg-title", text: title }), el("p", { className: "msg-hint", text: hint }));
    if (feed.nextAt > Date.now()) parts.push(el("p", { className: "msg-hint", text: t.nextTry(F.clockTime(feed.nextAt, state.lang, state.zone)) }));
    parts.push(
      el("button", {
        type: "button",
        className: "retry",
        text: t.retry,
        on: {
          click: () => {
            // The message is redrawn while loading: keep focus on the card's refresh button.
            refreshOf(name).focus();
            manualRefresh(name);
          },
        },
      }),
    );
  } else if (feed.status === "loading" && !data) {
    kind = "loading";
    parts.push(el("p", { className: "loading", text: t.loading }));
  } else if (!state.online && !data && SOURCES[name].enabled()) {
    kind = "offline";
    parts.push(el("p", { text: t.offline }));
  }
  if (feed.note) parts.push(el("p", { className: "msg-hint", text: feed.note }));
  msg.replaceChildren(...parts);
  msg.hidden = parts.length === 0;
  card.dataset.state = kind || (data ? "ok" : "empty");
  card.setAttribute("aria-busy", String(feed.status === "loading"));
  const button = refreshOf(name);
  button.disabled = !state.live || !SOURCES[name].enabled();
  button.setAttribute("aria-disabled", String(feed.status === "loading"));
  button.setAttribute("aria-label", t.refreshLabel(t[`${name}Title`]));
}

function manualRefresh(name) {
  const feed = feeds[name];
  if (feed.status === "loading" || !canFetch(name)) return;
  const wait = feed.lastAttempt + SOURCES[name].minGap - Date.now();
  if (wait > 0) {
    feed.note = T().waitSeconds(Math.ceil(wait / 1000));
    feed.nextAt = Math.min(feed.nextAt, feed.lastAttempt + SOURCES[name].minGap);
    renderMsg(name);
    return;
  }
  feed.failures = 0;
  refresh(name);
}

function renderWidget(name) {
  const card = cards[name];
  card.hidden = !state.settings.widgets[name];
  if (card.hidden) return;
  renderMeta(name);
  renderMsg(name);
  RENDER[name]();
}

function renderAllWidgets() {
  for (const name of WIDGETS) renderWidget(name);
}

// --- News -------------------------------------------------------------------------------------------

function renderNews() {
  const t = T();
  const list = $("news-list");
  const source = $("news-source");
  const data = state.live ? currentData("news") : null;
  if (!data) {
    list.replaceChildren();
    setText(source, "");
    return;
  }
  setText(source, data.fallback ? `${t.newsSource(data.lang)}. ${t.newsFallback}` : t.newsSource(data.lang));
  if (!data.items.length) {
    list.replaceChildren(el("li", { className: "empty", text: t.newsEmpty }));
    return;
  }
  list.replaceChildren(
    ...data.items.slice(0, NEWS_SHOWN).map((item) =>
      el("li", { className: "news-item", lang: data.lang }, [
        el("p", { className: "news-text", text: item.text }),
        item.links.length
          ? el("p", { className: "news-links" }, [
              el("span", { className: "news-read", lang: state.lang, text: t.newsRead }),
              ...item.links.map((link) => el("a", { href: link.url, rel: "noopener noreferrer", target: "_blank", text: link.title })),
            ])
          : null,
      ]),
    ),
  );
}

// --- Weather ------------------------------------------------------------------------------------------

function renderWeather() {
  const t = T();
  const lang = state.lang;
  const { temp, wind, cities } = state.settings;
  const list = $("weather-list");
  const data = state.live ? currentData("weather") : null;
  // The world clocks take day and night from the weather: redraw them on the next tick.
  state.lastMinute = "";
  if (!data) {
    list.replaceChildren();
    return;
  }
  if (!cities.length) {
    list.replaceChildren(el("li", { className: "empty", text: t.noCities }));
    return;
  }
  const now = Date.now();
  list.replaceChildren(
    ...cities.map((city) => {
      const w = data?.[coordKey(city)];
      const head = el("div", { className: "wx-top" }, [el("h3", { className: "wx-name", text: city.name }), el("span", { className: "wx-local", dataset: { tz: city.tz }, text: t.localTime(F.clockTime(now, lang, city.tz)) })]);
      if (!w) return el("li", { className: "wx-tile is-empty" }, [head, el("p", { className: "wx-extra", text: feeds.weather.status === "loading" ? t.loading : t.noWeather })]);
      const c = w.current;
      const description = describeWeather(c.code, lang);
      const today = w.days[0];
      const extra = [t.windText(F.wind(c.wind, wind, lang)), t.humidityText(F.percent(c.humidity, lang))];
      if (today && today.max !== null && today.min !== null) extra.unshift(t.maxMin(F.degrees(today.max, temp, lang), F.degrees(today.min, temp, lang)));
      return el("li", { className: "wx-tile" }, [
        head,
        el("div", { className: "wx-now" }, [icon(iconKind(c.code, c.isDay)), el("span", { className: "wx-temp", text: F.temperature(c.temp, temp, lang) }), el("span", { className: "wx-desc", text: description })]),
        el("p", { className: "wx-extra", text: extra.join(" · ") }),
        el(
          "ol",
          { className: "wx-days" },
          w.days.slice(1, 4).map((day) =>
            el("li", {}, [
              el("span", { className: "wd-name", text: F.calendarWeekday(day.date, lang) }),
              icon(iconKind(day.code, true), day.code === null ? "" : describeWeather(day.code, lang)),
              el("span", { className: "wd-temp", text: `${F.degrees(day.max, temp, lang)} / ${F.degrees(day.min, temp, lang)}` }),
            ]),
          ),
        ),
      ]);
    }),
  );
}

// --- Exchange rates and the converter --------------------------------------------------------------------

function currencyOptions(select, codes, selected) {
  const lang = state.lang;
  select.replaceChildren(...codes.map((code) => el("option", { value: code, selected: code === selected, text: `${code} – ${F.currencyName(code, lang)}` })));
  if (selected && codes.includes(selected)) select.value = selected;
}

function renderRates() {
  const t = T();
  const lang = state.lang;
  const { base, currencies } = state.settings;
  const data = state.live ? currentData("rates") : null;
  const list = $("rate-list");
  const form = $("converter");
  form.hidden = !state.live;
  if (!state.live) {
    list.replaceChildren();
    setText($("rates-date"), "");
    return;
  }
  // Converter: the base plus every currency the rates include (or the chosen ones until they arrive).
  const codes = [base, ...(data ? Object.keys(data.rates).sort() : currencies.filter((c) => c !== base))];
  const conv = state.convert;
  if (!conv.from || !codes.includes(conv.from)) conv.from = base;
  if (!conv.to || !codes.includes(conv.to) || conv.to === conv.from) conv.to = codes.find((c) => c !== conv.from) ?? base;
  currencyOptions($("fx-from"), codes, conv.from);
  currencyOptions($("fx-to"), codes, conv.to);
  updateConversion();

  if (!data) {
    list.replaceChildren();
    setText($("rates-date"), "");
    return;
  }
  const shown = currencies.filter((c) => c !== base);
  if (!shown.length) list.replaceChildren(el("li", { className: "empty", text: t.noCurrencies }));
  else
    list.replaceChildren(
      ...shown.map((code) => {
        const per = basePerUnit(code, base, data.rates);
        const main = el("span", { className: "row-main" }, [el("span", { className: "code", text: code }), el("span", { className: "name", text: F.currencyName(code, lang) })]);
        if (per === null) return el("li", { className: "row is-missing" }, [main, el("span", { className: "row-note", text: t.noEcbRate(code) })]);
        return el("li", { className: "row" }, [
          main,
          el("span", { className: "row-value" }, [el("span", { text: F.money(per, base, lang) }), hiddenText(` ${t.perUnit(code)}`)]),
          el("span", { className: "row-sub", text: t.rateOne(base, `${F.rate(unitsPerBase(code, base, data.rates), lang)} ${code}`) }),
        ]);
      }),
    );
  setText($("rates-date"), `${t.ratesPublished(F.calendarDate(data.date, lang))} ${t.ecbNote}`);
}

function updateConversion() {
  const t = T();
  const lang = state.lang;
  const out = $("fx-result");
  const error = $("fx-error");
  const data = currentData("rates");
  const conv = state.convert;
  const amount = F.parseAmount(conv.amount, lang);
  const input = $("fx-amount");
  if (amount === null) {
    setText(out, "");
    setText(error, t.invalidAmount);
    error.hidden = false;
    input.setAttribute("aria-invalid", "true");
    return;
  }
  error.hidden = true;
  input.removeAttribute("aria-invalid");
  if (!data) {
    setText(out, t.convertNeedsRates);
    return;
  }
  const value = convert(amount, conv.from, conv.to, data.base, data.rates);
  if (value === null) {
    setText(out, t.noEcbRate(conv.to));
    return;
  }
  setText(out, `${F.money(amount, conv.from, lang, { decimals: Math.min(2, F.currencyDigits(conv.from)) })} = ${F.money(value, conv.to, lang, { decimals: F.currencyDigits(conv.to) })}`);
}

$("fx-amount").addEventListener("input", (event) => {
  state.convert.amount = event.target.value;
  updateConversion();
});
$("fx-from").addEventListener("change", (event) => {
  state.convert.from = event.target.value;
  if (state.convert.to === state.convert.from) state.convert.to = null;
  renderRates();
});
$("fx-to").addEventListener("change", (event) => {
  state.convert.to = event.target.value;
  updateConversion();
});
$("fx-swap").addEventListener("click", () => {
  const { from, to } = state.convert;
  state.convert.from = to;
  state.convert.to = from;
  renderRates();
});
$("converter").addEventListener("submit", (event) => event.preventDefault());

// --- Crypto ------------------------------------------------------------------------------------------------

function changeSpan(value, text) {
  return el("span", { className: `row-change ${F.trend(value)}`, text });
}

function renderCrypto() {
  const t = T();
  const lang = state.lang;
  const { base, coins } = state.settings;
  const list = $("coin-list");
  setText($("crypto-note"), state.live && coins.length ? t.cryptoIn(base) : "");
  const data = state.live ? currentData("crypto") : null;
  if (!state.live) {
    list.replaceChildren();
    return;
  }
  if (!coins.length) {
    list.replaceChildren(el("li", { className: "empty", text: t.noCoins }));
    return;
  }
  if (!data) {
    list.replaceChildren();
    return;
  }
  list.replaceChildren(
    ...coins.map((id) => {
      const label = coinLabel(id);
      const main = el("span", { className: "row-main" }, [el("span", { className: "code", text: label.symbol }), el("span", { className: "name", text: label.name })]);
      const price = data[id];
      if (!price) return el("li", { className: "row is-missing" }, [main, el("span", { className: "row-note", text: t.noPrice(label.symbol, base) })]);
      return el("li", { className: "row" }, [
        main,
        el("span", { className: "row-value", text: F.money(price.price, base, lang) }),
        price.change === null ? null : changeSpan(price.change, t.change24h(F.percentChange(price.change, lang))),
      ]);
    }),
  );
}

// --- Stocks and the API key --------------------------------------------------------------------------------

function loadApiKey() {
  const local = read("local", KEYS.stockKey);
  const session = read("session", KEYS.stockKey);
  if (isApiKey(local)) {
    state.apiKey = local;
    state.apiKeyWhere = "local";
  } else if (isApiKey(session)) {
    state.apiKey = session;
    state.apiKeyWhere = "session";
  }
  // Anything unusable under the key's name is removed rather than kept.
  if (local !== null && !isApiKey(local)) forget("local", KEYS.stockKey);
  if (session !== null && !isApiKey(session)) forget("session", KEYS.stockKey);
}

function renderKeyBox() {
  const t = T();
  const hasKey = Boolean(state.apiKey);
  $("key-form").hidden = hasKey;
  $("key-intro").hidden = hasKey;
  $("key-status").hidden = !hasKey;
  setText($("key-where"), state.apiKeyWhere === "local" ? t.keyInLocal : t.keyInSession);
}

$("key-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $("key-input");
  const error = $("key-error");
  const value = input.value.trim();
  if (!isApiKey(value)) {
    setText(error, T().keyInvalid);
    error.hidden = false;
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }
  error.hidden = true;
  input.removeAttribute("aria-invalid");
  const remember = $("key-remember").checked;
  forget("local", KEYS.stockKey);
  forget("session", KEYS.stockKey);
  const where = remember ? "local" : "session";
  write(where, KEYS.stockKey, value);
  state.apiKey = value;
  state.apiKeyWhere = where;
  input.value = "";
  $("key-remember").checked = false;
  renderKeyBox();
  syncFeeds();
  renderWidget("stocks");
  $("key-remove").focus();
});

$("key-remove").addEventListener("click", () => {
  forget("local", KEYS.stockKey);
  forget("session", KEYS.stockKey);
  forget("local", KEYS.cache("stocks"));
  state.apiKey = null;
  state.apiKeyWhere = null;
  Object.assign(feeds.stocks, { data: null, dataKey: null, fetchedAt: 0, status: "idle", error: null });
  feeds.stocks.controller?.abort();
  syncFeeds();
  renderKeyBox();
  renderWidget("stocks");
  feeds.stocks.note = T().keyRemoved;
  renderMsg("stocks");
  $("key-input").focus();
});

function renderStocks() {
  const t = T();
  const lang = state.lang;
  const list = $("stock-list");
  renderKeyBox();
  const symbols = state.settings.stocks;
  $("stocks-note").hidden = !(state.live && state.apiKey && symbols.length);
  const data = state.live && state.apiKey ? currentData("stocks") : null;
  if (!state.apiKey || !state.live) {
    list.replaceChildren();
    return;
  }
  if (!symbols.length) {
    list.replaceChildren(el("li", { className: "empty", text: t.noStocks }));
    return;
  }
  if (!data) {
    list.replaceChildren();
    return;
  }
  const today = dateKey(describeNow(Date.now(), state.zone).parts);
  list.replaceChildren(
    ...symbols.map((symbol) => {
      const q = data[symbol];
      const main = el("span", { className: "row-main" }, [el("span", { className: "code", text: symbol })]);
      if (!q || q.state !== "ok") {
        const note = q?.state === "missing" ? t.noQuote(symbol) : t.quoteFailed(symbol);
        return el("li", { className: "row is-missing" }, [main, el("span", { className: "row-note", text: note })]);
      }
      const when = dateKey(describeNow(q.time, state.zone).parts) === today ? F.clockTime(q.time, lang, state.zone) : `${F.shortDate(q.time, lang, state.zone)} ${F.clockTime(q.time, lang, state.zone)}`;
      const change = q.change === null ? null : `${q.change > 0 ? "+" : ""}${F.num(q.change, lang, { min: 2, max: 2 })}${q.changePct === null ? "" : ` (${F.percentChange(q.changePct, lang)})`}`;
      main.append(el("span", { className: "name", text: t.lastTrade(when) }));
      return el("li", { className: "row" }, [main, el("span", { className: "row-value", text: F.num(q.price, lang, { min: 2, max: 2 }) }), change ? changeSpan(q.change, change) : null]);
    }),
  );
}

const RENDER = { news: renderNews, weather: renderWeather, rates: renderRates, crypto: renderCrypto, stocks: renderStocks };

// --- Live data on/off, online/offline, visibility -------------------------------------------------------------

function setLive(on) {
  state.live = on;
  write("local", KEYS.live, on ? "on" : "off");
  $("live-banner").hidden = on;
  if (!on) for (const feed of Object.values(feeds)) feed.controller?.abort();
  if (on) for (const feed of Object.values(feeds)) if (feed.status === "loading") feed.status = feed.data ? "ok" : "idle";
  renderAllWidgets();
  renderSettingsIfOpen();
  if (on) checkDue();
}

function turnLiveOn() {
  setLive(true);
  $("main").focus({ preventScroll: true });
}

$("live-on").addEventListener("click", turnLiveOn);

function setOnline(online) {
  state.online = online;
  $("offline").hidden = online;
  renderAllWidgets();
  if (online) checkDue();
}

window.addEventListener("online", () => setOnline(true));
window.addEventListener("offline", () => setOnline(false));

document.addEventListener("visibilitychange", () => {
  state.visible = document.visibilityState !== "hidden";
  if (state.visible) startTimer();
  else stopTimer();
});

for (const name of WIDGETS) refreshOf(name).addEventListener("click", () => manualRefresh(name));

// --- Language -------------------------------------------------------------------------------------------------

function applyStaticText() {
  const t = T();
  document.documentElement.lang = state.lang;
  document.title = t.docTitle;
  for (const node of document.querySelectorAll("[data-i18n]")) {
    const value = t[node.dataset.i18n];
    if (typeof value === "string") node.textContent = value;
  }
  for (const node of document.querySelectorAll("[data-i18n-label]")) {
    const value = t[node.dataset.i18nLabel];
    if (typeof value === "string") node.setAttribute("aria-label", value);
  }
  for (const node of document.querySelectorAll("[data-lang-block]")) node.hidden = node.dataset.langBlock !== state.lang;
  for (const button of document.querySelectorAll("[data-lang]")) button.setAttribute("aria-pressed", String(button.dataset.lang === state.lang));
  setText($("cities-hint"), t.citiesHint(LIMITS.cities));
  setText($("currencies-hint"), t.currenciesHint(LIMITS.currencies));
  setText($("coins-hint"), t.coinsHint(LIMITS.coins));
  setText($("stocks-hint"), t.stocksHint(LIMITS.stocks));
  if (state.notice) setText($("storage-notice"), textOf(t[state.notice.key], state.notice.args));
}

function setLang(lang) {
  if (lang === state.lang || !UI[lang]) return;
  state.lang = lang;
  write("local", KEYS.lang, lang);
  applyStaticText();
  state.lastMinute = "";
  state.lastDay = "";
  renderClock(Date.now());
  syncFeeds();
  renderAllWidgets();
  renderSettingsIfOpen();
}

for (const button of document.querySelectorAll("[data-lang]")) button.addEventListener("click", () => setLang(button.dataset.lang));

// --- Settings: load and save ----------------------------------------------------------------------------------

const textOf = (value, args = []) => (typeof value === "function" ? value(...args) : value);

function showNotice(key, ...args) {
  state.notice = { key, args };
  const node = $("storage-notice");
  node.textContent = textOf(T()[key], args);
  node.hidden = false;
}

function loadSettings() {
  const raw = read("local", KEYS.settings);
  const result = parseSettings(raw);
  state.settings = result.settings;
  if (result.status === "corrupt" || result.status === "partial") {
    const backupKey = `${KEYS.backup}-${Date.now()}`;
    if (write("local", backupKey, raw)) {
      if (result.status === "corrupt") showNotice("storageCorrupt", backupKey);
      else showNotice("storagePartial", result.dropped, backupKey);
      saveSettings();
    } else {
      // Without a backup the original must not be overwritten.
      state.saveBlocked = true;
      showNotice("storageBlocked");
    }
  }
}

function saveSettings() {
  if (state.saveBlocked) return;
  if (!write("local", KEYS.settings, serializeSettings(state.settings))) {
    state.saveBlocked = true;
    showNotice("storageBlocked");
  }
}

/** Applies a settings change everywhere: storage, widgets, clocks and feeds. */
function changed() {
  saveSettings();
  state.lastMinute = "";
  renderClock(Date.now());
  syncFeeds();
  renderAllWidgets();
  renderSettings();
}

// --- Settings dialog --------------------------------------------------------------------------------------------

const dialog = $("settings");

function announce(text) {
  const status = $("settings-status");
  status.textContent = "";
  // A fresh text node makes screen readers announce the same message twice in a row too.
  requestAnimationFrame(() => {
    status.textContent = text;
  });
}

function renderSettingsIfOpen() {
  if (dialog.open) renderSettings();
}

/**
 * An editable list: each row has the label and buttons to move it up or down or remove it.
 * `focus` = { index, action } puts focus back on the button the person used.
 */
function editList(listEl, items, labelOf, onChange, focus = null) {
  const t = T();
  if (!items.length) {
    listEl.replaceChildren(el("li", { className: "empty", text: t.emptyList }));
    return;
  }
  const rows = items.map((item, i) => {
    const { name, detail } = labelOf(item);
    const button = (action, text, disabled, handler) =>
      el("button", { type: "button", className: `icon-btn ${action}`, "aria-label": text, title: text, disabled, dataset: { action, index: String(i) }, on: { click: handler } }, [buttonIcon(action)]);
    return el("li", {}, [
      el("span", { className: "edit-label" }, [el("span", { className: "edit-name", text: name }), detail ? el("span", { className: "edit-detail", text: detail }) : null]),
      el("span", { className: "edit-actions" }, [
        button("up", t.moveUp(name), i === 0, () => onChange(move(items, i, -1), { index: i - 1, action: i - 1 === 0 ? "down" : "up" }, t.moved(name, i))),
        button("down", t.moveDown(name), i === items.length - 1, () => onChange(move(items, i, 1), { index: i + 1, action: i + 1 === items.length - 1 ? "up" : "down" }, t.moved(name, i + 2))),
        button("remove", t.remove(name), false, () => onChange(items.filter((_, j) => j !== i), { index: Math.min(i, items.length - 2), action: "remove" }, t.removed(name))),
      ]),
    ]);
  });
  listEl.replaceChildren(...rows);
  if (focus) {
    const target = listEl.querySelector(`button[data-index="${focus.index}"][data-action="${focus.action}"]`);
    if (target && !target.disabled) target.focus();
  }
}

function buttonIcon(action) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.setAttribute("class", "icon");
  const path = document.createElementNS(NS, "path");
  path.setAttribute("d", action === "up" ? "M6 15l6-6 6 6" : action === "down" ? "M6 9l6 6 6-6" : "M6 6l12 12M18 6 6 18");
  svg.append(path);
  return svg;
}

const settingsFocus = { cities: null, currencies: null, coins: null, stocks: null };

function updateList(field, next, focus, message, fallbackFocus) {
  state.settings = { ...state.settings, [field]: next };
  settingsFocus[field] = focus;
  changed();
  announce(message);
  if (!next.length) fallbackFocus?.focus();
}

function renderSettings() {
  const t = T();
  const lang = state.lang;
  const s = state.settings;

  editList(
    $("city-list"),
    s.cities,
    (c) => ({ name: c.name, detail: F.regionName(c.cc, lang) ?? c.country }),
    (next, focus, message) => updateList("cities", next, focus, message, $("city-input")),
    settingsFocus.cities,
  );
  editList(
    $("currency-list"),
    s.currencies,
    (code) => ({ name: code, detail: F.currencyName(code, lang) }),
    (next, focus, message) => updateList("currencies", next, focus, message, $("currency-select")),
    settingsFocus.currencies,
  );
  editList(
    $("coin-edit-list"),
    s.coins,
    (id) => {
      const label = coinLabel(id);
      return { name: label.symbol, detail: label.name };
    },
    (next, focus, message) => updateList("coins", next, focus, message, $("coin-select")),
    settingsFocus.coins,
  );
  editList(
    $("stock-edit-list"),
    s.stocks,
    (symbol) => ({ name: symbol, detail: "" }),
    (next, focus, message) => updateList("stocks", next, focus, message, $("stock-input")),
    settingsFocus.stocks,
  );
  for (const key of Object.keys(settingsFocus)) settingsFocus[key] = null;

  currencyOptions($("base-select"), ECB_CURRENCIES, s.base);
  const addable = ECB_CURRENCIES.filter((c) => c !== s.base && !s.currencies.includes(c));
  currencyOptions($("currency-select"), addable, $("currency-select").value);
  const coinChoices = Object.keys(COINS).filter((id) => !s.coins.includes(id));
  const coinSelect = $("coin-select");
  const keepCoin = coinSelect.value;
  coinSelect.replaceChildren(...coinChoices.map((id) => el("option", { value: id, selected: id === keepCoin, text: `${COINS[id].symbol} – ${COINS[id].name}` })));

  for (const input of document.querySelectorAll("input[name=temp]")) input.checked = input.value === s.temp;
  for (const input of document.querySelectorAll("input[name=wind]")) input.checked = input.value === s.wind;
  $("widget-checks").replaceChildren(
    ...WIDGETS.map((name) =>
      el("label", { className: "check", for: `widget-${name}` }, [
        el("input", { type: "checkbox", id: `widget-${name}`, checked: s.widgets[name], on: { change: (event) => setWidget(name, event.target.checked) } }),
        el("span", { text: ` ${t.widgetNames[name]}` }),
      ]),
    ),
  );
  $("live-toggle").checked = state.live;
}

function setWidget(name, on) {
  state.settings = { ...state.settings, widgets: { ...state.settings.widgets, [name]: on } };
  changed();
  $(`widget-${name}`)?.focus();
}

function fieldMessage(id, text) {
  setText($(id), text);
}

$("open-settings").addEventListener("click", () => {
  renderSettings();
  dialog.showModal();
});
$("settings-close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (event) => {
  // A click on the backdrop (the dialog element itself, outside its content) closes it.
  if (event.target === dialog) dialog.close();
});
dialog.addEventListener("close", () => {
  $("city-results").replaceChildren();
  fieldMessage("city-msg", "");
  $("reset-confirm").hidden = true;
  $("reset").hidden = false;
});

// Cities: search and add.
let searchController = null;

$("city-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const t = T();
  const query = normalizeQuery($("city-input").value);
  const results = $("city-results");
  if (!query) {
    fieldMessage("city-msg", t.citySearchHint);
    return;
  }
  searchController?.abort();
  const controller = new AbortController();
  searchController = controller;
  fieldMessage("city-msg", t.searching);
  results.replaceChildren();
  try {
    const json = await fetchJson(geocodingUrl(query, state.lang), { signal: controller.signal });
    const check = validateGeocoding(json);
    if (!check.ok) throw new ApiError("bad-data", check.error);
    if (searchController !== controller) return;
    if (!check.places.length) {
      fieldMessage("city-msg", t.noResults);
      return;
    }
    fieldMessage("city-msg", "");
    results.replaceChildren(
      ...check.places.map((place) => {
        const detail = [place.area, F.regionName(place.cc, state.lang) ?? place.country].filter(Boolean).join(", ");
        const label = detail ? `${place.name}, ${detail}` : place.name;
        return el("li", {}, [el("button", { type: "button", className: "result", text: label, "aria-label": t.addPlace(label), on: { click: () => addCity(place) } })]);
      }),
    );
  } catch (error) {
    if (error?.kind === "aborted") return;
    fieldMessage("city-msg", errorText("geocoding", error instanceof ApiError ? error : new ApiError("network", "network")).join(" "));
  }
});

function addCity(place) {
  const t = T();
  const city = { id: place.id, name: place.name, country: place.country, cc: place.cc, lat: place.lat, lon: place.lon, tz: place.tz };
  const result = addUnique(state.settings.cities, city, LIMITS.cities, sameCity);
  if (!result.added) {
    fieldMessage("city-msg", result.reason === "full" ? t.listFull(LIMITS.cities) : t.alreadyAdded(city.name));
    return;
  }
  $("city-results").replaceChildren();
  $("city-input").value = "";
  state.settings = { ...state.settings, cities: result.list };
  changed();
  fieldMessage("city-msg", t.added(city.name));
  $("city-input").focus();
}

// Currencies.
$("base-select").addEventListener("change", (event) => {
  const base = event.target.value;
  if (!ECB_CURRENCIES.includes(base)) return;
  const old = state.settings.base;
  const currencies = [old, ...state.settings.currencies.filter((c) => c !== base && c !== old)].slice(0, LIMITS.currencies);
  state.settings = { ...state.settings, base, currencies };
  state.convert.from = null;
  state.convert.to = null;
  changed();
  $("base-select").focus();
});

$("currency-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const t = T();
  const code = $("currency-select").value;
  if (!ECB_CURRENCIES.includes(code)) return;
  const result = addUnique(state.settings.currencies, code, LIMITS.currencies);
  if (!result.added) {
    fieldMessage("currency-msg", result.reason === "full" ? t.listFull(LIMITS.currencies) : t.alreadyAdded(code));
    return;
  }
  state.settings = { ...state.settings, currencies: result.list };
  changed();
  fieldMessage("currency-msg", t.added(code));
  $("currency-select").focus();
});

// Coins.
function addCoin(id, inputToClear) {
  const t = T();
  const label = coinLabel(id).symbol;
  const result = addUnique(state.settings.coins, id, LIMITS.coins);
  if (!result.added) {
    fieldMessage("coin-msg", result.reason === "full" ? t.listFull(LIMITS.coins) : t.alreadyAdded(label));
    return;
  }
  state.settings = { ...state.settings, coins: result.list };
  if (inputToClear) inputToClear.value = "";
  changed();
  fieldMessage("coin-msg", t.added(label));
}

$("coin-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const id = $("coin-select").value;
  if (Object.hasOwn(COINS, id)) addCoin(id, null);
  $("coin-select").focus();
});

$("coin-custom-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $("coin-custom");
  const id = normalizeCoinId(input.value);
  if (!id) {
    fieldMessage("coin-msg", T().invalidCoin);
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }
  input.removeAttribute("aria-invalid");
  addCoin(id, input);
  input.focus();
});

// Stocks.
$("stock-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const t = T();
  const input = $("stock-input");
  const symbol = normalizeStockSymbol(input.value);
  if (!symbol) {
    fieldMessage("stock-msg", t.invalidSymbol);
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }
  input.removeAttribute("aria-invalid");
  const result = addUnique(state.settings.stocks, symbol, LIMITS.stocks);
  if (!result.added) {
    fieldMessage("stock-msg", result.reason === "full" ? t.listFull(LIMITS.stocks) : t.alreadyAdded(symbol));
    input.focus();
    return;
  }
  state.settings = { ...state.settings, stocks: result.list };
  input.value = "";
  changed();
  fieldMessage("stock-msg", t.added(symbol));
  input.focus();
});

// Units, live data and reset.
for (const input of document.querySelectorAll("input[name=temp]")) {
  input.addEventListener("change", () => {
    state.settings = { ...state.settings, temp: input.value === "f" ? "f" : "c" };
    changed();
  });
}
for (const input of document.querySelectorAll("input[name=wind]")) {
  input.addEventListener("change", () => {
    state.settings = { ...state.settings, wind: ["kmh", "ms", "mph"].includes(input.value) ? input.value : "kmh" };
    changed();
  });
}
$("live-toggle").addEventListener("change", (event) => setLive(event.target.checked));

$("reset").addEventListener("click", () => {
  $("reset").hidden = true;
  $("reset-confirm").hidden = false;
  $("reset-no").focus();
});
$("reset-no").addEventListener("click", () => {
  $("reset-confirm").hidden = true;
  $("reset").hidden = false;
  $("reset").focus();
});
$("reset-yes").addEventListener("click", () => {
  state.settings = defaultSettings();
  state.convert = { amount: state.convert.amount, from: null, to: null };
  $("reset-confirm").hidden = true;
  $("reset").hidden = false;
  changed();
  announce(T().resetDone);
  $("reset").focus();
});

// --- Start -------------------------------------------------------------------------------------------------------

function start() {
  loadSettings();
  loadApiKey();
  loadCaches();
  applyStaticText();
  $("live-banner").hidden = state.live;
  $("offline").hidden = state.online;
  $("fx-amount").value = state.convert.amount;
  for (const name of WIDGETS) feeds[name].requestKey ??= SOURCES[name].key();
  renderAllWidgets();
  if (state.visible) startTimer();
  else renderClock(Date.now());
  document.documentElement.dataset.ready = "true";
}

start();
