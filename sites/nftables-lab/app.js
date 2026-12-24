// The page: keeps the state, listens to the controls and decides what is drawn again. The reader's text is
// only ever put on the page as text, never sent anywhere, and saved only while the box is ticked.
import { parseAddress } from "./addr.js?v=7b76a23bcf";
import { analyse } from "./analysis.js?v=7b76a23bcf";
import { MAX_PROBES, difference, interesting } from "./compare.js?v=7b76a23bcf";
import { compile } from "./compile.js?v=7b76a23bcf";
import { $, h } from "./dom.js?v=7b76a23bcf";
import { createEditor } from "./editor.js?v=7b76a23bcf";
import { LIMITS, evaluate } from "./engine.js?v=7b76a23bcf";
import { errorText } from "./explain.js?v=7b76a23bcf";
import { PROBE_DEFAULTS } from "./exposure.js?v=7b76a23bcf";
import { EXAMPLE_IDS, exampleOf, exampleText, isExample } from "./examples.js?v=7b76a23bcf";
import { fill, hiddenLines, visible } from "./format.js?v=7b76a23bcf";
import { UI, UI_LANGS, pickUiLang } from "./i18n.js?v=7b76a23bcf";
import { showHops, showProblems, showState, showTrace, showVerdict } from "./labview.js?v=7b76a23bcf";
import { MAX_INPUT } from "./lexer.js?v=7b76a23bcf";
import { MISSIONS, solvedBy } from "./missions.js?v=7b76a23bcf";
import { ICMP6_TYPES, ICMP_TYPES } from "./names.js?v=7b76a23bcf";
import { CT_CHOICES, PATHS, PORT_PROTOS, describePacket, makePacket, packetKey } from "./packet.js?v=7b76a23bcf";
import { PACKETS, PACKET_IDS, STANDARD, replyTo } from "./packets.js?v=7b76a23bcf";
import { showReview, showRollout } from "./reviewview.js?v=7b76a23bcf";
import { rollout } from "./rollout.js?v=7b76a23bcf";
import { answerQuestion, buildFacts, buildGlossary, buildMissions, buildQuiz, markSolved } from "./sections.js?v=7b76a23bcf";
import { KEYS, emptyProgress, formatOwn, formatProgress, parseOwn, parseProgress, readSettings } from "./storage.js?v=7b76a23bcf";
import { MAX_IMPORT, MAX_TESTS, exportTests, importTests, readTest, runTests } from "./suite.js?v=7b76a23bcf";
import { buildTests, packetLine, showChanges, showResults } from "./testview.js?v=7b76a23bcf";
import { decider, lineMarks } from "./trace.js?v=7b76a23bcf";
import { formatHash, parseHash, plainTarget } from "./urlstate.js?v=7b76a23bcf";

const source = $("source");
const oldSource = $("old-source");
const editor = createEditor({ source, gutter: $("gutter"), bands: $("bands") });
const FIELDS = ["path", "iif", "oif", "saddr", "daddr", "proto", "ct", "sport", "dport", "flags", "icmpType", "icmpCode", "mark"];
const PROTO_CHOICES = ["tcp", "udp", "icmp", "icmpv6", "sctp", "gre", "esp"];
const FLAG_CHOICES = ["syn", "syn,ack", "ack", "psh,ack", "fin,ack", "rst", "rst,ack", "none", "fin,psh,urg", "syn,fin"];

