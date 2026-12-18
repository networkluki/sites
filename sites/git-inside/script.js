/* Git inifrån: a tiny Git in the browser with real object formats and SHA-1 ids (blob, tree, commit), branches, merge and a graph. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Git inifrån", h: "Git inifrån", back: "← Alla sidor", h1: "Git inifrån",
    lead: "Git sparar allt som tre sorters objekt. En blob är innehållet i en fil, ett tree är en mapp och en commit är en ögonblicksbild. Varje objekt får ett namn som är SHA-1 av innehållet. Här är ett litet Git som räknar fram exakt samma nycklar som riktig git.",
    tour: "Visa mig (kör en guidad tur)", restart: "Börja om", wdH: "Arbetskatalogen", newP: "ny-fil.txt", addFile: "Ny fil", del: "Ta bort", termH: "Terminalen", cmdL: "Kommando",
    cmds: "Kommandon: git status, add <fil>|., commit -m \"…\", branch [namn], switch/checkout <branch|id>, merge <branch>, log, cat-file -p <id>, hash-object <fil>",
    graphH: "Historiken", graphA: "Graf över commits och brancher", objH: "Objektdatabasen (.git/objects)", objLead: "Klicka på ett objekt för att se innehållet, precis som git cat-file -p. Lägg märke till att en fil som inte ändras får samma blob i varje commit.",
    commitMsg: "Commit-meddelande:", st: { M: "ändrad", A: "ny", D: "borttagen", S: "redo för commit", U: "inte tillagd" },
    noCommits: "Inga commits ännu.", clean: "Inget att committa, arbetskatalogen är ren.", onBranch: "På branch {b}", detached: "HEAD pekar direkt på commit {c} (ingen branch)",
    staged: "Ändringar som kommer med i nästa commit:", unstaged: "Ändringar som inte är tillagda (git add):", untracked: "Nya filer som git inte följer ännu:",
    created: "Nya objekt: {o}.", reused: "Återanvänder samma blob för {f}, eftersom innehållet inte ändrats.", nothing: "Inget har lagts till med git add.",
    unknown: "Okänt kommando. Prova: git status", noFile: "Filen ”{f}” finns inte.", branchExists: "Branchen ”{b}” finns redan.", noRef: "Hittar ingen branch eller commit som heter ”{r}”.",
    dirty: "Du har ändringar som inte är committade. Gör commit först.", switched: "Bytte till {b}. Arbetskatalogen visar nu den commitens filer.", newBranch: "Skapade branchen {b} vid {c}. Det är bara en liten fil med ett commit-id.",
    upToDate: "Redan uppdaterad.", ff: "Snabbspolning (fast-forward): {b} flyttades fram till {c}. Inga nya objekt behövdes.", merged: "Skapade en merge-commit med två föräldrar.", conflict: "Konflikt i {f}: båda brancherna har ändrat filen. Den här lilla gitten kan inte lösa konflikter, så merge avbröts.",
    needMsg: "Skriv ett meddelande: git commit -m \"…\"", needCommit: "Gör minst en commit först.", tourRunning: "Guidad tur …",
    raw: "Rådata som hashas", sha: "SHA-1", type: { blob: "blob", tree: "tree", commit: "commit" } },
  en: { title: "Git inside", h: "Git inside", back: "← All sites", h1: "Git inside",
    lead: "Git stores everything as three kinds of objects. A blob is the content of a file, a tree is a folder and a commit is a snapshot. Each object is named by the SHA-1 of its content. This is a small Git that computes exactly the same ids as real git.",
    tour: "Show me (run a guided tour)", restart: "Start over", wdH: "Working directory", newP: "new-file.txt", addFile: "New file", del: "Delete", termH: "Terminal", cmdL: "Command",
    cmds: "Commands: git status, add <file>|., commit -m \"…\", branch [name], switch/checkout <branch|id>, merge <branch>, log, cat-file -p <id>, hash-object <file>",
    graphH: "History", graphA: "Graph of commits and branches", objH: "Object database (.git/objects)", objLead: "Click an object to see its content, just like git cat-file -p. Notice that a file that does not change gets the same blob in every commit.",
    commitMsg: "Commit message:", st: { M: "modified", A: "new", D: "deleted", S: "ready to commit", U: "not added" },
    noCommits: "No commits yet.", clean: "Nothing to commit, working tree clean.", onBranch: "On branch {b}", detached: "HEAD points straight at commit {c} (no branch)",
    staged: "Changes to be committed:", unstaged: "Changes not added (git add):", untracked: "New files git does not track yet:",
    created: "New objects: {o}.", reused: "Reuses the same blob for {f}, because the content did not change.", nothing: "Nothing has been added with git add.",
    unknown: "Unknown command. Try: git status", noFile: "The file “{f}” does not exist.", branchExists: "The branch “{b}” already exists.", noRef: "Cannot find a branch or commit called “{r}”.",
    dirty: "You have changes that are not committed. Commit first.", switched: "Switched to {b}. The working directory now shows that commit's files.", newBranch: "Created the branch {b} at {c}. It is just a small file with a commit id.",
    upToDate: "Already up to date.", ff: "Fast-forward: {b} moved forward to {c}. No new objects were needed.", merged: "Created a merge commit with two parents.", conflict: "Conflict in {f}: both branches changed the file. This little git cannot resolve conflicts, so the merge was aborted.",
    needMsg: "Write a message: git commit -m \"…\"", needCommit: "Make at least one commit first.", tourRunning: "Guided tour …",
    raw: "Raw data that is hashed", sha: "SHA-1", type: { blob: "blob", tree: "tree", commit: "commit" } }
};
const enc = new TextEncoder(), dec = new TextDecoder();
const hexOf = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const sha1 = async bytes => hexOf(await crypto.subtle.digest("SHA-1", bytes));
const cat = (...parts) => { const n = parts.reduce((a, p) => a + p.length, 0), o = new Uint8Array(n); let i = 0; for (const p of parts) { o.set(p, i); i += p.length; } return o; };

/* ---------- repository state ---------- */
let R;
function fresh() {
  const sv = KIT.lang === "sv";
  R = { wd: { "README.md": sv ? "# Mitt projekt\n\nEtt litet test av git.\n" : "# My project\n\nA small git test.\n", "hej.txt": sv ? "Hej världen!\n" : "Hello world!\n" },
    index: {}, objects: new Map(), order: [], refs: { main: null }, head: { ref: "main" }, seq: 0, sel: null };
}
async function store(type, body) {
  const full = cat(enc.encode(`${type} ${body.length}\0`), body), id = await sha1(full);
  const isNew = !R.objects.has(id);
  if (isNew) { R.objects.set(id, { type, body, n: R.order.length }); R.order.push(id); }
  return { id, isNew };
}
const headCommit = () => R.head.ref ? R.refs[R.head.ref] : R.head.id;
function parseCommit(id) {
  const o = R.objects.get(id); if (!o || o.type !== "commit") return null;
  const s = dec.decode(o.body), [hdr, ...rest] = s.split("\n\n"), lines = hdr.split("\n");
  return { tree: lines.find(l => l.startsWith("tree ")).slice(5), parents: lines.filter(l => l.startsWith("parent ")).map(l => l.slice(7)), msg: rest.join("\n\n").trim(), time: +(/> (\d+)/.exec(hdr) || [])[1] };
}
function parseTree(id) {
  const b = R.objects.get(id).body, out = {}; let i = 0;
  while (i < b.length) { const sp = b.indexOf(32, i), nul = b.indexOf(0, sp); const name = dec.decode(b.slice(sp + 1, nul)); out[name] = hexOf(b.slice(nul + 1, nul + 21)); i = nul + 21; }
  return out;
}
const treeOf = c => c ? parseTree(parseCommit(c).tree) : {};
const blobText = id => dec.decode(R.objects.get(id).body);
async function blobId(text) { const body = enc.encode(text); return sha1(cat(enc.encode(`blob ${body.length}\0`), body)); }
const short = id => id ? id.slice(0, 7) : "";

