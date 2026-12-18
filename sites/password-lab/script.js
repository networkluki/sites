const $ = s => document.querySelector(s);
const COMMON = "123456 password 12345678 qwerty 123456789 12345 1234 111111 1234567 dragon 123123 baseball abc123 football monkey letmein shadow master 666666 qwertyuiop 123321 mustang 1234567890 michael 654321 superman 1qaz2wsx 7777777 121212 000000 qazwsx 123qwe killer trustno1 jordan jennifer zxcvbnm asdfgh hunter buster soccer harley batman andrew tigger sunshine iloveyou 2000 charlie robert thomas hockey ranger daniel starwars klaster 112233 george computer michelle jessica pepper 1111 zxcvbn 555555 11111111 131313 freedom 777777 pass maggie 159753 aaaaaa ginger princess joshua cheese amanda summer love ashley nicole chelsea biteme matthew access yankees 987654321 dallas austin thunder taylor matrix admin welcome lösenord sommar vinter hejhej hemligt kalle anna zlatan ikea volvo sverige".split(" ");
const WORDS = {
  sv: "äpple berg cykel dimma eld fjäder gran hav is jord kaffe lampa måne natt oxe penna regn sol tåg ugn vind yxa ö kanel blixt dörr fönster gurka hjärta istapp jacka kudde ljus moln nyckel orm pumpa raket salt tiger uggla vante zebra ankare bok drake ekorre flagga glas hatt igel jätte kompass lejon mössa näbb ost pärla rosa sten torn ubåt vagn björn fyr kork lök".split(" "),
  en: "apple mountain bicycle fog fire feather spruce ocean ice earth coffee lamp moon night ox pencil rain sun train oven wind axe island cinnamon lightning door window cucumber heart icicle jacket pillow light cloud key snake pumpkin rocket salt tiger owl mitten zebra anchor book dragon squirrel flag glass hat hedgehog giant compass lion beanie beak cheese pearl rose stone tower submarine wagon bear lighthouse cork onion".split(" ")
};
const D = {
  sv:{title:"Lösenordslabbet",h:"Lösenordslabbet",back:"← Alla sidor",local:"Allt räknas ut lokalt i din webbläsare – inget skickas någonstans. Skriv ändå inte in ett lösenord du faktiskt använder.",test:"Testa ett lösenord",ph:"Skriv ett lösenord…",show:"Visa",hide:"Dölj",crackH:"Hur lång tid att knäcka?",crackNote:"Uppskattning av värsta fall: angriparen vet hur lösenordet är uppbyggt (teckentyper, vanliga ord). Verkliga tider varierar.",genH:"Skapa ett starkt lösenord",genPass:"Lösenfras",genRand:"Slumptecken",genNote:"Skapas med crypto.getRandomValues. Lösenfraser med 5+ slumpade ord är både starka och lätta att komma ihåg.",hashH:"Så sparas lösenord: hash och salt",hashIntro:"En bra tjänst sparar aldrig ditt lösenord, bara en hash. Utan salt får två personer med samma lösenord samma hash – och en angripare kan använda färdiga tabeller. Med salt blir varje hash unik.",pwLbl:"Lösenord",resalt:"Nytt salt",iter:"PBKDF2-iterationer",
    v:["Skriv något för att börja","Mycket svagt","Svagt","Okej","Starkt","Mycket starkt"],len:"{n} tecken",bits:"≈{n} bitar entropi",pool:"teckenuppsättning {n}",
    tCommon:"Finns på listor över de vanligaste lösenorden – knäcks direkt.",tShort:"Gör det längre – längd är viktigast (minst 14 tecken).",tMix:"Blanda stora/små bokstäver, siffror och symboler – eller använd en lång lösenfras.",tRepeat:"Undvik upprepningar som 'aaa' eller '1212'.",tSeq:"Undvik sekvenser som 'abc', '123' eller 'qwerty'.",tYear:"Årtal och datum är lätta att gissa.",tGood:"Bra! Använd det bara på ett ställe och spara det i en lösenordshanterare.",tMfa:"Slå på tvåstegsverifiering (MFA) – då räcker inte lösenordet ensamt.",
    sc:[["Online, med spärr (100 försök/timme)",100/3600],["Online, utan spärr (10/s)",10],["Läckt databas, bcrypt (10 000/s)",1e4],["Läckt databas, MD5 på ett grafikkort (10 miljarder/s)",1e10],["Stort GPU-kluster (1 biljon/s)",1e12]],
    inst:"direkt",sec:"sekunder",min:"minuter",hr:"timmar",day:"dagar",yr:"år",cent:"århundraden",forever:"längre än universums ålder",
    hNoSalt:"SHA-256 utan salt",hNoSalt2:"Samma lösenord, annan användare",hSalt:"Salt (slumpat)",hSalted:"SHA-256 med salt",hPb:"PBKDF2-SHA256 med salt",hTime:"Tid att räkna en hash",same:"← identisk! (sårbart)"},
  en:{title:"Password lab",h:"Password lab",back:"← All sites",local:"Everything is computed locally in your browser – nothing is sent anywhere. Still, don't type a password you actually use.",test:"Test a password",ph:"Type a password…",show:"Show",hide:"Hide",crackH:"How long to crack?",crackNote:"Worst-case estimate: the attacker knows how the password is built (character types, common words). Real times vary.",genH:"Create a strong password",genPass:"Passphrase",genRand:"Random characters",genNote:"Generated with crypto.getRandomValues. Passphrases of 5+ random words are both strong and memorable.",hashH:"How passwords are stored: hash and salt",hashIntro:"A good service never stores your password, only a hash. Without salt two people with the same password get the same hash – and an attacker can use precomputed tables. With salt every hash is unique.",pwLbl:"Password",resalt:"New salt",iter:"PBKDF2 iterations",
    v:["Type something to start","Very weak","Weak","OK","Strong","Very strong"],len:"{n} characters",bits:"≈{n} bits of entropy",pool:"character set {n}",
    tCommon:"Appears on lists of the most common passwords – cracked instantly.",tShort:"Make it longer – length matters most (at least 14 characters).",tMix:"Mix upper/lower case, digits and symbols – or use a long passphrase.",tRepeat:"Avoid repeats like 'aaa' or '1212'.",tSeq:"Avoid sequences like 'abc', '123' or 'qwerty'.",tYear:"Years and dates are easy to guess.",tGood:"Good! Use it in one place only and keep it in a password manager.",tMfa:"Turn on multi-factor authentication (MFA) – then the password alone isn't enough.",
    sc:[["Online, rate limited (100 tries/hour)",100/3600],["Online, no limit (10/s)",10],["Leaked database, bcrypt (10,000/s)",1e4],["Leaked database, MD5 on one GPU (10 billion/s)",1e10],["Large GPU cluster (1 trillion/s)",1e12]],
    inst:"instantly",sec:"seconds",min:"minutes",hr:"hours",day:"days",yr:"years",cent:"centuries",forever:"longer than the age of the universe",
    hNoSalt:"SHA-256 without salt",hNoSalt2:"Same password, other user",hSalt:"Salt (random)",hSalted:"SHA-256 with salt",hPb:"PBKDF2-SHA256 with salt",hTime:"Time to compute one hash",same:"← identical! (vulnerable)"}
};
const t = (k, v) => KIT.t(k, v);
const SEQS = ["abcdefghijklmnopqrstuvwxyzåäö", "0123456789", "qwertyuiopåasdfghjklöäzxcvbnm", "1qaz2wsx3edc"];

