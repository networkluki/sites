"use strict";
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const V = [
 {id:"w1",n:"Windows 1.0",y:1985,f:"dos",k:"Grafiskt skal ovanpå MS-DOS; fönster sida vid sida (tiled), inga överlappande fönster.",e:"Graphical shell on top of MS-DOS; tiled windows, no overlapping.",r:"256 KB",cpu:"8088",era:"era-85"},
 {id:"w2",n:"Windows 2.0",y:1987,f:"dos",k:"Överlappande fönster, tangentbordsgenvägar och de första versionerna av Word och Excel för Windows.",e:"Overlapping windows, keyboard shortcuts and the first Word and Excel for Windows.",r:"512 KB",cpu:"8088 / 286",era:"era-85"},
 {id:"w3",n:"Windows 3.0",y:1990,f:"dos",k:"Program Manager och File Manager, 16 färger, protected mode – första stora kommersiella succén.",e:"Program Manager and File Manager, 16 colours, protected mode – the first big commercial success.",r:"640 KB–1 MB",cpu:"8086 / 286 / 386",era:"era-90"},
 {id:"w31",n:"Windows 3.1 / WfW 3.11",y:1992,f:"dos",k:"TrueType-teckensnitt, multimedia; Windows for Workgroups gav inbyggt nätverk.",e:"TrueType fonts, multimedia; Windows for Workgroups added built-in networking.",r:"1–3 MB",cpu:"286 / 386",era:"era-90"},
 {id:"w95",n:"Windows 95",y:1995,f:"dos",k:"Startmeny, aktivitetsfält, långa filnamn, Plug and Play och 32-bitars program.",e:"Start menu, taskbar, long file names, Plug and Play and 32-bit apps.",r:"4–8 MB",cpu:"386DX",era:"era-95"},
 {id:"w98",n:"Windows 98 / 98 SE",y:1998,f:"dos",k:"Internet Explorer integrerat, USB-stöd, FAT32; SE (1999) gav delad internetanslutning.",e:"Integrated Internet Explorer, USB support, FAT32; SE (1999) added Internet Connection Sharing.",r:"16–24 MB",cpu:"486DX",era:"era-95"},
 {id:"wme",n:"Windows Me",y:2000,f:"dos",k:"Sista DOS-baserade versionen: Systemåterställning, Movie Maker; känd för instabilitet.",e:"Last DOS-based version: System Restore, Movie Maker; known for instability.",r:"32 MB",cpu:"Pentium 150",era:"era-95"},
 {id:"nt",n:"Windows NT 3.1 – 4.0",y:1993,f:"nt",k:"Ny 32-bitars kärna för företag och servrar, NTFS och säkerhetsmodell; NT 4.0 (1996) fick 95-gränssnittet.",e:"New 32-bit kernel for business and servers, NTFS and a security model; NT 4.0 (1996) got the 95 interface.",r:"12–16 MB",cpu:"386 / 486",era:"era-95"},
 {id:"w2k",n:"Windows 2000",y:2000,f:"nt",k:"NT 5.0: Active Directory, bättre hårdvarustöd och stabilitet för företag.",e:"NT 5.0: Active Directory, better hardware support and enterprise stability.",r:"64 MB",cpu:"Pentium 133",era:"era-95"},
 {id:"xp",n:"Windows XP",y:2001,f:"nt",k:"Förde NT-kärnan till hemanvändare; nytt färgglatt tema, mycket lång livslängd (support till 2014).",e:"Brought the NT kernel to home users; colourful new theme, very long life (support until 2014).",r:"64–128 MB",cpu:"Pentium 233",era:"era-xp"},
 {id:"vista",n:"Windows Vista",y:2007,f:"nt",k:"Glasliknande gränssnitt, UAC (användarkontokontroll), ny grafik- och ljudstack; tunga systemkrav.",e:"Glass-like interface, UAC, new graphics and audio stack; heavy system requirements.",r:"512 MB–1 GB",cpu:"800 MHz",era:"era-7"},
 {id:"w7",n:"Windows 7",y:2009,f:"nt",k:"Snabbare och mer förfinad efterföljare till Vista: ny aktivitetsfältsdesign, Snap, bibliotek.",e:"Faster, more polished successor to Vista: new taskbar design, Snap, libraries.",r:"1 GB",cpu:"1 GHz",era:"era-7"}
];
const ERAS = [["era-85","1985–1989"],["era-90","1990–1994"],["era-95","1995–2000"],["era-xp","2001–2006"],["era-7","2007–2009"]];
const T = {sv:{start:"Meny",tl:"Tidslinje",cmp:"Jämför",quiz:"Quiz",term:"Terminal",about:"Om appen",dos:"DOS-baserade",nt:"NT-baserade",year:"År",fam:"Familj",ram:"Minsta RAM",cpu:"Processor",theme:"Använd tema",aboutT:"En skrivbordsapp i webbläsaren: fungerar på Windows, macOS, Linux, Android och iOS. Dra fönster i titelraden, dubbelklicka för att maximera. Gränssnittet är en egen, generisk retrostil – inte en kopia av något riktigt system.",src:"Källor: sv.wikipedia.org (Microsoft Windows; Lista över operativsystem från Microsoft).",next:"Nästa",right:"Rätt!",wrong:"Fel – rätt svar: ",q:"Vilket år kom",score:"Poäng",help:"Kommandon: help, list, info <id>, year <år>, cls",open:"Öppna"},
 en:{start:"Menu",tl:"Timeline",cmp:"Compare",quiz:"Quiz",term:"Terminal",about:"About",dos:"DOS-based",nt:"NT-based",year:"Year",fam:"Family",ram:"Min. RAM",cpu:"CPU",theme:"Use theme",aboutT:"A desktop app in the browser: runs on Windows, macOS, Linux, Android and iOS. Drag windows by the title bar, double-click to maximise. The interface is an original, generic retro style – not a copy of any real system.",src:"Sources: sv.wikipedia.org (Microsoft Windows; list of Microsoft operating systems).",next:"Next",right:"Correct!",wrong:"Wrong – answer: ",q:"Which year was released:",score:"Score",help:"Commands: help, list, info <id>, year <year>, cls",open:"Open"}};
