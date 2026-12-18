/* Evolutionssimulatorn: creatures with genes (speed, size, sense) eat, split with mutations and die. Selection does the rest. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Evolutionssimulatorn", h: "Evolutionssimulatorn", back: "← Alla sidor", h1: "Naturligt urval, live",
    lead: "Varje varelse har gener för fart, storlek och synfält. Den äter mat för att få energi, och när den har tillräckligt med energi delar den sig. Ungen får föräldrarnas gener med små slumpmässiga förändringar (mutationer). Varelser som klarar sig bättre får fler ungar, så generna i hela populationen förändras över tid. Det är evolution.",
    pause: "⏸ Pausa", play: "▶ Fortsätt", speed: "Fart", disaster: "☄️ Katastrof", reset: "↺ Ny värld", food: "Mat per sekund", mut: "Mutationer", pred: "Rovdjur: stora kan äta små", showSense: "Visa synfält", worldA: "Världen med varelser och mat",
    popH: "Population", traitH: "Genomsnittliga gener", gSpeed: "fart", gSize: "storlek", gSense: "synfält", whyH: "Vad ska man titta efter?",
    st: { pop: "Varelser", food: "Mat", gen: "Högsta generation", time: "Tid", speed: "Fart (snitt)", size: "Storlek (snitt)", sense: "Synfält (snitt)", born: "Födda / döda" },
    hov: "Generation {g} · fart {sp} · storlek {sz} · synfält {se} · energi {e}", extinct: "Utdöda! Tryck ”Ny värld”.",
    why: ["Med lite mat vinner ofta snåla varelser: små och långsamma kostar mindre energi.", "Med mycket mat lönar sig fart: den som hinner först får maten. Men en liten kropp kan inte springa fort, så fart kräver storlek.", "Synfält kostar energi men hjälper att hitta mat. Se hur det balanseras.", "Slå på rovdjur: storlek blir plötsligt värdefullt, både för att äta och för att inte bli uppäten.", "Katastrofen dödar 70 % på måfå. Överlevarnas gener blir startpunkten (flaskhalseffekt).", "Utan mutationer (0) kan populationen inte anpassa sig när förutsättningarna ändras."] },
  en: { title: "Evolution simulator", h: "Evolution simulator", back: "← All sites", h1: "Natural selection, live",
    lead: "Each creature has genes for speed, size and sense range. It eats food to get energy, and when it has enough energy it splits in two. The child gets its parent's genes with small random changes (mutations). Creatures that do better have more children, so the genes of the whole population change over time. That is evolution.",
    pause: "⏸ Pause", play: "▶ Resume", speed: "Speed", disaster: "☄️ Disaster", reset: "↺ New world", food: "Food per second", mut: "Mutations", pred: "Predators: big ones can eat small ones", showSense: "Show sense range", worldA: "The world with creatures and food",
    popH: "Population", traitH: "Average genes", gSpeed: "speed", gSize: "size", gSense: "sense", whyH: "What to look for",
    st: { pop: "Creatures", food: "Food", gen: "Highest generation", time: "Time", speed: "Speed (avg)", size: "Size (avg)", sense: "Sense (avg)", born: "Born / died" },
    hov: "Generation {g} · speed {sp} · size {sz} · sense {se} · energy {e}", extinct: "Extinct! Press “New world”.",
    why: ["With little food, thrifty creatures often win: small and slow ones use less energy.", "With plenty of food, speed pays off: whoever gets there first gets the food. But a small body cannot run fast, so speed needs size.", "Sense range costs energy but helps find food. Watch it balance out.", "Turn on predators: size suddenly becomes valuable, both to eat and to avoid being eaten.", "The disaster kills 70 % at random. The survivors' genes become the new starting point (bottleneck effect).", "Without mutations (0) the population cannot adapt when conditions change."] }
};

const W = 900, H = 560, CELL = 60;
const cv = $("#world"), g = cv.getContext("2d");
let creatures, food, tick, born, died, maxGen, hist, running = true;
const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function make(genes, x, y, energy, gen) { return { ...genes, x, y, dir: rnd(0, 6.283), energy, gen, alive: true }; }
function reset() {
  creatures = Array.from({ length: 40 }, () => make({ speed: rnd(0.9, 1.6), size: rnd(5, 8), sense: rnd(40, 80), hue: rnd(0, 360) }, rnd(0, W), rnd(0, H), 120, 1));
  food = Array.from({ length: 120 }, () => ({ x: rnd(0, W), y: rnd(0, H) }));
  tick = 0; born = 0; died = 0; maxGen = 1; hist = [];
}
const topSpeed = c => Math.min(c.speed, 0.5 + 0.3 * c.size); // a small body cannot move very fast
const cost = c => 0.03 + 0.0002 * c.size ** 3 * topSpeed(c) ** 2 + 0.0008 * c.sense; // ~ kinetic energy (mass ∝ size³) + the cost of senses
const wrapD = (a, b, L) => { let d = b - a; if (d > L / 2) d -= L; if (d < -L / 2) d += L; return d; };
function grid(list) { const m = new Map(); list.forEach((o, i) => { const k = Math.floor(o.x / CELL) + "," + Math.floor(o.y / CELL); if (!m.has(k)) m.set(k, []); m.get(k).push(i); }); return m; }
function near(m, x, y, r) { const out = [], cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), n = Math.ceil(r / CELL); for (let dx = -n; dx <= n; dx++) for (let dy = -n; dy <= n; dy++) { const kx = ((cx + dx) % Math.ceil(W / CELL) + Math.ceil(W / CELL)) % Math.ceil(W / CELL), ky = ((cy + dy) % Math.ceil(H / CELL) + Math.ceil(H / CELL)) % Math.ceil(H / CELL); const l = m.get(kx + "," + ky); if (l) out.push(...l); } return out; }

function step() {
  tick++;
  const rate = +$("#food").value / 60, mut = +$("#mut").value / 100, pred = $("#pred").checked;
  for (let k = Math.floor(rate) + (Math.random() < rate % 1 ? 1 : 0); k > 0; k--) if (food.length < 700) food.push({ x: rnd(0, W), y: rnd(0, H) });
  const fg = grid(food), cg = grid(creatures), eaten = new Set(), babies = [];
  for (const c of creatures) {
    if (!c.alive) continue;
    // look for food, prey and threats
    let tx = null, ty = null, best = c.sense, flee = null;
    for (const i of near(fg, c.x, c.y, c.sense)) { if (eaten.has(i)) continue; const f = food[i], dx = wrapD(c.x, f.x, W), dy = wrapD(c.y, f.y, H), d = Math.hypot(dx, dy); if (d < best) { best = d; tx = dx; ty = dy; } }
    if (pred) for (const j of near(cg, c.x, c.y, c.sense)) {
      const o = creatures[j]; if (o === c || !o.alive) continue;
      const dx = wrapD(c.x, o.x, W), dy = wrapD(c.y, o.y, H), d = Math.hypot(dx, dy);
      if (c.size >= o.size * 1.25 && d < best) { best = d; tx = dx; ty = dy; }
      else if (o.size >= c.size * 1.25 && d < c.sense * 0.8) flee = [dx, dy];
    }
    let want = c.dir;
    if (flee) want = Math.atan2(-flee[1], -flee[0]); else if (tx !== null) want = Math.atan2(ty, tx); else want += gauss() * 0.25;
    let dd = want - c.dir; while (dd > Math.PI) dd -= 2 * Math.PI; while (dd < -Math.PI) dd += 2 * Math.PI;
    c.dir += clamp(dd, -0.35, 0.35);
    const v = topSpeed(c);
    c.x = (c.x + Math.cos(c.dir) * v + W) % W; c.y = (c.y + Math.sin(c.dir) * v + H) % H;
    c.energy -= cost(c);
    for (const i of near(fg, c.x, c.y, c.size + 3)) { if (eaten.has(i)) continue; const f = food[i]; if (Math.hypot(wrapD(c.x, f.x, W), wrapD(c.y, f.y, H)) < c.size + 2) { eaten.add(i); c.energy += 38; } }
    if (pred) for (const j of near(cg, c.x, c.y, c.size + 2)) { const o = creatures[j]; if (o !== c && o.alive && c.size >= o.size * 1.25 && Math.hypot(wrapD(c.x, o.x, W), wrapD(c.y, o.y, H)) < c.size) { o.alive = false; died++; c.energy += Math.max(30, o.energy * 0.6); } }
    if (c.energy > 220) {
      c.energy /= 2;
      const m = v => v * (1 + gauss() * mut);
      const kid = make({ speed: clamp(m(c.speed), 0.2, 4), size: clamp(m(c.size), 2.5, 16), sense: clamp(m(c.sense), 5, 200), hue: (c.hue + gauss() * 40 * mut + 360) % 360 }, c.x, c.y, c.energy, c.gen + 1);
      babies.push(kid); born++; maxGen = Math.max(maxGen, kid.gen);
    }
    if (c.energy <= 0) { c.alive = false; died++; }
  }
  food = food.filter((_, i) => !eaten.has(i));
  creatures = creatures.filter(c => c.alive).concat(babies);
  if (tick % 30 === 0) {
    const n = creatures.length || 1, avg = k => creatures.reduce((a, c) => a + c[k], 0) / n;
    hist.push({ pop: creatures.length, food: food.length, speed: avg("speed"), size: avg("size"), sense: avg("sense") });
    if (hist.length > 400) hist.shift();
  }
}
function size() { const w = cv.parentElement.clientWidth - 4, dpr = Math.min(devicePixelRatio || 1, 2), h = w * H / W; cv.style.width = w + "px"; cv.style.height = h + "px"; cv.width = w * dpr; cv.height = h * dpr; g.setTransform(dpr * w / W, 0, 0, dpr * w / W, 0, 0); }
function draw() {
  const light = document.documentElement.dataset.theme === "light";
  g.fillStyle = light ? "#eef3ea" : "#07110d"; g.fillRect(0, 0, W, H);
  g.fillStyle = light ? "#3f9d4a" : "#4ade80";
  for (const f of food) g.fillRect(f.x - 1.5, f.y - 1.5, 3, 3);
  for (const c of creatures) {
    if ($("#sense").checked) { g.strokeStyle = `hsla(${c.hue},70%,60%,.12)`; g.beginPath(); g.arc(c.x, c.y, c.sense, 0, 6.283); g.stroke(); }
    g.fillStyle = `hsl(${c.hue},75%,${light ? 45 : 62}%)`; g.beginPath(); g.arc(c.x, c.y, c.size, 0, 6.283); g.fill();
    g.strokeStyle = light ? "#0008" : "#fff8"; g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(c.x + Math.cos(c.dir) * (c.size + 3), c.y + Math.sin(c.dir) * (c.size + 3)); g.stroke();
  }
  if (!creatures.length) { g.fillStyle = light ? "#15203a" : "#fff"; g.font = "700 28px system-ui"; g.textAlign = "center"; g.fillText(t("extinct"), W / 2, H / 2); g.textAlign = "left"; }
}
function chart(id, series, colors, norm) {
  const c = $(id), w = c.clientWidth, h = 110, dpr = Math.min(devicePixelRatio || 1, 2);
  if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; c.style.height = h + "px"; }
  const x = c.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
  x.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--ln"); x.strokeRect(0.5, 0.5, w - 1, h - 1);
  if (hist.length < 2) return;
  series.forEach((k, si) => {
    const vals = hist.map(p => p[k]), mx = norm ? norm[si] : Math.max(...hist.map(p => Math.max(...series.map(s => p[s])))) || 1;
    x.strokeStyle = colors[si]; x.lineWidth = 2; x.beginPath();
    vals.forEach((v, i) => { const px = i / (hist.length - 1) * (w - 4) + 2, py = h - 4 - Math.min(1, v / mx) * (h - 10); i ? x.lineTo(px, py) : x.moveTo(px, py); });
    x.stroke();
  });
}
function stats() {
  const n = creatures.length || 1, avg = k => creatures.length ? (creatures.reduce((a, c) => a + c[k], 0) / n) : 0, S = t("st");
  const nf = (v, d = 1) => v.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: d, minimumFractionDigits: d });
  $("#stats").innerHTML = [["pop", creatures.length], ["food", food.length], ["gen", maxGen], ["time", `${Math.floor(tick / 60)} s`], ["speed", nf(avg("speed"), 2)], ["size", nf(avg("size"))], ["sense", nf(avg("sense"), 0)], ["born", `${born} / ${died}`]].map(([k, v]) => `<dt>${E(S[k])}</dt><dd>${E(String(v))}</dd>`).join("");
  chart("#popChart", ["pop", "food"], ["#7dd3fc", "#4ade80"]);
  chart("#traitChart", ["speed", "size", "sense"], ["#f472b6", "#fbbf24", "#a78bfa"], [3, 12, 150]);
}
let frame = 0;
function loop() {
  if (running) for (let i = 0; i < +$("#speed").value; i++) step();
  draw(); if (++frame % 10 === 0) stats();
  requestAnimationFrame(loop);
}
cv.addEventListener("pointermove", e => {
  const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height;
  const c = creatures.reduce((b, o) => { const d = Math.hypot(o.x - x, o.y - y); return d < o.size + 6 && (!b || d < b.d) ? { o, d } : b; }, null);
  $("#hover").textContent = c ? t("hov", { g: c.o.gen, sp: c.o.speed.toFixed(2), sz: c.o.size.toFixed(1), se: Math.round(c.o.sense), e: Math.round(c.o.energy) }) : "";
});
$("#run").addEventListener("click", () => { running = !running; $("#run").textContent = running ? t("pause") : t("play"); });
$("#disaster").addEventListener("click", () => { creatures = creatures.filter(() => Math.random() > 0.7); });
$("#reset").addEventListener("click", reset);
for (const [id, out, f] of [["food", "foodV", v => v], ["mut", "mutV", v => `${v} %`]]) { const upd = () => { $("#" + out).textContent = f($("#" + id).value); }; $("#" + id).addEventListener("input", upd); upd(); }
addEventListener("resize", () => { size(); stats(); });
KIT.i18n(D, () => { $("#run").textContent = running ? t("pause") : t("play"); $("#why").innerHTML = t("why").map(x => `<li>${E(x)}</li>`).join(""); });
reset(); size(); requestAnimationFrame(loop);