// --- Storage: every call may fail, and then the page goes on without it ------------------------------------------
let storageWorks = true;
const store = {
  get(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      storageWorks = false;
      return null;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
  remove(key) {
    try {
      window.localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  },
};

// --- State -----------------------------------------------------------------------------------------------------------------
let lang = pickUiLang(store.get(KEYS.lang), navigator.languages);
let t = UI[lang];
let progress = emptyProgress();
let origin = null; // the example the text began as
let model = compile("");
let result = null;
let packet = null;
let packetProblem = null;
let limits = "free";
let tests = [];
let results = [];
let settings = readSettings({ ...PROBE_DEFAULTS });
let review = { findings: [], open: null, login: null, unchecked: [] };
let keep = false;
let holdSave = false; // a link has put an example over the saved text: nothing is saved until the reader chooses
let undoAction = null;
let changed = [];
let compareRun = 0; // the number of the running comparison; a new one stops the old
let later = 0;
let saver = 0;
let toastTimer = 0;

// --- Messages -----------------------------------------------------------------------------------------------------------------
function notice(text) {
  $("notice-text").textContent = text;
  $("notice").hidden = false;
}
function toast(text, undo = null) {
  undoAction = undo;
  $("toast-text").textContent = text;
  $("undo").hidden = undo === null;
  $("toast").hidden = false;
  $("live").textContent = text;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    if ($("toast").contains(document.activeElement)) return;
    $("toast").hidden = true;
  }, undo ? 12000 : 5000);
}

// --- Drawing ---------------------------------------------------------------------------------------------------------------------
function readPacket() {
  const input = {};
  for (const f of FIELDS) input[f] = $(`f-${f}`).value;
  if (input.flags === "none") input.flags = "";
  const made = makePacket(input);
  packet = made.packet;
  packetProblem = made.packet ? null : made.errors.map((e) => t.packetErrors[e]).join(" ");
  $("packet-error").textContent = packetProblem ?? "";
  for (const f of FIELDS) {
    const wrong = made.errors.some((e) => e === f || e === `${f}Lo` || (e === "family" && (f === "saddr" || f === "daddr")) || (e === "icmpFamily" && f === "proto"));
    if (wrong) $(`f-${f}`).setAttribute("aria-invalid", "true");
    else $(`f-${f}`).removeAttribute("aria-invalid");
  }
}
function showFields() {
  const path = $("f-path").value;
  const proto = $("f-proto").value;
  const show = { iif: path === "in" || path === "fwd", oif: path === "out" || path === "fwd", sport: ["tcp", "udp", "sctp"].includes(proto) || (packet && PORT_PROTOS.has(packet.proto)), flags: proto === "tcp", icmpType: proto.startsWith("icmp") };
  show.dport = show.sport;
  show.icmpCode = show.icmpType;
  for (const [id, on] of Object.entries(show)) $(`l-${id}`).hidden = !on;
}
/** The verdict, the marks and the trace: after every change of the text or the packet. */
function drawVerdict({ announce = false, top = false } = {}) {
  readPacket();
  showFields();
  result = packet ? evaluate(model, packet, { limits }) : null;
  const usable = result && result.verdict !== "error";
  editor.mark(usable ? lineMarks(result) : new Map(), model.errors, model.notes.filter((n) => n.kind !== "version"));
  showVerdict(result, lang, t, packet || model.status === "error" ? null : packetProblem);
  showTrace(result, model, lang, t);
  showHops(usable ? result : null, t);
  if (top) {
    $("trace-body").scrollTop = 0;
    const by = usable ? decider(result) : null;
    if (by?.line) editor.reveal(by.line);
  }
  if (announce) $("live").textContent = `${$("verdict-word").textContent}. ${$("verdict-why").textContent}`;
}
/** Everything that takes longer: review, tests, missions. */
function drawRest() {
  window.clearTimeout(later);
  later = 0;
  review = analyse(model, settings);
  if (model.status !== "error") for (const line of hiddenLines(source.value)) review.findings.unshift({ code: "hidden", severity: "danger", line, args: {}, certain: true, fix: null });
  showReview(review, model, settings, lang, t);
  showRollout(source.value, model, settings, t);
  drawTests();
  if ($("change-list").childElementCount || compareRun) $("compare-status").textContent = t.compareStale;
  document.documentElement.dataset.settled = "true";
}
function drawTests() {
  results = runTests(tests, model, { limits });
  showResults(tests, results, t);
  const codes = new Set(review.findings.map((f) => f.code));
  const fresh = solvedBy({ model, origin, codes, tests, results }).filter((id) => !progress.solved.includes(id));
  if (fresh.length === 0) return;
  progress.solved = MISSIONS.map((m) => m.id).filter((id) => progress.solved.includes(id) || fresh.includes(id));
  store.set(KEYS.progress, formatProgress(progress));
  for (const id of fresh) markSolved(id, progress.solved, t);
  toast(fill(t.missionDone, { name: t.missions[fresh[0]].name }));
}
function readText({ announce = false, now = false } = {}) {
  document.documentElement.dataset.settled = "false";
  model = compile(source.value);
  editor.recount();
  showState(model, t);
  showProblems(model, lang, t);
  $("example").value = exampleOf(source.value) ?? "";
  drawVerdict({ announce });
  window.clearTimeout(later);
  if (now) drawRest();
  else later = window.setTimeout(drawRest, 60);
}