let lang = "sv"; try { lang = (localStorage.getItem("kit-lang") || localStorage.getItem("wh-lang")) || "sv"; } catch (e) {}
const t = k => T[lang][k];
const APPS = { tl:["🕘",renderTl], cmp:["📊",renderCmp], quiz:["❓",renderQuiz], term:["⌨",renderTerm], about:["ℹ",renderAbout] };
let z = 10, wins = {}, n = 0;

function openWin(id, title, render, w = 460, h = 380){
  if (wins[id]) { focus(id); wins[id].el.classList.remove("min"); wins[id].el.hidden = false; return; }
  const el = document.createElement("div"); el.className = "win"; el.style.width = w + "px"; el.style.height = h + "px";
  const off = (n++ % 6) * 26; el.style.left = Math.max(2, Math.min(innerWidth - w - 4, 120 + off)) + "px"; el.style.top = Math.max(2, Math.min(innerHeight - h - 48, 30 + off)) + "px";
  el.innerHTML = `<div class="tb"><span></span><button data-a="min" aria-label="min">_</button><button data-a="max" aria-label="max">□</button><button data-a="x" aria-label="close">×</button></div><div class="body"></div>`;
  el.querySelector(".tb span").textContent = title; $("#wins").append(el);
  wins[id] = { el, render, title }; render(el.querySelector(".body")); focus(id);
  el.addEventListener("pointerdown", () => focus(id));
  el.querySelector(".tb").addEventListener("click", e => { const a = e.target.dataset.a; if (a === "x") { el.remove(); delete wins[id]; tasks(); } if (a === "max") el.classList.toggle("max"); if (a === "min") { el.hidden = true; tasks(); } });
  el.querySelector(".tb").addEventListener("dblclick", e => { if (!e.target.dataset.a) el.classList.toggle("max"); });
  drag(el); tasks();
}
function drag(el){ const tb = el.querySelector(".tb"); tb.addEventListener("pointerdown", e => { if (e.target.dataset.a || el.classList.contains("max")) return; const sx = e.clientX - el.offsetLeft, sy = e.clientY - el.offsetTop; tb.setPointerCapture(e.pointerId);
  const mv = ev => { el.style.left = Math.max(-el.offsetWidth + 60, Math.min(innerWidth - 60, ev.clientX - sx)) + "px"; el.style.top = Math.max(0, Math.min(innerHeight - 70, ev.clientY - sy)) + "px"; };
  const up = () => { tb.removeEventListener("pointermove", mv); tb.removeEventListener("pointerup", up); }; tb.addEventListener("pointermove", mv); tb.addEventListener("pointerup", up); }); }
