"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const T = {
  sv:{back:"← Alla sidor",nDash:"Översikt",nVulns:"Sårbarheter",nJwt:"JWT-avkodare",nHash:"Hash",nEnc:"Kodning",nPw:"Lösenord",nHdr:"HTTP-headers",nLog:"API-logg",dashH:"Översikt",dashP:"En full-stack-app i webbläsaren: frontend + ett simulerat REST-API (fetch-lager) med databas i localStorage.",arch:"Arkitektur",vTitle:"Titel",vAsset:"System",add:"Lägg till",search:"Sök…",all:"Alla",export:"Exportera JSON",len:"Längd",gen:"Generera",pwTry:"Testa ett lösenord",pwNote:"Allt körs lokalt. Inget skickas någonstans.",hdrP:"Klistra in svars-headers (t.ex. från curl -I) och få en säkerhetsbedömning.",reset:"Återställ databasen",total:"Totalt",open:"Öppna",crit:"Kritiska",fixed:"Åtgärdade",fix:"Åtgärda",reopen:"Öppna igen",del:"Ta bort",weak:"Svagt",fair:"OK",strong:"Starkt",vstrong:"Mycket starkt",bits:"bitar entropi",badJwt:"Inte en giltig JWT",alg:"alg=none: osignerad token!",exp:"Token har gått ut",noexp:"Saknar exp (giltig för alltid)",sig:"Signaturen verifieras inte här",missing:"saknas",present:"finns",leak:"läcker version"},
  en:{back:"← All sites",nDash:"Dashboard",nVulns:"Vulnerabilities",nJwt:"JWT decoder",nHash:"Hash",nEnc:"Encoding",nPw:"Passwords",nHdr:"HTTP headers",nLog:"API log",dashH:"Dashboard",dashP:"A full-stack app in the browser: frontend + a simulated REST API (fetch layer) backed by a localStorage database.",arch:"Architecture",vTitle:"Title",vAsset:"Asset",add:"Add",search:"Search…",all:"All",export:"Export JSON",len:"Length",gen:"Generate",pwTry:"Try a password",pwNote:"Everything runs locally. Nothing is sent anywhere.",hdrP:"Paste response headers (e.g. from curl -I) for a security review.",reset:"Reset database",total:"Total",open:"Open",crit:"Critical",fixed:"Fixed",fix:"Fix",reopen:"Reopen",del:"Delete",weak:"Weak",fair:"Fair",strong:"Strong",vstrong:"Very strong",bits:"bits of entropy",badJwt:"Not a valid JWT",alg:"alg=none: unsigned token!",exp:"Token has expired",noexp:"No exp (valid forever)",sig:"Signature is not verified here",missing:"missing",present:"present",leak:"leaks version"}
};
let lang = "sv"; try { lang = (localStorage.getItem("kit-lang") || localStorage.getItem("dsh-lang")) || "sv"; } catch (e) {}
const t = k => T[lang][k] || k;

/* ---------- "backend": router + validation + DB ---------- */
const DBK = "dsh-db", log = [];
const seed = () => ({ next: 4, vulns: [
  { id: 1, title: "SQL injection in /login", sev: "critical", asset: "auth-api", status: "open" },
  { id: 2, title: "Outdated OpenSSL", sev: "high", asset: "web-01", status: "open" },
  { id: 3, title: "Missing CSP header", sev: "medium", asset: "frontend", status: "fixed" } ] });