// --- The text ---------------------------------------------------------------------------------------------------------------------
let typing = 0;
function setText(text, from, { undoText = null } = {}) {
  const before = { text: source.value, origin };
  const own = before.text.trim() !== "" && exampleOf(before.text) === null;
  const held = holdSave;
  window.clearTimeout(typing);
  typing = 0;
  origin = from;
  source.value = text;
  source.scrollTop = 0;
  source.scrollLeft = 0;
  readText({ announce: true });
  if (own || undoText) toast(undoText ?? t.replaced, () => {
    setText(before.text, before.origin);
    hold(held);
  });
}
function flushTyping() {
  if (!typing) return;
  window.clearTimeout(typing);
  typing = 0;
  readText();
}
source.addEventListener("input", () => {
  document.documentElement.dataset.settled = "false";
  editor.recount();
  editor.draw();
  window.clearTimeout(typing);
  typing = window.setTimeout(() => {
    typing = 0;
    readText();
    saveSoon();
  }, source.value.length > 50_000 ? 500 : 180);
});
$("example").addEventListener("change", (event) => {
  const id = event.target.value;
  if (!isExample(id)) return;
  setText(exampleText(id, lang), id);
  updateHash();
  saveSoon();
});
$("clear").addEventListener("click", () => {
  setText("", null, { undoText: t.cleared });
  saveSoon();
});

// --- The packet ------------------------------------------------------------------------------------------------------------------
const option = (value, text) => h("option", { value, text });
function fillSelect(id, options, value) {
  const select = $(id);
  if (value !== null && value !== undefined && !options.some(([v]) => v === value)) options.push([value, value]);
  select.replaceChildren(...options.map(([v, text]) => option(v, text)));
  if (value !== null && value !== undefined) select.value = value;
}
function icmpOptions(value) {
  const six = $("f-proto").value === "icmpv6" || (parseAddress($("f-daddr").value) ?? parseAddress($("f-saddr").value))?.fam === 6;
  const names = Object.keys(six ? ICMP6_TYPES : ICMP_TYPES);
  fillSelect("f-icmpType", names.map((n) => [n, n]), value ?? names[0]);
}
/** Puts a packet (as an input object) into the form. */
function setPacket(input, preset = "") {
  const p = { sport: 51000, dport: 443, flags: "syn", icmpCode: 0, mark: "", ct: "auto", iif: settings.iif, oif: settings.iif, ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) };
  if (p.flags === "") p.flags = "none";
  fillSelect("f-proto", PROTO_CHOICES.map((v) => [v, v]), String(p.proto));
  fillSelect("f-flags", FLAG_CHOICES.map((v) => [v, t.flagNames[v]]), p.flags);
  for (const f of ["path", "iif", "oif", "saddr", "daddr", "ct", "sport", "dport", "icmpCode", "mark"]) $(`f-${f}`).value = String(p[f]);
  icmpOptions(p.icmpType === undefined ? null : String(p.icmpType));
  $("preset").value = preset;
  drawVerdict({ announce: true, top: true });
}
$("preset").addEventListener("change", (event) => {
  if (!PACKET_IDS.includes(event.target.value)) return;
  setPacket(PACKETS[event.target.value], event.target.value);
  updateHash();
  saveSoon();
});
$("packet-form").addEventListener("submit", (event) => event.preventDefault());
$("packet-form").addEventListener("input", (event) => {
  if (event.target.id === "f-limits") {
    limits = LIMITS.includes(event.target.value) ? event.target.value : "free";
    drawVerdict({ announce: true });
    drawTests();
    updateHash();
    return;
  }
  if (["f-proto", "f-saddr", "f-daddr"].includes(event.target.id)) {
    const old = $("f-icmpType").value;
    icmpOptions(null);
    if ([...$("f-icmpType").options].some((o) => o.value === old)) $("f-icmpType").value = old;
  }
  $("preset").value = "";
  drawVerdict({ announce: true });
  saveSoon();
});
$("reply").addEventListener("click", () => {
  if (!packet) return toast(t.needPacket);
  const answer = replyTo(packet);
  if (!answer) return toast(t.noReply);
  setPacket(describePacket(answer));
  saveSoon();
  return undefined;
});