function focus(id){ Object.entries(wins).forEach(([k, w]) => w.el.classList.toggle("act", k === id)); wins[id].el.style.zIndex = ++z; tasks(); }
function tasks(){ $("#tasks").innerHTML = ""; Object.entries(wins).forEach(([k, w]) => { const b = document.createElement("button"); b.textContent = w.title; b.className = w.el.classList.contains("act") && !w.el.hidden ? "on" : ""; b.onclick = () => { if (!w.el.hidden && w.el.classList.contains("act")) { w.el.hidden = true; w.el.classList.remove("act"); tasks(); } else { w.el.hidden = false; focus(k); } }; $("#tasks").append(b); }); }

function openApp(k){ openWin(k, t(k), APPS[k][1], k === "cmp" ? 620 : 460, k === "term" ? 320 : 400); }
function openVer(v){ openWin(v.id, v.n, b => {
  b.innerHTML = `<h2 style="margin-top:0">${esc(v.n)}</h2><p>${esc(lang === "sv" ? v.k : v.e)}</p><dl><dt>${t("year")}</dt><dd>${v.y}</dd><dt>${t("fam")}</dt><dd><span class="tag ${v.f}">${t(v.f)}</span></dd><dt>${t("ram")}</dt><dd>${v.r}</dd><dt>${t("cpu")}</dt><dd>${v.cpu}</dd></dl><button type="button">${t("theme")}</button><p class="src">${t("src")}</p>`;
  b.querySelector("button").onclick = () => setEra(v.era); }, 400, 340); }
function renderTl(b){ b.innerHTML = ["dos", "nt"].map(f => `<h2 class="tlh">${t(f)}</h2><div class="tl">${V.filter(v => v.f === f).map(v => `<button data-id="${v.id}"><b>${v.y}</b><span>${esc(v.n)}</span><span class="tag ${f}">${f.toUpperCase()}</span></button>`).join("")}</div>`).join("");
  b.onclick = e => { const x = e.target.closest("[data-id]"); if (x) openVer(V.find(v => v.id === x.dataset.id)); }; }
function renderCmp(b){ const mb = s => parseFloat(s) * (/GB/.test(s) ? 1024 : /KB/.test(s) ? 1 / 1024 : 1), max = Math.log2(1024 * 4);
  b.innerHTML = `<table class="cmp"><tr><th>${t("year")}</th><th>Version</th><th>${t("fam")}</th><th>${t("ram")}</th><th style="width:30%"></th></tr>${[...V].sort((a, c) => a.y - c.y).map(v => `<tr><td>${v.y}</td><td>${esc(v.n)}</td><td><span class="tag ${v.f}">${v.f.toUpperCase()}</span></td><td>${v.r}</td><td><div class="bar" style="width:${Math.max(4, (Math.log2(mb(v.r) * 4) / max) * 100).toFixed(0)}%"></div></td></tr>`).join("")}</table>`; }
function renderQuiz(b){ let s = 0, c = 0; const next = () => { const v = V[Math.floor(Math.random() * V.length)]; const opts = [...new Set([v.y, ...V.map(x => x.y).sort(() => Math.random() - .5)])].slice(0, 4).sort();
  b.innerHTML = `<p>${t("q")} <b>${esc(v.n)}</b>?</p><div class="row">${opts.map(o => `<button data-y="${o}">${o}</button>`).join(" ")}</div><p id="qr"></p><p>${t("score")}: ${s}/${c}</p>`;
  b.querySelectorAll("[data-y]").forEach(x => x.onclick = () => { c++; const ok = +x.dataset.y === v.y; if (ok) s++; b.querySelector("#qr").textContent = ok ? t("right") : t("wrong") + v.y; setTimeout(next, 1100); }); }; next(); }