let mem = null;
const load = () => { try { return JSON.parse(localStorage.getItem(DBK)) || seed(); } catch (e) { return mem || seed(); } };
const save = db => { mem = db; try { localStorage.setItem(DBK, JSON.stringify(db)); } catch (e) {} };
const TOKEN = "Bearer dev-" + Math.random().toString(36).slice(2, 10);
const SEV = ["critical", "high", "medium", "low"];
async function server(method, path, body, auth){
  if (auth !== TOKEN) return [401, { error: "unauthorized" }];
  const db = load(); const m = path.match(/^\/api\/vulns(?:\/(\d+))?$/);
  if (path === "/api/stats" && method === "GET") { const v = db.vulns; return [200, { total: v.length, open: v.filter(x => x.status === "open").length, crit: v.filter(x => x.sev === "critical" && x.status === "open").length, fixed: v.filter(x => x.status === "fixed").length }]; }
  if (!m) return [404, { error: "not found" }];
  const id = m[1] && +m[1], i = id ? db.vulns.findIndex(x => x.id === id) : -1;
  if (method === "GET") return id ? (i < 0 ? [404, { error: "not found" }] : [200, db.vulns[i]]) : [200, db.vulns];
  if (method === "POST" && !id) {
    const title = String(body.title || "").trim().slice(0, 120), asset = String(body.asset || "").trim().slice(0, 60);
    if (!title) return [422, { error: "title required" }];
    if (!SEV.includes(body.sev)) return [422, { error: "invalid sev" }];
    const v = { id: db.next++, title, sev: body.sev, asset, status: "open" }; db.vulns.push(v); save(db); return [201, v];
  }
  if (method === "PATCH" && i >= 0) { if (["open", "fixed"].includes(body.status)) db.vulns[i].status = body.status; save(db); return [200, db.vulns[i]]; }
  if (method === "DELETE" && i >= 0) { db.vulns.splice(i, 1); save(db); return [204, null]; }
  return [405, { error: "method not allowed" }];
}
async function api(method, path, body){
  const t0 = performance.now(); const [status, data] = await server(method, path, body ? JSON.parse(JSON.stringify(body)) : null, TOKEN);
  log.unshift(`${new Date().toISOString().slice(11, 19)}  ${method.padEnd(6)} ${path.padEnd(16)} → ${status}  ${(performance.now() - t0).toFixed(1)}ms`);
  if (log.length > 200) log.pop(); $("#logOut").textContent = log.join("\n");
  $("#apiState").textContent = "API: " + status;
  if (status >= 400) throw new Error(data.error); return data;
}

