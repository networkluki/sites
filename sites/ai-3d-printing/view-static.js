// Mostly static, language-dependent sections: the showcase with its filters and goal picker,
// technologies, risks, glossary and sources. Everything is built with textContent.
import { $, el } from "./dom.js";
import { GLOSSARY, OTHER_CATEGORIES, RISKS, SOURCES, TECHNOLOGIES } from "./content.js";
import { BUILDS, GOALS, MATURITY, PROCESS_NAMES, SCALES, filterBuilds, goalById } from "./showcase.js";

/** Only https links from our own source list are rendered. */
export function sourceLink(source) {
  if (!source || !/^https:\/\//.test(source.url)) return null;
  return el("a", { href: source.url, rel: "noreferrer", text: source.label });
}

function radioChips(container, name, values, labelFor, selected, onChange) {
  const legend = container.querySelector("legend");
  const chips = values.map((value) => {
    const input = el("input", { type: "radio", name, value });
    input.checked = value === selected;
    input.addEventListener("change", () => input.checked && onChange(value));
    return el("label", { className: "chip" }, [input, el("span", { text: labelFor(value) })]);
  });
  container.replaceChildren(legend, ...chips);
}

export function initStatic(app) {
  const filters = { scale: "all", maturity: "all" };
  let goal = "";
  window.addEventListener("hashchange", () => openLinkedCard());

  function buildCard(b, ui, lang) {
    const tags = [
      el("li", { className: "tag", text: ui.scales[b.scale] }),
      el("li", { className: `tag mat-${b.maturity}`, text: ui.maturities[b.maturity] }),
    ];
    return el("li", { className: "card build-card", id: `build-${b.id}`, dataset: { scale: b.scale, maturity: b.maturity } }, [
      el("h3", { text: b.title[lang] }),
      el("ul", { className: "tags", "aria-label": `${ui.scaleLabel} / ${ui.maturityLabel}` }, tags),
      el("span", { className: "label", text: ui.cardWhat }),
      el("p", { text: b.what[lang] }),
      // The rest folds away so the 14 cards stay short on phones.
      el("details", { className: "card-more" }, [
        el("summary", { text: ui.cardMore }),
        el("span", { className: "label", text: ui.cardProcess }),
        el("p", { text: b.processes.map((p) => PROCESS_NAMES[p][lang]).join(" · ") }),
        el("span", { className: "label", text: ui.cardWhy }),
        el("p", { text: b.why[lang] }),
        el("ul", { className: "tags" }, b.benefits.map((x) => el("li", { className: "tag", text: ui.benefits[x] }))),
        el("span", { className: "label", text: ui.cardLimits }),
        el("p", { text: b.limits[lang] }),
        el("span", { className: "label", text: ui.cardAi }),
        el("p", { text: b.ai[lang] }),
      ]),
    ]);
  }

  // Opens the card a #build-<id> link points to (for example from the goal picker).
  function openLinkedCard() {
    const match = /^#build-([a-z0-9-]{1,40})$/.exec(window.location.hash);
    if (match) document.getElementById(`build-${match[1]}`)?.querySelector("details")?.setAttribute("open", "");
  }

  function renderBuilds() {
    const ui = app.ui();
    const lang = app.lang();
    const shown = filterBuilds(filters);
    // Keep cards the reader opened open across re-renders (language switch, filters).
    const opened = new Set([...$("build-cards").querySelectorAll("details[open]")].map((d) => d.closest("li").id));
    $("build-cards").replaceChildren(...shown.map((b) => buildCard(b, ui, lang)));
    for (const id of opened) document.getElementById(id)?.querySelector("details")?.setAttribute("open", "");
    openLinkedCard();
    $("build-count").textContent = shown.length ? ui.buildCount(shown.length, BUILDS.length) : ui.buildNone;
  }

  function renderFilters() {
    const ui = app.ui();
    radioChips($("build-scale"), "build-scale", ["all", ...SCALES], (v) => ui.scales[v], filters.scale, (v) => {
      filters.scale = v;
      renderBuilds();
    });
    radioChips($("build-maturity"), "build-maturity", ["all", ...MATURITY], (v) => ui.maturities[v], filters.maturity, (v) => {
      filters.maturity = v;
      renderBuilds();
    });
  }

  function renderGoal() {
    const ui = app.ui();
    const lang = app.lang();
    const sel = $("goal-select");
    sel.replaceChildren(el("option", { value: "", text: ui.goalPlaceholder }), ...GOALS.map((g) => el("option", { value: g.id, text: g.label[lang] })));
    sel.value = goal;
    const g = goalById(goal);
    if (!g) {
      $("goal-result").replaceChildren();
      return;
    }
    const related = g.cards
      .map((id) => BUILDS.find((b) => b.id === id))
      .filter(Boolean)
      .map((b) => el("li", {}, [el("a", { href: `#build-${b.id}`, text: b.title[lang] })]));
    $("goal-result").replaceChildren(
      el("div", { className: "goal-card" }, [
        el("dl", {}, [
          el("dt", { text: ui.goalProcess }),
          el("dd", { text: PROCESS_NAMES[g.process][lang], dataset: { process: g.process } }),
          el("dt", { text: ui.goalMaterial }),
          el("dd", { text: g.material[lang] }),
          el("dt", { text: ui.goalWhy }),
          el("dd", { text: g.why[lang] }),
          el("dt", { text: ui.goalCaution }),
          el("dd", { text: g.caution[lang] }),
          el("dt", { text: ui.goalCards }),
          el("dd", {}, [el("ul", { className: "plain-list" }, related)]),
        ]),
      ]),
    );
  }

  $("goal-select").addEventListener("change", (e) => {
    goal = goalById(e.target.value) ? e.target.value : "";
    // Related cards must be visible: reset filters that would hide them.
    if (goal) {
      filters.scale = "all";
      filters.maturity = "all";
      renderFilters();
      renderBuilds();
    }
    renderGoal();
  });

  function renderTech() {
    const ui = app.ui();
    const lang = app.lang();
    const list = (items) => el("ul", {}, items.map((t) => el("li", { text: t })));
    $("tech-cards").replaceChildren(
      ...TECHNOLOGIES.map((t) =>
        el("li", { className: "card", id: `tech-${t.id}` }, [
          el("h3", { text: t.name[lang] }),
          el("span", { className: "label", text: ui.techCategory }),
          el("p", { text: t.category[lang] }),
          el("span", { className: "label", text: ui.techHow }),
          el("p", { text: t.how[lang] }),
          el("span", { className: "label", text: ui.techStrengths }),
          list(t.strengths[lang]),
          el("span", { className: "label", text: ui.techWeaknesses }),
          list(t.weaknesses[lang]),
          el("span", { className: "label", text: ui.techUses }),
          list(t.uses[lang]),
        ]),
      ),
    );
    $("tech-others").replaceChildren(...OTHER_CATEGORIES.map((c) => el("li", { text: c[lang] })));
  }

  function renderRisks() {
    const lang = app.lang();
    $("risk-cards").replaceChildren(...RISKS.map((r) => el("li", { className: "card", id: `risk-${r.id}` }, [el("h3", { text: r.title[lang] }), ...r.text[lang].map((p) => el("p", { text: p }))])));
  }

  function renderGlossary() {
    const lang = app.lang();
    const q = String($("glossary-filter").value || "")
      .toLowerCase()
      .trim()
      .slice(0, 60);
    const items = [...GLOSSARY]
      .sort((a, b) => a.term[lang].localeCompare(b.term[lang], lang))
      .filter((g) => !q || g.term[lang].toLowerCase().includes(q) || g.def[lang].toLowerCase().includes(q));
    $("glossary-list").replaceChildren(...items.map((g) => el("div", {}, [el("dt", { text: g.term[lang] }), el("dd", { text: g.def[lang] })])));
    $("glossary-none").hidden = items.length > 0;
  }
  $("glossary-filter").addEventListener("input", renderGlossary);

  function renderSources() {
    const ui = app.ui();
    $("source-groups").replaceChildren(
      ...Object.entries(ui.sourceGroups).map(([group, title]) =>
        el("section", { className: "source-group" }, [
          el("h3", { text: title }),
          el("ul", { className: "source-list" }, SOURCES.filter((s) => s.group === group).map((s) => el("li", {}, [sourceLink(s)].filter(Boolean)))),
        ]),
      ),
    );
  }

  return {
    setLang() {
      renderFilters();
      renderBuilds();
      renderGoal();
      renderTech();
      renderRisks();
      renderGlossary();
      renderSources();
    },
  };
}
