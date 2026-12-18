const $ = s => document.querySelector(s), E = KIT.esc, L = () => KIT.lang === "en" ? 1 : 0;
const WEAK = ["secret","password","123456","changeme","jwt","key","test","admin","your-256-bit-secret","secretkey","mysecret","supersecret","qwerty","default","jwtsecret","jwt_secret","s3cr3t","hemligt","letmein","token","private","shhhhh","1234567890","abc123","topsecret"];
const CL = { iss:["Utfärdare – vem som skapade token","Issuer – who created the token"], sub:["Subjekt – vem token gäller (ofta användar-ID)","Subject – who the token is about (often user ID)"], aud:["Mottagare – vilken tjänst token är avsedd för","Audience – which service the token is meant for"], exp:["Går ut","Expires"], nbf:["Gäller inte före","Not valid before"], iat:["Utfärdad","Issued at"], jti:["Unikt ID – kan användas för att spärra token","Unique ID – can be used to revoke the token"], scope:["Behörigheter","Permissions"], role:["Roll","Role"], roles:["Roller","Roles"], name:["Namn","Name"], email:["E-post","Email"], admin:["Administratör?","Administrator?"],
  alg:["Algoritm för signaturen","Signature algorithm"], typ:["Typ (oftast JWT)","Type (usually JWT)"], kid:["Nyckel-ID – vilken nyckel som ska användas","Key ID – which key to use"], jku:["URL till nycklar (riskabelt om servern litar på den)","URL to keys (risky if the server trusts it)"], x5u:["URL till certifikat (riskabelt)","URL to certificate (risky)"], jwk:["Inbäddad nyckel (riskabelt)","Embedded key (risky)"], cty:["Innehållstyp","Content type"] };
