const $ = s => document.querySelector(s), E = KIT.esc;
const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const D = {
  sv:{title:"Krypto steg för steg",h:"Krypto steg för steg",back:"← Alla sidor",plain:"Klartext",whatH:"Vad händer?",
    shift:"Förskjutning",key:"Nyckel",enc:"Kryptera",dec:"Dekryptera",mode:"Läge",p:"p (primtal)",q:"q (primtal)",e:"e",
    caesarH:"Caesar-chiffer: varje bokstav flyttas {n} steg",caesarX:"Caesar är ett av de äldsta chiffren: varje bokstav byts mot bokstaven ett fast antal steg längre fram i alfabetet. Övre raden är klartext, nedre raden chiffertext.",
    vigH:"Vigenère: nyckeln avgör förskjutningen för varje bokstav",vigX:"Vigenère använder ett nyckelord. Varje bokstav i nyckeln ger en egen förskjutning (A=0, B=1 …), och nyckeln upprepas längs texten. Samma klartextbokstav kan därför bli olika chiffertext.",
    xorH:"XOR: varje bit i texten kombineras med en bit i nyckeln",xorX:"XOR (exklusivt eller) ger 1 om bitarna är olika, annars 0. Om du gör XOR med samma nyckel igen får du tillbaka klartexten. Med en helt slumpad nyckel lika lång som meddelandet, som bara används en gång, är det omöjligt att knäcka (one-time pad).",
    aesH:"AES-256-GCM (riktig kryptering i din webbläsare)",aesX:"AES är standarden som skyddar nästan allt på nätet idag (HTTPS, wifi, disk). Den blandar data i 14 rundor med fyra steg: SubBytes (byt varje byte via en tabell), ShiftRows (flytta rader), MixColumns (blanda kolumner) och AddRoundKey (XOR med en rundnyckel). Lavineffekten: ändra en enda bokstav så ändras ungefär hälften av alla bitar i chiffertexten.",
    rsaH:"Leksaks-RSA med små tal",rsaX:"RSA bygger på att det är lätt att multiplicera två stora primtal men extremt svårt att faktorisera produkten. Här används pyttesmå primtal så att du kan följa räkningen – riktig RSA använder tal med över 600 siffror.",
    safeC:"Säkerhet: inget – det finns bara 25 möjliga nycklar.",safeV:"Säkerhet: svag – kan knäckas med frekvensanalys (Kasiski-metoden).",safeX:"Säkerhet: perfekt om nyckeln är slumpad, lika lång som texten och aldrig återanvänds – annars svag.",safeA:"Säkerhet: stark – ingen känd praktisk attack mot AES-256.",safeR:"Säkerhet: noll med så små tal – men samma princip med 2048+ bitar är säker.",
    key2:"Nyckel (hex)",iv:"IV/nonce",ct:"Chiffertext (hex)",dec2:"Dekrypterad",aval:"Lavineffekt: ändra en bokstav",avalR:"{n} av {t} bitar ändrades ({p} %)",newKey:"Ny nyckel",
    rs1:"Välj två primtal: p = {p}, q = {q}",rs2:"n = p × q = {n} (publik)",rs3:"φ(n) = (p−1)(q−1) = {f}",rs4:"Publik exponent e = {e} (delar inga faktorer med φ)",rs5:"Privat nyckel d = {d}, eftersom e·d mod φ = 1",rs6:"Kryptera: c = m^e mod n för varje tecken",rs7:"Dekryptera: m = c^d mod n",notPrime:"p och q måste vara olika primtal och n måste vara större än 255.",badE:"e måste vara relativt prima med φ(n). Prova 3, 5, 17 eller 65537.",
    xorKey:"Nyckel (text)",res:"Resultat"},
  en:{title:"Crypto step by step",h:"Crypto step by step",back:"← All sites",plain:"Plaintext",whatH:"What happens?",
    shift:"Shift",key:"Key",enc:"Encrypt",dec:"Decrypt",mode:"Mode",p:"p (prime)",q:"q (prime)",e:"e",
    caesarH:"Caesar cipher: each letter moves {n} steps",caesarX:"Caesar is one of the oldest ciphers: every letter is replaced by the letter a fixed number of steps further in the alphabet. Top row is plaintext, bottom row ciphertext.",
    vigH:"Vigenère: the key sets the shift for each letter",vigX:"Vigenère uses a keyword. Each key letter gives its own shift (A=0, B=1 …) and the key repeats along the text, so the same plaintext letter can become different ciphertext.",
    xorH:"XOR: every bit of the text is combined with a bit of the key",xorX:"XOR (exclusive or) gives 1 if the bits differ, else 0. XOR with the same key again gives back the plaintext. With a truly random key as long as the message, used only once, it is unbreakable (one-time pad).",
    aesH:"AES-256-GCM (real encryption in your browser)",aesX:"AES is the standard that protects almost everything online today (HTTPS, Wi-Fi, disks). It scrambles data in 14 rounds of four steps: SubBytes (swap every byte via a table), ShiftRows (shift rows), MixColumns (mix columns) and AddRoundKey (XOR with a round key). The avalanche effect: change one letter and about half of all ciphertext bits change.",
    rsaH:"Toy RSA with small numbers",rsaX:"RSA relies on multiplying two large primes being easy while factoring the product is extremely hard. Tiny primes are used here so you can follow the maths – real RSA uses numbers with more than 600 digits.",
    safeC:"Security: none – there are only 25 possible keys.",safeV:"Security: weak – breakable with frequency analysis (Kasiski method).",safeX:"Security: perfect if the key is random, as long as the text and never reused – otherwise weak.",safeA:"Security: strong – no known practical attack on AES-256.",safeR:"Security: zero with numbers this small – but the same idea with 2048+ bits is secure.",
    key2:"Key (hex)",iv:"IV/nonce",ct:"Ciphertext (hex)",dec2:"Decrypted",aval:"Avalanche: change one letter",avalR:"{n} of {t} bits changed ({p} %)",newKey:"New key",
    rs1:"Pick two primes: p = {p}, q = {q}",rs2:"n = p × q = {n} (public)",rs3:"φ(n) = (p−1)(q−1) = {f}",rs4:"Public exponent e = {e} (shares no factors with φ)",rs5:"Private key d = {d}, because e·d mod φ = 1",rs6:"Encrypt: c = m^e mod n for each character",rs7:"Decrypt: m = c^d mod n",notPrime:"p and q must be different primes and n must be greater than 255.",badE:"e must be coprime with φ(n). Try 3, 5, 17 or 65537.",
    xorKey:"Key (text)",res:"Result"}
};
const t = (k, v) => KIT.t(k, v);
const MODES = ["Caesar", "Vigenère", "XOR", "AES", "RSA"];
let mode = KIT.store.get("cv-mode", 0), st = { shift:3, vkey:"NYCKEL", xkey:"key", dir:"enc", p:61, q:53, e:17 };
let aesKey = null;