// --- The review --------------------------------------------------------------------------------------------------------------------
for (const key of ["iif", "admin", "port"]) {
  $(`set-${key}`).addEventListener("input", () => {
    const wrong = [];
    const iif = $("set-iif").value.trim();
    const admin = $("set-admin").value.trim();
    const port = $("set-port").value.trim();
    const badIif = !/^[^\s/"'*]{1,15}$/.test(iif) || iif === "lo";
    const badAdmin = !parseAddress(admin);
    const badPort = !/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535;
    if (badIif) wrong.push(t.setWrong.iif);
    if (badAdmin) wrong.push(fill(t.setWrong.admin, { used: PROBE_DEFAULTS.admin }));
    if (badPort) wrong.push(t.setWrong.port);
    for (const [id, bad] of [["set-iif", badIif], ["set-admin", badAdmin], ["set-port", badPort]]) $(id).toggleAttribute("aria-invalid", bad);
    for (const [id, bad] of [["set-iif", badIif], ["set-admin", badAdmin], ["set-port", badPort]]) if (bad) $(id).setAttribute("aria-invalid", "true");
    $("settings-error").textContent = wrong.join(" ");
    settings = { iif: badIif ? PROBE_DEFAULTS.iif : iif, admin: badAdmin ? PROBE_DEFAULTS.admin : admin, port: badPort ? PROBE_DEFAULTS.port : Number(port) };
    flushTyping();
    drawRest();
    saveSoon();
  });
}
function showSettings() {
  $("set-iif").value = settings.iif;
  $("set-admin").value = settings.admin;
  $("set-port").value = String(settings.port);
}

// --- Tests --------------------------------------------------------------------------------------------------------------------------
function rebuildTests() {
  buildTests(tests, t);
  drawTests();
  saveSoon();
}
function nameFor(p) {
  const id = PACKET_IDS.find((key) => packetKey(makePacket(PACKETS[key]).packet) === packetKey(p));
  return id ? t.packets[id] : packetLine(p, t);
}
function addCurrent() {
  flushTyping();
  if (!packet) return toast(t.needPacket);
  if (tests.length >= MAX_TESTS) return toast(t.testsFull);
  const verdict = result?.verdict;
  const name = nameFor(packet).slice(0, 80);
  // What it gives now is the best guess for what is wanted; the reader changes it.
  tests.push({ name, want: verdict === "accept" ? "accept" : "block", packet });
  rebuildTests();
  return toast(fill(t.testAdded, { name }));
}
$("save-test").addEventListener("click", addCurrent);
$("add-current").addEventListener("click", addCurrent);
$("add-standard").addEventListener("click", () => {
  const have = new Set(tests.map((x) => packetKey(x.packet)));
  const fresh = STANDARD.map((s) => readTest({ name: t.packets[s.id], want: s.want, packet: s.packet })).filter((x) => !have.has(packetKey(x.packet)));
  const room = fresh.slice(0, MAX_TESTS - tests.length);
  tests.push(...room);
  rebuildTests();
  toast(room.length < fresh.length ? t.testsFull : fill(t.testsAdded, { n: room.length }));
});
$("remove-all").addEventListener("click", () => {
  const before = tests;
  tests = [];
  rebuildTests();
  toast(t.testsRemoved, () => {
    tests = before;
    rebuildTests();
  });
  $("add-standard").focus();
});
$("export-tests").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([exportTests(tests)], { type: "application/json" }));
  const link = h("a", { href: url, download: "nftables-tests.json" });
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$("import-tests").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  let read = { tests: [], bad: 0, error: "size" };
  try {
    if (file.size <= MAX_IMPORT * 2) read = importTests(await file.text());
  } catch {
    read.error = "json";
  }
  event.target.value = "";
  if (read.error) return toast(t.importWrong[read.error]);
  const before = tests;
  tests = [...tests, ...read.tests].slice(0, MAX_TESTS);
  rebuildTests();
  return toast(fill(t.imported, { n: tests.length - before.length, bad: read.bad }), () => {
    tests = before;
    rebuildTests();
  });
});
$("test-list").addEventListener("change", (event) => {
  const i = Number(event.target.closest("[data-test]")?.dataset.test);
  if (!tests[i] || event.target.tagName !== "SELECT") return;
  tests[i] = { ...tests[i], want: event.target.value };
  drawTests();
  saveSoon();
});
$("test-list").addEventListener("input", (event) => {
  const i = Number(event.target.closest("[data-test]")?.dataset.test);
  if (!tests[i] || !event.target.classList.contains("test-name")) return;
  tests[i] = { ...tests[i], name: event.target.value };
  saveSoon();
});
$("test-list").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.load !== undefined) openPacket(tests[Number(button.dataset.load)].packet);
  if (button.dataset.remove !== undefined) {
    const i = Number(button.dataset.remove);
    const before = tests;
    const name = visible(tests[i].name) || packetLine(tests[i].packet, t);
    tests = tests.filter((_, k) => k !== i);
    rebuildTests();
    (document.querySelector(`[data-remove="${Math.min(i, tests.length - 1)}"]`) ?? $("add-standard")).focus();
    toast(fill(t.testRemoved, { name }), () => {
      tests = before;
      rebuildTests();
    });
  }
});
function openPacket(p) {
  setPacket(describePacket(p));
  goTo("packet");
}