function analyze(pw){
  const low = pw.toLowerCase();
  let pool = 0;
  if (/[a-zåäö]/.test(pw)) pool += 29; if (/[A-ZÅÄÖ]/.test(pw)) pool += 29; if (/\d/.test(pw)) pool += 10; if (/[^a-zA-Z0-9åäöÅÄÖ]/.test(pw)) pool += 33;
  let bits = pw.length * Math.log2(Math.max(pool, 1));
  const flags = {};
  const base = low.replace(/[0-9!@#$%^&*?.]+$/, "").replace(/^[0-9]+/, "");
  if (COMMON.includes(low) || COMMON.includes(base) || COMMON.includes(low.replace(/[@4]/g,"a").replace(/3/g,"e").replace(/[1!]/g,"i").replace(/0/g,"o").replace(/\$/g,"s"))) { flags.common = 1; bits = Math.min(bits, COMMON.includes(low) ? 7 : 16); }
  if (/(.)\1\1/.test(pw) || /(..+)\1/.test(pw)) { flags.repeat = 1; bits *= .75; }
  let seq = 0; for (const s of SEQS) for (let i = 0; i < low.length - 2; i++) if (s.includes(low.slice(i, i + 3))) seq++;
  if (seq) { flags.seq = 1; bits -= seq * 4; }
  if (/(19|20)\d\d/.test(pw)) { flags.year = 1; bits -= 6; }
  bits = Math.max(0, bits);
  return { pool, bits, flags };
}
function fmtTime(s){
  if (s < 1) return t("inst");
  const u = [[60,"sec"],[60,"min"],[24,"hr"],[365,"day"],[100,"yr"]];
  for (const [n, k] of u) { if (s < n) return Math.round(s) + " " + t(k); s /= n; }
  if (s < 1.4e8) return Math.round(s).toLocaleString(KIT.lang) + " " + t("cent");
  return t("forever");
}
function render(){
  const pw = $("#pw").value, a = analyze(pw);
  const lvl = !pw ? 0 : a.bits < 28 ? 1 : a.bits < 40 ? 2 : a.bits < 60 ? 3 : a.bits < 80 ? 4 : 5;
  const col = ["#333", "#ff5b6b", "#ff9a4d", "#ffd84d", "#7ee07a", "#46e0a0"][lvl];
  $("#bar").style.width = (pw ? Math.min(100, 8 + a.bits) : 0) + "%"; $("#bar").style.background = col;
  $("#verdict").textContent = t("v")[lvl]; $("#verdict").style.color = lvl ? (document.documentElement.dataset.theme === "light" ? ["", "#c42c3d", "#c25a00", "#9a7400", "#3d8a33", "#13875a"][lvl] : col) : "var(--mu)";
  $("#stats").innerHTML = pw ? [t("len",{n:pw.length}), t("bits",{n:Math.round(a.bits)}), t("pool",{n:a.pool})].map(x => `<span class="tag">${KIT.esc(x)}</span>`).join("") : "";
  const tips = [];
  if (pw) {
    if (a.flags.common) tips.push(["bad","tCommon"]);
    if (pw.length < 14) tips.push(["bad","tShort"]);
    if (a.pool < 60 && pw.length < 20) tips.push(["","tMix"]);
    if (a.flags.repeat) tips.push(["","tRepeat"]);
    if (a.flags.seq) tips.push(["","tSeq"]);
    if (a.flags.year) tips.push(["","tYear"]);
    if (lvl >= 4) tips.push(["ok","tGood"]);
    tips.push(["","tMfa"]);
  }
  $("#tips").innerHTML = tips.map(([c, k]) => `<li class="${c}">${KIT.esc(t(k))}</li>`).join("");
  const guesses = Math.pow(2, a.bits) / 2;
  $("#crack").innerHTML = t("sc").map(([n, r]) => `<tr><td>${KIT.esc(n)}</td><td>${pw ? KIT.esc(fmtTime(guesses / r)) : "–"}</td></tr>`).join("");
}
function rnd(n){ const a = new Uint32Array(1); const lim = Math.floor(2**32 / n) * n; do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; }
function genPass(){ const w = WORDS[KIT.lang] || WORDS.sv; const p = Array.from({length:5}, () => w[rnd(w.length)]); p[rnd(5)] += rnd(100); show(p.join("-")); }
function genRand(){ const cs = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?-_=+"; show(Array.from({length:20}, () => cs[rnd(cs.length)]).join("")); }
function show(s){ $("#gen").textContent = s; $("#pw").value = s; render(); }

const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
let salt = crypto.getRandomValues(new Uint8Array(16)), salt2 = crypto.getRandomValues(new Uint8Array(16)), hseq = 0;
async function hashes(){
  const my = ++hseq, enc = new TextEncoder(), pw = $("#hpw").value, it = +$("#iters").value;
  if (!crypto.subtle) { $("#hashes").textContent = "Web Crypto API saknas (kräver https)."; return; }
  const sha = async b => hex(await crypto.subtle.digest("SHA-256", b));
  const plain = await sha(enc.encode(pw));
  const join = s => { const p = enc.encode(pw), o = new Uint8Array(s.length + p.length); o.set(s); o.set(p, s.length); return o; };
  const salted = await sha(join(salt)), salted2 = await sha(join(salt2));
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  const t0 = performance.now();
  const pb = hex(await crypto.subtle.deriveBits({ name:"PBKDF2", hash:"SHA-256", salt, iterations:it }, key, 256));
  const ms = performance.now() - t0;
  if (my !== hseq) return;
  const rows = [[t("hNoSalt"), plain], [t("hNoSalt2"), plain + "  " + t("same")], [t("hSalt"), hex(salt)], [t("hSalted"), salted], [t("hNoSalt2") + " + salt", hex(salt2).slice(0, 8) + "… → " + salted2], [t("hPb") + ` (${it.toLocaleString(KIT.lang)}×)`, pb], [t("hTime"), ms.toFixed(1) + " ms"]];
  $("#hashes").innerHTML = rows.map(([a, b]) => `<dt>${KIT.esc(a)}</dt><dd>${KIT.esc(b)}</dd>`).join("");
}
$("#pw").addEventListener("input", render);
$("#show").addEventListener("click", () => { const p = $("#pw"); p.type = p.type === "password" ? "text" : "password"; $("#show").textContent = t(p.type === "password" ? "show" : "hide"); });
$("#genPass").addEventListener("click", genPass); $("#genRand").addEventListener("click", genRand);
let hT; $("#hpw").addEventListener("input", () => { clearTimeout(hT); hT = setTimeout(hashes, 250); });
$("#iters").addEventListener("change", hashes);
$("#resalt").addEventListener("click", () => { salt = crypto.getRandomValues(new Uint8Array(16)); salt2 = crypto.getRandomValues(new Uint8Array(16)); hashes(); });
KIT.i18n(D, () => { render(); hashes(); });
addEventListener("kit-theme", render);
