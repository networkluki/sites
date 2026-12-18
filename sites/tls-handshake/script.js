/* TLS 1.3 step by step with real Web Crypto: ECDHE (P-256), HKDF key schedule (RFC 8446 labels), ECDSA certificates, AES-128-GCM.
   Messages are encoded in a simplified form (not real TLS bytes), but every key and check is computed for real. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const enc = new TextEncoder(), dec = new TextDecoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const short = (h, n = 24) => h.length > n * 2 ? h.slice(0, n) + "…" + h.slice(-8) : h;
const cat = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of a) { out.set(x, o); o += x.length; } return out; };
const rand = n => crypto.getRandomValues(new Uint8Array(n));
const S = crypto.subtle;

/* ---------- HKDF and the TLS 1.3 key schedule ---------- */
async function hmac(key, data) { const k = await S.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return new Uint8Array(await S.sign("HMAC", k, data)); }
const sha256 = async d => new Uint8Array(await S.digest("SHA-256", d));
const extract = (salt, ikm) => hmac(salt.length ? salt : new Uint8Array(32), ikm);
async function expand(prk, info, len) { let t0 = new Uint8Array(0), out = new Uint8Array(0); for (let i = 1; out.length < len; i++) { t0 = await hmac(prk, cat(t0, info, new Uint8Array([i]))); out = cat(out, t0); } return out.slice(0, len); }
async function expandLabel(secret, label, context, len) { const l = enc.encode("tls13 " + label); return expand(secret, cat(new Uint8Array([len >> 8, len & 255, l.length]), l, new Uint8Array([context.length]), context), len); }
const deriveSecret = async (secret, label, transcript) => expandLabel(secret, label, await sha256(transcript), 32);
async function trafficKeys(secret) { return { key: await expandLabel(secret, "key", new Uint8Array(0), 16), iv: await expandLabel(secret, "iv", new Uint8Array(0), 12) }; }
async function seal(k, seq, plain) { const nonce = k.iv.slice(); for (let i = 0; i < 8; i++) nonce[11 - i] ^= (seq >> (8 * i)) & 255; const key = await S.importKey("raw", k.key, "AES-GCM", false, ["encrypt"]); return new Uint8Array(await S.encrypt({ name: "AES-GCM", iv: nonce }, key, plain)); }
async function open(k, seq, ct) { const nonce = k.iv.slice(); for (let i = 0; i < 8; i++) nonce[11 - i] ^= (seq >> (8 * i)) & 255; const key = await S.importKey("raw", k.key, "AES-GCM", false, ["decrypt"]); return new Uint8Array(await S.decrypt({ name: "AES-GCM", iv: nonce }, key, ct)); }
const ecdhPair = () => S.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
const ecdsaPair = () => S.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const rawPub = async k => new Uint8Array(await S.exportKey("raw", k));
const importEcdh = raw => S.importKey("raw", raw, { name: "ECDH", namedCurve: "P-256" }, true, []);
const importEcdsa = raw => S.importKey("raw", raw, { name: "ECDSA", namedCurve: "P-256" }, true, ["verify"]);
const shared = async (priv, pubRaw) => new Uint8Array(await S.deriveBits({ name: "ECDH", public: await importEcdh(pubRaw) }, priv, 256));
const sign = async (priv, data) => new Uint8Array(await S.sign({ name: "ECDSA", hash: "SHA-256" }, priv, data));
const verify = async (pubRaw, sig, data) => S.verify({ name: "ECDSA", hash: "SHA-256" }, await importEcdsa(pubRaw), sig, data);
const msgBytes = o => enc.encode(JSON.stringify(o));