const D = {
  sv:{title:"JWT-avkodaren",h:"JWT-avkodaren",back:"← Alla sidor",local:"Allt sker lokalt i din webbläsare – token skickas aldrig någonstans. Klistra ändå inte in riktiga token från produktion.",tokH:"Token",ex1:"Exempel",ex2:"Exempel: alg none",ex3:"Exempel: svag nyckel",warnH:"Säkerhetskontroll",hdrH:"Header",payH:"Payload (claims)",sigH:"Verifiera signaturen",sigIntro:"HS256/384/512: skriv den hemliga nyckeln. RS/PS/ES: klistra in den publika nyckeln (PEM eller JWK).",keyPh:"hemlig nyckel eller -----BEGIN PUBLIC KEY-----",verifyB:"Verifiera",crackB:"Testa vanliga svaga nycklar",makeH:"Skapa en egen test-token (HS256)",secret:"Hemlig nyckel",mkB:"Skapa och avkoda",whatH:"Vad är en JWT?",
    what:"En JSON Web Token består av tre delar separerade med punkter: header.payload.signatur. Header och payload är bara base64url-kodad JSON – vem som helst kan läsa dem. Signaturen bevisar att innehållet inte ändrats, men bara om servern verifierar den med rätt nyckel och algoritm. Lägg aldrig hemligheter i payloaden.",
    bad:"Inte en giltig JWT: {e}",parts:"en JWT ska ha tre delar separerade med punkter",
    w:{none:["alg: none – ingen signatur!","Token är inte signerad. En server som accepterar detta låter vem som helst ändra innehållet. Klassisk sårbarhet."],exp:["Token har gått ut","Gick ut {t}."],noexp:["Saknar exp","Token går aldrig ut. Om den läcker kan den användas för alltid."],long:["Mycket lång livstid","Gäller i {d} – korta livstider (minuter/timmar) är säkrare."],nbf:["Gäller inte än","Blir giltig {t}."],sens:["Känslig data i payloaden","Fältet ”{k}” ser känsligt ut. Payloaden är bara kodad, inte krypterad – alla kan läsa den."],jku:["Riskabelt header-fält: {k}","Om servern hämtar nyckeln härifrån kan en angripare peka på sin egen nyckel."],kid:["kid finns","Kontrollera att servern inte använder kid osäkert (t.ex. i filsökväg eller SQL)."],hs:["Symmetrisk algoritm ({a})","Samma hemliga nyckel signerar och verifierar. Nyckeln måste vara lång och slumpad – testa nedan om den är svag."],ok:["Inga uppenbara problem hittades","Kom ihåg: servern måste ändå verifiera signaturen och algoritmen."],future:["iat ligger i framtiden","Klockfel eller manipulerad token."],valid:["Giltig just nu","Går ut {t} ({r})."]},
    vOk:"✅ Signaturen stämmer med nyckeln.",vBad:"❌ Signaturen stämmer INTE.",vNone:"Token saknar signatur (alg none).",vUnsup:"Algoritmen {a} stöds inte här.",vNoKey:"Skriv en nyckel först.",vKeyErr:"Kunde inte läsa nyckeln: {e}",cracked:"⚠️ Knäckt! Nyckeln är ”{k}”. Vem som helst kan skapa falska token.",notCracked:"Ingen av {n} vanliga svaga nycklar fungerade (bra – men en kort nyckel kan ändå knäckas offline).",onlyHs:"Fungerar bara för HS256/384/512.",
    in:"om {x}",ago:"för {x} sedan",d:"dagar",hr:"timmar",m:"minuter",s:"sekunder"},
  en:{title:"JWT decoder",h:"JWT decoder",back:"← All sites",local:"Everything happens locally in your browser – the token is never sent anywhere. Still, don't paste real production tokens.",tokH:"Token",ex1:"Example",ex2:"Example: alg none",ex3:"Example: weak key",warnH:"Security check",hdrH:"Header",payH:"Payload (claims)",sigH:"Verify the signature",sigIntro:"HS256/384/512: type the secret. RS/PS/ES: paste the public key (PEM or JWK).",keyPh:"secret or -----BEGIN PUBLIC KEY-----",verifyB:"Verify",crackB:"Try common weak secrets",makeH:"Create your own test token (HS256)",secret:"Secret",mkB:"Create and decode",whatH:"What is a JWT?",
    what:"A JSON Web Token has three parts separated by dots: header.payload.signature. Header and payload are just base64url-encoded JSON – anyone can read them. The signature proves the content hasn't changed, but only if the server verifies it with the right key and algorithm. Never put secrets in the payload.",
    bad:"Not a valid JWT: {e}",parts:"a JWT must have three dot-separated parts",
    w:{none:["alg: none – no signature!","The token isn't signed. A server accepting it lets anyone change the content. A classic vulnerability."],exp:["Token has expired","Expired {t}."],noexp:["No exp","The token never expires. If it leaks it can be used forever."],long:["Very long lifetime","Valid for {d} – short lifetimes (minutes/hours) are safer."],nbf:["Not valid yet","Becomes valid {t}."],sens:["Sensitive data in the payload","The field “{k}” looks sensitive. The payload is only encoded, not encrypted – anyone can read it."],jku:["Risky header field: {k}","If the server fetches the key from here an attacker can point to their own key."],kid:["kid present","Check that the server doesn't use kid unsafely (e.g. in a file path or SQL)."],hs:["Symmetric algorithm ({a})","The same secret signs and verifies. It must be long and random – test below whether it is weak."],ok:["No obvious problems found","Remember: the server must still verify the signature and algorithm."],future:["iat is in the future","Clock error or tampered token."],valid:["Valid right now","Expires {t} ({r})."]},
    vOk:"✅ The signature matches the key.",vBad:"❌ The signature does NOT match.",vNone:"The token has no signature (alg none).",vUnsup:"Algorithm {a} isn't supported here.",vNoKey:"Enter a key first.",vKeyErr:"Could not read the key: {e}",cracked:"⚠️ Cracked! The secret is “{k}”. Anyone can forge tokens.",notCracked:"None of {n} common weak secrets worked (good – but a short secret can still be cracked offline).",onlyHs:"Only works for HS256/384/512.",
    in:"in {x}",ago:"{x} ago",d:"days",hr:"hours",m:"minutes",s:"seconds"}
};
const t = (k, v) => KIT.t(k, v);
const enc = new TextEncoder();
const b64u = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64uStr = s => b64u(enc.encode(s));
const unb64u = s => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; const bin = atob(s); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
const dec = s => new TextDecoder().decode(unb64u(s));
let cur = null;
function rel(sec){ const d = Math.abs(sec), x = d > 172800 ? Math.round(d / 86400) + " " + t("d") : d > 7200 ? Math.round(d / 3600) + " " + t("hr") : d > 120 ? Math.round(d / 60) + " " + t("m") : Math.round(d) + " " + t("s"); return sec > 0 ? t("in", { x }) : t("ago", { x }); }
const when = s => new Date(s * 1000).toLocaleString(KIT.lang);
function pretty(o){ return E(JSON.stringify(o, null, 2)).replace(/&quot;([^&]+)&quot;:/g, '<span class="c3">"$1"</span>:'); }
function claims(o, el){ el.innerHTML = Object.entries(o).map(([k, v]) => { let val = typeof v === "object" ? JSON.stringify(v) : String(v); if (["exp", "nbf", "iat"].includes(k) && typeof v === "number") val += ` · ${when(v)} (${rel(v - Date.now() / 1000)})`; return `<dt>${E(k)}</dt><dd>${E(val)}${CL[k] ? `<small>${E(CL[k][L()])}</small>` : ""}</dd>`; }).join(""); }
function decode(){
  const raw = $("#tok").value.trim().replace(/^Bearer\s+/i, ""), parts = raw.split(".");
  $("#colored").innerHTML = raw ? parts.map((p, i) => `<span class="c${Math.min(3, i + 1)}">${E(p)}</span>`).join('<span class="dot">.</span>') : "";
  cur = null; $("#vres").textContent = "";
  if (!raw) { ["#hdr", "#pay", "#hdrC", "#payC", "#warns"].forEach(s => $(s).innerHTML = ""); return; }
  try { if (parts.length !== 3) throw new Error(t("parts")); const h = JSON.parse(dec(parts[0])), p = JSON.parse(dec(parts[1])); cur = { h, p, parts };
    $("#hdr").innerHTML = pretty(h); $("#pay").innerHTML = pretty(p); claims(h, $("#hdrC")); claims(p, $("#payC")); warnings(); }
  catch (e) { $("#hdr").textContent = ""; $("#pay").textContent = ""; $("#hdrC").innerHTML = ""; $("#payC").innerHTML = ""; $("#warns").innerHTML = `<li><span>❌</span><div><b>${E(t("bad", { e:e.message }))}</b></div></li>`; }
}
function warnings(){
  const { h, p, parts } = cur, now = Date.now() / 1000, W = t("w"), out = [];
  const add = (ic, k, v) => out.push([ic, W[k][0].replace(/\{(\w+)\}/g, (_, x) => v && v[x] != null ? v[x] : ""), W[k][1].replace(/\{(\w+)\}/g, (_, x) => v && v[x] != null ? v[x] : "")]);
  const alg = String(h.alg || "");
  if (!alg || alg.toLowerCase() === "none" || !parts[2]) add("🚨", "none");
  if (typeof p.exp === "number") { if (p.exp < now) add("⛔", "exp", { t:rel(p.exp - now) }); else { add("✅", "valid", { t:when(p.exp), r:rel(p.exp - now) }); const life = p.exp - (typeof p.iat === "number" ? p.iat : now); if (life > 30 * 86400) add("⚠️", "long", { d:Math.round(life / 86400) + " " + t("d") }); } } else add("⚠️", "noexp");
  if (typeof p.nbf === "number" && p.nbf > now) add("⏳", "nbf", { t:rel(p.nbf - now) });
  if (typeof p.iat === "number" && p.iat > now + 300) add("⚠️", "future");
  const sensitive = /pass|pwd|lösen|secret|ssn|personnummer|card|kort|cvv|apikey|api_key|private/i;
  Object.keys(p).filter(k => sensitive.test(k)).forEach(k => add("🔓", "sens", { k }));
  ["jku", "x5u", "jwk"].filter(k => h[k]).forEach(k => add("⚠️", "jku", { k }));
  if (h.kid != null) add("ℹ️", "kid");
  if (/^HS/i.test(alg)) add("ℹ️", "hs", { a:alg });
  if (!out.some(o => /🚨|⛔|⚠️|🔓/.test(o[0]))) add("✅", "ok");
  $("#warns").innerHTML = out.map(([ic, a, b]) => `<li><span>${ic}</span><div><b>${E(a)}</b><span class="d">${E(b)}</span></div></li>`).join("");
}
const HS = { HS256:"SHA-256", HS384:"SHA-384", HS512:"SHA-512" };
async function hmac(alg, secret, data){ const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name:"HMAC", hash:HS[alg] }, false, ["sign"]); return b64u(await crypto.subtle.sign("HMAC", k, enc.encode(data))); }
function pemToDer(pem){ const b = pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, ""); return Uint8Array.from(atob(b), c => c.charCodeAt(0)); }
async function verify(){
  if (!cur) return; const alg = String(cur.h.alg || ""), data = cur.parts[0] + "." + cur.parts[1], sig = cur.parts[2], key = $("#key").value.trim(), out = $("#vres");
  if (!alg || alg.toLowerCase() === "none") { out.textContent = t("vNone"); return; }
  if (!key) { out.textContent = t("vNoKey"); return; }
  try {
    if (HS[alg]) { out.textContent = (await hmac(alg, key, data)) === sig ? t("vOk") : t("vBad"); return; }
    const hash = "SHA-" + alg.slice(2); let params, vparams;
    if (/^RS/.test(alg)) { params = { name:"RSASSA-PKCS1-v1_5", hash }; vparams = params; }
    else if (/^PS/.test(alg)) { params = { name:"RSA-PSS", hash }; vparams = { name:"RSA-PSS", saltLength:+alg.slice(2) / 8 }; }
    else if (/^ES/.test(alg)) { const curve = { ES256:"P-256", ES384:"P-384", ES512:"P-521" }[alg]; params = { name:"ECDSA", namedCurve:curve }; vparams = { name:"ECDSA", hash }; }
    else { out.textContent = t("vUnsup", { a:alg }); return; }
    const k = key.startsWith("{") ? await crypto.subtle.importKey("jwk", JSON.parse(key), params, false, ["verify"]) : await crypto.subtle.importKey("spki", pemToDer(key), params, false, ["verify"]);
    out.textContent = await crypto.subtle.verify(vparams, k, unb64u(sig), enc.encode(data)) ? t("vOk") : t("vBad");
  } catch (e) { out.textContent = t("vKeyErr", { e:e.message }); }
}
async function crack(){
  if (!cur) return; const alg = String(cur.h.alg || ""); if (!HS[alg]) { $("#vres").textContent = t("onlyHs"); return; }
  const data = cur.parts[0] + "." + cur.parts[1];
  for (const w of WEAK) if ((await hmac(alg, w, data)) === cur.parts[2]) { $("#vres").innerHTML = `<span class="bad">${E(t("cracked", { k:w }))}</span>`; $("#key").value = w; return; }
  $("#vres").textContent = t("notCracked", { n:WEAK.length });
}
async function make(pay, secret){ const h = b64uStr(JSON.stringify({ alg:"HS256", typ:"JWT" })), p = b64uStr(pay), d = h + "." + p; return d + "." + await hmac("HS256", secret, d); }
const now = () => Math.floor(Date.now() / 1000);
$("#tok").addEventListener("input", decode);
$("#tok").addEventListener("scroll", () => { $("#colored").scrollTop = $("#tok").scrollTop; });
$("#verify").onclick = verify; $("#crack").onclick = crack;
$("#ex1").onclick = async () => { $("#tok").value = await make(JSON.stringify({ sub:"user-1042", name:"Anna Andersson", role:"editor", iss:"https://auth.exempel.se", aud:"api.exempel.se", iat:now(), exp:now() + 900 }), "en-lång-slumpad-hemlig-nyckel-för-demo-9f8e7d6c5b4a"); decode(); $("#key").value = "en-lång-slumpad-hemlig-nyckel-för-demo-9f8e7d6c5b4a"; };
$("#ex2").onclick = () => { $("#tok").value = b64uStr(JSON.stringify({ alg:"none", typ:"JWT" })) + "." + b64uStr(JSON.stringify({ sub:"user-1", admin:true, iat:now() })) + "."; decode(); };
$("#ex3").onclick = async () => { $("#tok").value = await make(JSON.stringify({ sub:"42", role:"admin", password:"Sommar2024!", iat:now() - 86400 * 400, exp:now() - 3600 }), "secret"); decode(); $("#key").value = ""; };
$("#mk").onclick = async () => { try { JSON.parse($("#mkPay").value); } catch (e) { $("#vres").textContent = e.message; return; } $("#tok").value = await make($("#mkPay").value, $("#mkKey").value); $("#key").value = $("#mkKey").value; decode(); $("#tok").scrollIntoView({ behavior:"smooth", block:"center" }); };
$("#mkPay").value = JSON.stringify({ sub:"test-user", role:"viewer", iat:now(), exp:now() + 3600 }, null, 2);
KIT.i18n(D, () => { if (cur) { claims(cur.h, $("#hdrC")); claims(cur.p, $("#payC")); warnings(); } });
$("#ex1").click();
