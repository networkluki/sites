// The reading sections: weapons, effects, history, countries, protection, peace and sources.
import { ext, h, svg } from "./dom.js?v=2d2f7d4d1b";
import { COUNTRIES, WORLD } from "./facts.js?v=2d2f7d4d1b";
import { decay, radii, WEAPONS } from "./model.js?v=2d2f7d4d1b";
import { SOURCES } from "./sources.js?v=2d2f7d4d1b";

const heading = (title, intro) => [h("h2", {}, title), h("p", { class: "intro" }, intro)];
const HIROSHIMA_KT = 15;
const CARD_RINGS = ["burn3", "psi2", "psi5", "fireball"];

/** Rings in the weapon's own scale, largest first so that the smaller ones lie on top. */
function ringPicture(kt, label) {
  const r = radii(kt, "air");
  const rings = [...CARD_RINGS].sort((a, b) => r[b] - r[a]);
  const scale = 92 / r[rings[0]];
  return svg("svg", { viewBox: "0 0 200 200", role: "img", "aria-label": label, class: "rings" }, rings.map((id) => svg("circle", { cx: 100, cy: 100, r: (r[id] * scale).toFixed(2), class: `ring r-${id}` })));
}

export function weapons(t, f, open) {
  const w = t.weaponsTab;
  const cards = WEAPONS.map((x) => {
    const [name, text] = t.weapons[x.id];
    const r = radii(x.kt, "air");
    return h("li", { class: "card weapon" },
      h("p", { class: "tag" }, [w.kinds[x.kind], x.year].filter(Boolean).join(" · ")),
      h("h3", {}, name),
      h("p", { class: "big" }, f.yield(x.kt)),
      ringPicture(x.kt, w.cardAlt(name)),
      h("ul", { class: "legend" }, ["fireball", "psi5", "psi2", "burn3"].map((id) => h("li", {}, h("span", { class: `dot d-${id}`, "aria-hidden": "true" }), `${w.ringNames[id]}: ${f.dist(r[id])}`))),
      h("p", {}, text),
      h("p", { class: "help" }, `${w.ratio}: ${w.times(f.ratio(x.kt / HIROSHIMA_KT))}`),
      h("button", { type: "button", class: "btn", "data-weapon": x.id, onclick: () => open(x.id) }, w.open, h("span", { class: "sr" }, ` (${name})`)));
  });

  const same = ["tsar", "bravo", "b83", "w87", "littleboy"].map((id) => WEAPONS.find((x) => x.id === id));
  const top = radii(same[0].kt, "air").psi5;
  const scale = 95 / top;
  const nested = svg("svg", { viewBox: "0 0 200 200", role: "img", "aria-label": w.scaleAlt, class: "rings" }, same.map((x, i) => {
    const r = radii(x.kt, "air").psi5 * scale;
    return svg("circle", { cx: 100, cy: (195 - r).toFixed(2), r: Math.max(0.8, r).toFixed(2), class: `ring s-${i}` });
  }));
  const list = h("ul", { class: "legend" }, same.map((x, i) => h("li", {}, h("span", { class: `dot sd-${i}`, "aria-hidden": "true" }), `${t.weapons[x.id][0]}: ${f.dist(radii(x.kt, "air").psi5)}`)));

  const bars = h("ul", { class: "bars" }, WEAPONS.map((x) => {
    const fill = h("span", { class: "fill" });
    fill.style.setProperty("--w", `${((100 * Math.log10(x.kt)) / Math.log10(50000)).toFixed(1)}%`);
    return h("li", {}, h("span", {}, t.weapons[x.id][0]), h("span", { class: "track", "aria-hidden": "true" }, fill), h("strong", {}, f.yield(x.kt)));
  }));

  return [
    ...heading(w.title, w.intro),
    h("ul", { class: "grid plain" }, cards),
    h("div", { class: "two" },
      h("section", { class: "card" }, h("h3", {}, w.scaleTitle), h("p", {}, w.scaleText), nested, list),
      h("section", { class: "card" }, h("h3", {}, w.barsTitle), h("p", {}, w.barsText), bars)),
  ];
}