/* ---------- UI ---------- */
async function stats(){ const s = await api("GET", "/api/stats"); $("#stats").innerHTML = [["total", s.total], ["open", s.open], ["crit", s.crit], ["fixed", s.fixed]].map(([k, v]) => `<div class="card"><span class="muted">${t(k)}</span><b>${v}</b></div>`).join(""); }
async function vulns(){
  const list = await api("GET", "/api/vulns"), q = $("#vq").value.toLowerCase(), st = $("#vs").value;
  $("#vt").innerHTML = list.filter(v => (!st || v.status === st) && (v.title + v.asset).toLowerCase().includes(q)).map(v => `<tr><td>#${v.id}</td><td>${esc(v.title)}</td><td><span class="sev ${v.sev}">${v.sev}</span></td><td>${esc(v.asset)}</td><td class="${v.status === "open" ? "bad" : "ok"}">${v.status}</td><td><button data-a="toggle" data-id="${v.id}" data-s="${v.status}">${t(v.status === "open" ? "fix" : "reopen")}</button> <button data-a="del" data-id="${v.id}">${t("del")}</button></td></tr>`).join("");
}
$("#vf").addEventListener("submit", async e => { e.preventDefault(); const f = new FormData(e.target); try { await api("POST", "/api/vulns", Object.fromEntries(f)); e.target.reset(); e.target.sev.value = "medium"; } catch (x) { alert(x.message); } refresh(); });
$("#vt").addEventListener("click", async e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.a === "del") await api("DELETE", "/api/vulns/" + b.dataset.id); else await api("PATCH", "/api/vulns/" + b.dataset.id, { status: b.dataset.s === "open" ? "fixed" : "open" }); refresh(); });
$("#vq").oninput = vulns; $("#vs").onchange = vulns;
$("#vexp").onclick = async () => { const d = await api("GET", "/api/vulns"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" })); a.download = "vulns.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
$("#reset").onclick = () => { save(seed()); refresh(); };
const refresh = () => { stats(); vulns(); };

/* JWT */
const b64u = s => { s = s.replace(/-/g, "+").replace(/_/g, "/"); s += "=".repeat((4 - s.length % 4) % 4); return decodeURIComponent(escape(atob(s))); };
function jwt(){
  const v = $("#jwtIn").value.trim(), parts = v.split("."), w = [];
  try { if (parts.length !== 3) throw 0; const h = JSON.parse(b64u(parts[0])), p = JSON.parse(b64u(parts[1]));
    $("#jwtH").textContent = JSON.stringify(h, null, 2); $("#jwtP").textContent = JSON.stringify(p, null, 2);
    if (String(h.alg).toLowerCase() === "none") w.push(["bad", t("alg")]);
    if (p.exp == null) w.push(["mid", t("noexp")]); else if (p.exp * 1000 < Date.now()) w.push(["bad", t("exp") + " (" + new Date(p.exp * 1000).toISOString() + ")"]);
    w.push(["mid", t("sig")]);
  } catch (e) { $("#jwtH").textContent = $("#jwtP").textContent = ""; w.push(["bad", t("badJwt")]); }
  $("#jwtW").innerHTML = w.map(([c, m]) => `<li class="${c}">${esc(m)}</li>`).join("");
}
$("#jwtIn").value = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZXYiLCJyb2xlIjoiYWRtaW4iLCJleHAiOjE3MDAwMDAwMDB9.c2lnbmF0dXJl"; $("#jwtIn").oninput = jwt;

/* Hash */
async function hash(){
  const d = new TextEncoder().encode($("#hIn").value); let out = "";
  for (const a of ["SHA-1", "SHA-256", "SHA-384", "SHA-512"]) { try { const h = await crypto.subtle.digest(a, d); out += `<div><b>${a}</b><br>${[...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("")}</div>`; } catch (e) { out = `<div class="bad">Web Crypto ${esc(e.message)}</div>`; break; } }
  $("#hOut").innerHTML = out;
}
$("#hIn").oninput = hash;

/* Encoding */
const ENC = { b64e: s => btoa(unescape(encodeURIComponent(s))), b64d: s => decodeURIComponent(escape(atob(s.trim()))), urle: encodeURIComponent, urld: decodeURIComponent, html: esc, hex: s => [...new TextEncoder().encode(s)].map(b => b.toString(16).padStart(2, "0")).join(" ") };
$$("[data-e]").forEach(b => b.onclick = () => { try { $("#eOut").textContent = ENC[b.dataset.e]($("#eIn").value); $("#eOut").className = ""; } catch (e) { $("#eOut").textContent = e.message; $("#eOut").className = "bad"; } });

/* Passwords */
function pw(){
  const s = $("#pwIn").value; let pool = 0;
  if (/[a-z]/.test(s)) pool += 26; if (/[A-Z]/.test(s)) pool += 26; if (/\d/.test(s)) pool += 10; if (/[^a-zA-Z0-9]/.test(s)) pool += 33;
  let bits = s.length ? s.length * Math.log2(pool || 1) : 0;
  if (/(.)\1{2,}/.test(s) || /^(password|123456|qwerty|admin)/i.test(s)) bits /= 2;
  const lvl = bits < 40 ? ["weak", "#ff5d6c", 25] : bits < 60 ? ["fair", "#ffd166", 50] : bits < 90 ? ["strong", "#6cc3ff", 75] : ["vstrong", "#38e8a0", 100];
  $("#pwBar").style.width = (s ? lvl[2] : 0) + "%"; $("#pwBar").style.background = lvl[1];
  $("#pwTxt").textContent = s ? `${t(lvl[0])} · ~${Math.round(bits)} ${t("bits")}` : "";
}
$("#pwIn").oninput = pw;
$("#gen").onclick = () => { const cs = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_=+", n = Math.min(64, Math.max(8, +$("#gLen").value || 20)), r = crypto.getRandomValues(new Uint32Array(n)); $("#gOut").textContent = [...r].map(x => cs[x % cs.length]).join(""); };

/* Headers */
function hdr(){
  const h = {}; $("#hdrIn").value.split(/\r?\n/).forEach(l => { const i = l.indexOf(":"); if (i > 0) h[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); });
  const want = ["strict-transport-security", "content-security-policy", "x-content-type-options", "x-frame-options", "referrer-policy", "permissions-policy"], out = [];
  want.forEach(k => out.push(h[k] != null ? ["ok", `✔ ${k} ${t("present")}`] : ["bad", `✘ ${k} ${t("missing")}`]));
  ["server", "x-powered-by"].forEach(k => { if (h[k] && /\d/.test(h[k])) out.push(["mid", `⚠ ${k}: ${h[k]} (${t("leak")})`]); });
  const score = out.filter(x => x[0] === "ok").length;
  $("#hdrOut").innerHTML = `<li><b>${score}/${want.length}</b></li>` + out.map(([c, m]) => `<li class="${c}">${esc(m)}</li>`).join("");
}
$("#hdrIn").oninput = hdr;

/* nav + i18n */
$("#nav").onclick = e => { const b = e.target.closest("button"); if (!b) return; $$("#nav button").forEach(x => x.classList.toggle("on", x === b)); $$(".view").forEach(v => v.classList.toggle("on", v.dataset.view === b.dataset.v)); };
function applyLang(){ document.documentElement.lang = lang; $$("[data-t]").forEach(e => e.textContent = t(e.dataset.t)); $$("[data-tp]").forEach(e => e.placeholder = t(e.dataset.tp)); $("#lang").textContent = lang === "sv" ? "EN" : "SV"; refresh(); jwt(); pw(); hdr(); }
$("#lang").onclick = () => { lang = lang === "sv" ? "en" : "sv"; try { localStorage.setItem("dsh-lang", lang); localStorage.setItem("kit-lang", lang); } catch (e) {} applyLang(); };
applyLang(); hash();
