// Draws the risk cards, the measured flags and the explanation of a run line. The line itself is only
// ever shown as text, and the values of variables are not shown at all.
import { $, h } from "./dom.js?v=c8717b70ed";
import { MEASURED, SURVIVES, changes, opensAll } from "./flagfacts.js?v=c8717b70ed";
import { fill } from "./format.js?v=c8717b70ed";
import { options } from "./layersview.js?v=c8717b70ed";
import { STOPPED_IN_PODMAN, findings, hideSecrets, shownImage, shownValue, tally } from "./runline.js?v=c8717b70ed";
import { DOCKER, setWall } from "./walls.js?v=c8717b70ed";

const without = (...ids) => ids.reduce((walls, id) => setWall(walls, id, false), DOCKER);
/** The six cards, and how each looks in the builder: { walls, view, last } or null. */
export const RISKS = Object.freeze({
  privileged: { walls: without("caps", "seccomp"), view: "rights", last: "caps" },
  socket: null,
  host: { walls: without("net"), view: "net", last: "net" },
  root: { walls: DOCKER, view: "user", last: "user" },
  paths: { walls: without("mnt"), view: "files", last: "mnt" },
  limits: { walls: DOCKER, view: "limits", last: "cg" },
});
export const EXAMPLES = Object.freeze({
  risky: "docker run -d --name tools --privileged --network host \\\n  -v /var/run/docker.sock:/var/run/docker.sock \\\n  -v /:/host -e ADMIN_PASSWORD=example \\\n  example/tools",
  web: "docker run -d --name web --restart unless-stopped \\\n  -p 8080:80 -p 5432:5432 \\\n  -v /srv/site:/usr/share/nginx/html:ro \\\n  nginx:1.29",
  good: "docker run -d --name web --user 1000:1000 \\\n  -p 127.0.0.1:8080:8080 --network front \\\n  --read-only --tmpfs /tmp --cap-drop ALL \\\n  --security-opt no-new-privileges \\\n  --memory 256m --cpus 0.5 --pids-limit 100 \\\n  example/web:1.4.2",
});

export function buildRisks(t) {
  $("risk-list").replaceChildren(...Object.entries(RISKS).map(([id, show]) => {
    const words = t.risks[id];
    return h("li", { class: "card risk" }, h("h3", { text: words.name }), h("p", {}, h("strong", { text: `${t.opens}: ` }), words.opens), h("p", {}, h("strong", { text: `${t.instead}: ` }), words.instead),
      show ? h("button", { type: "button", class: "btn", text: t.showWalls, attrs: { "data-risk": id, "aria-label": `${t.showWalls}: ${words.name}` } }) : null);
  }));
  $("survives").replaceChildren(...SURVIVES.map(({ flags, ok, stop }) => h("li", { class: ok ? "" : "unknown" }, h("code", { text: flags }), h("span", { class: "why", text: ok ? `✓ ${t.survivesOk}` : `✕ ${fill(t.survivesStop, { why: t.survivesWhy[stop] })}` }))));
  options($("measured"), MEASURED.map((id) => [id, t.measuredFlags[id]]), $("measured").value || MEASURED[0]);
  $("compare").replaceChildren(h("thead", {}, h("tr", {}, ...t.compareHead.map((text) => (text ? h("th", { scope: "col", text }) : h("td"))))), h("tbody", {}, ...t.compare.map(([head, ...cells]) => h("tr", {}, h("th", { scope: "row", text: head }), ...cells.map((text, i) => h("td", { text, attrs: { "data-head": t.compareHead[i + 1] } }))))));
  drawMeasured(t);
}
export function drawMeasured(t) {
  const flag = $("measured").value;
  const { more, less } = changes(flag);
  const list = (title, ids) => (ids.length ? [h("p", { text: title }), h("ul", { class: "more" }, ...ids.map((id) => h("li", { text: t.questions[id] })))] : []);
  $("measured-result").replaceChildren(...(more.length || less.length ? [...list(t.measuredMore, more), ...(opensAll(flag) ? [h("p", {}, h("strong", { text: `! ${t.measuredOver}` }))] : []), ...(flag === "pid-host" ? [h("p", { text: t.measuredPid })] : []), ...list(t.measuredLess, less)] : [h("p", { text: flag === "remap" ? t.measuredRemap : t.measuredSame })]));
}

/** So many unknown flags are named (and read aloud) at the top. The list below has them all. */
const MOST_UNKNOWN = 6;
const cut = (name) => (name.length > 60 ? `${name.slice(0, 59)}…` : name);
/** The versions that flags.js was compared with. */
const LISTED = { docker: "Docker 29.9.3", podman: "Podman 4.9.3" };
const LEVEL_MARK = { danger: "✕", warn: "!", note: "i", good: "✓" };
/**
 * The sentence on top. counts: from tally. When something in the line was not read, that can open anything: then no
 * number is given as if it were all, and no zero is written at all.
 */