/* ---------- i18n ---------- */
const D = {
  sv: { title: "TLS 1.3 steg för steg", h: "TLS 1.3 steg för steg", back: "← Alla sidor", h1: "Hur blir en anslutning hemlig?",
    lead: "När du besöker en https-sida kommer webbläsaren och servern överens om hemliga nycklar, utan att någon som lyssnar på nätet kan räkna ut dem. Här görs varje steg på riktigt med webbläsarens kryptografi (Web Crypto). Det är samma matematik som TLS 1.3, men meddelandena är förenklade.",
    next: "Nästa steg ▶", all: "Kör alla", reset: "↺ Börja om", mitm: "😈 Angripare i mitten", eve: "👂 Visa vad en tjuvlyssnare ser", client: "Klient (webbläsaren)", wire: "Nätverket", server: "Server (example.se)",
    eveH: "Det här ser en tjuvlyssnare", eveNote: "Tjuvlyssnaren ser båda publika nycklarna men inte de privata. Utan en privat nyckel går det inte att räkna ut den gemensamma hemligheten, och därför går trafiken inte att läsa.",
    plain: "okrypterat", encd: "krypterat", fail: "AVBRUTET", ok: "✔", bad: "✘", done: "Klart! Anslutningen är krypterad och servern är bevisat äkta.", aborted: "Webbläsaren avbröt anslutningen och visar en varning. Angriparen fick inget.",
    steps: [
      ["Klienten förbereder sig", "Webbläsaren skapar ett <b>tillfälligt nyckelpar</b> för Diffie-Hellman på elliptisk kurva (ECDHE, P-256) och 32 slumpbytes. Den privata nyckeln lämnar aldrig datorn, och ett nytt par skapas för varje anslutning (<i>forward secrecy</i>)."],
      ["ClientHello →", "Klienten skickar sitt slumptal, sin <b>publika</b> nyckel (key_share), vilka chiffer den kan (TLS_AES_128_GCM_SHA256) och vilken sajt den vill nå (SNI: example.se). Allt går okrypterat."],
      ["ServerHello ←", "Servern skapar också ett tillfälligt nyckelpar och skickar sitt slumptal, sin publika nyckel och det valda chiffret."],
      ["Samma hemlighet på båda sidor", "Klienten räknar <code>sin privata × serverns publika</code> och servern räknar <code>sin privata × klientens publika</code>. Matematiken ger <b>exakt samma tal</b> på båda sidor, men det skickades aldrig över nätet."],
      ["Nyckelschemat (HKDF)", "Ur den delade hemligheten och en hash av alla meddelanden hittills tas separata nycklar fram för handskakningen, en riktning i taget, med HKDF och etiketterna <code>c hs traffic</code> och <code>s hs traffic</code> från RFC 8446."],
      ["Certifikat ← (krypterat)", "Nu krypteras allt. Servern skickar sitt certifikat: namnet <b>example.se</b>, serverns publika signeringsnyckel och en <b>signatur från en certifikatutfärdare (CA)</b>."],
      ["Klienten kontrollerar certifikatet", "Webbläsaren kontrollerar att certifikatet är signerat av en CA som den litar på, att namnet stämmer och att det inte har gått ut."],
      ["CertificateVerify ←", "Servern signerar en hash av hela handskakningen med sin privata nyckel. Det bevisar att den verkligen <b>äger</b> certifikatet och att ingen har ändrat meddelandena på vägen."],
      ["Server Finished ←", "En HMAC över alla meddelanden med en nyckel från handskakningen. Om något bytes ut på vägen stämmer den inte."],
      ["Client Finished →", "Klienten svarar med sin egen Finished. Nu vet båda att de har sett exakt samma handskakning."],
      ["Applikationsnycklar", "Ur huvudhemligheten tas nya nycklar fram för själva trafiken (<code>c ap traffic</code>, <code>s ap traffic</code>)."],
      ["Krypterad trafik ⇄", "Webbläsaren skickar <code>GET /</code> krypterat med AES-128-GCM, och servern svarar krypterat. GCM upptäcker också om någon har ändrat en enda bit."]
    ],
    mitmSteps: { 2: ["😈 Angriparen byter nyckel", "Angriparen fångar ServerHello och skickar sin <b>egen</b> publika nyckel till klienten i stället för serverns."], 5: ["😈 Falskt certifikat", "Angriparen kan inte visa example.se:s riktiga certifikat och samtidigt bevisa att den äger det, så den skickar ett eget certifikat för example.se, signerat av sin egen CA."], 6: ["Certifikatet godkänns inte ✘", "Signaturen kommer från <b>Mallory CA</b>, som inte finns bland webbläsarens betrodda utfärdare. Webbläsaren avbryter (alert: bad_certificate) och visar en varning. Angriparen fick aldrig se någon krypterad trafik."] },
    k: { cPriv: "Privat nyckel", cPub: "Publik nyckel", rnd: "Slumptal", shared: "Delad hemlighet", hsKey: "Handskakningsnyckel", apKey: "Trafiknyckel", cert: "Certifikat", caCheck: "CA-signatur", nameCheck: "Namn", sigCheck: "CertificateVerify", fin: "Finished", req: "Förfrågan", resp: "Svar", secret: "(hemlig – lämnar aldrig datorn)" } },
  en: { title: "TLS 1.3 step by step", h: "TLS 1.3 step by step", back: "← All sites", h1: "How does a connection become secret?",
    lead: "When you visit an https page, the browser and the server agree on secret keys without anyone listening on the network being able to work them out. Here every step is done for real with your browser's cryptography (Web Crypto): the same maths as TLS 1.3, with simplified messages.",
    next: "Next step ▶", all: "Run all", reset: "↺ Start over", mitm: "😈 Attacker in the middle", eve: "👂 Show what an eavesdropper sees", client: "Client (the browser)", wire: "The network", server: "Server (example.se)",
    eveH: "What an eavesdropper sees", eveNote: "The eavesdropper sees both public keys but neither private key. Without a private key the shared secret cannot be computed, so the traffic cannot be read.",
    plain: "plaintext", encd: "encrypted", fail: "ABORTED", ok: "✔", bad: "✘", done: "Done! The connection is encrypted and the server is proven genuine.", aborted: "The browser aborted the connection and shows a warning. The attacker got nothing.",
    steps: [
      ["The client gets ready", "The browser creates a <b>temporary key pair</b> for elliptic-curve Diffie-Hellman (ECDHE, P-256) and 32 random bytes. The private key never leaves the computer, and a new pair is made for every connection (<i>forward secrecy</i>)."],
      ["ClientHello →", "The client sends its random value, its <b>public</b> key (key_share), the ciphers it supports (TLS_AES_128_GCM_SHA256) and which site it wants (SNI: example.se). Everything is in plaintext."],
      ["ServerHello ←", "The server also creates a temporary key pair and sends its random value, its public key and the chosen cipher."],
      ["The same secret on both sides", "The client computes <code>its private × the server's public</code>, the server <code>its private × the client's public</code>. The maths gives <b>exactly the same number</b> on both sides, and it was never sent over the network."],
      ["The key schedule (HKDF)", "From the shared secret and a hash of all messages so far, separate keys are derived for the handshake, one per direction, with HKDF and the labels <code>c hs traffic</code> and <code>s hs traffic</code> from RFC 8446."],
      ["Certificate ← (encrypted)", "From now on everything is encrypted. The server sends its certificate: the name <b>example.se</b>, the server's public signing key and a <b>signature from a certificate authority (CA)</b>."],
      ["The client checks the certificate", "The browser checks that the certificate is signed by a CA it trusts, that the name matches and that it has not expired."],
      ["CertificateVerify ←", "The server signs a hash of the whole handshake with its private key. That proves it really <b>owns</b> the certificate and that nobody changed the messages on the way."],
      ["Server Finished ←", "An HMAC over all messages with a key from the handshake. If anything was swapped on the way, it does not match."],
      ["Client Finished →", "The client answers with its own Finished. Now both know they saw exactly the same handshake."],
      ["Application keys", "From the master secret, new keys are derived for the actual traffic (<code>c ap traffic</code>, <code>s ap traffic</code>)."],
      ["Encrypted traffic ⇄", "The browser sends <code>GET /</code> encrypted with AES-128-GCM, and the server answers encrypted. GCM also detects if anyone changed a single bit."]
    ],
    mitmSteps: { 2: ["😈 The attacker swaps the key", "The attacker catches the ServerHello and sends its <b>own</b> public key to the client instead of the server's."], 5: ["😈 Fake certificate", "The attacker cannot show example.se's real certificate and also prove it owns it, so it sends its own certificate for example.se, signed by its own CA."], 6: ["The certificate is rejected ✘", "The signature comes from <b>Mallory CA</b>, which is not among the browser's trusted authorities. The browser aborts (alert: bad_certificate) and shows a warning. The attacker never saw any encrypted traffic."] },
    k: { cPriv: "Private key", cPub: "Public key", rnd: "Random", shared: "Shared secret", hsKey: "Handshake key", apKey: "Traffic key", cert: "Certificate", caCheck: "CA signature", nameCheck: "Name", sigCheck: "CertificateVerify", fin: "Finished", req: "Request", resp: "Response", secret: "(secret – never leaves the computer)" } }
};

