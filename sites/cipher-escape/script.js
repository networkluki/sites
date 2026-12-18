const $ = s => document.querySelector(s), E = KIT.esc;
// puzzle clues; the answers are in ANS below (this is a learning game, not a secret)
const P = [
  { clue:"ODPS", digit:"7" },
  { morse:".-. .- -.. .. ---", digit:"3" },
  { clue:"01001011 01000101 01011001", digit:"9" },
  { clue:"GIAMZ", digit:"1" },
  { clue:"QVRMQVM=", digit:"5" }
];
const ANS = [["LAMP", "LAMPA"], ["RADIO"], ["KEY"], ["PIXEL"], ["ATLAS"]];
const D = {
  sv:{title:"Kodrymningen",h:"Kodrymningen",back:"← Alla sidor",restart:"↺ Börja om",toolsH:"🧰 Verktygslåda",toolsHint:"Hjälpmedel – men du måste själv lista ut vilket som passar.",
    intro:"Du vaknar i ett gammalt radiorum. Dörren har ett kodlås med fem siffror. Varje löst gåta ger dig en siffra.",start:"Börja",
    rooms:[["📜 Lappen på bordet","En gulnad lapp ligger på bordet. Någon har flyttat varje bokstav tre steg framåt i alfabetet. Vad står det egentligen? (Svara på svenska eller engelska.)"],
      ["💡 Den blinkande lampan","Lampan i taket blinkar i ett mönster – korta och långa blinkningar. Ett ord som passar bra i det här rummet."],
      ["🖥️ Den gamla terminalen","Skärmen visar bara ettor och nollor. Varje grupp om åtta är en bokstav."],
      ["🔐 Kassaskåpet","På kassaskåpet står det: ”Nyckeln är ordet du såg i lampan.” Under står en kod som är krypterad med Vigenère."],
      ["📻 Radions display","Radion visar en konstig text som slutar med ett likhetstecken. Det är inte kryptering – bara en kodning."]],
    answer:"Ditt svar",check:"Testa",ok:"✔ Rätt! Du hittar siffran {d}.",bad:"✘ Inte rätt. Försök igen.",hint:"💡 Ledtråd",hints:["Caesar-chiffer med förskjutning 3: flytta tillbaka tre steg (D→A).","Punkt = kort, streck = långt. Använd morsetabellen i verktygslådan.","Varje grupp är ASCII. 01000001 = 65 = A.","Vigenère: dra av nyckelns bokstäver (R=17, A=0, D=3, I=8, O=14).","Base64 – avkoda den i verktygslådan."],replay:"▶ Visa igen",
    finalH:"🚪 Dörren",final:"Skriv de fem siffrorna i den ordning du hittade dem.",open:"Öppna",win:"🎉 Du kom ut!",winTxt:"Tid: {t}. Ledtrådar: {h}.",wrongCode:"Låset piper. Fel kod.",best:"Bästa tid: {t}",
    tools:{caesar:"Caesar-hjul",morse:"Morsetabell",ascii:"Binärt ↔ text",vig:"Vigenère",b64:"Base64"},shift:"Förskjutning",keyL:"Nyckel",enc:"Koda",dec:"Avkoda",input:"Indata"},
  en:{title:"Cipher escape",h:"Cipher escape",back:"← All sites",restart:"↺ Restart",toolsH:"🧰 Toolbox",toolsHint:"Helpers – but you have to work out which one fits.",
    intro:"You wake up in an old radio room. The door has a five-digit code lock. Each puzzle you solve gives you a digit.",start:"Start",
    rooms:[["📜 The note on the table","A yellowed note lies on the table. Someone moved every letter three steps forward in the alphabet. What does it really say? (Answer in English or Swedish.)"],
      ["💡 The blinking lamp","The ceiling lamp blinks in a pattern – short and long flashes. A word that fits this room well."],
      ["🖥️ The old terminal","The screen only shows ones and zeros. Each group of eight is a letter."],
      ["🔐 The safe","The safe says: “The key is the word you saw in the lamp.” Below is a code encrypted with Vigenère."],
      ["📻 The radio display","The radio shows strange text ending in an equals sign. It's not encryption – just an encoding."]],
    answer:"Your answer",check:"Try",ok:"✔ Correct! You find the digit {d}.",bad:"✘ Not right. Try again.",hint:"💡 Hint",hints:["Caesar cipher with shift 3: move back three steps (D→A).","Dot = short, dash = long. Use the Morse table in the toolbox.","Each group is ASCII. 01000001 = 65 = A.","Vigenère: subtract the key letters (R=17, A=0, D=3, I=8, O=14).","Base64 – decode it in the toolbox."],replay:"▶ Show again",
    finalH:"🚪 The door",final:"Enter the five digits in the order you found them.",open:"Open",win:"🎉 You escaped!",winTxt:"Time: {t}. Hints: {h}.",wrongCode:"The lock beeps. Wrong code.",best:"Best time: {t}",
    tools:{caesar:"Caesar wheel",morse:"Morse table",ascii:"Binary ↔ text",vig:"Vigenère",b64:"Base64"},shift:"Shift",keyL:"Key",enc:"Encode",dec:"Decode",input:"Input"}
};
const t = (k, v) => KIT.t(k, v);
let S = KIT.store.get("ce-state", { step:-1, digits:[], hints:0, t0:0, done:false, time:0 });
const save = () => KIT.store.set("ce-state", S);
const fmt = s => String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const norm = s => s.trim().toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Z0-9]/g, "");
let morseTimer = null;
function room(){
  clearTimeout(morseTimer); const r = $("#room");
  if (S.step < 0) { r.innerHTML = `<h2>📻 ${E(t("h"))}</h2><p class="story">${E(t("intro"))}</p><button type="button" class="primary" id="go">${E(t("start"))}</button>`; $("#go").onclick = () => { S.step = 0; S.t0 = Date.now(); save(); room(); }; return; }
  if (S.done) { const best = KIT.store.get("ce-best", null); r.innerHTML = `<div class="win"><h2>${E(t("win"))}</h2><p>${E(t("winTxt", { t:fmt(S.time), h:S.hints }))}</p>${best ? `<p class="muted">${E(t("best", { t:fmt(best) }))}</p>` : ""}</div>`; return; }
  if (S.step >= P.length) { r.innerHTML = `<h2>${E(t("finalH"))}</h2><p class="story">${E(t("final"))}</p><form class="ans" id="f"><input id="a" inputmode="numeric" maxlength="5" autocomplete="off" aria-label="code"><button class="primary">${E(t("open"))}</button></form><p class="msg" id="msg"></p>`;
    $("#f").onsubmit = e => { e.preventDefault(); if ($("#a").value.trim() === P.map(p => p.digit).join("")) { S.done = true; S.time = (Date.now() - S.t0) / 1000; const b = KIT.store.get("ce-best", null); if (!b || S.time < b) KIT.store.set("ce-best", S.time); save(); room(); } else $("#msg").innerHTML = `<span class="bad">${E(t("wrongCode"))}</span>`; }; $("#a").focus(); return; }
  const p = P[S.step], [title, story] = t("rooms")[S.step];
  r.innerHTML = `<h2>${E(title)}</h2><p class="story">${E(story)}</p>${p.morse ? `<div class="lamp" id="lamp"></div><p class="center"><button type="button" id="replay">${E(t("replay"))}</button></p>` : `<div class="clue">${E(p.clue)}</div>`}
    <form class="ans" id="f"><input id="a" autocomplete="off" spellcheck="false" aria-label="${E(t("answer"))}" placeholder="${E(t("answer"))}"><button class="primary">${E(t("check"))}</button><button type="button" id="hint">${E(t("hint"))}</button></form><p class="msg" id="msg"></p>`;
  if (p.morse) { const play = () => { clearTimeout(morseTimer); const seq = []; p.morse.split(" ").forEach(ch => { [...ch].forEach(s => seq.push([1, s === "." ? 250 : 750], [0, 250])); seq.push([0, 600]); }); let i = 0; const L = $("#lamp"); const nx = () => { if (!L.isConnected || i >= seq.length) { L && L.classList.remove("on"); return; } const [on, ms] = seq[i++]; L.classList.toggle("on", !!on); morseTimer = setTimeout(nx, ms); }; nx(); }; $("#replay").onclick = play; play(); }
  $("#hint").onclick = () => { S.hints++; save(); $("#msg").textContent = t("hints")[S.step]; };
  $("#f").onsubmit = e => { e.preventDefault(); const v = norm($("#a").value); if (ANS[S.step].includes(v)) { S.digits.push(p.digit); $("#msg").innerHTML = `<span class="ok">${E(t("ok", { d:p.digit }))}</span>`; S.step++; save(); digits(); setTimeout(room, 1400); } else $("#msg").innerHTML = `<span class="bad">${E(t("bad"))}</span>`; };
  $("#a").focus({ preventScroll:true });
}
function digits(){ $("#digits").innerHTML = P.map((p, i) => `<b class="${S.digits[i] ? "on" : ""}">${S.digits[i] || "·"}</b>`).join(""); }
setInterval(() => { $("#timer").textContent = fmt(S.done ? S.time : S.t0 ? (Date.now() - S.t0) / 1000 : 0); }, 500);
$("#restart").onclick = () => { S = { step:-1, digits:[], hints:0, t0:0, done:false, time:0 }; save(); digits(); room(); };
/* toolbox */
const MORSE = { A:".-", B:"-...", C:"-.-.", D:"-..", E:".", F:"..-.", G:"--.", H:"....", I:"..", J:".---", K:"-.-", L:".-..", M:"--", N:"-.", O:"---", P:".--.", Q:"--.-", R:".-.", S:"...", T:"-", U:"..-", V:"...-", W:".--", X:"-..-", Y:"-.--", Z:"--.." };
const caesar = (s, k) => s.toUpperCase().replace(/[A-Z]/g, c => String.fromCharCode((c.charCodeAt(0) - 65 + k + 2600) % 26 + 65));
const vig = (s, key, d) => { const k = key.toUpperCase().replace(/[^A-Z]/g, "") || "A"; let j = 0; return s.toUpperCase().replace(/[A-Z]/g, c => String.fromCharCode((c.charCodeAt(0) - 65 + d * (k.charCodeAt(j++ % k.length) - 65) + 2600) % 26 + 65)); };
function tools(){
  const T = t("tools");
  $("#tools").innerHTML = `<details><summary>${E(T.caesar)}</summary><input id="cIn" placeholder="${E(t("input"))}" aria-label="${E(T.caesar)}: ${E(t("input"))}"><label class="small">${E(t("shift"))} <input type="range" id="cK" min="-25" max="25" value="-3"></label><pre id="cOut"></pre></details>
  <details><summary>${E(T.morse)}</summary><pre>${Object.entries(MORSE).map(([k, v]) => `${k} ${v}`).join("   ")}</pre></details>
  <details><summary>${E(T.ascii)}</summary><input id="aIn" placeholder="01000001 …" aria-label="${E(T.ascii)}"><pre id="aOut"></pre></details>
  <details><summary>${E(T.vig)}</summary><input id="vIn" placeholder="${E(t("input"))}" aria-label="${E(T.vig)}: ${E(t("input"))}"><input id="vK" placeholder="${E(t("keyL"))}" aria-label="${E(T.vig)}: ${E(t("keyL"))}"><pre id="vOut"></pre></details>
  <details><summary>${E(T.b64)}</summary><input id="bIn" placeholder="${E(t("input"))}" aria-label="${E(T.b64)}: ${E(t("input"))}"><pre id="bOut"></pre></details>`;
  const upd = () => { $("#cOut").textContent = caesar($("#cIn").value, +$("#cK").value) + `  (${$("#cK").value})`;
    const bits = $("#aIn").value.trim(); $("#aOut").textContent = /^[01\s]+$/.test(bits) ? bits.split(/\s+/).filter(Boolean).map(b => String.fromCharCode(parseInt(b, 2))).join("") : [...bits].map(c => c.charCodeAt(0).toString(2).padStart(8, "0")).join(" ");
    $("#vOut").textContent = $("#vK").value ? `${t("dec")}: ${vig($("#vIn").value, $("#vK").value, -1)}\n${t("enc")}: ${vig($("#vIn").value, $("#vK").value, 1)}` : "";
    try { $("#bOut").textContent = $("#bIn").value ? `${t("dec")}: ${atob($("#bIn").value.trim())}` : ""; } catch (e) { $("#bOut").textContent = `${t("enc")}: ${btoa(unescape(encodeURIComponent($("#bIn").value)))}`; } };
  $("#tools").oninput = upd; upd();
}
KIT.i18n(D, () => { room(); tools(); digits(); });
