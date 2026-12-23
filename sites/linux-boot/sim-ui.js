// The simulator's parts on the page: the strip of stages, the console, the machine, the explanation
// and the fault card. They are drawn from data; what a button does is decided in app.js.
import { STAGES, buildBoot, shownAt, stageAt, stageStates } from "./boot.js?v=e264f95735";
import { $, h } from "./dom.js?v=e264f95735";
import { FAULTS, FAULT_NAMES, applies, faultStage, getFault } from "./faults.js?v=e264f95735";
import { clock, fill } from "./format.js?v=e264f95735";
import { FLAGS, LEAVE_CHROOT, OPTIONS, allowed, chrootSteps } from "./machine.js?v=e264f95735";
import { CHROOT_NOTES, repairOf } from "./repairs.js?v=e264f95735";
import { refs } from "./sections.js?v=e264f95735";
import { STAGE_NAMES, stageInfo } from "./stages.js?v=e264f95735";

/** A block with commands. Code is the same in both languages. */
export const code = (cmds) => h("pre", { class: "code", lang: "en" }, h("code", { text: [].concat(cmds).join("\n") }));

// --- Strip ----------------------------------------------------------------------------------------------------

export function buildStrip(lang) {
  $("strip").replaceChildren(
    ...STAGES.map((id, i) =>
      h("li", {}, h("button", { type: "button", class: "stage", attrs: { "data-stage": id } },
        h("span", { class: "stage-no", text: String(i + 1), attrs: { "aria-hidden": "true" } }),
        h("span", { class: "stage-name", text: STAGE_NAMES[id][lang].replace("Starthanterare", "Start\u00adhanterare") }),
        h("span", { class: "sr-only stage-state" })))),
  );
}
const MARKS = { todo: "", now: "", done: "✓", failed: "✕" };
/** Shows how far the boot has come. selected: the stage whose explanation is open. */
export function updateStrip(boot, t, selected, words) {
  const states = stageStates(boot, t);
  for (const button of $("strip").querySelectorAll("[data-stage]")) {
    const id = button.dataset.stage;
    const state = states[id];
    if (button.dataset.state !== state) {
      button.dataset.state = state;
      button.querySelector(".stage-no").textContent = MARKS[state] || String(STAGES.indexOf(id) + 1);
    }
    const label = ` (${words.stageState[state]})`;
    const node = button.querySelector(".stage-state");
    if (node.textContent !== label) node.textContent = label;
    if (id === selected) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
    button.disabled = !Object.hasOwn(boot.starts, id);
  }
}

// --- Console ---------------------------------------------------------------------------------------------------

const lineNode = (e) => {
  const m = /^\[(  OK  |FAILED|DEPEND| TIME | SKIP )\] (.*)$/.exec(e.text);
  return h("p", { class: `line k-${e.kind}` }, m ? h("span", { class: "tag", text: `[${m[1]}] ` }) : null, m ? m[2] : e.text);
};
/** Shows the messages up to time t; adds or takes away only what differs. */
export function updateConsole(boot, t, fresh = false) {
  const box = $("console");
  const count = shownAt(boot, t);
  if (fresh) box.replaceChildren();
  const have = box.childElementCount;
  if (have === count) return;
  // Follow the newest line, unless the visitor has scrolled up to read.
  const follow = fresh || count < have || box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  while (box.childElementCount > count) box.lastElementChild.remove();
  const batch = boot.events.slice(box.childElementCount, count).map(lineNode);
  box.append(...batch);
  if (follow) box.scrollTop = box.scrollHeight;
}
export function resultText(boot, t, lang, words) {
  const stage = STAGE_NAMES[stageAt(boot, t)][lang];
  if (t <= 0) return { how: "", text: words.resultReady };
  if (t < boot.end.t) return { how: "", text: fill(words.resultRunning, { stage }) };
  const time = clock(boot.end.t, lang);
  if (boot.end.how === "stopped") return { how: "stopped", text: `✕ ${fill(words.resultStopped, { stage, time })}` };
  if (!boot.end.impaired) return { how: "login", text: `✓ ${fill(words.resultLogin, { time })}` };
  return { how: "impaired", text: `! ${fill(boot.end.t > 60000 ? words.resultSlow : words.resultImpaired, { time })}` };
}

// --- Machine ----------------------------------------------------------------------------------------------------