/* ---------- the session ---------- */
let st = null, step = 0, busy = false;
const K = k => t("k")[k];
async function fresh() {
  const caPair = await ecdsaPair(), malloryCa = await ecdsaPair(), srvSig = await ecdsaPair();
  const certBody = { subject: "example.se", issuer: "Demo Root CA", validTo: "2027-12-31", key: hex(await rawPub(srvSig.publicKey)) };
  const cert = { ...certBody, signature: hex(await sign(caPair.privateKey, msgBytes(certBody))) };
  return { caPub: await rawPub(caPair.publicKey), mallory: malloryCa, srvSig, cert, transcriptC: new Uint8Array(0), transcriptS: new Uint8Array(0), seqC: 0, seqS: 0, eve: [], c: {}, s: {} };
}
function kv(sel, rows) { $(sel).innerHTML = rows.map(([k, v, cls]) => `<dt>${E(k)}</dt><dd class="${cls || ""}">${E(v)}</dd>`).join(""); }
function wire(dir, name, bytes, encrypted, fail) {
  const li = document.createElement("li");
  li.className = `${dir} ${encrypted ? "enc" : "plain"}${fail ? " fail" : ""}`;
  li.innerHTML = `<b>${dir === "c2s" ? "→" : "←"} ${E(name)}</b> <span class="badge">${E(fail ? t("fail") : encrypted ? "🔒 " + t("encd") : t("plain"))}</span>${bytes ? `<code>${E(short(hex(bytes), 20))}</code><small>${bytes.length} B</small>` : ""}`;
  $("#msgs").appendChild(li);
  if (bytes) st.eve.push(`${name}: ${encrypted ? "🔒 " : ""}${short(hex(bytes), 16)} (${bytes.length} B)`);
}
function render() {
  const c = st.c, s = st.s;
  kv("#cKv", [
    c.priv && [K("cPriv"), K("secret"), "sec"], c.pub && [K("cPub"), short(c.pub)], c.rnd && [K("rnd"), short(c.rnd, 12)],
    c.shared && [K("shared"), short(c.shared, 16), "key"], c.hs && [K("hsKey"), short(c.hs, 12), "key"],
    c.caOk != null && [K("caCheck"), c.caOk ? `${t("ok")} Demo Root CA` : `${t("bad")} ${c.caWho}`, c.caOk ? "ok" : "bad"],
    c.nameOk != null && [K("nameCheck"), c.nameOk ? `${t("ok")} example.se` : t("bad"), c.nameOk ? "ok" : "bad"],
    c.sigOk != null && [K("sigCheck"), c.sigOk ? t("ok") : t("bad"), c.sigOk ? "ok" : "bad"],
    c.finOk != null && [K("fin"), c.finOk ? t("ok") : t("bad"), c.finOk ? "ok" : "bad"],
    c.ap && [K("apKey"), short(c.ap, 12), "key"], c.resp && [K("resp"), c.resp, "ok"]
  ].filter(Boolean));
  kv("#sKv", [
    s.priv && [K("cPriv"), K("secret"), "sec"], s.pub && [K("cPub"), short(s.pub)], s.rnd && [K("rnd"), short(s.rnd, 12)],
    s.shared && [K("shared"), short(s.shared, 16), "key"], s.hs && [K("hsKey"), short(s.hs, 12), "key"],
    s.cert && [K("cert"), "CN=example.se · Demo Root CA"], s.ap && [K("apKey"), short(s.ap, 12), "key"], s.req && [K("req"), s.req, "ok"]
  ].filter(Boolean));
  $("#eveL").innerHTML = st.eve.map(x => `<li><code>${E(x)}</code></li>`).join("") || "<li>—</li>";
  $("#eveBox").hidden = !$("#eve").checked;
  const steps = t("steps");
  $("#prog").innerHTML = steps.map((x, i) => `<li class="${i < step ? "done" : i === step ? "now" : ""}${st.aborted && i >= st.abortAt ? " off" : ""}">${E(x[0])}</li>`).join("");
}
function explain(i, mitm) {
  const steps = t("steps"), m = mitm && t("mitmSteps")[i];
  const [h, b] = m || steps[i];
  $("#exH").textContent = `${i + 1}. ${h}`;
  $("#exB").innerHTML = `<p>${b}</p>`;
}

