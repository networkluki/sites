const $ = s => document.querySelector(s), E = KIT.esc;
const TEXTS = {
  sv:{
    sec:["Ett starkt lösenord är långt och unikt. Använd en lösenordshanterare och slå på tvåstegsverifiering för alla viktiga konton.","Nätfiske går ut på att lura dig att klicka på en länk eller lämna ut uppgifter. Kontrollera alltid avsändaren och adressen innan du loggar in.","Uppdatera dina program och ditt operativsystem regelbundet. Många attacker utnyttjar säkerhetshål som redan har lagats.","Säkerhetskopior skyddar mot utpressningsprogram. Följ regeln 3-2-1: tre kopior, två olika lagringsmedier och en kopia på en annan plats.","Principen om minsta privilegium betyder att varje användare och tjänst bara ska ha de rättigheter som behövs för jobbet."],
    net:["En IP-adress identifierar en enhet i ett nätverk. DNS översätter namn som example.se till IP-adresser så att datorer kan hitta varandra.","TCP ser till att data kommer fram i rätt ordning och skickar om förlorade paket. UDP är snabbare men garanterar ingenting.","En brandvägg filtrerar trafik baserat på regler för adresser, portar och protokoll. Standardregeln bör vara att neka allt som inte uttryckligen tillåts.","HTTPS krypterar trafiken mellan webbläsaren och servern med TLS. Certifikatet visar att du pratar med rätt server.","En router skickar paket mellan olika nätverk, medan en switch kopplar ihop enheter inom samma lokala nätverk."],
    code:["const svar = data.filter(x => x.aktiv).map(x => x.namn);","function summa(lista) { return lista.reduce((a, b) => a + b, 0); }","git add . && git commit -m \"Fixa inloggningen\" && git push","SELECT namn, epost FROM kunder WHERE stad = 'Malmö' ORDER BY namn;","for (let i = 0; i < 10; i++) { console.log(`Rad ${i}`); }"],
    misc:["Det finns inget dåligt väder, bara dåliga kläder. Men när det regnar sidledes i november hjälper inte ens den bästa jackan.","Fika är mer än kaffe och bulle. Det är en paus i vardagen där man pratar, skrattar och glömmer jobbet en stund.","Norrsken uppstår när laddade partiklar från solen krockar med atomer högt uppe i atmosfären och får dem att lysa."]
  },
  en:{
    sec:["A strong password is long and unique. Use a password manager and turn on multi-factor authentication for every important account.","Phishing tries to trick you into clicking a link or handing over details. Always check the sender and the address before you sign in.","Update your software and operating system regularly. Many attacks exploit security holes that have already been fixed.","Backups protect against ransomware. Follow the 3-2-1 rule: three copies, two different media and one copy off-site.","The principle of least privilege means every user and service should only have the rights needed for the job."],
    net:["An IP address identifies a device on a network. DNS translates names like example.com into IP addresses so computers can find each other.","TCP makes sure data arrives in order and resends lost packets. UDP is faster but guarantees nothing.","A firewall filters traffic based on rules for addresses, ports and protocols. The default rule should be to deny everything not explicitly allowed.","HTTPS encrypts traffic between the browser and the server using TLS. The certificate shows you are talking to the right server.","A router forwards packets between different networks, while a switch connects devices within the same local network."],
    code:["const names = data.filter(x => x.active).map(x => x.name);","function sum(list) { return list.reduce((a, b) => a + b, 0); }","git add . && git commit -m \"Fix the login\" && git push","SELECT name, email FROM customers WHERE city = 'London' ORDER BY name;","for (let i = 0; i < 10; i++) { console.log(`Row ${i}`); }"],
    misc:["The quick brown fox jumps over the lazy dog while the cat watches from a sunny window and pretends not to care.","Learning to type without looking at the keyboard takes practice, but after a few weeks your fingers simply know where to go.","The aurora appears when charged particles from the sun collide with atoms high in the atmosphere and make them glow."]
  }
};
const D = {
  sv:{title:"Skrivracet",h:"Skrivracet",back:"← Alla sidor",newT:"↻ Ny text",ph:"Skriv här",help:"Börja skriva för att starta klockan. Esc = börja om. Spöket 👻 visar ditt rekordtempo.",histH:"Dina senaste resultat",
    modes:{text:"Hel text",t30:"30 s",t60:"60 s"},topics:{sec:"Säkerhet",net:"Nätverk",code:"Kod",misc:"Blandat"},
    wpm:"ord/min",acc:"träffsäkerhet",time:"tid",err:"fel",cpm:"tecken/min",resH:"Resultat",rec:"Nytt rekord! 🎉",again:"Igen",none:"Inga resultat ännu.",date:"Datum",mode:"Läge",lvl:["Nybörjare","På gång","Stabil","Snabb","Blixtsnabb"]},
  en:{title:"Typing race",h:"Typing race",back:"← All sites",newT:"↻ New text",ph:"Type here",help:"Start typing to start the clock. Esc = restart. The ghost 👻 shows your record pace.",histH:"Your recent results",
    modes:{text:"Full text",t30:"30 s",t60:"60 s"},topics:{sec:"Security",net:"Networking",code:"Code",misc:"Mixed"},
    wpm:"WPM",acc:"accuracy",time:"time",err:"errors",cpm:"chars/min",resH:"Result",rec:"New record! 🎉",again:"Again",none:"No results yet.",date:"Date",mode:"Mode",lvl:["Beginner","Getting there","Steady","Fast","Lightning"]}
};
const t = (k, v) => KIT.t(k, v);
let mode = KIT.store.get("tr-mode", "text"), topic = KIT.store.get("tr-topic", "sec"), target = "", typed = "", start = 0, errs = 0, keys = 0, timer = null, over = false, lastIdx = -1;
const hist = () => KIT.store.get("tr-hist", []);
const best = () => hist().filter(h => h.mode === mode).reduce((a, h) => Math.max(a, h.wpm), 0);
function pick(){
  const list = TEXTS[KIT.lang][topic]; let i; do i = Math.floor(Math.random() * list.length); while (i === lastIdx && list.length > 1); lastIdx = i;
  target = mode === "text" ? list[i] : Array.from({ length:6 }, (_, k) => list[(i + k) % list.length]).join(" ");
  restart();
}
function restart(){ typed = ""; start = 0; errs = 0; keys = 0; over = false; clearInterval(timer); timer = null; $("#inp").value = ""; $("#result").hidden = true; render(); live(); $("#inp").focus({ preventScroll:true }); }
function render(){
  let h = "";
  for (let i = 0; i < target.length; i++) { const c = target[i], ch = c === " " ? " " : E(c); if (i < typed.length) h += typed[i] === c ? `<span class="ok">${ch}</span>` : `<span class="er">${c === " " ? "·" : ch}</span>`; else if (i === typed.length) h += `<span class="cur">${ch}</span>`; else h += ch; }
  $("#text").innerHTML = h;
  const p = Math.min(1, typed.length / target.length);
  $("#you").style.left = `calc(${p * 100}% * .94 + 3%)`;
}
const elapsed = () => start ? (Date.now() - start) / 1000 : 0;
function correct(){ let n = 0; for (let i = 0; i < typed.length; i++) if (typed[i] === target[i]) n++; return n; }
function live(){
  const s = elapsed(), c = correct(), wpm = s > 1 ? Math.round(c / 5 / (s / 60)) : 0, acc = keys ? Math.round((keys - errs) / keys * 100) : 100;
  const lim = mode === "t30" ? 30 : mode === "t60" ? 60 : 0;
  $("#live").innerHTML = [[wpm, t("wpm")], [acc + " %", t("acc")], [lim ? Math.max(0, Math.ceil(lim - s)) + " s" : s.toFixed(1) + " s", t("time")], [errs, t("err")]].map(([b, l]) => `<div><b>${E(b)}</b><span>${E(l)}</span></div>`).join("");
  const bw = best(), gh = $("#ghost");
  if (bw && start) { gh.hidden = false; const gp = Math.min(1, bw * 5 * (s / 60) / target.length); gh.style.left = `calc(${gp * 100}% * .94 + 3%)`; } else gh.hidden = true;
  if (lim && s >= lim) finish();
}
function finish(){
  if (over) return; over = true; clearInterval(timer);
  const s = Math.max(.5, elapsed()), c = correct(), wpm = Math.round(c / 5 / (s / 60)), acc = keys ? Math.round((keys - errs) / keys * 100) : 100, prev = best();
  const h = hist(); h.unshift({ wpm, acc, mode, topic, at:Date.now() }); KIT.store.set("tr-hist", h.slice(0, 20));
  const lv = t("lvl")[wpm < 20 ? 0 : wpm < 35 ? 1 : wpm < 50 ? 2 : wpm < 70 ? 3 : 4];
  $("#result").hidden = false;
  $("#result").innerHTML = `<h2>${E(t("resH"))}: ${E(lv)} ${wpm > prev ? `<span class="ok">${E(t("rec"))}</span>` : ""}</h2><div class="big3">${[[wpm, t("wpm")], [acc + " %", t("acc")], [Math.round(c / (s / 60)), t("cpm")], [s.toFixed(1) + " s", t("time")]].map(([b, l]) => `<div><b>${E(b)}</b><span>${E(l)}</span></div>`).join("")}</div><button type="button" class="primary" id="again">${E(t("again"))}</button>`;
  $("#again").onclick = pick; histUI(); live();
}
function histUI(){
  const h = hist();
  $("#hist").innerHTML = h.length ? `<table class="hist"><tr><th>${E(t("date"))}</th><th>${E(t("mode"))}</th><th>${E(t("wpm"))}</th><th>${E(t("acc"))}</th></tr>${h.map(x => `<tr><td>${E(new Date(x.at).toLocaleString(KIT.lang, { day:"numeric", month:"short", hour:"2-digit", minute:"2-digit" }))}</td><td>${E(t("modes")[x.mode] || x.mode)} · ${E(t("topics")[x.topic] || "")}</td><td><b>${x.wpm}</b></td><td>${x.acc} %</td></tr>`).join("")}</table>` : `<p class="muted">${E(t("none"))}</p>`;
}
$("#inp").addEventListener("input", () => {
  if (over) { if ($("#inp").value !== typed) $("#inp").value = typed; return; }
  const v = $("#inp").value;
  if (!start && v) { start = Date.now(); timer = setInterval(live, 200); }
  if (v.length > typed.length) { for (let i = typed.length; i < v.length; i++) { keys++; if (v[i] !== target[i]) errs++; } }
  typed = v.slice(0, target.length); if (v.length > typed.length) $("#inp").value = typed;
  render(); live();
  if (typed.length >= target.length) { if (mode === "text") finish(); else { target += " " + TEXTS[KIT.lang][topic][Math.floor(Math.random() * TEXTS[KIT.lang][topic].length)]; render(); } }
});
$("#inp").addEventListener("keydown", e => { if (e.key === "Escape") { e.preventDefault(); restart(); } });
$("#inp").addEventListener("focus", () => $("#text").classList.add("focus")); $("#inp").addEventListener("blur", () => $("#text").classList.remove("focus"));
$("#text").addEventListener("click", () => $("#inp").focus());
$("#newT").addEventListener("click", pick);
$("#modes").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; mode = b.dataset.m; KIT.store.set("tr-mode", mode); ctl(); pick(); });
$("#topic").addEventListener("change", () => { topic = $("#topic").value; KIT.store.set("tr-topic", topic); pick(); });
function ctl(){ $("#modes").innerHTML = Object.entries(t("modes")).map(([k, v]) => `<button type="button" data-m="${k}" aria-pressed="${k === mode}">${E(v)}</button>`).join(""); $("#topic").innerHTML = Object.entries(t("topics")).map(([k, v]) => `<option value="${k}">${E(v)}</option>`).join(""); $("#topic").value = topic; }
let firstLang = true;
KIT.i18n(D, () => { ctl(); histUI(); if (!firstLang) pick(); firstLang = false; });
pick();