// --- Comparison -----------------------------------------------------------------------------------------------------------------
let oldModel = null;
function clearComparison(text) {
  compareRun = 0;
  changed = [];
  $("change-list").replaceChildren();
  $("compare-status").textContent = text;
}
async function runComparison() {
  flushTyping();
  if (!oldSource.value.trim()) return clearComparison(t.compareWait);
  oldModel = compile(oldSource.value);
  if (oldModel.status === "error") return clearComparison(fill(t.compareErrorOld, { error: `${fill(t.line, { line: oldModel.errors[0].line })}: ${errorText(oldModel.errors[0], lang, t)}` }));
  if (model.status === "error") return clearComparison(t.compareErrorNew);
  clearComparison("");
  const mine = Math.floor(performance.now() * 1000) + 1;
  compareRun = mine;
  const next = model;
  const own = tests.map((x) => ({ packet: x.packet, name: x.name || packetLine(x.packet, t) }));
  const made = interesting([oldModel, next], { iif: settings.iif }).slice(0, MAX_PROBES);
  const total = own.length + made.length;
  const found = [];
  let unknown = 0;
  let paused = performance.now();
  for (let i = 0; i < total; i += 1) {
    const item = i < own.length ? own[i] : { packet: makePacket(made[i - own.length]).packet, name: "" };
    if (item.packet) {
      const d = difference(oldModel, next, item.packet, { limits });
      if (d?.unknown) unknown += 1;
      if (d && d.before !== d.after) found.push({ ...d, name: item.name });
    }
    // Let the page breathe between slices of work.
    if (performance.now() - paused > 40) {
      $("compare-status").textContent = fill(t.compareBusy, { done: i + 1, total });
      await new Promise((done) => window.setTimeout(done, 0));
      if (compareRun !== mine) return undefined;
      paused = performance.now();
    }
  }
  if (next !== model) return clearComparison(t.compareStale);
  changed = found;
  const parts = [found.length ? fill(t.compareDiff, { tried: total, n: found.length }) : fill(t.compareSame, { tried: total })];
  if (unknown) parts.push(fill(t.compareUnknown, { n: unknown }));
  $("compare-status").textContent = parts.join(" ");
  showChanges(changed, limits, t);
  return undefined;
}
$("compare-run").addEventListener("click", runComparison);
$("old-example").addEventListener("change", (event) => {
  if (!isExample(event.target.value)) return;
  oldSource.value = exampleText(event.target.value, lang);
  clearComparison("");
  updateHash();
  saveSoon();
});
oldSource.addEventListener("input", () => {
  $("old-example").value = exampleOf(oldSource.value) ?? "";
  clearComparison("");
  saveSoon();
});
$("take-current").addEventListener("click", () => {
  flushTyping();
  oldSource.value = source.value;
  $("old-example").value = exampleOf(oldSource.value) ?? "";
  clearComparison("");
  saveSoon();
});
$("change-list").addEventListener("click", (event) => {
  const item = changed[Number(event.target.closest("[data-change]")?.dataset.change)];
  if (!item) return;
  if (item.limits !== limits) {
    limits = item.limits;
    $("f-limits").value = limits;
    drawTests();
  }
  openPacket(item.packet);
});