/* ---------- commands ---------- */
const out = [];
function say(s, cls = "") { out.push({ s, cls }); }
async function status() {
  const head = treeOf(headCommit()), rows = { staged: [], unstaged: [], untracked: [] };
  const paths = new Set([...Object.keys(R.wd), ...Object.keys(R.index), ...Object.keys(head)]);
  for (const p of [...paths].sort()) {
    const inIdx = R.index[p], inHead = head[p], wdId = p in R.wd ? await blobId(R.wd[p]) : null;
    if (inIdx !== inHead) rows.staged.push(`${!inHead ? t("st").A : !inIdx ? t("st").D : t("st").M}: ${p}`);
    if (inIdx && wdId !== inIdx) rows.unstaged.push(`${wdId ? t("st").M : t("st").D}: ${p}`);
    if (!inIdx && !inHead && wdId) rows.untracked.push(p);
  }
  return rows;
}
async function run(line) {
  const m = line.trim().match(/^git\s+(\S+)\s*(.*)$/); say("$ " + line.trim(), "in");
  if (!m) { say(t("unknown"), "bad"); return; }
  const [, cmd, rest] = m, args = rest.match(/"[^"]*"|'[^']*'|\S+/g) || [];
  const arg = args[0] ? args[0].replace(/^["']|["']$/g, "") : "";
  if (cmd === "status") {
    const s = await status(), hc = headCommit();
    say(R.head.ref ? t("onBranch", { b: R.head.ref }) : t("detached", { c: short(hc) }));
    if (!hc) say(t("noCommits"), "muted");
    if (!s.staged.length && !s.unstaged.length && !s.untracked.length) { say(t("clean"), "ok"); return; }
    if (s.staged.length) { say(t("staged")); s.staged.forEach(x => say("    " + x, "ok")); }
    if (s.unstaged.length) { say(t("unstaged")); s.unstaged.forEach(x => say("    " + x, "bad")); }
    if (s.untracked.length) { say(t("untracked")); s.untracked.forEach(x => say("    " + x, "bad")); }
  } else if (cmd === "add") {
    const list = arg === "." || arg === "-A" ? [...new Set([...Object.keys(R.wd), ...Object.keys(R.index)])] : args.map(a => a.replace(/^["']|["']$/g, ""));
    const made = [];
    for (const p of list) {
      if (p in R.wd) { const r = await store("blob", enc.encode(R.wd[p])); R.index[p] = r.id; if (r.isNew) made.push(`blob ${short(r.id)} (${p})`); }
      else if (p in R.index) delete R.index[p];
      else { say(t("noFile", { f: p }), "bad"); return; }
    }
    say(made.length ? t("created", { o: made.join(", ") }) : "OK", "ok");
  } else if (cmd === "commit") {
    const mi = args.indexOf("-m"), msg = mi >= 0 && args[mi + 1] ? args.slice(mi + 1).join(" ").replace(/^["']|["']$/g, "") : "";
    if (!msg) { say(t("needMsg"), "bad"); return; }
    const parent = headCommit(), head = treeOf(parent);
    const canon = o => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]]));
    if (!Object.keys(R.index).length || canon(R.index) === canon(head)) { say(t("nothing"), "bad"); return; }
    await commitTree(msg, parent ? [parent] : [], head);
  } else if (cmd === "branch") {
    if (!arg) { Object.keys(R.refs).forEach(b => say((R.head.ref === b ? "* " : "  ") + b + (R.refs[b] ? "  " + short(R.refs[b]) : ""))); return; }
    if (!headCommit()) { say(t("needCommit"), "bad"); return; }
    if (R.refs[arg] !== undefined) { say(t("branchExists", { b: arg }), "bad"); return; }
    R.refs[arg] = headCommit(); say(t("newBranch", { b: arg, c: short(R.refs[arg]) }), "ok");
  } else if (cmd === "checkout" || cmd === "switch") {
    let target = args.includes("-b") || args.includes("-c") ? args[args.length - 1] : arg;
    if (args.includes("-b") || args.includes("-c")) { if (!headCommit()) { say(t("needCommit"), "bad"); return; } if (R.refs[target] !== undefined) { say(t("branchExists", { b: target }), "bad"); return; } R.refs[target] = headCommit(); }
    const s = await status(); if (s.staged.length || s.unstaged.length) { say(t("dirty"), "bad"); return; }
    let id = R.refs[target], ref = target;
    if (id === undefined) { id = R.order.find(o => o.startsWith(target) && R.objects.get(o).type === "commit"); ref = null; if (!id || target.length < 4) { say(t("noRef", { r: target }), "bad"); return; } }
    R.head = ref ? { ref } : { id };
    loadTree(id); say(t("switched", { b: ref || short(id) }), "ok");
  } else if (cmd === "merge") {
    const other = R.refs[arg]; if (!other) { say(t("noRef", { r: arg }), "bad"); return; }
    const me = headCommit(); if (!me) { say(t("needCommit"), "bad"); return; }
    const s = await status(); if (s.staged.length || s.unstaged.length) { say(t("dirty"), "bad"); return; }
    const anc = ancestors(me);
    if (anc.has(other)) { say(t("upToDate"), "ok"); return; }
    if (ancestors(other).has(me)) { setHead(other); loadTree(other); say(t("ff", { b: R.head.ref || "HEAD", c: short(other) }), "ok"); return; }
    const base = mergeBase(me, other), bt = treeOf(base), ot = treeOf(me), tt = treeOf(other), result = {};
    for (const p of new Set([...Object.keys(bt), ...Object.keys(ot), ...Object.keys(tt)])) {
      const b = bt[p], o = ot[p], th = tt[p];
      if (o === th) { if (o) result[p] = o; }
      else if (o === b) { if (th) result[p] = th; }
      else if (th === b) { if (o) result[p] = o; }
      else { say(t("conflict", { f: p }), "bad"); return; }
    }
    R.index = result; await commitTree(`Merge branch '${arg}'`, [me, other], ot); loadTree(headCommit()); say(t("merged"), "ok");
  } else if (cmd === "log") {
    let c = headCommit(); if (!c) { say(t("noCommits"), "muted"); return; }
    const seen = new Set(), q = [c];
    while (q.length) { c = q.shift(); if (seen.has(c)) continue; seen.add(c); const p = parseCommit(c); say(`${short(c)} ${p.msg}${p.parents.length > 1 ? " (merge)" : ""}`, "log"); q.push(...p.parents); }
  } else if (cmd === "cat-file") {
    const id = R.order.find(o => o.startsWith(args[args.length - 1] || "-")); if (!id) { say(t("noRef", { r: args[args.length - 1] || "" }), "bad"); return; }
    R.sel = id; catFile(id).split("\n").forEach(l => say(l, "raw"));
  } else if (cmd === "hash-object") {
    if (!(arg in R.wd)) { say(t("noFile", { f: arg }), "bad"); return; }
    say(await blobId(R.wd[arg]), "ok");
  } else say(t("unknown"), "bad");
}
function setHead(id) { if (R.head.ref) R.refs[R.head.ref] = id; else R.head.id = id; }
function loadTree(id) { const tr = treeOf(id); R.wd = {}; R.index = {}; for (const [p, b] of Object.entries(tr)) { R.wd[p] = blobText(b); R.index[p] = b; } }
function ancestors(id) { const s = new Set(), q = [id]; while (q.length) { const c = q.pop(); if (!c || s.has(c)) continue; s.add(c); q.push(...parseCommit(c).parents); } return s; }
function mergeBase(a, b) { const A = ancestors(a); const q = [b], seen = new Set(); while (q.length) { const c = q.shift(); if (seen.has(c)) continue; seen.add(c); if (A.has(c)) return c; q.push(...parseCommit(c).parents); } return null; }
async function commitTree(msg, parents, prevTree) {
  const names = Object.keys(R.index).sort(), made = [], reused = [];
  const entries = names.map(n => cat(enc.encode(`100644 ${n}\0`), new Uint8Array(R.index[n].match(/../g).map(h => parseInt(h, 16)))));
  names.forEach(n => { if (prevTree[n] === R.index[n]) reused.push(n); });
  const tr = await store("tree", cat(...entries)); if (tr.isNew) made.push(`tree ${short(tr.id)}`);
  const ts = Math.floor(Date.now() / 1000) + (R.seq++), off = -new Date().getTimezoneOffset(), tz = (off >= 0 ? "+" : "-") + String(Math.floor(Math.abs(off) / 60)).padStart(2, "0") + String(Math.abs(off) % 60).padStart(2, "0");
  const who = `Du <du@example.com> ${ts} ${tz}`;
  const body = `tree ${tr.id}\n${parents.map(p => `parent ${p}\n`).join("")}author ${who}\ncommitter ${who}\n\n${msg}\n`;
  const cm = await store("commit", enc.encode(body)); made.push(`commit ${short(cm.id)}`);
  setHead(cm.id); R.sel = cm.id;
  say(`[${R.head.ref || "detached"} ${short(cm.id)}] ${msg}`, "ok");
  say(t("created", { o: made.join(", ") }), "muted");
  if (reused.length) say(t("reused", { f: reused.join(", ") }), "muted");
}
function catFile(id) {
  const o = R.objects.get(id);
  if (o.type === "blob") return dec.decode(o.body);
  if (o.type === "commit") return dec.decode(o.body);
  return Object.entries(parseTree(id)).map(([n, b]) => `100644 blob ${b}\t${n}`).join("\n");
}

/* ---------- rendering ---------- */
function renderFiles() {
  $("#files").innerHTML = Object.keys(R.wd).sort().map(p => `<div class="file"><div class="fh"><b>${E(p)}</b><button type="button" class="linkish" data-del="${E(p)}">${E(t("del"))}</button></div><textarea data-f="${E(p)}" aria-label="${E(p)}" rows="${Math.min(6, R.wd[p].split("\n").length + 1)}" spellcheck="false">${E(R.wd[p])}</textarea></div>`).join("");
}
function renderTerm() { const el = $("#term"); el.innerHTML = out.slice(-200).map(o => `<div class="tl ${o.cls}">${E(o.s)}</div>`).join(""); el.scrollTop = el.scrollHeight; }
function renderGraph() {
  const commits = R.order.filter(id => R.objects.get(id).type === "commit").reverse();
  const svg = $("#graph");
  if (!commits.length) { svg.setAttribute("viewBox", "0 0 400 40"); svg.innerHTML = `<text x="10" y="25" class="mu">${E(t("noCommits"))}</text>`; return; }
  const lanes = [], pos = {};
  commits.forEach((c, row) => {
    let i = lanes.indexOf(c); if (i < 0) { i = lanes.indexOf(null); if (i < 0) { i = lanes.length; lanes.push(null); } }
    pos[c] = { row, lane: i };
    const ps = parseCommit(c).parents; lanes[i] = ps[0] || null;
    for (let k = 0; k < lanes.length; k++) if (k !== i && lanes[k] === c) lanes[k] = null;
    ps.slice(1).forEach(p => { if (!lanes.includes(p)) { const f = lanes.indexOf(null); if (f >= 0) lanes[f] = p; else lanes.push(p); } });
  });
  const X = l => 24 + l * 28, Y = r => 22 + r * 40, W = 640, Hh = Y(commits.length - 1) + 24;
  let edges = "", nodes = "";
  const labels = {}; Object.entries(R.refs).forEach(([b, id]) => { if (id) (labels[id] = labels[id] || []).push(b); });
  const hc = headCommit();
  commits.forEach(c => { parseCommit(c).parents.forEach(p => { if (!pos[p]) return; const a = pos[c], b = pos[p]; edges += `<path d="M${X(a.lane)} ${Y(a.row)} C${X(a.lane)} ${Y(a.row) + 20} ${X(b.lane)} ${Y(b.row) - 20} ${X(b.lane)} ${Y(b.row)}" class="lane${b.lane % 4}"/>`; }); });
  const maxLane = Math.max(...Object.values(pos).map(p => p.lane));
  commits.forEach(c => {
    const p = pos[c], pc = parseCommit(c), lx = X(maxLane) + 24;
    const tags = (labels[c] || []).map(b => `<tspan class="br${R.head.ref === b ? " hd" : ""}">${E((R.head.ref === b ? "HEAD → " : "") + b)}</tspan>`).join(" ");
    nodes += `<g class="cm${R.sel === c ? " sel" : ""}" data-id="${c}" tabindex="0"><circle cx="${X(p.lane)}" cy="${Y(p.row)}" r="${c === hc ? 9 : 7}" class="lane${p.lane % 4}${c === hc ? " head" : ""}"/><text x="${lx}" y="${Y(p.row) + 4}"><tspan class="id">${short(c)}</tspan> ${E(pc.msg.slice(0, 48))} ${tags}${!R.head.ref && c === hc ? ' <tspan class="br hd">HEAD</tspan>' : ""}</text></g>`;
  });
  svg.setAttribute("viewBox", `0 0 ${W} ${Hh}`); svg.setAttribute("width", W); svg.setAttribute("height", Hh);
  svg.innerHTML = edges + nodes;
}
function renderObjects() {
  const ty = t("type");
  $("#olist").innerHTML = R.order.slice().reverse().map(id => { const o = R.objects.get(id); return `<li><button type="button" class="ob ob-${o.type}${R.sel === id ? " sel" : ""}" data-id="${id}"><span class="ty">${ty[o.type]}</span><code>${short(id)}</code><small>${o.type === "commit" ? E(parseCommit(id).msg.slice(0, 28)) : o.type === "blob" ? E(blobText(id).split("\n")[0].slice(0, 26)) : Object.keys(parseTree(id)).length + " st"}</small></button></li>`; }).join("") || `<li class="muted small">–</li>`;
  const id = R.sel && R.objects.has(R.sel) ? R.sel : null;
  if (!id) { $("#oview").innerHTML = ""; return; }
  const o = R.objects.get(id), header = `${o.type} ${o.body.length}\\0`;
  const content = catFile(id).replace(/\b([0-9a-f]{40})\b/g, "\u0001$1\u0002");
  const html = E(content).replace(/\u0001([0-9a-f]{40})\u0002/g, (_, h) => `<button type="button" class="hl" data-id="${h}">${h}</button>`);
  $("#oview").innerHTML = `<p><span class="ty ob-${o.type}">${ty[o.type]}</span> <code class="full">${id}</code></p><pre class="cat">${html}</pre><p class="muted small">${E(t("raw"))}: <code>${E(header)}</code> + ${o.body.length} byte → ${E(t("sha"))}</p>`;
}
function renderAll() { renderFiles(); renderTerm(); renderGraph(); renderObjects(); }

/* ---------- events ---------- */
async function exec(line) { await run(line); renderAll(); }
$("#cmdF").addEventListener("submit", e => { e.preventDefault(); const v = $("#cmd").value; if (!v.trim()) return; $("#cmd").value = ""; exec(/^git\b/.test(v.trim()) ? v : "git " + v); });
document.querySelectorAll("[data-cmd]").forEach(b => b.addEventListener("click", () => exec(b.dataset.cmd)));
$("#qCommit").addEventListener("click", () => { $("#cmd").value = 'git commit -m ""'; $("#cmd").focus(); $("#cmd").setSelectionRange(15, 15); });
$("#files").addEventListener("input", e => { const ta = e.target.closest("[data-f]"); if (ta) R.wd[ta.dataset.f] = ta.value; });
$("#files").addEventListener("click", e => { const b = e.target.closest("[data-del]"); if (b) { delete R.wd[b.dataset.del]; renderFiles(); } });
$("#addFile").addEventListener("click", () => { const n = $("#newName").value.trim().replace(/[^\w.\-åäöÅÄÖ]/g, ""); if (!n || n in R.wd) return; R.wd[n] = ""; $("#newName").value = ""; renderFiles(); const ta = document.querySelector(`[data-f="${CSS.escape(n)}"]`); if (ta) ta.focus(); });
const pick = e => { const b = e.target.closest("[data-id]"); if (b) { R.sel = b.dataset.id; renderGraph(); renderObjects(); } };
$("#olist").addEventListener("click", pick); $("#oview").addEventListener("click", pick); $("#graph").addEventListener("click", pick);
$("#graph").addEventListener("keydown", e => { if (e.key === "Enter") pick(e); });
$("#restart").addEventListener("click", () => { fresh(); out.length = 0; renderAll(); });
$("#tour").addEventListener("click", async () => {
  fresh(); out.length = 0; $("#tour").disabled = true;
  const sv = KIT.lang === "sv", wait = ms => new Promise(r => setTimeout(r, ms));
  const steps = [
    () => exec("git status"), () => exec("git add ."), () => exec(sv ? 'git commit -m "Första commit"' : 'git commit -m "First commit"'),
    () => { R.wd["hej.txt"] += sv ? "Nu med en rad till.\n" : "Now with one more line.\n"; renderFiles(); return exec("git status"); },
    () => exec("git add hej.txt"), () => exec(sv ? 'git commit -m "Längre hälsning"' : 'git commit -m "Longer greeting"'),
    () => exec("git switch -c idé"), () => { R.wd["ide.txt"] = sv ? "En ny idé.\n" : "A new idea.\n"; renderFiles(); return exec("git add ."); },
    () => exec(sv ? 'git commit -m "Lägg till idé"' : 'git commit -m "Add idea"'), () => exec("git switch main"),
    () => { R.wd["README.md"] += sv ? "\nNu med fler rader.\n" : "\nNow with more lines.\n"; renderFiles(); return exec("git add ."); },
    () => exec(sv ? 'git commit -m "Uppdatera README"' : 'git commit -m "Update README"'), () => exec("git merge idé"), () => exec("git log")
  ];
  for (const s of steps) { await s(); await wait(650); }
  $("#tour").disabled = false;
});
KIT.i18n(D, () => { if (!R) fresh(); renderAll(); });
if (!R) { fresh(); renderAll(); }