export function effects(t, f) {
  const e = t.effects;
  const out = h("p", { class: "readout", "aria-live": "polite" });
  // 0–100 on a logarithmic axis from one hour to 14 days (336 hours).
  const slider = h("input", { type: "range", id: "decay", min: "0", max: "100", step: "1", value: "33" });
  const bar = h("span", { class: "fill" });
  const update = () => {
    const raw = 336 ** (Number(slider.value) / 100);
    const hours = raw < 48 ? Math.round(raw) : Math.round(raw / 24) * 24;
    const time = hours === 1 ? e.hour : hours < 48 ? e.hours(hours) : e.days(hours / 24);
    const share = decay(hours);
    out.textContent = e.decayOut(time, f.percent(share), f.ratio(1 / share));
    slider.setAttribute("aria-valuetext", time);
    bar.style.setProperty("--w", `${(share * 100).toFixed(2)}%`);
  };
  slider.addEventListener("input", update);
  update();
  const split = h("ul", { class: "bars" }, e.split.map(([name, share], i) => {
    const fill = h("span", { class: `fill e-${i}` });
    fill.style.setProperty("--w", `${share}%`);
    return h("li", {}, h("span", {}, name), h("span", { class: "track", "aria-hidden": "true" }, fill), h("strong", {}, `${share} %`));
  }));
  return [
    h("h2", {}, e.title),
    h("ol", { class: "steps" }, e.steps.map(([name, text]) => h("li", { class: "card" }, h("h3", {}, name), h("p", {}, text)))),
    h("section", { class: "card" }, h("h3", {}, e.burstTitle), h("div", { class: "two" }, e.bursts.map(([name, text]) => h("div", {}, h("h4", {}, name), h("p", {}, text))))),
    h("div", { class: "two" },
      h("section", { class: "card" }, h("h3", {}, e.splitTitle), h("p", {}, e.splitText), split),
      h("section", { class: "card" }, h("h3", {}, e.decayTitle), h("p", {}, e.decayText), h("label", { for: "decay" }, e.decayLabel), slider, h("span", { class: "track", "aria-hidden": "true" }, bar), out)),
    h("h3", { class: "sub" }, e.physicsTitle),
    h("div", { class: "grid" }, e.physics.map(([name, text]) => h("section", { class: "card" }, h("h4", {}, name), h("p", {}, text)))),
    h("section", { class: "card" }, h("h3", {}, e.winterTitle), h("p", {}, e.winterText)),
  ];
}

export function history(t, filter, setFilter) {
  const x = t.historyTab;
  const items = t.history.filter(([, tag]) => filter === "all" || tag === filter);
  return [
    ...heading(x.title, x.intro),
    h("div", { class: "chips", role: "group", "aria-label": x.filter }, ["all", ...Object.keys(x.tags)].map((id) => h("button", { type: "button", class: "btn", "data-filter": id, "aria-pressed": String(id === filter), onclick: () => setFilter(id) }, id === "all" ? x.all : x.tags[id]))),
    h("ol", { class: "timeline" }, items.map(([year, tag, name, text]) => h("li", { class: `tl t-${tag}` }, h("p", { class: "year" }, year, h("span", { class: "tag" }, x.tags[tag])), h("h3", {}, name), h("p", {}, text)))),
  ];
}

export function countries(t, f) {
  const c = t.countriesTab;
  const max = COUNTRIES[0].count;
  return [
    ...heading(c.title, c.intro),
    h("dl", { class: "stats" }, [["total", c.total], ["stock", c.stock], ["deployed", c.deployed]].map(([k, label]) => h("div", {}, h("dt", {}, label), h("dd", {}, f.int(WORLD[k]))))),
    h("p", {}, c.share),
    h("ul", { class: "grid plain" }, COUNTRIES.map((x) => {
      const [name, text] = t.countries[x.id];
      const fill = h("span", { class: "fill" });
      fill.style.setProperty("--w", `${((100 * x.count) / max).toFixed(1)}%`);
      return h("li", { class: "card" }, h("h3", {}, name), h("p", { class: "big" }, f.int(x.count), h("span", { class: "unit" }, ` ${c.warheads}`)), h("span", { class: "track", "aria-hidden": "true" }, fill), h("p", {}, text), h("p", { class: "help" }, x.since ? c.since(x.since) : t.noTest, h("br"), x.npt ? c.nptIn : c.nptOut));
    })),
    h("section", { class: "card" }, h("h3", {}, c.swedenTitle), h("p", {}, c.sweden)),
  ];
}

export function protection(t) {
  const p = t.protection;
  return [
    ...heading(p.title, p.intro),
    h("ol", { class: "steps wide" }, p.steps.map(([name, text]) => h("li", { class: "card" }, h("h3", {}, name), h("p", {}, text)))),
    h("div", { class: "two" },
      h("section", { class: "card" }, h("h3", {}, p.iodineTitle), h("p", {}, p.iodine)),
      h("section", { class: "card" }, h("h3", {}, p.linksTitle), h("ul", { class: "links" }, p.links.map(([name, url]) => h("li", {}, ext(url, name)))))),
  ];
}

export function peace(t) {
  const p = t.peaceTab;
  return [
    ...heading(p.title, p.intro),
    h("ol", { class: "plain treaties" }, t.treaties.map(([year, abbr, name, text, status]) => h("li", { class: "card treaty" }, h("p", { class: "big" }, year), h("div", {}, h("h3", {}, `${abbr} – ${name}`), h("p", {}, text), h("p", { class: "status" }, status))))),
    h("p", { class: "closing" }, p.closing),
  ];
}

export function sources(t, lang) {
  const s = t.sourcesTab;
  return [
    ...heading(s.title, s.intro),
    h("section", { class: "card" }, h("h3", {}, s.methodTitle), h("ul", { class: "links" }, s.method.map((m) => h("li", {}, m)))),
    h("section", { class: "card" }, h("h3", {}, s.fixTitle), h("p", {}, s.fix)),
    h("section", { class: "card" }, h("h3", {}, s.listTitle), h("ul", { class: "links" }, SOURCES.map((x) => h("li", {}, ext(x.url, x.title), h("span", { class: "help" }, ` – ${x[lang]}`))))),
  ];
}