function renderTerm(b){ b.classList.add("term"); const out = document.createElement("div"); out.textContent = "WINHIST(R) shell\n" + t("help") + "\n\n"; const row = document.createElement("div"); row.innerHTML = 'C:\\&gt; <input aria-label="cmd" autocomplete="off">'; b.append(out, row); const inp = row.querySelector("input");
  inp.onkeydown = e => { if (e.key !== "Enter") return; const [c, a] = inp.value.trim().split(/\s+/); let r = "";
    if (c === "help") r = t("help"); else if (c === "list") r = V.map(v => `${v.id.padEnd(6)} ${v.y}  ${v.n}`).join("\n"); else if (c === "info") { const v = V.find(x => x.id === a); r = v ? `${v.n} (${v.y}) – ${lang === "sv" ? v.k : v.e}` : "?"; if (v) openVer(v); } else if (c === "year") r = V.filter(v => v.y === +a).map(v => v.n).join(", ") || "-"; else if (c === "cls") { out.textContent = ""; inp.value = ""; return; } else if (c) r = "Bad command or file name";
    out.textContent += "C:\\> " + inp.value + "\n" + (r ? r + "\n" : "") + "\n"; inp.value = ""; b.scrollTop = b.scrollHeight; };
  b.onclick = () => inp.focus(); setTimeout(() => inp.focus(), 50); }
function renderAbout(b){ b.innerHTML = `<p>${t("aboutT")}</p><p class="src">${t("src")}</p>`; }

function setEra(e){ document.body.className = e; $("#era").value = e; }
function icons(){ $("#icons").innerHTML = Object.entries(APPS).map(([k, [i]]) => `<button class="ico" data-k="${k}"><b>${i}</b>${t(k)}</button>`).join(""); }
$("#icons").onclick = e => { const b = e.target.closest(".ico"); if (b) openApp(b.dataset.k); };
function menu(){ $("#menu").innerHTML = Object.keys(APPS).map(k => `<button data-k="${k}">${APPS[k][0]} ${t(k)}</button>`).join("") + ["dos", "nt"].map(f => `<p class="mh">${t(f)}</p>` + V.filter(v => v.f === f).map(v => `<button data-v="${v.id}">${esc(v.n)}</button>`).join("")).join("") + `<a class="hub" href="../../">🕸️ ${lang === "sv" ? "Alla sidor" : "All sites"}</a>`; }
$("#startBtn").onclick = e => { e.stopPropagation(); $("#menu").hidden = !$("#menu").hidden; };
$("#menu").onclick = e => { const b = e.target.closest("button"); if (!b) return; $("#menu").hidden = true; if (b.dataset.k) openApp(b.dataset.k); else openVer(V.find(v => v.id === b.dataset.v)); };
document.addEventListener("click", e => { if (!e.target.closest("#menu")) $("#menu").hidden = true; });
$("#era").innerHTML = ERAS.map(([v, l]) => `<option value="${v}">${l}</option>`).join(""); $("#era").onchange = e => setEra(e.target.value); $("#era").value = "era-90";
function applyLang(){ document.documentElement.lang = lang; $("#pgTitle").textContent = lang === "sv" ? "Windows-historia" : "Windows history"; $("[data-t=start]").textContent = t("start"); $("#lang").textContent = lang === "sv" ? "EN" : "SV"; icons(); menu(); Object.entries(wins).forEach(([k, w]) => { if (APPS[k]) { w.title = t(k); w.el.querySelector(".tb span").textContent = w.title; } w.el.querySelector(".body").className = "body"; w.el.querySelector(".body").innerHTML = ""; (APPS[k] ? APPS[k][1] : null) ? APPS[k][1](w.el.querySelector(".body")) : openVerRefresh(k); }); tasks(); }
function openVerRefresh(k){ const v = V.find(x => x.id === k), w = wins[k]; delete wins[k]; w.el.remove(); openVer(v); }
$("#lang").onclick = () => { lang = lang === "sv" ? "en" : "sv"; try { localStorage.setItem("wh-lang", lang); localStorage.setItem("kit-lang", lang); } catch (e) {} applyLang(); };
const tick = () => $("#clock").textContent = new Date().toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }); tick(); setInterval(tick, 1000);
applyLang(); openApp("tl");
