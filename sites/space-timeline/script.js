/* Rymdens tidslinje: renders SPACE_EVENTS (data.js) as a filterable timeline grouped by era, with a decade jump bar
   and a few "right now" figures counted from today's date. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;

const CATS = {
  crew:    { icon: "👩‍🚀", sv: "Människor och djur", en: "People and animals" },
  robot:   { icon: "🛰️", sv: "Satelliter och sonder", en: "Satellites and probes" },
  station: { icon: "🏠", sv: "Rymdstationer", en: "Space stations" },
  science: { icon: "🔭", sv: "Teleskop och upptäckter", en: "Telescopes and discoveries" },
  tech:    { icon: "🚀", sv: "Raketer och milstolpar", en: "Rockets and milestones" }
};
const WHO = {
  us: ["USA", "USA"], su: ["Sovjetunionen", "Soviet Union"], ru: ["Ryssland", "Russia"], de: ["Tyskland", "Germany"],
  eu: ["Europa (ESA)", "Europe (ESA)"], cn: ["Kina", "China"], jp: ["Japan", "Japan"], in: ["Indien", "India"],
  ca: ["Kanada", "Canada"], ch: ["Schweiz", "Switzerland"], se: ["Sverige", "Sweden"], int: ["Internationellt", "International"],
  co: ["Privata företag", "Private companies"]
};
const ERAS = [
  { to: 1956, sv: ["Drömmar och raketer", "Innan det fanns satelliter räknade pionjärer på hur man skulle ta sig ut, och krigets raketer nådde rymden för första gången."],
              en: ["Dreams and rockets", "Before there were satellites, pioneers worked out how to get there, and wartime rockets reached space for the first time."] },
  { to: 1972, sv: ["Kapplöpningen till månen", "Sovjetunionen och USA tävlar om att vara först – från Sputnik till de sista stegen på månen."],
              en: ["The race to the Moon", "The Soviet Union and the US compete to be first – from Sputnik to the last steps on the Moon."] },
  { to: 1999, sv: ["Stationer, skyttlar och sonder", "Människor lär sig bo i rymden, och robotar besöker alla planeter i solsystemet."],
              en: ["Stations, shuttles and probes", "People learn to live in space, and robots visit every planet in the solar system."] },
  { to: 2014, sv: ["Alltid någon där uppe", "Med ISS bor det människor i rymden hela tiden, och nya länder och företag tar sig ut."],
              en: ["Always someone up there", "With the ISS there are always people living in space, and new countries and companies get there."] },
  { to: 9999, sv: ["Den nya rymdåldern", "Raketer landar och flyger igen, privata landare når månen och människor reser runt månen på nytt."],
              en: ["The new space age", "Rockets land and fly again, private landers reach the Moon and people travel around the Moon once more."] }
];
const REL = {
  "satellite-tracker": ["Satelliter just nu", "Satellites right now"], "solar-system": ["Solsystemet i 3D", "The solar system in 3D"],
  "planet-weather": ["Vädret på Mars", "Weather on Mars"], "exoplanet-explorer": ["Utforska exoplaneter", "Explore exoplanets"],
  "iss-tracker": ["Var är ISS nu?", "Where is the ISS now?"], "space-launches": ["Kommande uppskjutningar", "Upcoming launches"]
};

const D = {
  sv: { title: "Rymdens tidslinje", h: "Rymdens tidslinje", back: "← Alla sidor", h1: "Rymdens tidslinje",
    lead: "Från de första raketerna till i dag: alla stora steg ut i rymden, de första gångerna, olyckorna och Sveriges egen väg dit. Filtrera, sök eller hoppa till ett årtionde.",
    fH: "Filtrera tidslinjen", qL: "Sök", qP: "t.ex. Mars, Voyager, Sverige", whoL: "Land eller aktör", whoAll: "Alla", catL: "Visa:",
    seL: "Bara Sverige i rymden", firstL: "Bara ”för första gången”", reset: "Visa allt", decA: "Hoppa till årtionde",
    count: "Visar alla {n} händelser.", countF: "Visar {n} av {m} händelser.", none: "Inga händelser matchar filtret.",
    decade: "{d}-talet, {n} händelser", decade1: "{d}-talet, 1 händelse",
    first: "★ Först", sad: "Till minne", se: "Sverige", rel: "{x} →", link: "Länk till händelsen",
    today: "I dag", nowY: "i dag", todayT: "Tidslinjen sträcker sig till {d}. Här tar historien vid.",
    n1: "år sedan Sputnik 1", n2: "dagar i följd med människor i rymden", n2s: "sedan 2 november 2000", n3: "år sedan någon gick på månen",
    n4: "har rest till månen", n4v: "28", n4s: "12 har gått på den", n5: "händelser från {a} till {b}",
    nH: "Härnäst", nNote: "Planer enligt rymdorganisationerna i december 2026. Datum flyttas ofta.",
    aH: "Om tidslinjen",
    a1: "Tidslinjen tar med de händelser som öppnade nya vägar: första gången något gjordes, stora upptäckter, olyckorna som förändrade rymdfarten och de svenska milstegen. Den kan inte ta med allt – det har skjutits upp tusentals satelliter och hundratals sonder.",
    a2: "Datum anges som de brukar anges där händelsen skedde. Händelserna från 2025 och 2026 är kontrollerade mot NASA, ESA, JAXA och nyhetsrapporter. Siffrorna högst upp räknas fram från dagens datum.",
    upd: "Senast uppdaterad {d}." },
  en: { title: "Space timeline", h: "Space timeline", back: "← All sites", h1: "Space timeline",
    lead: "From the first rockets to today: every big step into space, the first times, the accidents and Sweden's own path there. Filter, search or jump to a decade.",
    fH: "Filter the timeline", qL: "Search", qP: "e.g. Mars, Voyager, Sweden", whoL: "Country or organisation", whoAll: "All", catL: "Show:",
    seL: "Only Sweden in space", firstL: "Only “first time ever”", reset: "Show everything", decA: "Jump to decade",
    count: "Showing all {n} events.", countF: "Showing {n} of {m} events.", none: "No events match the filter.",
    decade: "The {d}s, {n} events", decade1: "The {d}s, 1 event",
    first: "★ First", sad: "In memoriam", se: "Sweden", rel: "{x} →", link: "Link to this event",
    today: "Today", nowY: "today", todayT: "The timeline runs to {d}. This is where history picks up.",
    n1: "years since Sputnik 1", n2: "days in a row with people in space", n2s: "since 2 November 2000", n3: "years since anyone walked on the Moon",
    n4: "have travelled to the Moon", n4v: "28", n4s: "12 have walked on it", n5: "events from {a} to {b}",
    nH: "Coming up", nNote: "Plans according to the space agencies in December 2026. Dates often slip.",
    aH: "About the timeline",
    a1: "The timeline includes the events that opened new paths: the first time something was done, major discoveries, the accidents that changed spaceflight and the Swedish milestones. It cannot include everything – thousands of satellites and hundreds of probes have been launched.",
    a2: "Dates are given as they are usually given where the event happened. The events from 2025 and 2026 have been checked against NASA, ESA, JAXA and news reports. The figures at the top are counted from today's date.",
    upd: "Last updated {d}." }
};

const EV = window.SPACE_EVENTS.map((e, i) => {
  const parts = e.d.split("-").map(Number), y = parts[0];
  const prec = parts.length; // 1 = year, 2 = month, 3 = day
  const date = new Date(Date.UTC(y, (parts[1] || (prec === 1 ? 7 : 1)) - 1, parts[2] || (prec === 3 ? 1 : 15), 12));
  return Object.assign({}, e, { i, y, prec, date, who: e.w.split(","), id: "e-" + e.d });
});
// make ids unique (two events on the same date get -2, -3 …)
const seen = {}; EV.forEach(e => { seen[e.id] = (seen[e.id] || 0) + 1; if (seen[e.id] > 1) e.id += "-" + seen[e.id]; });

const st = { q: "", who: "", cats: new Set(Object.keys(CATS)), se: false, first: false };
const L = () => KIT.lang === "en" ? "en" : "sv", loc = () => L() === "sv" ? "sv-SE" : "en-GB";
const fold = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const nf = n => n.toLocaleString(loc());

function fmtDate(e) {
  const o = e.prec === 1 ? { year: "numeric" } : e.prec === 2 ? { year: "numeric", month: "long" } : { year: "numeric", month: "long", day: "numeric" };
  return new Intl.DateTimeFormat(loc(), Object.assign({ timeZone: "UTC" }, o)).format(e.date);
}
function ago(e, now) {
  const rtf = new Intl.RelativeTimeFormat(loc(), { numeric: "auto" });
  let months = (now.getUTCFullYear() - e.date.getUTCFullYear()) * 12 + now.getUTCMonth() - e.date.getUTCMonth();
  if (now.getUTCDate() < e.date.getUTCDate()) months--;
  if (e.prec === 1) return rtf.format(-(now.getUTCFullYear() - e.y), "year");
  if (months >= 12) return rtf.format(-Math.floor(months / 12), "year");
  if (months >= 1 && e.prec >= 2) return rtf.format(-months, "month");
  if (e.prec === 2) return rtf.format(0, "month");
  return rtf.format(-Math.max(0, Math.round((now - e.date) / 864e5)), "day");
}
function hl(text) { // escape, then mark search hits
  if (!st.q) return E(text);
  const f = fold(text), q = fold(st.q); let out = "", pos = 0, k;
  while ((k = f.indexOf(q, pos)) !== -1) { out += E(text.slice(pos, k)) + "<mark>" + E(text.slice(k, k + q.length)) + "</mark>"; pos = k + q.length; }
  return out + E(text.slice(pos));
}
function match(e) {
  if (!st.cats.has(e.c)) return false;
  if (st.who && !e.who.includes(st.who)) return false;
  if (st.se && !e.se) return false;
  if (st.first && !e.f) return false;
  if (st.q) { const q = fold(st.q), l = e[L()]; const hay = fold(l[0] + " " + l[1] + " " + e.who.map(w => WHO[w][L() === "sv" ? 0 : 1]).join(" ") + " " + e.y); if (!hay.includes(q)) return false; }
  return true;
}

function stats(now) {
  const days = (a, b) => Math.floor((b - a) / 864e5);
  const yrs = d => { let y = now.getUTCFullYear() - d.getUTCFullYear(); if (now.getUTCMonth() < d.getUTCMonth() || (now.getUTCMonth() === d.getUTCMonth() && now.getUTCDate() < d.getUTCDate())) y--; return y; };
  const sput = new Date(Date.UTC(1957, 9, 4)), iss = new Date(Date.UTC(2000, 10, 2)), moon = new Date(Date.UTC(1972, 11, 14));
  const first = EV[0], last = EV[EV.length - 1];
  const cell = (v, k, s) => `<div><dt>${E(t(k, { a: first.y, b: last.y }))}${s ? `<small>${E(t(s))}</small>` : ""}</dt><dd>${E(v)}</dd></div>`;
  $("#now").innerHTML = cell(nf(yrs(sput)), "n1") + cell(nf(days(iss, now)), "n2", "n2s") + cell(nf(yrs(moon)), "n3") + cell(t("n4v"), "n4", "n4s") + cell(nf(EV.length), "n5");
}

function card(e, now) {
  const l = e[L()], cat = CATS[e.c], w = e.who.map(x => WHO[x][L() === "sv" ? 0 : 1]);
  // a Swedish event shows "Sverige" once: as a highlighted country tag, or as an extra tag when Sweden took part through ESA
  const tags = [`<span class="tag tc">${cat.icon} ${E(cat[L()])}</span>`].concat(e.who.map((x, k) => `<span class="tag${x === "se" ? " tse" : ""}">${E(w[k])}</span>`));
  if (e.f) tags.push(`<span class="tag tf">${E(t("first"))}</span>`);
  if (e.se && !e.who.includes("se")) tags.push(`<span class="tag tse">${E(t("se"))}</span>`);
  if (e.x) tags.push(`<span class="tag tx">🕯️ ${E(t("sad"))}</span>`);
  const rel = e.l && REL[e.l] ? `<a class="rel" href="../${E(e.l)}/">${E(t("rel", { x: REL[e.l][L() === "sv" ? 0 : 1] }))}</a>` : "";
  return `<li class="ev c-${e.c}${e.f ? " is-first" : ""}${e.x ? " is-sad" : ""}${e.se ? " is-se" : ""}" id="${e.id}" data-dec="${Math.floor(e.y / 10) * 10}" tabindex="-1">
<span class="dot" aria-hidden="true">${cat.icon}</span>
<article class="evc"><div class="evh"><a class="date" href="#${e.id}" title="${E(t("link"))}"><time datetime="${E(e.d)}">${E(fmtDate(e))}</time></a><span class="ago">${E(ago(e, now))}</span></div>
<h3>${hl(l[0])}</h3><p>${hl(l[1])}</p><div class="tags">${tags.join("")}${rel}</div></article></li>`;
}

function render() {
  const now = new Date(), vis = EV.filter(match);
  stats(now);
  // count
  const filtered = vis.length !== EV.length;
  $("#count").textContent = vis.length ? t(filtered ? "countF" : "count", { n: vis.length, m: EV.length }) : t("none");
  // timeline by era
  let html = "", from = -Infinity;
  ERAS.forEach((era, k) => {
    const items = vis.filter(e => e.y > from && e.y <= era.to), a = k === 0 ? EV[0].y : from + 1, b = Math.min(era.to, now.getUTCFullYear());
    from = era.to;
    if (!items.length) return;
    const [name, intro] = era[L()];
    html += `<section class="era" aria-labelledby="era${k}"><div class="erah"><h2 id="era${k}">${E(name)} <span class="yrs">${a}–${k === ERAS.length - 1 ? E(t("nowY")) : b}</span></h2><p class="muted">${E(intro)}</p></div><ol class="evs">${items.map(e => card(e, now)).join("")}</ol></section>`;
  });
  if (vis.length) {
    const td = new Intl.DateTimeFormat(loc(), { year: "numeric", month: "long", day: "numeric" });
    const upd = new Date(window.SPACE_UPDATED + "T12:00:00Z");
    html += `<div class="todaymark"><span class="dot" aria-hidden="true">📍</span><p><b>${E(t("today"))}, ${E(td.format(now))}</b><br><span class="muted">${E(t("todayT", { d: td.format(upd) }))}</span></p></div>`;
  } else html = `<p class="card empty">${E(t("none"))} <button type="button" id="reset2">${E(t("reset"))}</button></p>`;
  $("#tl").innerHTML = html;
  const r2 = $("#reset2"); if (r2) r2.addEventListener("click", resetAll);
  // decade bar
  const decs = [...new Set(EV.map(e => Math.floor(e.y / 10) * 10))];
  $("#decades").innerHTML = decs.map(d => { const n = vis.filter(e => Math.floor(e.y / 10) * 10 === d).length;
    return `<button type="button" data-dec="${d}" ${n ? "" : "disabled"} aria-label="${E(t(n === 1 ? "decade1" : "decade", { d, n }))}">${d}<span aria-hidden="true">${n}</span></button>`; }).join("");
  observe();
}

function chips() {
  $$("#cats button").forEach(b => b.remove());
  Object.entries(CATS).forEach(([k, c]) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip c-" + k; b.dataset.c = k;
    b.setAttribute("aria-pressed", st.cats.has(k)); b.textContent = c.icon + " " + c[L()];
    b.addEventListener("click", () => { st.cats.has(k) ? st.cats.delete(k) : st.cats.add(k); b.setAttribute("aria-pressed", st.cats.has(k)); render(); });
    $("#cats").appendChild(b);
  });
  const sel = $("#who"), cur = st.who, used = [...new Set(EV.flatMap(e => e.who))];
  sel.innerHTML = `<option value="">${E(t("whoAll"))}</option>` + used.map(w => [w, WHO[w][L() === "sv" ? 0 : 1]]).sort((a, b) => a[1].localeCompare(b[1], loc()))
    .map(([w, n]) => `<option value="${w}">${E(n)} (${EV.filter(e => e.who.includes(w)).length})</option>`).join("");
  sel.value = cur;
  $("#next").innerHTML = window.SPACE_NEXT.map(n => `<li><b>${E(n.y)}</b> ${E(n[L()])}</li>`).join("");
  $("#upd").textContent = t("upd", { d: new Intl.DateTimeFormat(loc(), { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(window.SPACE_UPDATED + "T12:00:00Z")) });
}

function resetAll() {
  st.q = ""; st.who = ""; st.se = false; st.first = false; st.cats = new Set(Object.keys(CATS));
  $("#q").value = ""; $("#who").value = ""; $("#onlySe").checked = false; $("#onlyFirst").checked = false;
  $$("#cats button").forEach(b => b.setAttribute("aria-pressed", "true")); render();
}

// highlight the decade being read in the jump bar
let io = null;
function observe() {
  if (io) io.disconnect(); if (!("IntersectionObserver" in window)) return;
  io = new IntersectionObserver(ents => {
    const top = ents.filter(x => x.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]; if (!top) return;
    const d = top.target.dataset.dec, bar = $("#decades");
    $$("#decades button").forEach(b => {
      if (b.dataset.dec !== d) { b.removeAttribute("aria-current"); return; }
      if (b.getAttribute("aria-current") === "true") return;
      b.setAttribute("aria-current", "true");
      // keep the current decade visible when the bar scrolls sideways (phones)
      const x = b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2; if (bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: Math.max(0, x), behavior: "auto" });
    });
  }, { rootMargin: "-35% 0px -55% 0px" });
  $$("#tl .ev").forEach(li => io.observe(li));
}

function goTo(el) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  el.focus({ preventScroll: true });
  el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
}

$("#decades").addEventListener("click", ev => { const b = ev.target.closest("button[data-dec]"); if (!b) return; const li = $(`#tl .ev[data-dec="${b.dataset.dec}"]`); if (li) goTo(li); });
let qT; $("#q").addEventListener("input", ev => { clearTimeout(qT); qT = setTimeout(() => { st.q = ev.target.value.trim(); render(); }, 150); });
$("#who").addEventListener("change", ev => { st.who = ev.target.value; render(); });
$("#onlySe").addEventListener("change", ev => { st.se = ev.target.checked; render(); });
$("#onlyFirst").addEventListener("change", ev => { st.first = ev.target.checked; render(); });
$("#reset").addEventListener("click", resetAll);

function fromHash() {
  const id = decodeURIComponent(location.hash.slice(1)); if (!/^e-[\d-]+$/.test(id)) return;
  let el = document.getElementById(id);
  if (!el && EV.some(e => e.id === id)) { resetAll(); el = document.getElementById(id); }
  if (el) setTimeout(() => goTo(el), 50);
}
addEventListener("hashchange", fromHash);

// the decade bar sticks right under the header, whatever height the header has
const hdr = () => document.documentElement.style.setProperty("--hdr", ($(".k-top") ? $(".k-top").offsetHeight : 52) + "px");
addEventListener("resize", hdr);
KIT.i18n(D, () => { chips(); render(); hdr(); });
fromHash();
