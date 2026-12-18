const $ = s => document.querySelector(s), E = KIT.esc;
const D = {
  sv:{title:"Fokustimern",h:"Fokustimern",back:"← Alla sidor",start:"▶ Starta",pause:"⏸ Paus",reset:"↺",skip:"⏭ Hoppa",tasksH:"Uppgifter",taskPh:"Vad ska du göra?",estA:"Antal pass",add:"Lägg till",tasksHint:"Klicka på en uppgift för att fokusera på den. 🍅 = beräknade pass.",statsH:"Statistik",setH:"Inställningar",
    focusL:"Fokus (min)",shortL:"Kort paus (min)",longL:"Lång paus (min)",everyL:"Lång paus efter",soundL:"Ljud",bell:"Klocka",beep:"Pip",none:"Inget",tickL:"Tickande",off:"Av",on:"På",autoL:"Starta nästa automatiskt",notifL:"Aviseringar",
    m:{focus:"🍅 Fokus",short:"☕ Kort paus",long:"🌴 Lång paus"},round:"Pass {n} · {d} klara i dag",today:"I dag",week:"Denna vecka",total:"Totalt",min:"min fokus",sess:"pass",
    done:"Klart!",focusDone:"Fokuspasset är klart – dags för paus!",breakDone:"Pausen är slut – dags att fokusera!",del:"Ta bort",noTask:"Ingen uppgift vald"},
  en:{title:"Focus timer",h:"Focus timer",back:"← All sites",start:"▶ Start",pause:"⏸ Pause",reset:"↺",skip:"⏭ Skip",tasksH:"Tasks",taskPh:"What will you work on?",estA:"Number of sessions",add:"Add",tasksHint:"Click a task to focus on it. 🍅 = estimated sessions.",statsH:"Statistics",setH:"Settings",
    focusL:"Focus (min)",shortL:"Short break (min)",longL:"Long break (min)",everyL:"Long break after",soundL:"Sound",bell:"Bell",beep:"Beep",none:"None",tickL:"Ticking",off:"Off",on:"On",autoL:"Start next automatically",notifL:"Notifications",
    m:{focus:"🍅 Focus",short:"☕ Short break",long:"🌴 Long break"},round:"Session {n} · {d} done today",today:"Today",week:"This week",total:"Total",min:"min focus",sess:"sessions",
    done:"Done!",focusDone:"Focus session done – time for a break!",breakDone:"Break is over – time to focus!",del:"Delete",noTask:"No task selected"}
};
const t = (k, v) => KIT.t(k, v);
let C = KIT.store.get("pf-set", { f:25, s:5, l:15, e:4, snd:"bell", tick:"0", auto:false, notif:false });
let tasks = KIT.store.get("pf-tasks", []), log = KIT.store.get("pf-log", {}), curId = KIT.store.get("pf-cur", null);
let mode = "focus", left = C.f * 60, total = left, run = false, endAt = 0, timer = null, count = KIT.store.get("pf-count", 0);
const COL = { focus:"#ff7a85", short:"#46e0a0", long:"#5ab0ff" };
const today = () => new Date().toLocaleDateString("sv-SE");
function setMode(m){ mode = m; total = left = (m === "focus" ? C.f : m === "short" ? C.s : C.l) * 60; run = false; clearInterval(timer); ui(); }
function fmt(s){ s = Math.max(0, Math.ceil(s)); return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); }
function ui(){
  $("#modes").innerHTML = Object.entries(t("m")).map(([k, v]) => `<button type="button" data-m="${k}" aria-pressed="${k === mode}">${E(v)}</button>`).join("");
  $("#timerC").className = "card timer k-dark " + mode; $("#prog").style.setProperty("--c", COL[mode]);
  draw(); $("#start").textContent = run ? t("pause") : t("start");
  const cur = tasks.find(x => x.id === curId); $("#curTask").textContent = cur ? cur.n : "";
  $("#round").textContent = t("round", { n:count + 1, d:(log[today()] || 0) });
  $("#tasks").innerHTML = tasks.map(x => `<li data-id="${x.id}" class="${x.id === curId ? "cur" : ""} ${x.done ? "done" : ""}"><input type="checkbox" ${x.done ? "checked" : ""} aria-label="done"><span class="n">${E(x.n)}</span><span class="c">${"🍅".repeat(Math.min(x.d, 8))}${x.d > 8 ? "+" : ""} ${x.d}/${x.e}</span><button type="button" class="x" aria-label="${E(t("del"))}">✕</button></li>`).join("");
  stats();
}
function draw(){ $("#time").textContent = fmt(left); $("#prog").style.strokeDashoffset = 565.5 * (1 - left / total); document.title = (run ? fmt(left) + " · " : "") + t("title"); }
function tickF(){ left = (endAt - Date.now()) / 1000; if (C.tick === "1" && mode === "focus") click(); if (left <= 0) finish(); draw(); }
function startStop(){ if (run) { run = false; clearInterval(timer); } else { run = true; endAt = Date.now() + left * 1000; timer = setInterval(tickF, 250); audio(); } ui(); }
function finish(){
  clearInterval(timer); run = false; left = 0; sound();
  if (mode === "focus") { count++; KIT.store.set("pf-count", count); log[today()] = (log[today()] || 0) + 1; KIT.store.set("pf-log", log); const cur = tasks.find(x => x.id === curId); if (cur) { cur.d++; saveT(); } notify(t("focusDone")); setMode(count % C.e === 0 ? "long" : "short"); }
  else { notify(t("breakDone")); setMode("focus"); }
  if (C.auto) startStop();
}
let ac = null, lastTick = 0;
function audio(){ if (!ac) try { ac = new AudioContext(); } catch (e) {} if (ac) ac.resume(); }
function beep(f, d, when = 0, type = "sine", g0 = .2){ if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime + when; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(g0, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + d); o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + d + .05); }
function sound(){ if (C.snd === "bell") [0, .5, 1].forEach(w => { beep(880, 1.4, w); beep(1320, 1, w, "sine", .08); }); else if (C.snd === "beep") [0, .25, .5].forEach(w => beep(1000, .15, w, "square", .08)); }
function click(){ const s = Math.ceil(left); if (s !== lastTick) { lastTick = s; beep(1800, .02, 0, "square", .02); } }
function notify(msg){ if (C.notif && "Notification" in window && Notification.permission === "granted") try { new Notification(t("done"), { body:msg }); } catch (e) {} }
function stats(){
  const d = new Date(), days = []; for (let i = 6; i >= 0; i--) { const x = new Date(d); x.setDate(d.getDate() - i); days.push([x.toLocaleDateString("sv-SE"), x.toLocaleDateString(KIT.lang, { weekday:"short" })]); }
  const wk = days.reduce((a, [k]) => a + (log[k] || 0), 0), all = Object.values(log).reduce((a, b) => a + b, 0), td = log[today()] || 0;
  $("#kpis").innerHTML = [[t("today"), td], [t("week"), wk], [t("total"), all]].map(([l, n]) => `<div><b>${n}</b><span>${E(l)} · ${n * C.f} ${E(t("min"))}</span></div>`).join("");
  const mx = Math.max(1, ...days.map(([k]) => log[k] || 0)); $("#chart").innerHTML = days.map(([k, l]) => `<div style="height:${(log[k] || 0) / mx * 100}%"><b>${log[k] || ""}</b><span>${E(l)}</span></div>`).join("");
}
const saveT = () => KIT.store.set("pf-tasks", tasks);
$("#tf").addEventListener("submit", e => { e.preventDefault(); const n = $("#tn").value.trim(); if (!n) return; const x = { id:Date.now().toString(36), n:n.slice(0, 120), e:Math.max(1, Math.min(20, +$("#te").value || 1)), d:0, done:false }; tasks.push(x); if (!curId) { curId = x.id; KIT.store.set("pf-cur", curId); } saveT(); $("#tn").value = ""; ui(); });
$("#tasks").addEventListener("click", e => { const li = e.target.closest("li"); if (!li) return; const x = tasks.find(y => y.id === li.dataset.id);
  if (e.target.matches(".x")) { tasks = tasks.filter(y => y !== x); if (curId === x.id) curId = null; }
  else if (e.target.matches("input")) x.done = e.target.checked; else curId = x.id;
  KIT.store.set("pf-cur", curId); saveT(); ui(); });
