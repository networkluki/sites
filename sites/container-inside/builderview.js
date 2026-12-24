// Draws the builder: walls, views, the two panes, the list of questions and the commands.
import { PARTS, checks, partLines, script } from "./commands.js?v=c8717b70ed";
import { $, h, showVariant, shownText, variants } from "./dom.js?v=c8717b70ed";
import { fill } from "./format.js?v=c8717b70ed";
import { ENOUGH, QUESTIONS, VIEWS, WALLS, answers, countOn, detour, hostView, insideView, reached, reachesUsers, takeover, works } from "./walls.js?v=c8717b70ed";

/** The view that shows best what a wall does. */
export const VIEW_OF = Object.freeze({ mnt: "files", pid: "ps", uts: "name", ipc: "ipc", net: "net", user: "user", cg: "limits", caps: "rights", seccomp: "rights", nnp: "rights", ro: "files" });
const CLOSED = { ps: (w) => w.pid && w.mnt, name: (w) => w.uts, net: (w) => w.net, files: (w) => w.mnt, user: (w) => w.user, limits: (w) => w.cg, rights: (w) => w.caps, ipc: (w) => w.ipc };
const MARK = { host: "!", own: "○", no: "–" };

const over = (questions, t) => fill(t.reachOver, { list: questions.map((q) => t.questions[q][0].toLowerCase() + t.questions[q].slice(1)).join(", ") });
/** Builds what never changes in number, once per language. */
export function buildBuilder(t) {
  $("walls").replaceChildren(
    ...WALLS.map((id, i) => h("button", { type: "button", class: "wall", id: `wall-${id}`, attrs: { "data-wall": id, "aria-pressed": "false" } }, h("span", { class: "wall-mark", attrs: { "aria-hidden": "true" } }), h("span", { class: "wall-name", text: `${i + 1}. ${t.walls[id].short}` }))),
    h("span", { class: "wall-count", id: "wall-count" }),
  );
  $("views").replaceChildren(...VIEWS.map((id) => h("button", { type: "button", class: "view", attrs: { "data-view": id, "aria-pressed": "false" }, text: t.views[id] })));
  $("questions").replaceChildren(...QUESTIONS.map((id) => h("li", { attrs: { "data-q": id } }, h("span", { class: "q-mark", attrs: { "aria-hidden": "true" } }), h("span", { class: "q-text", text: t.questions[id] }), " ", h("span", { class: "q-answer" }))));
  variants($("view-text"), VIEWS.flatMap((view) => ["open", "closed"].map((state) => [`${view}-${state}`, h("p", { class: state, text: t.viewText[view][state] })])));
  const words = (id, more = "") => [h("h3", { text: t.walls[id].name }), h("p", { text: t.walls[id].what }), h("p", { class: "off", text: `${t.walls[id].off}${more}` })];
  // "most" is never shown: it holds the place for the longest list.
  variants($("reach-over"), ["over", "most", "held", "users"].map((key) => [key, h("p", { text: { held: t.reachHeld, users: t.reachUsers }[key] ?? over(ENOUGH, t) })]));
  variants($("wall-text"), [...WALLS.map((id) => [id, ...words(id)]), ["ro-waits", ...words("ro", ` (${t.walls.ro.short}: ${t.waits}.)`)]]);
}
const paneLines = (lines, t) => lines.map((line) => h("span", { class: `line ${line.kind}` }, line.text || "\u00a0", line.kind === "leak" ? h("span", { class: "sr-only", text: ` (${t.leak})` }) : null, "\n"));

export function updateBuilder({ walls, view, last }, t) {
  for (const id of WALLS) {
    const button = $(`wall-${id}`);
    button.setAttribute("aria-pressed", String(walls[id]));
    button.classList.toggle("waits", walls[id] && !works(walls, id));
    button.title = t.walls[id].name;
  }
  $("wall-count").textContent = fill(t.wallCount, { n: countOn(walls), total: WALLS.length });
  for (const button of $("views").children) button.setAttribute("aria-pressed", String(button.dataset.view === view));
  $("inside").replaceChildren(...paneLines(insideView(walls, view), t));
  $("host").replaceChildren(...paneLines(hostView(walls, view), t));
  showVariant($("view-text"), `${view}-${CLOSED[view](walls) ? "closed" : "open"}`);
  const all = answers(walls);
  const lost = takeover(walls);
  const users = reachesUsers(walls);
  for (const item of $("questions").children) {
    const a = all[item.dataset.q];
    item.dataset.a = a;
    item.querySelector(".q-mark").textContent = MARK[a];
    item.querySelector(".q-answer").textContent = t.answers[a === "no" && (lost || (users && item.dataset.q === "files")) ? "notDirect" : detour(walls, item.dataset.q) ? "detour" : a];
  }
  const list = reached(walls);
  if (lost) $("reach-over").firstElementChild.replaceChildren(h("p", { text: over(list.filter((q) => ENOUGH.includes(q)), t) }));
  showVariant($("reach-over"), lost ? "over" : users ? "users" : "held");
  $("reach-count").textContent = fill(t.reachCount, { n: list.length, total: QUESTIONS.length });
  $("summary").textContent = fill(list.length ? t.summary : t.summaryNone, { n: countOn(walls), total: WALLS.length, m: list.length, q: QUESTIONS.length, list: list.map((q) => t.questions[q]).join(", ") }) + ` ${shownText($("reach-over"))}`;
  showVariant($("wall-text"), last === "ro" && walls.ro && !walls.mnt ? "ro-waits" : (last ?? "mnt"));
}

/** The commands for the walls that are up, each with a word on what it does. */
export function drawCommands(walls, t) {
  const parts = script(walls);
  const first = checks(walls);
  const row = (cmd, why) => h("li", {}, h("code", { text: cmd }), h("span", { class: "why", text: why }));
  // Every part has a button of its own and there is none for all of it: the parts belong in different shells.
  const button = (part, name) => h("button", { type: "button", class: "btn", text: t.copyPart, attrs: { "data-part": part, "aria-label": `${t.copyPart}: ${name}` } });
  $("command-list").replaceChildren(
    ...(first.length ? [h("h4", { text: t.checksTitle }), h("p", { text: t.checksIntro }), h("ul", { class: "commands checks" }, ...first.map((line) => row(line.cmd, t.checkWhy[line.why]))), button("checks", t.checksTitle)] : []),
    ...PARTS.filter((part) => parts[part].length).flatMap((part) => [
      h("h4", { text: t.parts[part] }),
      h("p", { text: t.partNotes[part] }),
      h("ol", { class: "commands" }, ...partLines(part, parts[part]).map((cmd, i) => row(cmd, t.why[parts[part][i].why]))),
      button(part, t.parts[part]),
    ]),
  );
  $("seccomp-note").hidden = !walls.seccomp;
}
