"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], t = KIT.t, esc = KIT.esc;
const T = {
 sv:{title:"CTF för nybörjare",back:"← Alla sidor",h:"CTF för nybörjare",lead:"Hitta flaggan i varje uppgift – den ser ut så här: flag{…}. Använd verktygslådan för att avkoda.",points:"poäng",solved:"{n} av {m} lösta",tools:"Verktygslåda",tinP:"Klistra in text att avkoda …",rev:"Vänd",shift:"Caesar-förskjutning",board:"Topplista (på den här enheten)",nickP:"Ditt namn",save:"Spara min poäng",reset:"Börja om",check:"Kolla",hint:"Ledtråd",right:"Rätt! +{p} poäng",wrong:"Inte riktigt – försök igen.",done:"Löst ✓",resetQ:"Nollställa alla lösta uppgifter?",bad:"Kunde inte avkoda – fel format?",empty:"Ingen har sparat ännu.",
  c:{b64:["Base64","Den här texten är Base64-kodad. Avkoda den.","Base64 använder A–Z, a–z, 0–9, + och / och slutar ofta med =."],
   caesar:["Julius Caesar","Varje bokstav är flyttad några steg i alfabetet.","Prova förskjutningsreglaget – kanske 3 steg?"],
   rot13:["ROT13","En klassiker på forum: varje bokstav flyttad 13 steg.","ROT13 två gånger ger tillbaka originalet."],
   hex:["Hexadecimalt","Två tecken per byte, 0–9 och a–f.","66 är bokstaven f i ASCII."],
   rev:["Bakochfram","Ibland är det enklaste svaret rätt.","Läs från höger till vänster."],
   bin:["Ettor och nollor","Datorer tänker binärt. Åtta bitar = ett tecken.","01100110 = 102 = f"],
   url:["Webbadressen","Så här ser specialtecken ut i en URL.","%7B är { och %7D är }."],
   morse:["Nödsignal","Punkter och streck. Flaggan är flag{ordet efter mellanrummet} med små bokstäver.","... --- ... är världens mest kända morsesignal."],
   time:["Tidsstämpeln","Ett Unix-datum (sekunder sedan 1970-01-01). Flaggan är flag{året}.","Verktyget Unix → 📅 hjälper."],
   log:["Loggfilen","Någon försöker gissa lösenord. Flaggan är flag{angriparens IP}.","Räkna FAILED-raderna per IP-adress."],
   src:["Källkoden","Flaggan finns inte i texten du ser … men den finns i den här rutan.","Högerklicka → Inspektera (eller visa sidans källa). Leta efter en kommentar."],
   layers:["Lager på lager","Två kodningar ovanpå varandra.","Base64 först, sedan något som roterar 13 steg."]}},
 en:{title:"CTF for Beginners",back:"← All sites",h:"CTF for Beginners",lead:"Find the flag in each challenge – it looks like this: flag{…}. Use the toolbox to decode.",points:"points",solved:"{n} of {m} solved",tools:"Toolbox",tinP:"Paste text to decode …",rev:"Reverse",shift:"Caesar shift",board:"Leaderboard (on this device)",nickP:"Your name",save:"Save my score",reset:"Start over",check:"Check",hint:"Hint",right:"Correct! +{p} points",wrong:"Not quite – try again.",done:"Solved ✓",resetQ:"Reset all solved challenges?",bad:"Couldn't decode – wrong format?",empty:"Nobody has saved yet.",
  c:{b64:["Base64","This text is Base64 encoded. Decode it.","Base64 uses A–Z, a–z, 0–9, + and / and often ends with =."],
   caesar:["Julius Caesar","Every letter has been moved a few steps in the alphabet.","Try the shift slider – maybe 3 steps?"],
   rot13:["ROT13","A forum classic: every letter moved 13 steps.","ROT13 twice gives back the original."],
   hex:["Hexadecimal","Two characters per byte, 0–9 and a–f.","66 is the letter f in ASCII."],
   rev:["Backwards","Sometimes the simplest answer is right.","Read from right to left."],
   bin:["Ones and zeros","Computers think in binary. Eight bits = one character.","01100110 = 102 = f"],
   url:["The web address","This is how special characters look in a URL.","%7B is { and %7D is }."],
   morse:["Distress call","Dots and dashes. The flag is flag{the word after the gap} in lower case.","... --- ... is the world's most famous Morse signal."],
   time:["The timestamp","A Unix time (seconds since 1970-01-01). The flag is flag{the year}.","The Unix → 📅 tool helps."],
   log:["The log file","Someone is guessing passwords. The flag is flag{the attacker's IP}.","Count the FAILED lines per IP address."],
   src:["The source","The flag isn't in the text you see … but it is in this box.","Right-click → Inspect (or view the page source). Look for a comment."],
   layers:["Layer upon layer","Two encodings on top of each other.","Base64 first, then something that rotates 13 steps."]}}};