function tabs(){ $("#tabs").innerHTML = MODES.map((m, i) => `<button type="button" role="tab" aria-selected="${i === mode}" data-i="${i}">${m}</button>`).join(""); }
$("#tabs").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; mode = +b.dataset.i; KIT.store.set("cv-mode", mode); tabs(); controls(); draw(); });
const norm = s => s.toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const shiftCh = (c, n) => { const i = A.indexOf(c); return i < 0 ? c : A[(i + n % 26 + 26) % 26]; };

function controls(){
  const c = $("#ctl"), dir = `<label>${E(t("mode"))} <select id="dir"><option value="enc">${E(t("enc"))}</option><option value="dec">${E(t("dec"))}</option></select></label>`;
  c.innerHTML = [
    `<label>${E(t("shift"))} <input id="shift" type="range" min="1" max="25" value="${st.shift}"> <b id="shv">${st.shift}</b></label>${dir}`,
    `<label>${E(t("key"))} <input id="vkey" value="${E(st.vkey)}" maxlength="20"></label>${dir}`,
    `<label>${E(t("xorKey"))} <input id="xkey" value="${E(st.xkey)}" maxlength="20"></label>`,
    `<button type="button" id="newKey">${E(t("newKey"))}</button>`,
    `<label>${E(t("p"))} <input id="p" type="number" value="${st.p}" min="2" max="997" style="width:6em"></label><label>${E(t("q"))} <input id="q" type="number" value="${st.q}" min="2" max="997" style="width:6em"></label><label>${E(t("e"))} <input id="e" type="number" value="${st.e}" min="3" style="width:7em"></label>`
  ][mode];
  const d = $("#dir"); if (d) d.value = st.dir;
  c.oninput = c.onchange = ev => { const x = ev.target; if (x.id === "shift") { st.shift = +x.value; $("#shv").textContent = x.value; } else if (x.id in st) st[x.id] = x.type === "number" ? +x.value : x.value; draw(); };
  const nk = $("#newKey"); if (nk) nk.onclick = () => { aesKey = null; draw(); };
}
const head = (k, v) => { $("#stepH").textContent = t(k, v); };
function setText(x, s){ $("#explain").textContent = t(x); $("#safety").textContent = t(s); }

