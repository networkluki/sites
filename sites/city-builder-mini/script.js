const $ = s => document.querySelector(s), E = KIT.esc;
const COLS = 28, ROWS = 18;
// tool: [emoji, cost, colour]
const TOOLS = { road:["🛣️", 10, "#3b4252"], res:["🏠", 50, "#2e8b57"], com:["🏬", 80, "#2f6fb5"], ind:["🏭", 100, "#a07a2c"], power:["⚡", 600, "#c9a227"], water:["💧", 400, "#2a9fd6"], park:["🌳", 60, "#2f7d32"], school:["🏫", 500, "#7b5ea7"], bulldoze:["🚜", 5, "#555"] };
const D = {
  sv:{title:"Ministaden",h:"Ministaden",back:"← Alla sidor",toolsH:"Bygg",newG:"🗑 Ny stad",demandH:"Efterfrågan",newsH:"Nyheter",
    tools:{road:"Väg",res:"Bostäder",com:"Handel",ind:"Industri",power:"Kraftverk",water:"Vattentorn",park:"Park",school:"Skola",bulldoze:"Riv"},
    hud:"💰 <b>{m}</b> kr · 👥 <b>{p}</b> invånare · 💼 <b>{j}</b> jobb · 😊 <b>{h}</b> % · 📅 {d}",speeds:["⏸ Paus","▶ Normal","⏩ Snabb"],
    tip:"Välj något att bygga och klicka eller dra på kartan. Bostäder, handel och industri växer bara om de ligger vid en väg och har el och vatten.",
    noMoney:"Inte tillräckligt med pengar!",d:{r:"Bostäder",c:"Handel",i:"Industri"},confirm:"Börja om med en ny stad?",
    news:{start:"Välkommen, borgmästare! Bygg en väg först.",grow:"Staden har nu {p} invånare! 🎉",noPower:"Invånarna klagar: flera hus saknar el ⚡",noWater:"Kranarna är torra – bygg ett vattentorn 💧",pollution:"Industriröken stör grannarna – plantera parker 🌳",broke:"Kassan är tom! Höj inkomsterna eller bygg mindre.",school:"Skolan gör invånarna gladare 🏫",jobs:"Det saknas jobb – bygg handel och industri.",workers:"Företagen hittar inte personal – bygg bostäder."},
    inspect:"{n} · nivå {l} · el {p} · vatten {w}",yes:"✔",no:"✘"},
  en:{title:"Mini city",h:"Mini city",back:"← All sites",toolsH:"Build",newG:"🗑 New city",demandH:"Demand",newsH:"News",
    tools:{road:"Road",res:"Housing",com:"Shops",ind:"Industry",power:"Power plant",water:"Water tower",park:"Park",school:"School",bulldoze:"Bulldoze"},
    hud:"💰 <b>{m}</b> · 👥 <b>{p}</b> people · 💼 <b>{j}</b> jobs · 😊 <b>{h}</b>% · 📅 {d}",speeds:["⏸ Pause","▶ Normal","⏩ Fast"],
    tip:"Choose something to build and click or drag on the map. Housing, shops and industry only grow next to a road with power and water.",
    noMoney:"Not enough money!",d:{r:"Housing",c:"Shops",i:"Industry"},confirm:"Start over with a new city?",
    news:{start:"Welcome, mayor! Build a road first.",grow:"The city now has {p} people! 🎉",noPower:"Residents complain: several houses have no power ⚡",noWater:"The taps are dry – build a water tower 💧",pollution:"Factory smoke bothers the neighbours – plant parks 🌳",broke:"The treasury is empty! Raise income or build less.",school:"The school makes residents happier 🏫",jobs:"Not enough jobs – build shops and industry.",workers:"Companies can't find staff – build housing."},
    inspect:"{n} · level {l} · power {p} · water {w}",yes:"✔",no:"✘"}
};
const t = (k, v) => KIT.t(k, v);
const blank = () => ({ map:Array.from({ length:ROWS }, () => Array.from({ length:COLS }, () => ({ k:null, lv:0 }))), money:3000, day:0, news:[], milestone:0, speed:1 });
let G = KIT.store.get("city-save", null) || blank(), tool = "road", stats = {};
if (!G.map || G.map.length !== ROWS) G = blank();
if (!G.news.length) G.news.unshift(["start"]);
const cv = $("#cv"), g = cv.getContext("2d"); let TS = 28;
function size(){ const w = cv.parentElement.clientWidth - 24; TS = Math.max(16, Math.min(34, Math.floor(w / COLS))); const d = Math.min(2, devicePixelRatio || 1); cv.width = COLS * TS * d; cv.height = ROWS * TS * d; cv.style.width = COLS * TS + "px"; cv.style.height = ROWS * TS + "px"; g.setTransform(d, 0, 0, d, 0, 0); draw(); }
const inb = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS, cell = (x, y) => G.map[y][x];
function near(x, y, kind, r){ for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (inb(x + i, y + j) && cell(x + i, y + j).k === kind) return true; return false; }
function roadAdj(x, y){ return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inb(x + a, y + b) && cell(x + a, y + b).k === "road"); }
function compute(){
  let pop = 0, jobs = 0, upkeep = 0, unpowered = 0, dry = 0, poll = 0, parks = 0, schools = 0, zones = { res:0, com:0, ind:0 };
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const c = cell(x, y); if (!c.k) continue;
    c.pw = near(x, y, "power", 6); c.wt = near(x, y, "water", 5); c.rd = roadAdj(x, y);
    if (c.k === "res") { pop += [0, 8, 25, 60][c.lv]; zones.res++; if (!c.pw) unpowered++; if (!c.wt) dry++; if (near(x, y, "ind", 2)) poll++; }
    if (c.k === "com") { jobs += [0, 6, 18, 40][c.lv]; zones.com++; }
    if (c.k === "ind") { jobs += [0, 10, 25, 50][c.lv]; zones.ind++; }
    if (c.k === "park") parks++; if (c.k === "school") schools++;
    upkeep += { road:1, power:30, water:20, park:2, school:25 }[c.k] || 0; }
  const nr = Math.max(1, zones.res), happy = Math.round(Math.max(0, Math.min(100, 60 + Math.min(20, parks * 3) + Math.min(16, schools * 8) - poll / nr * 25 - unpowered / nr * 30 - dry / nr * 30 + (pop === 0 || jobs >= pop * .5 ? 10 : -10))));
  const tax = Math.round(pop * .9 + jobs * .6);
  const dR = Math.max(-1, Math.min(1, (jobs * 1.6 - pop) / 60 + .4)), dC = Math.max(-1, Math.min(1, (pop * .35 - jobs * .5) / 40 + .2)), dI = Math.max(-1, Math.min(1, (pop * .4 - jobs * .5) / 40 + .25));
  stats = { pop, jobs, upkeep, tax, happy, unpowered, dry, poll, schools, dR, dC, dI };
}
function tick(){
  compute();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const c = cell(x, y); if (!["res", "com", "ind"].includes(c.k)) continue;
    const dem = c.k === "res" ? stats.dR : c.k === "com" ? stats.dC : stats.dI, ok = c.rd && c.pw && c.wt;
    if (ok && dem > 0 && c.lv < 3 && Math.random() < .12 + dem * .2 + (stats.happy - 50) / 400) c.lv++;
    else if ((!ok || dem < -.5) && c.lv > 0 && Math.random() < .08) c.lv--; }
  G.money += Math.round((stats.tax - stats.upkeep) / 4); G.day++;
  compute();
  const N = k => { if (!G.news.length || G.news[0][0] !== k) G.news.unshift([k, { p:stats.pop }]); G.news = G.news.slice(0, 12); };
  if (G.day % 15 === 0) { if (stats.unpowered > 2) N("noPower"); else if (stats.dry > 2) N("noWater"); else if (stats.poll > 2) N("pollution"); else if (stats.pop > 40 && stats.jobs < stats.pop * .3) N("jobs"); else if (stats.jobs > stats.pop * 1.5 && stats.jobs > 30) N("workers"); }
  if (G.money < 0 && G.day % 10 === 0) N("broke");
  const ms = [100, 250, 500, 1000, 2000, 5000].find(m => stats.pop >= m && G.milestone < m); if (ms) { G.milestone = ms; N("grow"); }
  KIT.store.set("city-save", G); ui(); draw();
}
function draw(){
  g.fillStyle = "#16301d"; g.fillRect(0, 0, COLS * TS, ROWS * TS);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const c = cell(x, y), px = x * TS, py = y * TS;
    g.strokeStyle = "#1e3d26"; g.strokeRect(px + .5, py + .5, TS - 1, TS - 1);
    if (!c.k) continue; const T = TOOLS[c.k];
    if (c.k === "road") { g.fillStyle = "#3b4252"; g.fillRect(px, py, TS, TS); g.fillStyle = "#e5c07b88"; const h = [[1, 0], [-1, 0]].some(([a, b]) => inb(x + a, y + b) && cell(x + a, y + b).k === "road"), v = [[0, 1], [0, -1]].some(([a, b]) => inb(x + a, y + b) && cell(x + a, y + b).k === "road"); if (h || !v) g.fillRect(px + 2, py + TS / 2 - 1, TS - 4, 2); if (v) g.fillRect(px + TS / 2 - 1, py + 2, 2, TS - 4); continue; }
    g.fillStyle = T[2] + (["res", "com", "ind"].includes(c.k) ? ["55", "88", "bb", "ff"][c.lv] : "cc"); g.fillRect(px + 1, py + 1, TS - 2, TS - 2);
    if (["res", "com", "ind"].includes(c.k) && c.lv === 0) { g.strokeStyle = T[2]; g.setLineDash([3, 3]); g.strokeRect(px + 3, py + 3, TS - 6, TS - 6); g.setLineDash([]); }
    else { g.font = `${Math.round(TS * .62)}px system-ui`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(c.k === "res" ? ["", "🏠", "🏘️", "🏢"][c.lv] : c.k === "com" ? ["", "🏪", "🏬", "🏦"][c.lv] : c.k === "ind" ? ["", "🏭", "🏭", "🏗️"][c.lv] : T[0], px + TS / 2, py + TS / 2 + 1); }
    if (["res", "com", "ind"].includes(c.k) && (!c.pw || !c.wt || !c.rd)) { g.font = `${Math.round(TS * .38)}px system-ui`; g.fillText(!c.rd ? "🚧" : !c.pw ? "⚡" : "💧", px + TS - 7, py + 8); } }
  if (hover) { g.strokeStyle = "#fff"; g.lineWidth = 2; g.strokeRect(hover[0] * TS + 1, hover[1] * TS + 1, TS - 2, TS - 2); g.lineWidth = 1; }
}
let hover = null, painting = false;
function place(x, y){
  if (!inb(x, y)) return; const c = cell(x, y), cost = TOOLS[tool][1];
  if (tool === "bulldoze") { if (!c.k) return; c.k = null; c.lv = 0; G.money -= cost; }
  else { if (c.k === tool) return; if (G.money < cost) { flash(t("noMoney")); return; } c.k = tool; c.lv = 0; G.money -= cost; if (tool === "school") { G.news.unshift(["school"]); } }
  compute(); ui(); draw();
}
function flash(m){ $("#tip").textContent = m; clearTimeout(flash.t); flash.t = setTimeout(() => $("#tip").textContent = t("tip"), 2000); }
const at = e => { const r = cv.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / TS), Math.floor((e.clientY - r.top) / TS)]; };
cv.addEventListener("pointerdown", e => { painting = true; cv.setPointerCapture(e.pointerId); place(...at(e)); });
cv.addEventListener("pointermove", e => { const p = at(e); hover = p; if (painting && ["road", "bulldoze", "res", "com", "ind", "park"].includes(tool)) place(...p); else draw();
  const c = inb(...p) && cell(...p); if (c && c.k && !painting) $("#tip").textContent = t("inspect", { n:t("tools")[c.k], l:c.lv, p:c.pw ? t("yes") : t("no"), w:c.wt ? t("yes") : t("no") }); });
