// The security corner: a text that stays a value, or becomes part of the statement; and what a
// role with few rights can do at worst.
import { $, button, h, table, tick } from "./dom.js?v=f84f24b8a6";
import { fill } from "./format.js?v=f84f24b8a6";
import { EXAMPLES, MAX_INPUT, PARAMETER_SQL, PARTS, USERS, glued, effect, tokens, withGlue, withParameter } from "./inject.js?v=f84f24b8a6";
import { ACTIONS, RIGHTS, ROLE, allowed, bitsOf, grantSql, revokeSql, rightsOf } from "./roles.js?v=f84f24b8a6";
import { defaultState } from "./urlstate.js?v=f84f24b8a6";

export function safeLab(ctx) {
  let state = defaultState("safe");
  const w = () => ctx.t.safe;
  const rowsText = (rows) => (rows.length ? rows.map((r) => `${r.id} ${r.name}`).join(" · ") : w().noRows);

  function setInput(text, from = "typing") {
    state.input = text.slice(0, MAX_INPUT);
    if (from !== "typing") $("safe-input").value = state.input;
    showInput();
    ctx.changed();
    const result = withGlue(state.input);
    ctx.report("safe", { glued: result.kind === "rows" ? result.rows.length : 0, parameter: withParameter(state.input).length });
    if (from !== "typing") ctx.say($("safe-verdict").textContent);
  }
  function showInput() {
    const t = w();
    const own = PARTS[0].length;
    let at = 0;
    // The statement in pieces, as the database reads it; what came from the visitor is underlined.
    const pieces = [];
    const sql = glued(state.input);
    for (const token of tokens(sql)) {
      const start = sql.indexOf(token.text, at);
      if (start > at) pieces.push(sql.slice(at, start));
      const inside = start < own + state.input.length && start + token.text.length > own;
      pieces.push(h("span", { class: `token ${token.kind}${inside ? " yours" : ""}`, title: t.kinds[token.kind], text: token.text }));
      at = start + token.text.length;
    }
    $("safe-glued").replaceChildren(...pieces, sql.slice(at));
    $("safe-parameter").replaceChildren(h("span", { text: PARAMETER_SQL }), h("br"), h("span", { class: "token string yours", text: fill(t.value, { text: state.input }) }));
    const result = withGlue(state.input);
    $("safe-glued-result").textContent = result.kind === "rows" ? rowsText(result.rows) : result.kind === "error" ? t.error : t.other;
    $("safe-parameter-result").textContent = rowsText(withParameter(state.input));
    const what = effect(state.input);
    $("safe-verdict").className = `result verdict ${what === "stays" ? "snapshot" : "happened"}`;
    $("safe-verdict").textContent = t[what];
  }
  function showRights() {
    const t = w();
    const rights = rightsOf(state.rights);
    for (const right of RIGHTS) $(`right-${right}`).checked = rights.includes(right);
    $("grant").textContent = rights.length ? `${grantSql(rights)}\n-- ${t.undo}\n${revokeSql(rights)}` : `-- ${t.noRights}`;
    $("role-table").replaceChildren(table(null, t.roleHeads, ACTIONS.map((a) => {
      const ok = allowed(a, rights);
      return [t.actions[a.id], h("code", { text: a.sql }), h("span", { class: `cell ${ok ? "can" : "cannot"}`, text: ok ? t.allowed : t.denied })];
    })));
  }

  function build() {
    const t = w();
    const input = h("input", { type: "text", id: "safe-input", maxLength: MAX_INPUT, value: state.input, autocomplete: "off", spellcheck: false, attrs: { autocapitalize: "off" } });
    input.addEventListener("input", () => setInput(input.value));
    return h("div", {},
      h("div", { class: "lab-core even" },
        h("div", { class: "controls" },
          h("label", { class: "field wide", htmlFor: "safe-input" }, h("span", { text: t.input }), " ", input),
          h("div", { class: "row", id: "safe-examples", attrs: { role: "group", "aria-label": t.examples } }, ...EXAMPLES.map((text, i) => button(text, () => setInput(text, "example"), { class: "btn code", id: `example-${i}` }))),
          h("p", { class: "result verdict tall", id: "safe-verdict", attrs: { role: "status" } }),
          h("p", { class: "note legend" }, h("span", { class: "token string", text: t.kinds.string }), " ", h("span", { class: "token word", text: t.kinds.word }), " ", h("span", { class: "token comment", text: t.kinds.comment }), " ", h("span", { class: "token yours", text: t.yours }))),
        h("div", { class: "stage" },
          h("section", { class: "card statement" }, h("h3", { text: t.gluedTitle }), h("pre", { class: "sql wrap", id: "safe-glued" }), h("p", {}, `${t.answer} `, h("strong", { id: "safe-glued-result" }))),
          h("section", { class: "card statement" }, h("h3", { text: t.parameterTitle }), h("pre", { class: "sql wrap", id: "safe-parameter" }), h("p", {}, `${t.answer} `, h("strong", { id: "safe-parameter-result" }))))),
      h("ul", {}, ...t.advice.map((text) => h("li", { text }))),
      h("p", { class: "note", text: fill(t.inputNote, { users: USERS.length }) }),
      h("section", { class: "part" },
        h("h3", { text: t.rolesTitle }),
        h("p", { text: fill(t.rolesIntro, { role: ROLE }) }),
        h("div", { class: "row" }, ...RIGHTS.map((right) => tick(`right-${right}`, right, false, (on) => {
          const now = rightsOf(state.rights).filter((x) => x !== right);
          state.rights = bitsOf(on ? [...now, right] : now);
          showRights();
          ctx.changed();
        }))),
        h("pre", { class: "sql", id: "grant", tabIndex: 0, attrs: { role: "region", "aria-label": t.grantLabel } }),
        h("div", { class: "table-wrap", id: "role-table", tabIndex: 0, attrs: { role: "region", "aria-label": t.rolesTitle } }),
        h("p", { class: "note", text: t.rolesNote })),
      h("div", { class: "real" }, h("h3", { text: ctx.t.realTitle }), h("ul", {}, ...t.real.map((text) => h("li", { text })))));
  }
  return {
    build,
    show() {
      showInput();
      showRights();
    },
    open(next) {
      state = { ...defaultState("safe"), ...next };
    },
    state: () => state,
    stop() {},
    resize() {},
  };
}