function caesar(m){
  const n = st.dir === "dec" ? -st.shift : st.shift;
  head("caesarH", { n: st.shift });
  const out = [...m].map(c => shiftCh(c, n)).join(""), used = new Set(m);
  $("#viz").innerHTML = `<div class="alpha">${[...A].map(c => `<div class="${used.has(c) ? "hit" : ""}">${c}<br><span class="c">${shiftCh(c, n)}</span></div>`).join("")}</div><div class="result">${E(out)}</div>`;
  setText("caesarX", "safeC");
}
function vigenere(m){
  const key = norm(st.vkey).replace(/[^A-Z]/g, "") || "A", sign = st.dir === "dec" ? -1 : 1;
  head("vigH"); let j = 0, cells = "", out = "";
  for (const c of m) { if (A.includes(c)) { const k = key[j++ % key.length], o = shiftCh(c, sign * A.indexOf(k)); out += o; cells += `<div class="ch"><b>${c}</b><span class="k">+${k} (${A.indexOf(k)})</span><span class="o">${o}</span></div>`; } else { out += c; cells += `<div class="ch"><b>${E(c === " " ? "␣" : c)}</b><span class="k">&nbsp;</span><span class="o">${E(c === " " ? "␣" : c)}</span></div>`; } }
  $("#viz").innerHTML = `<div class="cols">${cells}</div><div class="result">${E(out)}</div>`;
  setText("vigX", "safeV");
}
function xor(raw){
  head("xorH");
  const enc = new TextEncoder(), m = enc.encode(raw).slice(0, 12), k = enc.encode(st.xkey || "k"), b = n => n.toString(2).padStart(8, "0");
  let rows = ""; const out = [];
  m.forEach((x, i) => { const y = k[i % k.length], o = x ^ y; out.push(o); rows += `<tr><td>${E(String.fromCharCode(x))}</td><td>${b(x)}</td></tr><tr><td>⊕ ${E(String.fromCharCode(y))}</td><td>${b(y)}</td></tr><tr class="x sep"><td>=</td><td>${b(o)}</td><td>0x${o.toString(16).padStart(2, "0")}</td></tr>`; });
  const all = enc.encode(raw).map((x, i) => x ^ k[i % k.length]);
  $("#viz").innerHTML = `<div class="bits"><table>${rows}</table></div><div class="result">hex: ${[...all].map(x => x.toString(16).padStart(2, "0")).join(" ")}</div>`;
  setText("xorX", "safeX");
}
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
let aseq = 0;
async function aes(raw){
  head("aesH"); setText("aesX", "safeA");
  if (!crypto.subtle) { $("#viz").textContent = "Web Crypto API kräver https."; return; }
  const my = ++aseq;
  if (!aesKey) aesKey = await crypto.subtle.generateKey({ name:"AES-GCM", length:256 }, true, ["encrypt", "decrypt"]);
  const iv = new Uint8Array(12); // fixed IV only so the avalanche comparison is fair; never reuse an IV in real use
  const enc = new TextEncoder(), dec = new TextDecoder();
  const ct = await crypto.subtle.encrypt({ name:"AES-GCM", iv }, aesKey, enc.encode(raw));
  const pt = dec.decode(await crypto.subtle.decrypt({ name:"AES-GCM", iv }, aesKey, ct));
  const alt = raw ? raw.slice(0, -1) + String.fromCharCode(raw.charCodeAt(raw.length - 1) ^ 1) : "a";
  const ct2 = await crypto.subtle.encrypt({ name:"AES-GCM", iv }, aesKey, enc.encode(alt));
  const a = new Uint8Array(ct), b2 = new Uint8Array(ct2); let n = 0, tot = 0, cells = "";
  for (let i = 0; i < Math.min(a.length, b2.length); i++) for (let j = 7; j >= 0; j--) { const d = ((a[i] >> j) & 1) !== ((b2[i] >> j) & 1); n += d; tot++; if (tot <= 512) cells += `<i class="${d ? "d" : ""}"></i>`; }
  const kraw = await crypto.subtle.exportKey("raw", aesKey);
  if (my !== aseq) return;
  $("#viz").innerHTML = `<div class="steps"><div>${E(t("key2"))}: <code class="mono">${hex(kraw)}</code></div><div>${E(t("iv"))}: <code class="mono">${hex(iv)}</code></div><div>${E(t("ct"))}: <code class="mono">${hex(ct)}</code></div><div>${E(t("dec2"))}: <code>${E(pt)}</code></div>
  <div><b>${E(t("aval"))}</b>: “${E(raw.slice(-6))}” → “${E(alt.slice(-6))}”<div class="diff">${cells}</div>${E(t("avalR", { n, t: tot, p: Math.round(n / tot * 100) }))}</div></div>`;
}
const isPrime = n => { if (n < 2 || n % 1) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
const gcd = (a, b) => b ? gcd(b, a % b) : a;
function modinv(e, m){ let [a, b, x0, x1] = [e, m, 1, 0]; while (b) { const q = Math.floor(a / b); [a, b] = [b, a - q * b]; [x0, x1] = [x1, x0 - q * x1]; } return ((x0 % m) + m) % m; }
const modpow = (b, e, m) => { let r = 1n; b = BigInt(b) % BigInt(m); e = BigInt(e); m = BigInt(m); while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; };
function rsa(raw){
  head("rsaH"); setText("rsaX", "safeR");
  const { p, q, e } = st, n = p * q, f = (p - 1) * (q - 1);
  if (!isPrime(p) || !isPrime(q) || p === q || n <= 255) { $("#viz").innerHTML = `<p class="bad">${E(t("notPrime"))}</p>`; return; }
  if (e < 3 || gcd(e, f) !== 1) { $("#viz").innerHTML = `<p class="bad">${E(t("badE"))}</p>`; return; }
  const d = modinv(e, f), m = [...new TextEncoder().encode(raw)].slice(0, 16);
  const c = m.map(x => modpow(x, e, n)), back = c.map(x => Number(modpow(x, d, n)));
  const s = [t("rs1", { p, q }), t("rs2", { n }), t("rs3", { f }), t("rs4", { e }), t("rs5", { d })].map(x => `<div>${E(x)}</div>`).join("");
  const cells = m.map((x, i) => `<div class="ch"><b>${E(String.fromCharCode(x))}</b><span class="k">m=${x}</span><span class="o">${c[i]}</span><span class="k">→ ${back[i]}</span></div>`).join("");
  $("#viz").innerHTML = `<div class="steps">${s}<div>${E(t("rs6"))} · ${E(t("rs7"))}<div class="cols" style="margin-top:.5rem">${cells}</div></div></div><div class="result">c = [${c.join(", ")}]<br>→ ${E(new TextDecoder().decode(new Uint8Array(back)))}</div>`;
}
function draw(){
  const raw = $("#msg").value;
  if (mode <= 1) { const m = norm(raw); [caesar, vigenere][mode](m); } else if (mode === 2) xor(raw); else if (mode === 3) aes(raw); else rsa(raw);
}
$("#msg").addEventListener("input", draw);
KIT.i18n(D, () => { tabs(); controls(); draw(); });