$("#modes").addEventListener("click", e => { const b = e.target.closest("button"); if (b) setMode(b.dataset.m); });
$("#start").onclick = startStop; $("#reset").onclick = () => setMode(mode); $("#skip").onclick = () => { left = 0; endAt = Date.now(); finish(); };
addEventListener("keydown", e => { if (e.code === "Space" && !e.target.matches("input,textarea,select,button")) { e.preventDefault(); startStop(); } });
function setsUI(){ $("#sf").value = C.f; $("#ss").value = C.s; $("#sl").value = C.l; $("#se").value = C.e; $("#snd").value = C.snd; $("#tick").value = C.tick; $("#auto").checked = C.auto; $("#notif").checked = C.notif; }
["sf", "ss", "sl", "se", "snd", "tick", "auto", "notif"].forEach(id => $("#" + id).addEventListener("change", async () => {
  const v = id => +$("#" + id).value; C = { f:Math.max(1, Math.min(120, v("sf") || 25)), s:Math.max(1, Math.min(60, v("ss") || 5)), l:Math.max(1, Math.min(90, v("sl") || 15)), e:Math.max(2, Math.min(10, v("se") || 4)), snd:$("#snd").value, tick:$("#tick").value, auto:$("#auto").checked, notif:$("#notif").checked };
  if (id === "notif" && C.notif && "Notification" in window && Notification.permission !== "granted") { const p = await Notification.requestPermission(); if (p !== "granted") { C.notif = false; $("#notif").checked = false; } }
  KIT.store.set("pf-set", C); if (!run) setMode(mode); }));
setsUI();
KIT.i18n(D, () => ui());
