const $ = s => document.querySelector(s), E = KIT.esc;
const D = {
  sv:{title:"Vanespåraren",h:"Vanespåraren",back:"← Alla sidor",namePh:"Ny vana, t.ex. Drick vatten",goal:"Mål",add:"Lägg till vana",weekH:"Den här veckan",demo:"Exempel",exp:"⬇ Exportera",imp:"⬆ Importera",local:"Allt sparas bara i din webbläsare.",
    g:"{n} dagar/vecka",daily:"Varje dag",streak:"Nuvarande svit",best:"Längsta svit",month:"Denna månad",total:"Totalt",days:"dagar",del:"Ta bort",confirm:"Ta bort vanan ”{n}”?",none:"Lägg till din första vana ovan.",less:"Mindre",more:"Mer",wk:"Mål denna vecka {a}/{b}",bad:"Kunde inte läsa filen.",
    demoH:[["💧","Drick 2 liter vatten","#5ab0ff",7],["🏃","Träna","#46e0a0",3],["📚","Läs 20 minuter","#ffb35a",5],["🧘","Meditera","#c78bff",7]]},
  en:{title:"Habit tracker",h:"Habit tracker",back:"← All sites",namePh:"New habit, e.g. Drink water",goal:"Goal",add:"Add habit",weekH:"This week",demo:"Example",exp:"⬇ Export",imp:"⬆ Import",local:"Everything is stored only in your browser.",
    g:"{n} days/week",daily:"Every day",streak:"Current streak",best:"Longest streak",month:"This month",total:"Total",days:"days",del:"Delete",confirm:"Delete the habit “{n}”?",none:"Add your first habit above.",less:"Less",more:"More",wk:"Goal this week {a}/{b}",bad:"Could not read the file.",
    demoH:[["💧","Drink 2 litres of water","#5ab0ff",7],["🏃","Exercise","#46e0a0",3],["📚","Read 20 minutes","#ffb35a",5],["🧘","Meditate","#c78bff",7]]}
};
const t = (k, v) => KIT.t(k, v);
let H = KIT.store.get("ht-habits", []);
const save = () => KIT.store.set("ht-habits", H);
const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const TODAY = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
function streaks(h){
  const set = new Set(h.done), td = TODAY(); let cur = 0, d = set.has(key(td)) ? td : addDays(td, -1); while (set.has(key(d))) { cur++; d = addDays(d, -1); }
  const ks = [...set].sort(); let best = 0, run = 0, prev = null; ks.forEach(k => { const dd = new Date(k + "T00:00"); run = prev && (dd - prev) / 864e5 === 1 ? run + 1 : 1; best = Math.max(best, run); prev = dd; });
  const mp = key(td).slice(0, 7), month = ks.filter(k => k.startsWith(mp)).length;
  return { cur, best, month, total:ks.length };
}
function weekStart(){ const d = TODAY(); return addDays(d, -((d.getDay() + 6) % 7)); }
function render(){
  const ws = weekStart(), td = key(TODAY()), days = [...Array(7)].map((_, i) => addDays(ws, i));
  $("#week").innerHTML = H.length ? `<tr><th></th>${days.map(d => `<th class="${key(d) === td ? "today" : ""}">${E(d.toLocaleDateString(KIT.lang, { weekday:"short" }))}<br>${d.getDate()}</th>`).join("")}<th></th></tr>` + H.map((h, hi) => { const set = new Set(h.done), n = days.filter(d => set.has(key(d))).length; return `<tr style="--hc:${h.c}"><td>${E(h.e)} ${E(h.n)}</td>${days.map(d => { const k = key(d); return `<td><button type="button" class="chk ${set.has(k) ? "on" : ""} ${k > td ? "fut" : ""}" data-h="${hi}" data-d="${k}" aria-pressed="${set.has(k)}" aria-label="${E(h.n)} ${k}">${set.has(k) ? "✓" : ""}</button></td>`; }).join("")}<td class="small ${n >= h.g ? "ok" : "muted"}">${E(t("wk", { a:n, b:h.g }))}</td></tr>`; }).join("") : `<tr><td class="muted">${E(t("none"))}</td></tr>`;
  $("#habits").innerHTML = H.map((h, hi) => { const s = streaks(h), set = new Set(h.done), td0 = TODAY(), start = addDays(weekStart(), -52 * 7);
    let cells = "", months = "", lastM = -1;
    for (let w = 0; w < 53; w++) { const d0 = addDays(start, w * 7); months += `<span>${d0.getMonth() !== lastM ? E(d0.toLocaleDateString(KIT.lang, { month:"short" })) : ""}</span>`; lastM = d0.getMonth();
      for (let i = 0; i < 7; i++) { const d = addDays(start, w * 7 + i), k = key(d); cells += `<i class="${set.has(k) ? "on" : ""} ${d > td0 ? "fut" : ""} ${k === key(td0) ? "t" : ""}" data-h="${hi}" data-d="${k}" title="${k}"></i>`; } }
    return `<section class="card habit" style="--hc:${h.c}"><h2>${E(h.e)} ${E(h.n)}<span class="sp"></span><span class="muted small">${E(h.g === 7 ? t("daily") : t("g", { n:h.g }))}</span><button type="button" data-del="${hi}">${E(t("del"))}</button></h2>
      <div class="stats"><span>🔥 ${E(t("streak"))} <b>${s.cur}</b> ${E(t("days"))}</span><span>🏆 ${E(t("best"))} <b>${s.best}</b></span><span>📅 ${E(t("month"))} <b>${s.month}</b></span><span>✅ ${E(t("total"))} <b>${s.total}</b></span></div>
      <div class="heat"><div class="months">${months}</div><div class="hm">${cells}</div></div><div class="legend">${E(t("less"))} <i style="width:12px;height:12px;border-radius:3px;background:#161f30;display:inline-block"></i><i style="width:12px;height:12px;border-radius:3px;background:var(--hc);display:inline-block"></i> ${E(t("more"))}</div></section>`; }).join("");
}
function toggle(hi, k){ const h = H[hi]; if (!h || k > key(TODAY())) return; const i = h.done.indexOf(k); i >= 0 ? h.done.splice(i, 1) : h.done.push(k); save(); render(); }
document.addEventListener("click", e => { const c = e.target.closest("[data-h][data-d]"); if (c) { toggle(+c.dataset.h, c.dataset.d); return; } const d = e.target.closest("[data-del]"); if (d) { const h = H[+d.dataset.del]; if (confirm(t("confirm", { n:h.n }))) { H.splice(+d.dataset.del, 1); save(); render(); } } });
$("#f").addEventListener("submit", e => { e.preventDefault(); const n = $("#name").value.trim(); if (!n) return; H.push({ n:n.slice(0, 40), e:[...$("#emo").value.trim()].slice(0, 2).join("") || "✅", c:/^#[0-9a-f]{6}$/i.test($("#col").value) ? $("#col").value : "#46e0a0", g:+$("#goal").value, done:[] }); save(); $("#name").value = ""; render(); });
$("#demo").onclick = () => { const td = TODAY(); t("demoH").forEach(([e, n, c, g], j) => { const done = []; for (let i = 0; i < 200; i++) if (Math.random() < [.8, .45, .65, .55][j] * (i < 30 ? 1.1 : .9)) done.push(key(addDays(td, -i))); H.push({ n, e, c, g, done }); }); save(); render(); };
$("#exp").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ v:1, habits:H }, null, 1)], { type:"application/json" })); a.download = "habits.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); };
$("#file").onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); const ok = (j.habits || []).filter(h => h && typeof h.n === "string" && Array.isArray(h.done)).map(h => ({ n:h.n.slice(0, 40), e:String(h.e || "✅").slice(0, 4), c:/^#[0-9a-f]{6}$/i.test(h.c) ? h.c : "#46e0a0", g:Math.max(1, Math.min(7, +h.g || 7)), done:h.done.filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k)) })); H = H.concat(ok); save(); render(); } catch (err) { alert(t("bad")); } e.target.value = ""; };
KIT.i18n(D, () => { $("#goal").innerHTML = [7, 6, 5, 4, 3, 2, 1].map(n => `<option value="${n}">${E(n === 7 ? t("daily") : t("g", { n }))}</option>`).join(""); render(); });