export function buildMachine(words) {
  $("machine").replaceChildren(
    ...Object.keys(OPTIONS).map((key) => h("label", { class: "field", htmlFor: `cfg-${key}` }, h("span", { text: words.options[key][0] }), h("select", { id: `cfg-${key}`, attrs: { "data-cfg": key } }, ...OPTIONS[key].map((v) => h("option", { value: v, text: words.options[key][1][v] }))))),
    ...FLAGS.map((key) => h("label", { class: "check" }, h("input", { type: "checkbox", id: `cfg-${key}`, attrs: { "data-cfg": key } }), " ", h("span", { text: words.flags[key] }))),
  );
}
export function updateMachine(cfg, locked) {
  for (const key of Object.keys(OPTIONS)) {
    const select = $(`cfg-${key}`);
    const list = allowed(cfg, key);
    for (const option of select.options) option.disabled = !list.includes(option.value);
    select.value = cfg[key];
    select.disabled = locked || list.length === 1;
  }
  for (const key of FLAGS) {
    $(`cfg-${key}`).checked = cfg[key];
    $(`cfg-${key}`).disabled = locked || allowed(cfg, key).length === 1;
  }
}
export function buildFaults(lang, words) {
  $("fault").replaceChildren(h("option", { value: "", text: words.faultNone }),
    ...STAGES.map((stage) => {
      const list = FAULTS.filter((f) => f.stage === stage);
      return list.length ? h("optgroup", { label: STAGE_NAMES[stage][lang] }, ...list.map((f) => h("option", { value: f.id, text: FAULT_NAMES[f.id][lang] }))) : null;
    }).filter(Boolean));
}
/** The names of some choices, for the note about what was changed. */
export const cfgNames = (keys, cfg, words) => keys.map((k) => (FLAGS.includes(k) ? `${words.flags[k]} ${cfg[k] ? "✓" : "–"}` : `${words.options[k][0]}: ${words.options[k][1][cfg[k]]}`)).join(", ");

// --- Explanation ------------------------------------------------------------------------------------------------

export function buildInfo(id, cfg, lang, words) {
  const info = stageInfo(id, cfg);
  $("info-title").textContent = `${STAGES.indexOf(id) + 1}. ${info.name[lang]}`;
  const part = (title, text) => [h("dt", { text: title }), h("dd", { text })];
  $("info-body").replaceChildren(
    h("dl", { class: "facts" }, ...part(words.infoRuns, info.runs[lang]), ...part(words.infoDisk, info.disk[lang]), ...part(words.infoRights, info.rights[lang])),
    h("h4", { text: words.infoLook }),
    h("ul", { class: "looks" }, ...info.look.map((l) => h("li", {}, h("code", { lang: "en", text: l.cmd }), h("span", { text: ` ${l.text[lang]}` })))),
    h("p", {}, refs(info.src, words)));
}

// --- Fault ---------------------------------------------------------------------------------------------------------

const stepNode = (s, lang, words) =>
  h("li", {}, h("p", {}, s.text[lang], s.live ? h("span", { class: "tagged", text: words.inSystem }) : null),
    s.warn ? h("p", { class: "warn" }, h("strong", { text: `⚠ ${words.warning}: ` }), s.warn[lang]) : null,
    s.cmds.length ? code(s.cmds) : null);

/** The first messages that show the fault; where nothing fails, the ones that a normal boot does not have. */
export function typicalMessage(cfg, fault) {
  const { events } = buildBoot(cfg, fault);
  const failed = events.filter((e) => e.kind === "fail");
  const plain = (text) => text.replace(/^\[ *[\d.]+\] /, "");
  const usual = new Set(buildBoot(cfg).events.map((e) => plain(e.text)));
  return (failed.length ? failed : events.filter((e) => !usual.has(plain(e.text)))).slice(0, 2).map((e) => e.text);
}
export function buildFaultCard(fault, cfg, lang, words) {
  const card = $("fault-card");
  card.hidden = !fault || !applies(fault, cfg);
  if (card.hidden) return;
  const { effect } = getFault(fault);
  const r = repairOf(fault, cfg);
  const stage = STAGE_NAMES[faultStage(fault, cfg)][lang];
  $("fault-title").textContent = FAULT_NAMES[fault][lang];
  const live = [...r.diagnose, ...r.repair].some((s) => s.live);
  const part = (title, ...nodes) => h("section", { class: "part" }, h("h4", { text: title }), ...nodes);
  $("fault-body").replaceChildren(
    h("div", {}, part(words.faultWhere, h("p", { text: fill({ stop: words.faultStops, impaired: words.faultImpaired, slow: words.faultSlow }[effect], { stage }) })),
    part(words.faultMessage, h("pre", { class: "code message", lang: "en" }, h("code", { text: typicalMessage(cfg, fault).join("\n") }))),
    part(words.faultWhy, h("p", { text: r.why[lang] })),
    part(words.faultDiagnose, h("ol", { class: "steps" }, ...r.diagnose.map((s) => stepNode(s, lang, words))))),
    h("div", {}, part(words.faultRepair, h("p", { class: "warn" }, h("strong", { text: `⚠ ${words.warning}: ` }), words.backupFirst),
      h("ol", { class: "steps" }, ...r.repair.map((s) => stepNode(s, lang, words))),
      live ? h("details", { class: "fold", id: "chroot" }, h("summary", { text: words.chrootTitle }), h("p", { text: words.chrootIntro }),
        h("ol", { class: "steps" }, ...chrootSteps(cfg).map(([cmd, note]) => h("li", {}, h("p", { text: CHROOT_NOTES[note][lang] }), code(cmd)))),
        h("p", { text: words.chrootLeave }), code(LEAVE_CHROOT)) : null),
    part(words.faultPrevent, h("p", { text: r.prevent[lang] })),
    h("p", {}, refs(r.src, words))));
}