async function doStep() {
  const mitm = $("#mitm").checked, c = st.c, s = st.s;
  switch (step) {
    case 0: { st.cKeys = await ecdhPair(); c.priv = true; c.pub = hex(await rawPub(st.cKeys.publicKey)); c.rnd = hex(rand(32)); break; }
    case 1: { const m = msgBytes({ type: "ClientHello", random: c.rnd, cipher_suites: ["TLS_AES_128_GCM_SHA256"], key_share: { group: "secp256r1", key: c.pub }, server_name: "example.se" }); st.transcriptC = cat(st.transcriptC, m); st.transcriptS = cat(st.transcriptS, m); wire("c2s", "ClientHello", m, false); break; }
    case 2: {
      st.sKeys = await ecdhPair(); s.priv = true; s.pub = hex(await rawPub(st.sKeys.publicKey)); s.rnd = hex(rand(32));
      const real = msgBytes({ type: "ServerHello", random: s.rnd, cipher_suite: "TLS_AES_128_GCM_SHA256", key_share: { group: "secp256r1", key: s.pub } });
      st.transcriptS = cat(st.transcriptS, real);
      if (mitm) {
        st.mKeys = await ecdhPair();
        const fake = msgBytes({ type: "ServerHello", random: s.rnd, cipher_suite: "TLS_AES_128_GCM_SHA256", key_share: { group: "secp256r1", key: hex(await rawPub(st.mKeys.publicKey)) } });
        st.transcriptC = cat(st.transcriptC, fake); st.cSeesKey = hex(await rawPub(st.mKeys.publicKey));
        wire("s2c", "ServerHello 😈", fake, false);
      } else { st.transcriptC = cat(st.transcriptC, real); st.cSeesKey = s.pub; wire("s2c", "ServerHello", real, false); }
      break;
    }
    case 3: {
      const cs = await shared(st.cKeys.privateKey, Uint8Array.from(st.cSeesKey.match(/../g), h => parseInt(h, 16)));
      const ss = await shared(st.sKeys.privateKey, Uint8Array.from(c.pub.match(/../g), h => parseInt(h, 16)));
      st.cShared = cs; st.sShared = ss; c.shared = hex(cs); s.shared = hex(ss);
      break;
    }
    case 4: {
      const zero = new Uint8Array(32);
      for (const [side, sharedB, tr] of [["c", st.cShared, st.transcriptC], ["s", st.sShared, st.transcriptS]]) {
        const early = await extract(new Uint8Array(0), zero), derived = await deriveSecret(early, "derived", new Uint8Array(0));
        const hs = await extract(derived, sharedB);
        const chs = await deriveSecret(hs, "c hs traffic", tr), shs = await deriveSecret(hs, "s hs traffic", tr);
        st[side + "Hs"] = { hs, chs, shs, ck: await trafficKeys(chs), sk: await trafficKeys(shs) };
        st[side].hs = hex(st[side + "Hs"].sk.key);
      }
      break;
    }
    case 5: {
      let certMsg;
      if (mitm) {
        const fakeSig = await ecdsaPair(), body = { subject: "example.se", issuer: "Mallory CA", validTo: "2027-12-31", key: hex(await rawPub(fakeSig.publicKey)) };
        certMsg = { type: "Certificate", cert: { ...body, signature: hex(await sign(st.mallory.privateKey, msgBytes(body))) } };
      } else { certMsg = { type: "Certificate", cert: st.cert }; s.cert = true; }
      const m = msgBytes({ type: "EncryptedExtensions" }), cm = msgBytes(certMsg);
      st.certMsg = certMsg;
      st.transcriptC = cat(st.transcriptC, m, cm); if (!mitm) st.transcriptS = cat(st.transcriptS, m, cm);
      const ct = await seal(st.sHs.sk, st.seqS++, cat(m, cm));
      wire("s2c", mitm ? "Certificate 😈" : "EncryptedExtensions + Certificate", ct, true);
      break;
    }
    case 6: {
      const cert = st.certMsg.cert, body = { subject: cert.subject, issuer: cert.issuer, validTo: cert.validTo, key: cert.key };
      const sigB = Uint8Array.from(cert.signature.match(/../g), h => parseInt(h, 16));
      c.caOk = cert.issuer === "Demo Root CA" && await verify(st.caPub, sigB, msgBytes(body)); c.caWho = cert.issuer;
      c.nameOk = cert.subject === "example.se" && new Date(cert.validTo) > new Date();
      if (!c.caOk) { st.aborted = true; st.abortAt = 7; wire("c2s", "Alert: bad_certificate", null, false, true); }
      break;
    }
    case 7: {
      const th = await sha256(st.transcriptS), content = cat(enc.encode(" ".repeat(64) + "TLS 1.3, server CertificateVerify\0"), th);
      const sig = await sign(st.srvSig.privateKey, content), m = msgBytes({ type: "CertificateVerify", algorithm: "ecdsa_secp256r1_sha256", signature: hex(sig) });
      const thC = await sha256(st.transcriptC), contentC = cat(enc.encode(" ".repeat(64) + "TLS 1.3, server CertificateVerify\0"), thC);
      c.sigOk = await verify(Uint8Array.from(st.certMsg.cert.key.match(/../g), h => parseInt(h, 16)), sig, contentC);
      st.transcriptS = cat(st.transcriptS, m); st.transcriptC = cat(st.transcriptC, m);
      wire("s2c", "CertificateVerify", await seal(st.sHs.sk, st.seqS++, m), true);
      break;
    }
    case 8: {
      const fk = await expandLabel(st.sHs.shs, "finished", new Uint8Array(0), 32), vd = await hmac(fk, await sha256(st.transcriptS));
      const fkC = await expandLabel(st.cHs.shs, "finished", new Uint8Array(0), 32), expect = await hmac(fkC, await sha256(st.transcriptC));
      c.finOk = hex(vd) === hex(expect);
      const m = msgBytes({ type: "Finished", verify_data: hex(vd) });
      st.transcriptS = cat(st.transcriptS, m); st.transcriptC = cat(st.transcriptC, m);
      wire("s2c", "Finished", await seal(st.sHs.sk, st.seqS++, m), true);
      break;
    }
    case 9: {
      const fk = await expandLabel(st.cHs.chs, "finished", new Uint8Array(0), 32), vd = await hmac(fk, await sha256(st.transcriptC));
      wire("c2s", "Finished", await seal(st.cHs.ck, st.seqC++, msgBytes({ type: "Finished", verify_data: hex(vd) })), true);
      break;
    }
    case 10: {
      for (const side of ["c", "s"]) {
        const h = st[side + "Hs"], tr = side === "c" ? st.transcriptC : st.transcriptS;
        const master = await extract(await deriveSecret(h.hs, "derived", new Uint8Array(0)), new Uint8Array(32));
        const cap = await deriveSecret(master, "c ap traffic", tr), sap = await deriveSecret(master, "s ap traffic", tr);
        st[side + "Ap"] = { ck: await trafficKeys(cap), sk: await trafficKeys(sap) };
        st[side].ap = hex(st[side + "Ap"].ck.key);
      }
      st.seqC = 0; st.seqS = 0;
      break;
    }
    case 11: {
      const req = "GET / HTTP/1.1\r\nHost: example.se";
      const ct = await seal(st.cAp.ck, st.seqC++, enc.encode(req));
      wire("c2s", "Application data (GET /)", ct, true);
      s.req = dec.decode(await open(st.sAp.ck, 0, ct)).split("\r\n")[0];
      const ct2 = await seal(st.sAp.sk, st.seqS++, enc.encode("HTTP/1.1 200 OK\r\n\r\nHej från example.se!"));
      wire("s2c", "Application data (200 OK)", ct2, true);
      c.resp = dec.decode(await open(st.cAp.sk, 0, ct2)).split("\r\n").pop();
      break;
    }
  }
}
async function next() {
  if (busy || !st) return;
  const total = t("steps").length;
  if (st.aborted || step >= total) return;
  busy = true;
  try {
    explain(step, $("#mitm").checked);
    await doStep();
    step++;
    if (st.aborted) { $("#exB").innerHTML += `<p class="bad"><b>${E(t("aborted"))}</b></p>`; }
    else if (step >= total) $("#exB").innerHTML += `<p class="ok"><b>${E(t("done"))}</b></p>`;
    render();
  } finally { busy = false; }
}
async function reset() { st = await fresh(); step = 0; $("#msgs").innerHTML = ""; $("#exH").textContent = ""; $("#exB").innerHTML = `<p>${t("lead")}</p>`; render(); }
$("#next").addEventListener("click", next);
$("#all").addEventListener("click", async () => { if (!st || st.aborted || step >= t("steps").length) await reset(); while (!st.aborted && step < t("steps").length) { await next(); await new Promise(r => setTimeout(r, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 350)); } });
$("#reset").addEventListener("click", reset);
$("#mitm").addEventListener("change", reset);
$("#eve").addEventListener("change", () => st && render());
KIT.i18n(D, () => { if (!st) reset(); else { render(); if (step) explain(Math.min(step - 1, t("steps").length - 1), $("#mitm").checked); } });