// --- Missions, quiz, glossary ------------------------------------------------------------------------------------------------------
$("mission-list").addEventListener("click", (event) => {
  const id = event.target.closest("[data-go]")?.dataset.go;
  const mission = MISSIONS.find((m) => m.id === id);
  if (!mission) return;
  if (mission.example) {
    setText(exampleText(mission.example, lang), mission.example);
    updateHash();
    saveSoon();
    goTo("lab");
  } else goTo("tests");
});
$("quiz-list").addEventListener("change", (event) => {
  const input = event.target;
  progress.answers = { ...progress.answers, [input.name]: Number(input.value) };
  store.set(KEYS.progress, formatProgress(progress));
  answerQuestion(input.name, progress.answers, lang, t);
});
$("quiz-reset").addEventListener("click", () => {
  progress.answers = {};
  store.set(KEYS.progress, formatProgress(progress));
  buildQuiz(progress.answers, lang, t);
});
$("glossary-search").addEventListener("input", () => buildGlossary($("glossary-search").value, lang, t));

// --- Files, copying and links ------------------------------------------------------------------------------------------------------
$("file").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  const name = visible(file.name, 60);
  let text = null;
  try {
    if (file.size > MAX_INPUT * 3) text = undefined;
    else text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(await file.arrayBuffer()); // file.text() would hide the BOM
  } catch {
    text = null;
  }
  event.target.value = "";
  if (text === undefined || (text && text.length > MAX_INPUT)) return toast(t.fileTooBig);
  if (text === null || /[\u0000\ufffd]/.test(text)) return toast(t.fileUnreadable);
  if (text.startsWith("\ufeff")) notice(t.fileBom);
  else if (text.includes("\r\n")) notice(t.fileWindows);
  setText(text.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n"), null, { undoText: fill(t.fileOpened, { name }) });
  saveSoon();
  return undefined;
});
async function copyText(text, good, bad) {
  try {
    await navigator.clipboard.writeText(text);
    toast(good);
  } catch {
    toast(bad);
  }
}
$("copy-rules").addEventListener("click", () => copyText(source.value.endsWith("\n") || source.value === "" ? source.value : `${source.value}\n`, t.copyRulesDone, t.copyFailedText));
$("step-list").addEventListener("click", (event) => {
  const id = event.target.closest("[data-copy]")?.dataset.copy;
  const step = rollout(source.value, settings, t.say).find((s) => s.id === id);
  if (step) copyText(`${step.lines.join("\n")}\n`, t.commandsCopied, t.copyFailedText);
});
const hashNow = () => formatHash({ example: exampleOf(source.value) ?? origin ?? "web", packet: $("preset").value, limits, old: $("old-example").value || null });
function updateHash() {
  history.replaceState(null, "", hashNow() || location.pathname + location.search);
}
$("share").addEventListener("click", () => {
  updateHash();
  copyText(location.href, t.copied, t.copyFailed);
});
function goTo(id) {
  const target = $(id);
  if (!target) return;
  const at = target.querySelector("h2") ?? target;
  at.tabIndex = -1;
  at.focus({ preventScroll: true });
  target.scrollIntoView();
}