cv.addEventListener("pointerleave", () => { hover = null; draw(); });
addEventListener("pointerup", () => { painting = false; KIT.store.set("city-save", G); });
let timer = null;
function setSpeed(s){ G.speed = s; clearInterval(timer); if (s) timer = setInterval(tick, s === 1 ? 1000 : 300); ui(); }
$("#speed").onclick = () => setSpeed((G.speed + 1) % 3);
$("#newG").onclick = () => { if (confirm(t("confirm"))) { G = blank(); G.news.unshift(["start"]); KIT.store.set("city-save", G); compute(); ui(); draw(); setSpeed(1); } };
$("#tools").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; tool = b.dataset.k; ui(); });
function ui(){
  const s = stats; $("#hud").innerHTML = t("hud", { m:G.money.toLocaleString(KIT.lang), p:s.pop || 0, j:s.jobs || 0, h:s.happy ?? 60, d:(KIT.lang === "sv" ? "dag " : "day ") + G.day });
  $("#tools").innerHTML = Object.entries(TOOLS).map(([k, [e, c]]) => `<button type="button" data-k="${k}" aria-pressed="${k === tool}">${e} ${E(t("tools")[k])}<small>${c}</small></button>`).join("");
  $("#speed").textContent = t("speeds")[G.speed];
  $("#demand").innerHTML = [["r", s.dR, "#2e8b57"], ["c", s.dC, "#2f6fb5"], ["i", s.dI, "#a07a2c"]].map(([k, v, col]) => `<div><i style="height:${Math.max(4, Math.abs(v || 0) * 60)}px;background:${(v || 0) >= 0 ? col : "#ff5b6b"}"></i>${E(t("d")[k])}</div>`).join("");
  $("#news").innerHTML = G.news.map(([k, v]) => `<li>${E(t("news")[k] ? t("news")[k].replace("{p}", (v && v.p) || stats.pop) : k)}</li>`).join("");
}
addEventListener("resize", size);
KIT.i18n(D, () => { ui(); $("#tip").textContent = t("tip"); });
compute(); size(); setSpeed(G.speed ?? 1);
