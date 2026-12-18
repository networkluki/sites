const $ = s => document.querySelector(s), E = KIT.esc, L = () => KIT.lang === "en" ? 1 : 0;
const TERMS = [
 ["IP-adress","IP address","Adress som identifierar en enhet i ett nätverk","Address that identifies a device on a network"],
 ["DNS","DNS","Översätter domännamn till IP-adresser","Translates domain names into IP addresses"],
 ["Brandvägg","Firewall","Filtrerar nätverkstrafik enligt regler","Filters network traffic according to rules"],
 ["Router","Router","Skickar paket mellan olika nätverk","Forwards packets between networks"],
 ["HTTPS","HTTPS","Krypterad webbtrafik med TLS","Encrypted web traffic using TLS"],
 ["Nätfiske","Phishing","Falska meddelanden som lurar dig att lämna ut uppgifter","Fake messages that trick you into giving away details"],
 ["MFA","MFA","Inloggning med mer än en faktor, t.ex. lösenord + app","Login with more than one factor, e.g. password + app"],
 ["VPN","VPN","Krypterad tunnel genom ett annat nätverk","Encrypted tunnel through another network"],
 ["Malware","Malware","Skadlig kod som virus, maskar och trojaner","Malicious code like viruses, worms and trojans"],
 ["Ransomware","Ransomware","Krypterar dina filer och kräver lösensumma","Encrypts your files and demands a ransom"],
 ["Hash","Hash","Envägsfunktion – samma indata ger alltid samma fingeravtryck","One-way function – the same input always gives the same fingerprint"],
 ["Kryptering","Encryption","Gör data oläslig utan rätt nyckel","Makes data unreadable without the right key"],
 ["Port","Port","Nummer som pekar ut en tjänst på en dator, t.ex. 443","Number that identifies a service on a computer, e.g. 443"],
 ["API","API","Gränssnitt som låter program prata med varandra","Interface that lets programs talk to each other"],
 ["Cookie","Cookie","Liten textfil som webbplatsen sparar i webbläsaren","Small piece of data a website stores in your browser"],
 ["DDoS","DDoS","Överbelastningsattack från många datorer samtidigt","Overload attack from many computers at once"],
 ["XSS","XSS","Injicerar skadligt skript på en webbsida","Injects malicious script into a web page"],
 ["SQL-injektion","SQL injection","Lurar databasen genom att stoppa in SQL i ett formulär","Tricks the database by putting SQL into a form"],
 ["Backup","Backup","Säkerhetskopia – regeln 3-2-1","Copy of your data – the 3-2-1 rule"],
 ["Patch","Patch","Uppdatering som täpper till ett säkerhetshål","Update that fixes a security hole"],
 ["Zero-day","Zero-day","Sårbarhet som utnyttjas innan det finns en rättning","Vulnerability exploited before a fix exists"],
 ["Botnät","Botnet","Nätverk av kapade datorer som styrs på distans","Network of hijacked computers controlled remotely"],
 ["Switch","Switch","Kopplar ihop enheter inom samma lokala nätverk","Connects devices within the same local network"],
 ["CPU","CPU","Datorns processor som utför instruktioner","The computer's processor that executes instructions"],
 ["RAM","RAM","Snabbt arbetsminne som töms när strömmen bryts","Fast working memory that is cleared without power"],
 ["Open source","Open source","Programvara med öppen källkod som alla får läsa","Software whose source code anyone can read"],
 ["Git","Git","Versionshantering som sparar historik över kod","Version control that keeps a history of code"],
 ["Molnet","The cloud","Datorkraft och lagring som hyrs över internet","Computing and storage rented over the internet"],
 ["Lösenordshanterare","Password manager","Sparar unika lösenord krypterat","Stores unique passwords encrypted"],
 ["Social manipulation","Social engineering","Att lura människor istället för datorer","Tricking people instead of computers"]
];
const LV = [[6, 4, 3], [10, 5, 4], [15, 6, 5]];
const D = {
  sv:{title:"IT-memory",h:"IT-memory",back:"← Alla sidor",restart:"↺ Ny omgång",how:"Para ihop varje begrepp med rätt förklaring. Vänd två kort i taget.",learnedH:"Det här har du lärt dig",lv:["Lätt (6 par)","Medel (10 par)","Svår (15 par)"],stat:"Drag {m} · {t} s · par {p}/{n}",best:"Rekord: {m} drag",win:"🎉 Klart!",winTxt:"{m} drag på {t} sekunder.",rec:"Nytt rekord!",again:"Spela igen"},
  en:{title:"IT memory",h:"IT memory",back:"← All sites",restart:"↺ New round",how:"Match each term with the right explanation. Flip two cards at a time.",learnedH:"What you have learned",lv:["Easy (6 pairs)","Medium (10 pairs)","Hard (15 pairs)"],stat:"Moves {m} · {t} s · pairs {p}/{n}",best:"Best: {m} moves",win:"🎉 Done!",winTxt:"{m} moves in {t} seconds.",rec:"New record!",again:"Play again"}
};
const t = (k, v) => KIT.t(k, v);
let lv = KIT.store.get("mc-lv", 0), cards = [], open = [], moves = 0, found = 0, t0 = 0, tick = null, lock = false, pairs = [];
function deal(){
  const [n, c, cm] = LV[lv]; pairs = [...TERMS].sort(() => Math.random() - .5).slice(0, n);
  cards = pairs.flatMap((p, i) => [{ i, term:true }, { i, term:false }]).sort(() => Math.random() - .5);
  open = []; moves = 0; found = 0; t0 = 0; clearInterval(tick); tick = null; lock = false;
  $("#grid").style.setProperty("--c", c); $("#grid").style.setProperty("--cm", cm);
  draw(); stat(); $("#learned").innerHTML = ""; $("#learnedC").hidden = true;
}
function draw(){ $("#grid").innerHTML = cards.map((c, k) => { const p = pairs[c.i]; return `<button type="button" class="cardm ${c.done ? "done" : open.includes(k) ? "open" : ""}" data-k="${k}" aria-label="${c.done || open.includes(k) ? E(c.term ? p[L()] : p[2 + L()]) : "?"}"><span class="f">❓</span><span class="b ${c.term ? "term" : ""}">${E(c.term ? p[L()] : p[2 + L()])}</span></button>`; }).join(""); }
function stat(){ const s = t0 ? Math.floor((Date.now() - t0) / 1000) : 0, b = KIT.store.get("mc-best-" + lv, null); $("#stat").textContent = t("stat", { m:moves, t:s, p:found, n:pairs.length }) + (b ? " · " + t("best", { m:b }) : ""); }
$("#grid").addEventListener("click", e => {
  const b = e.target.closest(".cardm"); if (!b || lock) return; const k = +b.dataset.k, c = cards[k]; if (c.done || open.includes(k)) return;
  if (!t0) { t0 = Date.now(); tick = setInterval(stat, 1000); }
  open.push(k); b.classList.add("open"); b.setAttribute("aria-label", b.querySelector(".b").textContent);
  if (open.length === 2) { moves++; const [a, d] = open.map(x => cards[x]);
    if (a.i === d.i && a.term !== d.term) { a.done = d.done = true; found++; open = []; setTimeout(() => { draw(); learned(); if (found === pairs.length) win(); }, 450); }
    else { lock = true; setTimeout(() => { open = []; lock = false; draw(); }, 1000); }
    stat(); }
});
function learned(){ const ps = [...new Set(cards.filter(c => c.done).map(c => c.i))]; $("#learnedC").hidden = !ps.length; $("#learned").innerHTML = ps.map(i => `<dt>${E(pairs[i][L()])}</dt><dd>${E(pairs[i][2 + L()])}</dd>`).join(""); }
function win(){ clearInterval(tick); const s = Math.round((Date.now() - t0) / 1000), b = KIT.store.get("mc-best-" + lv, null), rec = !b || moves < b; if (rec) KIT.store.set("mc-best-" + lv, moves);
  const o = document.createElement("div"); o.className = "win"; o.innerHTML = `<div><h2>${E(t("win"))}</h2><p>${E(t("winTxt", { m:moves, t:s }))}</p>${rec ? `<p class="ok">${E(t("rec"))}</p>` : ""}<button type="button" class="primary">${E(t("again"))}</button></div>`; document.body.appendChild(o); o.querySelector("button").onclick = () => { o.remove(); deal(); }; o.querySelector("button").focus(); stat(); }
function lvUI(){ $("#levels").innerHTML = t("lv").map((l, i) => `<button type="button" data-i="${i}" aria-pressed="${i === lv}">${E(l)}</button>`).join(""); }
$("#levels").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; lv = +b.dataset.i; KIT.store.set("mc-lv", lv); lvUI(); deal(); });
$("#restart").onclick = deal;
KIT.i18n(D, () => { lvUI(); draw(); stat(); learned(); });
deal();