// --- Saving --------------------------------------------------------------------------------------------------------------------------
function saveNow() {
  window.clearTimeout(saver);
  saver = 0;
  if (!keep || holdSave) return true;
  const good = store.set(KEYS.own, formatOwn({ text: source.value, old: oldSource.value, origin, tests, settings, packet }));
  if (!good) toast(t.keepFailed);
  return good;
}
function saveSoon() {
  if (!keep || holdSave) return;
  window.clearTimeout(saver);
  saver = window.setTimeout(saveNow, 400);
}
/** While on, nothing is saved, and the reader is asked which text is to be kept. */
function hold(on) {
  holdSave = on;
  $("held").hidden = !on;
}
$("held-over").addEventListener("click", () => {
  hold(false);
  if (saveNow()) toast(t.kept);
  $("keep").focus({ preventScroll: true });
});
$("held-back").addEventListener("click", () => {
  const { status, own } = parseOwn(store.get(KEYS.own));
  if (status !== "ok") return;
  setText(own.text, own.origin);
  takeOwn(own);
  hold(false);
  history.replaceState(null, "", location.pathname + location.search);
  showSettings();
  drawLanguage();
  source.focus({ preventScroll: true });
});
$("keep").addEventListener("change", (event) => {
  keep = event.target.checked;
  hold(false);
  if (keep) {
    if (saveNow()) toast(t.kept);
    else {
      keep = false;
      event.target.checked = false;
    }
  } else {
    window.clearTimeout(saver);
    store.remove(KEYS.own);
    store.remove(KEYS.ownBackup);
    toast(t.erased);
  }
});
window.addEventListener("pagehide", () => {
  if (saver || typing) saveNow();
});

// --- Clicks on line numbers, messages and the language -----------------------------------------------------------------------------
document.addEventListener("click", (event) => {
  const line = event.target.closest?.("[data-line]");
  if (line) editor.go(Number(line.dataset.line), Number(line.dataset.col ?? 1), line.dataset.end ? Number(line.dataset.end) : null);
});
$("notice-close").addEventListener("click", () => {
  $("notice").hidden = true;
  $("lab").focus({ preventScroll: true });
});
$("undo").addEventListener("click", () => {
  const action = undoAction;
  $("toast").hidden = true;
  undoAction = null;
  if (action) {
    action();
    $("toast").hidden = true;
    saveSoon();
  }
  source.focus({ preventScroll: true });
});
for (const button of document.querySelectorAll("[data-ui-lang]")) {
  button.addEventListener("click", () => {
    const next = button.dataset.uiLang;
    if (!UI_LANGS.includes(next) || next === lang) return;
    flushTyping();
    const example = exampleOf(source.value);
    const old = exampleOf(oldSource.value);
    lang = next;
    t = UI[lang];
    store.set(KEYS.lang, lang);
    // An untouched example follows the language; its comments have the same number of lines.
    if (example) source.value = exampleText(example, lang);
    if (old) oldSource.value = exampleText(old, lang);
    drawLanguage();
  });
}
const lookup = (key) => key.split(".").reduce((at, part) => at?.[part], t);
function drawLanguage() {
  document.documentElement.lang = lang;
  for (const button of document.querySelectorAll("[data-ui-lang]")) button.setAttribute("aria-pressed", String(button.dataset.uiLang === lang));
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = lookup(el.dataset.i18n);
  for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", lookup(el.dataset.i18nLabel));
  for (const el of document.querySelectorAll("[data-i18n-title]")) el.title = lookup(el.dataset.i18nTitle);
  const keepValue = (id, options, fallback) => fillSelect(id, options, $(id).value || fallback);
  const own = (text) => h("option", { value: "", text, hidden: true });
  const preset = $("preset").value;
  $("preset").replaceChildren(own(t.ownPacket), ...PACKET_IDS.map((id) => option(id, t.packets[id])));
  $("preset").value = preset;
  $("example").replaceChildren(own(t.ownText), ...EXAMPLE_IDS.map((id) => option(id, t.examples[id])));
  $("example").value = exampleOf(source.value) ?? "";
  $("old-example").replaceChildren(own(t.ownText), ...EXAMPLE_IDS.map((id) => option(id, t.examples[id])));
  $("old-example").value = exampleOf(oldSource.value) ?? "";
  keepValue("f-path", PATHS.map((v) => [v, t.paths[v]]), "in");
  keepValue("f-ct", CT_CHOICES.map((v) => [v, t.ctNames[v]]), "auto");
  keepValue("f-flags", FLAG_CHOICES.map((v) => [v, t.flagNames[v]]), "syn");
  keepValue("f-proto", PROTO_CHOICES.map((v) => [v, v]), "tcp");
  fillSelect("f-limits", LIMITS.map((v) => [v, t.limitNames[v]]), limits);
  buildTests(tests, t);
  buildMissions(progress.solved, t);
  buildQuiz(progress.answers, lang, t);
  buildGlossary($("glossary-search").value, lang, t);
  buildFacts(t);
  clearComparison("");
  readText({ now: true });
}