const LOG = ["09:12:01 sshd: Accepted password for anna from 192.168.1.20","09:13:44 sshd: FAILED password for root from 203.0.113.77","09:13:45 sshd: FAILED password for root from 203.0.113.77","09:13:47 sshd: FAILED password for admin from 203.0.113.77","09:14:02 sshd: FAILED password for erik from 198.51.100.4","09:14:09 sshd: FAILED password for test from 203.0.113.77","09:14:11 sshd: FAILED password for root from 203.0.113.77","09:15:30 sshd: Accepted publickey for erik from 192.168.1.31","09:16:02 sshd: FAILED password for oracle from 203.0.113.77"].join("\n");
const C = [
 ["b64", 50, "ZmxhZ3tiYXNlNjRfaXNfZWFzeX0=", "fe883582e52fc7adfe53a6aa4749870581da73e9ff9fb7840d18e3bef569a647"],
 ["rev", 50, "}desrever{galf", "f96482b094b23e558f074639a6272cfabdc1f5188ee19e77cfa34d1d957f2fbd"],
 ["caesar", 75, "iodj{fdhvdu_vkliw}", "d6358bc546fd364b5738fe06495fa9a07c0dbff2d063074f877d87fb0ce66429"],
 ["rot13", 75, "synt{ebg13_ebgngrf}", "519be344e6b4a51d67faaad588d71e301935e9fff3acc57ff1b955e99370eab1"],
 ["url", 75, "flag%7Burl%5Fencoded%7D", "34faf49473727be0e14db8ff53ddd5693841c446f7066e408d9b68851c90e360"],
 ["hex", 100, "666c61677b6865785f6465636f6465727d", "bf62904de0d824141fa6e43c1fd171fb4454a6d28956dc744035dfd479078063"],
 ["bin", 100, "01100110 01101100 01100001 01100111 01111011 01100010 01101001 01110100 01110011 01111101", "5cc85ee46b500022e32c77ccd9d62e0fa7525abe06481ccadefbf12d9999011b"],
 ["morse", 100, "..-. .-.. .- --.   ... --- ...", "81602ff4f0488d5c177f44ae89f68f7844c0f5f7ebdd5576ab87aeb6b4ee725e"],
 ["time", 100, "1700000000", "26a3c14f07adaef69850b750eb5838b837318c54115184438406e48890c62237"],
 ["log", 150, LOG, "1a0b1c852206ca0044681fdc3004a86fb339acfe06312cc4932abfbf126877e8"],
 ["src", 150, "¯\\_(ツ)_/¯", "a079a5850025c10373037be35c0f1f7bd24d592ff721c7dea07a6df0205e5a6b"],
 ["layers", 200, "c3ludHt5bmxyZWZ9", "5dabe98ef65625f54ec661d62ddb990930e3b3bf8c2cf4aab5ffc60d6ddfc2b3"]];
