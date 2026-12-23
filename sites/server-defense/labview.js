// The lab on the page: the commands as buttons, the state of the session and the log.
import { $, h } from "./dom.js?v=37851ccf2d";
import { clock, fill } from "./format.js?v=37851ccf2d";
import { COMMANDS, FILE_IDS, SAFE_ORDER, canType, fileText } from "./lab.js?v=37851ccf2d";

export function buildLab(lab, t) {
  $("lab-file").replaceChildren(...FILE_IDS.map((id) => h("option", { value: id, text: t.labFiles[id] })));
  $("lab-steps").replaceChildren(
    ...SAFE_ORDER.map((id, i) => h("li", {}, h("button", { type: "button", class: "btn", id: `lab-${id}`, text: `${i + 1}. ${t.labActions[id]}`, attrs: { "data-lab": id, "aria-describedby": `lab-why-${id}` } }), h("code", { text: COMMANDS[id] }), h("p", { class: "note", id: `lab-why-${id}`, text: t.labWhy[id] }))),
  );
  $("lab-wait").textContent = t.labActions.wait;
  updateLab(lab, t);
}
export function updateLab(lab, t) {
  $("lab-file").value = lab.file;
  const login = lab.loginWorks === undefined ? [t.labUnknown, ""] : lab.loginWorks ? [t.labOk, "good"] : [t.labFails, "bad"];
  const rows = [
    ["session", t.labSession, ...(canType(lab) ? [t.labOk, "good"] : [t.labDead, "bad"])],
    ["login", t.labLogin, ...login],
    ["loaded", t.labRules, lab.loaded === "old" ? t.labOld : `${t.labNew}: ${t.labFiles[lab.loaded]}`, ""],
    ["timer", t.labTimer, lab.timer === null ? t.labNoTimer : fill(t.labTimerIn, { n: lab.timer - lab.now }), ""],
  ];
  $("lab-status").replaceChildren(...rows.map(([id, name, value, tone]) => h("div", {}, h("dt", { text: name }), h("dd", { id: `lab-is-${id}`, class: tone, text: tone === "good" ? `✓ ${value}` : tone === "bad" ? `✕ ${value}` : value }))));
  const list = $("lab-log");
  list.replaceChildren(...lab.log.map((e) => h("li", { attrs: { "data-result": e.result } }, `${clock(e.time)} `, e.command ? h("code", { text: e.command }) : null, e.output ? h("pre", { text: e.output }) : null, h("div", { text: t.lab[e.result] }))));
  list.scrollTop = list.scrollHeight;
  $("lab-text").textContent = fileText(lab.file);
}