// --- Start ---------------------------------------------------------------------------------------------------------------------------
function applyHash() {
  const { state, invalid, plain } = parseHash(location.hash);
  if (plain) return plainTarget(location.hash);
  if (invalid.length) notice(fill(t.badHash, { keys: invalid.join(", ") }));
  if (!state) return null;
  limits = state.limits;
  $("f-limits").value = limits;
  if (state.old) {
    oldSource.value = exampleText(state.old, lang);
    $("old-example").value = state.old;
  }
  if (exampleOf(source.value) !== state.example) {
    flushTyping();
    if (saver) saveNow(); // the last words that were written
    setText(exampleText(state.example, lang), state.example);
    if (keep) hold(true);
  }
  setPacket(PACKETS[state.packet], state.packet);
  drawRest();
  return null;
}
/** The saved texts, tests and settings, in the place of those that are here. */
function takeOwn(own) {
  ({ origin, tests, settings } = own);
  source.value = own.text;
  oldSource.value = own.old;
  if (!parseAddress(settings.admin)) settings.admin = PROBE_DEFAULTS.admin;
  if (!settings.iif) settings.iif = PROBE_DEFAULTS.iif;
}
function start() {
  const saved = parseProgress(store.get(KEYS.progress));
  progress = saved.progress;
  if (saved.status === "corrupt") {
    store.set(KEYS.progressBackup, String(store.get(KEYS.progress)).slice(0, 20_000));
    store.remove(KEYS.progress);
    notice(t.corruptProgress);
  }
  const own = parseOwn(store.get(KEYS.own));
  let first = PACKETS.https;
  let preset = "https";
  if (own.status === "corrupt") {
    store.set(KEYS.ownBackup, String(store.get(KEYS.own)));
    store.remove(KEYS.own);
    notice(t.corruptOwn);
  }
  origin = "web";
  source.value = exampleText("web", lang);
  const reloaded = performance.getEntriesByType?.("navigation")[0]?.type === "reload";
  // After a reload, or for a link to the example the text began as, the saved text goes before the link.
  const savedFirst = own.status === "ok" && (reloaded || own.own.origin === parseHash(location.hash).state?.example);
  if (own.status === "ok") {
    keep = true;
    $("keep").checked = true;
    takeOwn(own.own);
    if (own.own.packet) {
      first = describePacket(own.own.packet);
      preset = PACKET_IDS.find((id) => packetKey(makePacket(PACKETS[id]).packet) === packetKey(own.own.packet)) ?? "";
    }
  }
  showSettings();
  $("preset").replaceChildren(...PACKET_IDS.map((id) => option(id, id)));
  drawLanguage();
  setPacket(first, preset);
  const target = savedFirst ? null : applyHash();
  window.addEventListener("hashchange", () => {
    if (plainTarget(location.hash) === null || location.hash.includes("=")) applyHash();
  });
  if (!storageWorks) notice(t.storageBlocked);
  $("live").textContent = "";
  document.documentElement.dataset.ready = "true";
  if (target) $(target)?.scrollIntoView();
}
start();