let solved = KIT.store.get("ctf-solved", {});
async function sha(s){ const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); }
function score(){ return C.filter(c => solved[c[0]]).reduce((a, c) => a + c[1], 0); }
function render(){
  const cc = T[KIT.lang].c;
  $("#chals").innerHTML = C.map(([id, p, data]) => { const [h, d, hint] = cc[id], ok = solved[id];
    return `<article class="card chal${ok ? " done" : ""}" data-id="${id}"><header><h2>${esc(h)}</h2><span class="tag">${p}</span></header><p class="small">${esc(d)}</p><div class="data">${esc(data)}${id === "src" ? "<!-- flag{view_source} -->" : ""}</div>
    ${ok ? `<p class="ok small">${t("done")}</p>` : `<form><input aria-label="flag" placeholder="flag{…}" autocomplete="off" spellcheck="false"><button class="primary">${t("check")}</button></form><p class="msg" aria-live="polite"></p><details><summary>${t("hint")}</summary>${esc(hint)}</details>`}</article>`; }).join("");
  $("#pts").textContent = score(); $("#solvedN").textContent = t("solved", { n: Object.keys(solved).length, m: C.length }); board();
}
$("#chals").addEventListener("submit", async e => { e.preventDefault(); const card = e.target.closest(".chal"), id = card.dataset.id, c = C.find(x => x[0] === id), v = e.target.querySelector("input").value.trim();
  if (await sha(v) === c[3]) { solved[id] = Date.now(); KIT.store.set("ctf-solved", solved); render(); const m = document.querySelector(`.chal[data-id="${id}"] .ok`); if (m) m.textContent = t("right", { p: c[1] }); }
  else { card.querySelector(".msg").innerHTML = `<span class="bad">${t("wrong")}</span>`; } });
/* tools */
const MORSE = { ".-":"a","-...":"b","-.-.":"c","-..":"d",".":"e","..-.":"f","--.":"g","....":"h","..":"i",".---":"j","-.-":"k",".-..":"l","--":"m","-.":"n","---":"o",".--.":"p","--.-":"q",".-.":"r","...":"s","-":"t","..-":"u","...-":"v",".--":"w","-..-":"x","-.--":"y","--..":"z","-----":"0",".----":"1","..---":"2","...--":"3","....-":"4",".....":"5","-....":"6","--...":"7","---..":"8","----.":"9" };
const rot = (s, k) => s.replace(/[a-z]/gi, c => { const b = c <= "Z" ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - b + k + 26) % 26 + b); });
const TOOLS = { b64d: s => decodeURIComponent(escape(atob(s.trim()))), hex: s => s.replace(/[^0-9a-f]/gi, "").match(/../g).map(h => String.fromCharCode(parseInt(h, 16))).join(""), bin: s => s.trim().split(/\s+/).map(b => String.fromCharCode(parseInt(b, 2))).join(""), rot13: s => rot(s, 13), rev: s => [...s].reverse().join(""), url: s => decodeURIComponent(s), morse: s => s.trim().split(/\s{3,}|\s*\/\s*/).map(w => w.split(/\s+/).map(c => MORSE[c] || "?").join("")).join(" "), unix: s => new Date(+s.trim() * 1000).toISOString().replace("T", " ").slice(0, 19) + " UTC" };
$$("[data-tool]").forEach(b => b.onclick = () => { try { const r = TOOLS[b.dataset.tool]($("#tin").value); if (r == null || /Invalid/.test(r)) throw 0; $("#tout").textContent = r; } catch (e) { $("#tout").textContent = t("bad"); } });
$("#shift").oninput = e => { $("#shiftV").textContent = e.target.value; $("#tout").textContent = rot($("#tin").value, -(+e.target.value)); };
/* leaderboard */
function board(){ const b = KIT.store.get("ctf-board", []); $("#board").innerHTML = b.length ? b.slice(0, 10).map(x => `<li><b>${esc(x.n)}</b> – ${x.s} ${t("points")}</li>`).join("") : `<li class="muted">${t("empty")}</li>`; }
$("#saveScore").onclick = () => { const n = $("#nick").value.trim().slice(0, 16) || "Anon"; const b = KIT.store.get("ctf-board", []).filter(x => x.n !== n); b.push({ n, s: score() }); b.sort((a, c) => c.s - a.s); KIT.store.set("ctf-board", b.slice(0, 20)); board(); };
$("#reset").onclick = () => { if (confirm(t("resetQ"))) { solved = {}; KIT.store.set("ctf-solved", solved); render(); } };
KIT.i18n(T, render);
