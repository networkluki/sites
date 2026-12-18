/* Krypterad fildelning: password-based encryption of files and messages in the browser (PBKDF2-SHA256 600k → AES-256-GCM).
   Format "NQE1": magic(4) | iterations u32 BE | salt(16) | iv(12) | AES-GCM( u32 metaLen | meta JSON | content ). */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Krypterad fildelning", h: "Krypterad fildelning", back: "← Alla sidor", h1: "Krypterad fildelning",
    lead: "Lås en fil eller ett meddelande med ett lösenord, direkt i webbläsaren. Den låsta filen kan du skicka på vilket sätt som helst: e-post, chatt eller USB-minne. Bara den som har lösenordet kan öppna den, och ingen server är inblandad.",
    tabE: "Lås", tabD: "Öppna", wFile: "En fil", wText: "Ett meddelande", pickFile: "Välj fil", textP: "Skriv ditt hemliga meddelande här", pw: "Lösenord", gen: "Skapa ett starkt", enc: "Lås", dec: "Öppna",
    pickLocked: "Välj låst fil (.nqe)", orText: "… eller klistra in ett låst meddelande",
    strength: "Styrka: cirka {b} bitar. {v}", weak: "För svagt, det kan gissas.", ok: "Godkänt för det mesta.", strong: "Mycket starkt.", empty: "Välj ett lösenord på minst 8 tecken.",
    working: "Arbetar …", needFile: "Välj en fil först.", needText: "Skriv ett meddelande först.", needPw: "Lösenordet måste vara minst 8 tecken.",
    encFile: "Klart! {n} är låst ({s}). Ladda ner filen och skicka den. Skicka lösenordet på ett annat sätt.", download: "Ladda ner {n}",
    encText: "Klart! Kopiera det låsta meddelandet eller länken och skicka. Skicka lösenordet på ett annat sätt.", copy: "Kopiera", copied: "Kopierat!", link: "Länk", locked: "Låst meddelande", tooLong: "Meddelandet är för långt för en länk, men den låsta texten fungerar.",
    bad: "Fel lösenord, eller så är filen skadad eller ändrad.", notOurs: "Det här ser inte ut som en fil eller ett meddelande låst med den här sidan.", opened: "Öppnad: {n} ({s}).", openedText: "Det upplåsta meddelandet:", saveAs: "Spara {n}",
    fromLink: "Länken innehåller ett låst meddelande. Skriv lösenordet för att öppna det.", big: "Stora filer (över 500 MB) kan ta slut på minnet i webbläsaren.",
    howH: "Så fungerar det", how1: "Lösenordet görs om till en nyckel med PBKDF2-SHA256 och 600 000 varv. Det gör det långsamt att gissa lösenord. Innehållet låses med AES-256-GCM, som också märker om filen har ändrats. Filnamnet och filtypen krypteras tillsammans med innehållet. Allt görs med webbläsarens inbyggda Web Crypto.",
    how2: "Skicka lösenordet på ett annat sätt än filen, till exempel muntligt eller via sms om filen går med e-post. Glömmer du lösenordet går filen inte att öppna, inte ens för oss.",
    how3: "Länkar för meddelanden innehåller det låsta meddelandet efter #. Den delen skickas aldrig till servern när länken öppnas. Själva lösenordet finns aldrig i länken." },
  en: { title: "Encrypted file sharing", h: "Encrypted file sharing", back: "← All sites", h1: "Encrypted file sharing",
    lead: "Lock a file or a message with a password, right in the browser. You can send the locked file any way you like: e-mail, chat or a USB stick. Only someone with the password can open it, and no server is involved.",
    tabE: "Lock", tabD: "Open", wFile: "A file", wText: "A message", pickFile: "Pick a file", textP: "Write your secret message here", pw: "Password", gen: "Make a strong one", enc: "Lock", dec: "Open",
    pickLocked: "Pick a locked file (.nqe)", orText: "… or paste a locked message",
    strength: "Strength: about {b} bits. {v}", weak: "Too weak, it can be guessed.", ok: "Fine for most things.", strong: "Very strong.", empty: "Choose a password of at least 8 characters.",
    working: "Working …", needFile: "Pick a file first.", needText: "Write a message first.", needPw: "The password must be at least 8 characters.",
    encFile: "Done! {n} is locked ({s}). Download the file and send it. Send the password another way.", download: "Download {n}",
    encText: "Done! Copy the locked message or the link and send it. Send the password another way.", copy: "Copy", copied: "Copied!", link: "Link", locked: "Locked message", tooLong: "The message is too long for a link, but the locked text works.",
    bad: "Wrong password, or the file is damaged or changed.", notOurs: "This does not look like a file or message locked with this page.", opened: "Opened: {n} ({s}).", openedText: "The unlocked message:", saveAs: "Save {n}",
    fromLink: "The link contains a locked message. Type the password to open it.", big: "Large files (over 500 MB) may run the browser out of memory.",
    howH: "How it works", how1: "The password is turned into a key with PBKDF2-SHA256 and 600,000 rounds, which makes guessing passwords slow. The content is locked with AES-256-GCM, which also notices if the file was changed. The file name and type are encrypted together with the content. Everything uses the browser's built-in Web Crypto.",
    how2: "Send the password another way than the file, for example in person or by text message if the file goes by e-mail. If you forget the password the file cannot be opened, not even by us.",
    how3: "Links for messages contain the locked message after #. That part is never sent to the server when the link is opened. The password itself is never in the link." }
};
const MAGIC = [0x4E, 0x51, 0x45, 0x31], ITER = 600000;
const b64u = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const size = n => { const f = v => new Intl.NumberFormat(KIT.lang === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: 1 }).format(v); return n < 1024 ? n + " B" : n < 1048576 ? f(n / 1024) + " kB" : f(n / 1048576) + " MB"; };
async function keyFor(pw, salt, iter) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function lock(meta, content, pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), key = await keyFor(pw, salt, ITER);
  const m = new TextEncoder().encode(JSON.stringify(meta)), plain = new Uint8Array(4 + m.length + content.length);
  new DataView(plain.buffer).setUint32(0, m.length); plain.set(m, 4); plain.set(content, 4 + m.length);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain));
  const out = new Uint8Array(4 + 4 + 16 + 12 + ct.length); out.set(MAGIC); new DataView(out.buffer).setUint32(4, ITER); out.set(salt, 8); out.set(iv, 24); out.set(ct, 36);
  return out;
}
async function unlock(u8, pw) {
  if (u8.length < 37 || !MAGIC.every((b, i) => u8[i] === b)) throw new Error("notOurs");
  const iter = new DataView(u8.buffer, u8.byteOffset).getUint32(4); if (iter < 1000 || iter > 10000000) throw new Error("notOurs");
  const key = await keyFor(pw, u8.slice(8, 24), iter);
  let plain; try { plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: u8.slice(24, 36) }, key, u8.slice(36))); } catch (e) { throw new Error("bad"); }
  const ml = new DataView(plain.buffer).getUint32(0), meta = JSON.parse(new TextDecoder().decode(plain.subarray(4, 4 + ml)));
  return { meta, content: plain.subarray(4 + ml) };
}
/* password strength: character pool × length, minus obvious patterns (rough) */
function bits(pw) {
  if (!pw) return 0;
  let pool = 0; if (/[a-z]/.test(pw)) pool += 26; if (/[A-Z]/.test(pw)) pool += 26; if (/\d/.test(pw)) pool += 10; if (/[åäöÅÄÖ]/.test(pw)) pool += 6; if (/[^\w\såäöÅÄÖ]/.test(pw)) pool += 32; if (/\s/.test(pw)) pool += 1;
  let b = pw.length * Math.log2(Math.max(pool, 2));
  if (/^(.)\1+$/.test(pw) || /^(?:0123|1234|abcd|qwer|lösen|passw)/i.test(pw)) b = Math.min(b, 10);
  return Math.round(b);
}
function showStrength() {
  const pw = $("#ePw").value, b = bits(pw), bar = $("#pwBar");
  bar.style.width = Math.min(100, b / 100 * 100) + "%"; bar.className = b < 50 ? "w" : b < 75 ? "o" : "s";
  $("#pwInfo").textContent = pw.length < 8 ? t("empty") : t("strength", { b, v: t(b < 50 ? "weak" : b < 75 ? "ok" : "strong") });
}
$("#ePw").addEventListener("input", showStrength);
$("#gen").addEventListener("click", () => { const A = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789", r = crypto.getRandomValues(new Uint32Array(20)); $("#ePw").value = [...r].map(x => A[x % A.length]).join("").match(/.{1,5}/g).join("-"); showStrength(); });
const mode = () => document.querySelector("input[name=what]:checked").value;
document.querySelectorAll("input[name=what]").forEach(r => r.addEventListener("change", () => { $("#eFileBox").hidden = mode() !== "file"; $("#eTextBox").hidden = mode() !== "text"; $("#eOut").innerHTML = ""; }));
$("#eFile").addEventListener("change", e => { const f = e.target.files[0]; $("#eFileName").textContent = f ? `${f.name} (${size(f.size)})${f.size > 5e8 ? " – " + t("big") : ""}` : ""; });
let lastUrl = null;
$("#encBtn").addEventListener("click", async () => {
  const out = $("#eOut"), pw = $("#ePw").value;
  if (pw.length < 8) { out.innerHTML = `<p class="bad">${E(t("needPw"))}</p>`; return; }
  out.innerHTML = `<p class="muted">${E(t("working"))}</p>`; $("#encBtn").disabled = true;
  try {
    if (mode() === "file") {
      const f = $("#eFile").files[0]; if (!f) { out.innerHTML = `<p class="bad">${E(t("needFile"))}</p>`; return; }
      const enc = await lock({ name: f.name, type: f.type, size: f.size }, new Uint8Array(await f.arrayBuffer()), pw);
      if (lastUrl) URL.revokeObjectURL(lastUrl); lastUrl = URL.createObjectURL(new Blob([enc], { type: "application/octet-stream" }));
      const name = f.name.replace(/\.[^.]*$/, "") + ".nqe";
      out.innerHTML = `<p class="ok">${E(t("encFile", { n: f.name, s: size(enc.length) }))}</p><a class="btn primary" href="${lastUrl}" download="${E(name)}">⬇ ${E(t("download", { n: name }))}</a>`;
    } else {
      const txt = $("#eText").value; if (!txt.trim()) { out.innerHTML = `<p class="bad">${E(t("needText"))}</p>`; return; }
      const enc = await lock({ text: true }, new TextEncoder().encode(txt), pw), s = "nqe1." + b64u(enc);
      const link = location.origin + location.pathname + "#" + s;
      out.innerHTML = `<p class="ok">${E(t("encText"))}</p><label class="pw"><span>${E(t("locked"))}</span><textarea readonly rows="3" id="encT">${E(s)}</textarea></label><button type="button" data-copy="encT">${E(t("copy"))}</button>`
        + (link.length < 8000 ? `<label class="pw"><span>${E(t("link"))}</span><textarea readonly rows="2" id="encL">${E(link)}</textarea></label><button type="button" data-copy="encL">${E(t("copy"))}</button>` : `<p class="muted small">${E(t("tooLong"))}</p>`);
    }
  } catch (e) { out.innerHTML = `<p class="bad">${E(e.message)}</p>`; }
  finally { $("#encBtn").disabled = false; }
});
document.addEventListener("click", async e => { const b = e.target.closest("[data-copy]"); if (!b) return; const ta = $("#" + b.dataset.copy); ta.select(); try { await navigator.clipboard.writeText(ta.value); } catch (er) { document.execCommand && document.execCommand("copy"); } b.textContent = t("copied"); setTimeout(() => { b.textContent = t("copy"); }, 1500); });
$("#dFile").addEventListener("change", e => { const f = e.target.files[0]; $("#dFileName").textContent = f ? `${f.name} (${size(f.size)})` : ""; if (f) $("#dText").value = ""; });
let openUrl = null;
$("#decBtn").addEventListener("click", async () => {
  const out = $("#dOut"), pw = $("#dPw").value, f = $("#dFile").files[0], txt = $("#dText").value.trim().replace(/^.*#/, "");
  out.innerHTML = `<p class="muted">${E(t("working"))}</p>`; $("#decBtn").disabled = true;
  try {
    let u8;
    if (txt) { if (!/^nqe1\.[\w-]+$/.test(txt)) throw new Error("notOurs"); u8 = unb64u(txt.slice(5)); }
    else if (f) u8 = new Uint8Array(await f.arrayBuffer());
    else throw new Error("notOurs");
    const r = await unlock(u8, pw);
    if (r.meta.text) { out.innerHTML = `<p class="ok">${E(t("openedText"))}</p><pre class="msg"></pre>`; out.querySelector(".msg").textContent = new TextDecoder().decode(r.content); }
    else {
      if (openUrl) URL.revokeObjectURL(openUrl); openUrl = URL.createObjectURL(new Blob([r.content], { type: r.meta.type || "application/octet-stream" }));
      const name = String(r.meta.name || "fil").replace(/[\\/:*?"<>|]/g, "_");
      out.innerHTML = `<p class="ok">${E(t("opened", { n: name, s: size(r.content.length) }))}</p><a class="btn primary" href="${openUrl}" download="${E(name)}">⬇ ${E(t("saveAs", { n: name }))}</a>`;
    }
  } catch (e) { out.innerHTML = `<p class="bad">${E(t(e.message === "bad" || e.message === "notOurs" ? e.message : "bad"))}</p>`; }
  finally { $("#decBtn").disabled = false; }
});
function tab(which) { $("#tabE").setAttribute("aria-selected", which === "e"); $("#tabD").setAttribute("aria-selected", which === "d"); $("#encP").hidden = which !== "e"; $("#decP").hidden = which !== "d"; }
$("#tabE").addEventListener("click", () => tab("e")); $("#tabD").addEventListener("click", () => tab("d"));
KIT.i18n(D, () => { showStrength(); });
if (/^#nqe1\./.test(location.hash)) { tab("d"); $("#dText").value = location.hash.slice(1); $("#dOut").innerHTML = `<p class="muted">${E(t("fromLink"))}</p>`; $("#dPw").focus(); }