export function sumText(counts, t) {
  if (counts.certain) return fill(t.runSum, counts);
  const look = counts.warn + counts.maybeWarn;
  return [t.runSumUnread, counts.danger ? t.runSumDanger : "", counts.maybeDanger ? t.runSumMaybe : "", counts.danger + counts.maybeDanger ? "" : t.runSumNone, look ? t.runSumLook : ""].filter(Boolean).map((text) => fill(text, { ...counts, look })).join(" ");
}
/** parsed: from parseLine, or null before anything was explained. */
export function drawRun(parsed, lang, t) {
  const box = $("run-result");
  if (!parsed) return box.replaceChildren(h("p", { text: t.runEmpty }));
  if (parsed.error) return box.replaceChildren(h("p", { class: "verdict bad", text: `✕ ${t.runErrors[parsed.error]}` }));
  const found = findings(parsed);
  const filtered = parsed.engine === "podman" && !found.some((f) => ["seccompOff", "privileged"].includes(f.id));
  const apart = parsed.sure && !parsed.imageLive && !parsed.loose.length;
  const engine = parsed.engine === "docker" ? "Docker" : "Podman";
  const stops = parsed.problems.length || !parsed.image ? fill(t.runStop, { engine }) : parsed.unknown.length ? fill(t.runStopFlag, { engine: LISTED[parsed.engine] }) : null;
  const trouble = [
    ...parsed.unknown.slice(0, MOST_UNKNOWN).map((name) => fill(t.runUnknown, { name: cut(name), engine })),
    ...(parsed.unknown.length > MOST_UNKNOWN ? [fill(t.runMore, { n: parsed.unknown.length - MOST_UNKNOWN })] : []),
    ...(parsed.sure ? [] : [t.runUnsure]),
    ...parsed.problems.map((p) => fill({ noValue: t.runNoValue, badBool: t.runBadBool, conflict: t.runConflict, dash: t.runDash, badImage: t.runBadImage }[p.kind], { name: cut(hideSecrets(p.name)) })),
    ...(parsed.image ? [] : [t.runNoImage]),
  ];
  return box.replaceChildren(
    h("p", { class: "run-sum" }, h("strong", { text: sumText(tally(parsed, found), t) })),
    ...(trouble.length ? [h("div", { class: "verdict bad", id: "run-trouble" }, ...trouble.map((text) => h("p", { text: `? ${text}` })), stops ? h("p", { text: stops }) : null)] : []),
    h("ul", { class: "findings" }, ...found.map((f) => {
      const [title, text, safer] = t.findings[f.id];
      const stopped = filtered && STOPPED_IN_PODMAN.includes(f.values.cap) ? ` ${t.podmanStopped}` : "";
      const what = Object.hasOwn(t.capOpens, f.values.cap ?? "") ? `${t.capOpens[f.values.cap]}${stopped} ` : stopped;
      return h("li", { class: `card finding is-${f.level}`, attrs: { "data-id": f.id, ...(f.maybe ? { "data-maybe": "true" } : {}) } }, h("p", { class: "level" }, h("span", { text: LEVEL_MARK[f.level], attrs: { "aria-hidden": "true" } }), ` ${f.maybe ? `${t.runMaybe}: ` : ""}${t.levels[f.level]}`), h("h4", { text: fill(title, f.values) }), h("p", { text: fill(text, { ...f.values, what }) }), safer ? h("p", {}, h("strong", { text: `${t.instead}: ` }), fill(safer, f.values)) : null);
    })),
    h("h3", { text: t.runFlagsTitle }),
    h("ul", { class: "flag-list" }, ...parsed.flags.map((entry) => {
      const value = shownValue(entry);
      return h("li", {}, h("code", { text: `--${entry.flag.name}${value ? ` ${value}` : ""}` }), h("span", { class: "why", text: `${entry.flag[lang]}${entry.live ? ` ${t.runLive}` : ""}` }));
    }), ...parsed.unknown.map((name) => h("li", { class: "unknown" }, h("code", { text: cut(name) }), h("span", { class: "why", text: `? ${fill(t.runUnknown, { name: cut(name), engine })}` }))),
    parsed.image ? h("li", {}, h("code", { text: shownImage(parsed) }), h("span", { class: "why", text: `${t.runImage}${parsed.imageLive ? ` (${t.runImageLive})` : ""}` })) : null,
    // After something that was not read the image can stand somewhere else, and then these words are not a command.
    parsed.command.length ? h("li", { attrs: { id: "run-rest" } }, h("strong", { text: apart ? t.runCommand : t.runRest }), h("span", { class: "why", text: fill(apart ? t.runCommandText : t.runRestText, { n: parsed.command.length }) })) : null),
  );
}
