/* Mejldetektiven: parse e-mail headers locally; check SPF, DKIM and DMARC records live over DNS-over-HTTPS. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;

const D = {
  sv: { title: "Mejldetektiven", h: "Mejldetektiven", back: "← Alla sidor", h1: "Är mejlet äkta?",
    lead: "Varje mejl har dolda rubriker som visar vilka servrar det har passerat och om avsändaren gick att kontrollera. Klistra in rubrikerna (i Gmail: ⋮ → Visa original, i Outlook: Arkiv → Egenskaper → Internetrubriker). Allt analyseras i din webbläsare. Bara DNS-uppslagen går ut på nätet.",
    rawL: "Mejlrubriker", rawP: "Received: from …\nFrom: …\nAuthentication-Results: …", go: "Analysera", ex1: "Exempel: äkta", ex2: "Exempel: nätfiske", clear: "Rensa",
    whoH: "Avsändare", authH: "Äkthetskontroller", dnsH: "Kontroll i DNS (live)", routeH: "Vägen mejlet tog", signsH: "Varningstecken", howH: "Ordlista",
    from: "Från", replyTo: "Svar till", returnPath: "Return-Path (kuvert)", subject: "Ämne", date: "Datum", msgId: "Message-ID", mailer: "Program",
    noHeaders: "Hittade inga mejlrubriker. Klistra in hela rubrikdelen, inklusive raderna Received och From.",
    vGood: "✅ Ser äkta ut", vWarn: "⚠️ Var försiktig", vBad: "🚨 Troligen förfalskat eller nätfiske",
    vGoodT: "Avsändarens domän är bekräftad med DKIM och/eller SPF, och de matchar avsändaradressen (DMARC). Var ändå vaksam på länkar och bilagor.",
    vWarnT: "Något stämmer inte helt. Läs varningstecknen nedan och klicka inte på länkar förrän du har kontrollerat avsändaren på annat sätt.",
    vBadT: "Avsändaren gick inte att bekräfta och det finns flera varningstecken. Klicka inte på länkar, svara inte och lämna inga uppgifter. Radera mejlet eller rapportera det som nätfiske.",
    pass: "godkänd", fail: "underkänd", softfail: "svag underkänning", none: "saknas", neutral: "neutral", temperror: "tillfälligt fel", permerror: "fel i posten", unknown: "okänt",
    aligned: "matchar avsändaren", notAligned: "matchar INTE avsändaradressen",
    spfH: "SPF – får servern skicka för domänen?", dkimH: "DKIM – digital signatur", dmarcH: "DMARC – domänens policy",
    noAuth: "Mejlet saknar raden Authentication-Results, så mottagarens kontroll syns inte.",
    dnsSpf: "SPF-post för {d}", dnsDmarc: "DMARC-policy för {d}", dnsDkim: "DKIM-nyckel {s}._domainkey.{d}", dnsMx: "E-postservrar (MX) för {d}",
    nx: "domänen finns inte i DNS", noRec: "ingen post hittades", revoked: "nyckeln är återkallad (tom)", found: "hittad",
    pol: { none: "p=none – bara övervakning, förfalskningar stoppas inte", quarantine: "p=quarantine – underkända mejl hamnar i skräppost", reject: "p=reject – underkända mejl stoppas" },
    hop: "steg", delay: "{s} senare", unknownDate: "okänd tid", via: "via",
    s: { replyTo: "Svaren går till en annan domän ({r}) än avsändaren ({f}).", brand: "Visningsnamnet \"{n}\" ser ut som ett känt företag, men adressen är från {d}.", nameEmail: "Visningsnamnet innehåller en annan adress ({n}) än den riktiga ({a}).",
      punycode: "Avsändardomänen använder punycode (xn--) och kan imitera andra bokstäver.", lookalike: "Avsändardomänen {d} liknar {b} men är inte samma.", urgent: "Ämnet trycker på brådska eller pengar: \"{w}\".",
      dmarcFail: "DMARC är underkänt: avsändardomänen bekräftades inte.", spfFail: "SPF är {r}: servern får inte skicka för domänen.", dkimNone: "Mejlet saknar giltig DKIM-signatur.",
      dmarcNone: "Domänen har DMARC-policy none, så förfalskningar i dess namn stoppas inte.", noDmarc: "Avsändardomänen saknar DMARC-policy.", returnPath: "Kuvertavsändaren ({r}) är en annan domän än From ({f}).",
      mailer: "Skickat med {m} – vanligt i massutskick och nätfiske.", oddTld: "Toppdomänen .{t} är vanlig i missbruk.", nxFrom: "Avsändardomänen {d} finns inte i DNS.", none: "Inga tydliga varningstecken hittades." },
    gloss: [["SPF", "En DNS-post där domänen listar vilka servrar som får skicka mejl i dess namn."], ["DKIM", "En digital signatur i mejlet; den publika nyckeln ligger i DNS under selektor._domainkey.domän."], ["DMARC", "Domänens policy: kräver att SPF eller DKIM är godkänd för samma domän som syns i From, och säger vad som ska hända annars."], ["Return-Path", "Kuvertadressen som studsar går till. Den syns inte i mejlprogrammet och kan skilja sig från From."], ["Received", "Varje server lägger till en rad överst. Läs nerifrån och upp för att följa mejlets väg."]] },
  en: { title: "Mail detective", h: "Mail detective", back: "← All sites", h1: "Is this e-mail genuine?",
    lead: "Every e-mail carries hidden headers that show which servers it passed and whether the sender could be verified. Paste the headers (Gmail: ⋮ → Show original; Outlook: File → Properties → Internet headers). Everything is analysed in your browser. Only the DNS lookups go out on the network.",
    rawL: "E-mail headers", rawP: "Received: from …\nFrom: …\nAuthentication-Results: …", go: "Analyse", ex1: "Example: genuine", ex2: "Example: phishing", clear: "Clear",
    whoH: "Sender", authH: "Authenticity checks", dnsH: "DNS check (live)", routeH: "The route the e-mail took", signsH: "Warning signs", howH: "Glossary",
    from: "From", replyTo: "Reply-To", returnPath: "Return-Path (envelope)", subject: "Subject", date: "Date", msgId: "Message-ID", mailer: "Mailer",
    noHeaders: "Found no e-mail headers. Paste the whole header section, including the Received and From lines.",
    vGood: "✅ Looks genuine", vWarn: "⚠️ Be careful", vBad: "🚨 Probably forged or phishing",
    vGoodT: "The sender's domain is confirmed with DKIM and/or SPF, and they match the From address (DMARC). Still be careful with links and attachments.",
    vWarnT: "Something does not add up. Read the warning signs below and do not click links until you have checked the sender another way.",
    vBadT: "The sender could not be verified and there are several warning signs. Do not click links, reply or give any details. Delete the e-mail or report it as phishing.",
    pass: "pass", fail: "fail", softfail: "soft fail", none: "none", neutral: "neutral", temperror: "temporary error", permerror: "error in the record", unknown: "unknown",
    aligned: "matches the sender", notAligned: "does NOT match the From address",
    spfH: "SPF – may the server send for the domain?", dkimH: "DKIM – digital signature", dmarcH: "DMARC – the domain's policy",
    noAuth: "The e-mail has no Authentication-Results line, so the receiver's check is not visible.",
    dnsSpf: "SPF record for {d}", dnsDmarc: "DMARC policy for {d}", dnsDkim: "DKIM key {s}._domainkey.{d}", dnsMx: "Mail servers (MX) for {d}",
    nx: "the domain does not exist in DNS", noRec: "no record found", revoked: "the key is revoked (empty)", found: "found",
    pol: { none: "p=none – monitoring only, forgeries are not stopped", quarantine: "p=quarantine – failing mail goes to spam", reject: "p=reject – failing mail is refused" },
    hop: "hop", delay: "{s} later", unknownDate: "unknown time", via: "via",
    s: { replyTo: "Replies go to a different domain ({r}) than the sender ({f}).", brand: "The display name \"{n}\" looks like a known company, but the address is from {d}.", nameEmail: "The display name contains a different address ({n}) than the real one ({a}).",
      punycode: "The sender domain uses punycode (xn--) and may imitate other letters.", lookalike: "The sender domain {d} looks like {b} but is not the same.", urgent: "The subject pushes urgency or money: \"{w}\".",
      dmarcFail: "DMARC failed: the sender domain was not confirmed.", spfFail: "SPF is {r}: the server is not allowed to send for the domain.", dkimNone: "The e-mail has no valid DKIM signature.",
      dmarcNone: "The domain's DMARC policy is none, so forgeries in its name are not stopped.", noDmarc: "The sender domain has no DMARC policy.", returnPath: "The envelope sender ({r}) is a different domain than From ({f}).",
      mailer: "Sent with {m} – common in mass mailings and phishing.", oddTld: "The top-level domain .{t} is common in abuse.", nxFrom: "The sender domain {d} does not exist in DNS.", none: "No clear warning signs found." },
    gloss: [["SPF", "A DNS record where the domain lists which servers may send mail in its name."], ["DKIM", "A digital signature in the e-mail; the public key is in DNS at selector._domainkey.domain."], ["DMARC", "The domain's policy: SPF or DKIM must pass for the same domain as in From, and it says what to do otherwise."], ["Return-Path", "The envelope address bounces go to. It is not shown in mail apps and may differ from From."], ["Received", "Each server adds a line at the top. Read from the bottom up to follow the e-mail's route."]] }
};

const EX1 = `Delivered-To: anna@example.se
Received: by 2002:a05:7300:1b0e:b0:12a:44c1 with SMTP id k14csp2103911dyb; Tue, 15 Dec 2026 08:12:05 -0800 (PST)
Received: from out-21.smtp.github.com (out-21.smtp.github.com. [192.30.252.204])
        by mx.example.se with ESMTPS id 5a478bee46e88-2ad9e3b4c1asi6312611eec.12
        for <anna@example.se>; Tue, 15 Dec 2026 08:12:04 -0800 (PST)
Authentication-Results: mx.example.se;
       dkim=pass header.i=@github.com header.s=pf2023 header.b=Kd2F0aXN;
       spf=pass (example.se: domain of noreply@github.com designates 192.30.252.204 as permitted sender) smtp.mailfrom=noreply@github.com;
       dmarc=pass (p=QUARANTINE sp=REJECT dis=NONE) header.from=github.com
Return-Path: <noreply@github.com>
DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed; d=github.com;
	s=pf2023; t=1797437523; bh=9cZb8h0Y1kE2b3w4hQ0k3n5m6o7p8q9r0s1t2u3v4w=;
	h=Date:From:To:Subject:From; b=Kd2F0aXNhbiBleGVtcGVsLCBpbnRlIGVuIHJpa3RpZyBzaWduYXR1cg==
Date: Tue, 15 Dec 2026 08:12:03 -0800
From: GitHub <noreply@github.com>
To: anna@example.se
Message-ID: <6762f1d3a1b2c_3c1a9e40112a@lowworker-7d9f.mail>
Subject: [GitHub] A new SSH key was added to your account
MIME-Version: 1.0
Content-Type: text/plain; charset=UTF-8`;
const EX2 = `Delivered-To: anna@example.se
Received: from mail.example.se (mail.example.se [198.51.100.10])
        by mx.example.se with ESMTPS id x9sm112233; Wed, 16 Dec 2026 03:41:22 +0100
Received: from vps-4471.hosting.example (unknown [203.0.113.45])
        by mail.example.se with ESMTP id 4A7B2C; Wed, 16 Dec 2026 03:41:09 +0100
Received: from localhost (localhost [127.0.0.1]) by vps-4471.hosting.example; Wed, 16 Dec 2026 02:39:51 +0000
Authentication-Results: mx.example.se;
       spf=softfail (example.se: domain of transitioning bounce@mailer-77.example does not designate 203.0.113.45 as permitted sender) smtp.mailfrom=bounce@mailer-77.example;
       dkim=none;
       dmarc=fail (p=NONE sp=NONE dis=NONE) header.from=postnord-leverans.example
Return-Path: <bounce@mailer-77.example>
From: "PostNord Kundtjänst" <kundtjanst@postnord-leverans.example>
Reply-To: betalning.postnord@fri-mejl.example
To: anna@example.se
Subject: =?UTF-8?Q?Ditt_paket_v=C3=A4ntar_=E2=80=93_betala_tullavgift_19_kr_inom_24_timmar?=
Date: Wed, 16 Dec 2026 03:39:50 +0100
Message-ID: <20261216023950.1234@vps-4471.hosting.example>
X-Mailer: PHPMailer 6.9.1 (https://github.com/PHPMailer/PHPMailer)
MIME-Version: 1.0`;

const BRANDS = ["paypal", "microsoft", "office365", "outlook", "apple", "icloud", "google", "netflix", "amazon", "bankid", "swedbank", "nordea", "handelsbanken", "seb", "klarna", "swish", "postnord", "dhl", "budbee", "instabox", "skatteverket", "försäkringskassan", "kronofogden", "transportstyrelsen", "blocket", "spotify", "github", "facebook", "instagram", "linkedin", "tullverket"];
const URGENT = /(brådskande|omedelbart|inom 24 timmar|spärrat|låst|verifiera|bekräfta ditt|betala|tullavgift|faktura|återbetalning|vinnare|urgent|immediately|within 24 hours|suspended|locked|verify|confirm your|payment|invoice|refund|winner|password|lösenord)/i;
const RISKY = ["zip", "mov", "top", "xyz", "click", "link", "gq", "tk", "ml", "cf", "ga", "work", "rest", "support", "icu", "cam"];
const TWO = ["co.uk", "org.uk", "com.au", "co.nz", "co.jp", "com.br", "co.za", "com.tr"];
const orgDomain = d => { d = (d || "").toLowerCase().replace(/\.$/, ""); const p = d.split("."); return p.slice(TWO.some(x => d.endsWith("." + x)) ? -3 : -2).join("."); };
const addr = v => { const m = String(v || "").match(/<([^>]+)>/) || String(v || "").match(/([^\s<>"]+@[^\s<>"]+)/); return m ? m[1].trim().toLowerCase() : ""; };
const domOf = a => (a.split("@")[1] || "").replace(/[>\s].*$/, "");
const nameOf = v => { const m = String(v || "").match(/^\s*"?([^"<]*?)"?\s*</); return m ? m[1].trim() : ""; };
function decodeMime(s) {
  return String(s || "").replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi, (m, cs, e, txt) => {
    try {
      let bytes;
      if (e.toLowerCase() === "b") bytes = Uint8Array.from(atob(txt), c => c.charCodeAt(0));
      else { const q = txt.replace(/_/g, " "), out = []; for (let i = 0; i < q.length; i++) { if (q[i] === "=" && /^[0-9a-f]{2}$/i.test(q.substr(i + 1, 2))) { out.push(parseInt(q.substr(i + 1, 2), 16)); i += 2; } else out.push(q.charCodeAt(i)); } bytes = new Uint8Array(out); }
      return new TextDecoder(cs.toLowerCase().replace("utf8", "utf-8")).decode(bytes);
    } catch (err) { return m; }
  }).replace(/\?=\s+=\?/g, "");
}
function parse(raw) {
  const head = raw.replace(/\r\n/g, "\n").split(/\n\s*\n/)[0];
  const lines = head.replace(/\n[ \t]+/g, " ").split("\n");
  const h = [];
  for (const l of lines) { const m = l.match(/^([A-Za-z0-9-]+):\s?(.*)$/); if (m) h.push([m[1].toLowerCase(), m[2].trim()]); }
  return h;
}
const get = (h, k) => (h.find(x => x[0] === k) || [])[1];
const all = (h, k) => h.filter(x => x[0] === k).map(x => x[1]);

async function doh(name, type) {
  const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`, { headers: { Accept: "application/dns-json" }, referrerPolicy: "no-referrer" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const d = await r.json();
  return { nx: d.Status === 3, txt: (d.Answer || []).filter(a => a.type === 16).map(a => a.data.replace(/^"|"$/g, "").replace(/"\s*"/g, "")), mx: (d.Answer || []).filter(a => a.type === 15).map(a => a.data) };
}

const fmtDelay = s => s < 1 ? "<1 s" : s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`;
async function analyse() {
  const raw = $("#raw").value;
  const h = parse(raw);
  if (!h.some(x => x[0] === "from") && !h.some(x => x[0] === "received")) { $("#out").hidden = false; $("#verdict").className = "card verdict warn"; $("#verdict").innerHTML = `<p>${E(t("noHeaders"))}</p>`; ["#who", "#auth", "#dns", "#route", "#signs"].forEach(s => { $(s).innerHTML = ""; }); return; }
  const fromV = get(h, "from") || "", from = addr(fromV), fromD = domOf(from), fromName = decodeMime(nameOf(fromV));
  const rp = addr(get(h, "return-path") || ""), rpD = domOf(rp), reply = addr(get(h, "reply-to") || ""), replyD = domOf(reply);
  const subject = decodeMime(get(h, "subject") || ""), mailer = get(h, "x-mailer") || get(h, "user-agent") || "";
  const ar = all(h, "authentication-results").join("; ").toLowerCase();
  const res = k => { const m = ar.match(new RegExp(`\\b${k}=([a-z]+)`)); return m ? m[1] : null; };
  const spf = res("spf") || ((get(h, "received-spf") || "").toLowerCase().match(/^(pass|fail|softfail|neutral|none)/) || [])[1] || null;
  const dkim = res("dkim"), dmarc = res("dmarc");
  const dkimSig = (get(h, "dkim-signature") || "").replace(/\s+/g, " "), dkimD = (dkimSig.match(/\bd=([^;\s]+)/) || [])[1] || "", dkimS = (dkimSig.match(/\bs=([^;\s]+)/) || [])[1] || "";
  const arDkimD = (ar.match(/header\.(?:i=@|d=)([^;\s]+)/) || [])[1] || dkimD;
  const mailfromD = (ar.match(/smtp\.mailfrom=(?:[^@;\s]*@)?([^;\s)]+)/) || [])[1] || rpD;
  const fo = orgDomain(fromD), dkimAligned = !!arDkimD && orgDomain(arDkimD) === fo, spfAligned = !!mailfromD && orgDomain(mailfromD) === fo;
  const label = r => r ? `${t(r) || r}` : t("none");
  const cls = r => r === "pass" ? "ok" : r === "fail" || r === "softfail" || r === "permerror" ? "bad" : "warn";

  // who
  const rows = [["from", fromName ? `${fromName} <${from}>` : from], ["replyTo", reply || "—"], ["returnPath", rp || "—"], ["subject", subject || "—"], ["date", get(h, "date") || "—"], ["msgId", get(h, "message-id") || "—"]];
  if (mailer) rows.push(["mailer", mailer]);
  $("#who").innerHTML = rows.map(([k, v]) => `<dt>${E(t(k))}</dt><dd>${E(v)}</dd>`).join("");
  // auth
  $("#auth").innerHTML = ar ? [["spfH", spf, mailfromD, spfAligned], ["dkimH", dkim, arDkimD, dkimAligned], ["dmarcH", dmarc, fromD, null]].map(([k, r, d, al]) =>
    `<div class="chk ${cls(r)}"><b>${E(t(k))}</b><span class="res">${E(label(r))}</span>${d ? `<small>${E(d)}${al != null && r === "pass" ? ` – ${E(al ? t("aligned") : t("notAligned"))}` : ""}</small>` : ""}</div>`).join("") : `<p class="muted">${E(t("noAuth"))}</p>`;
  // route (Received lines, bottom-up)
  const rec = all(h, "received").reverse().map(v => {
    const fromH = (v.match(/from\s+([^\s;]+)/i) || [])[1] || "", by = (v.match(/\bby\s+([^\s;]+)/i) || [])[1] || "", ip = (v.match(/\[([0-9a-f.:]+)\]/i) || [])[1] || "", w = (v.match(/\bwith\s+(\S+)/i) || [])[1] || "";
    const ds = v.includes(";") ? v.slice(v.lastIndexOf(";") + 1).trim() : "", dt = ds ? new Date(ds.replace(/\s*\([^)]*\)\s*$/, "")) : null;
    return { fromH, by, ip, w, dt: dt && !isNaN(dt) ? dt : null };
  });
  $("#route").innerHTML = rec.map((r, i) => {
    const prev = i ? rec[i - 1].dt : null, d = r.dt && prev ? (r.dt - prev) / 1000 : null;
    return `<li><span class="hopn">${i + 1}</span><div><b>${E(r.fromH || "?")}</b>${r.ip ? ` <code>${E(r.ip)}</code>` : ""} → <b>${E(r.by || "?")}</b>${r.w ? ` <small>${E(t("via"))} ${E(r.w)}</small>` : ""}<br><small class="muted">${r.dt ? E(r.dt.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB")) : E(t("unknownDate"))}${d != null && d >= 0 && i ? ` · ${E(t("delay", { s: fmtDelay(d) }))}` : ""}</small></div></li>`;
  }).join("") || "<li class='muted'>—</li>";

  // signs (local)
  const S = t("s"), signs = [];
  let score = 0; const add = (pts, txt) => { score += pts; signs.push([pts, txt]); };
  if (dmarc === "fail") add(40, S.dmarcFail);
  if (spf === "fail" || spf === "softfail") add(20, S.spfFail.replace("{r}", label(spf)));
  if (ar && dkim !== "pass") add(10, S.dkimNone);
  if (replyD && orgDomain(replyD) !== fo) add(25, S.replyTo.replace("{r}", replyD).replace("{f}", fromD));
  if (rpD && orgDomain(rpD) !== fo && !dkimAligned) add(10, S.returnPath.replace("{r}", rpD).replace("{f}", fromD));
  const nm = fromName.toLowerCase().replace(/\s+/g, "");
  const brand = BRANDS.find(b => nm.includes(b.replace(/\s/g, "")));
  const ascii = x => x.replace(/[åä]/g, "a").replace(/ö/g, "o");
  if (brand && fo.split(".")[0] !== ascii(brand)) add(30, S.brand.replace("{n}", fromName).replace("{d}", fromD));
  const ne = fromName.match(/[^\s<>"]+@[^\s<>"]+/); if (ne && ne[0].toLowerCase() !== from) add(30, S.nameEmail.replace("{n}", ne[0]).replace("{a}", from));
  if (fromD.split(".").some(x => x.startsWith("xn--"))) add(25, S.punycode);
  const lk = BRANDS.find(b => fo.split(".")[0] !== b && fo.split(".")[0].replace(/0/g, "o").replace(/1/g, "l").replace(/rn/g, "m") === b);
  if (lk) add(35, S.lookalike.replace("{d}", fromD).replace("{b}", lk));
  const um = subject.match(URGENT); if (um) add(10, S.urgent.replace("{w}", um[0]));
  if (/phpmailer|swiftmailer|mass ?mail/i.test(mailer)) add(10, S.mailer.replace("{m}", mailer.split(" (")[0]));
  const tld = fromD.split(".").pop(); if (RISKY.includes(tld)) add(15, S.oddTld.replace("{t}", tld));

  // DNS (live)
  const dnsRows = [];
  const dnsBox = () => { $("#dns").innerHTML = dnsRows.map(r => `<div class="dnsr ${r.cls}"><b>${E(r.h)}</b><span>${E(r.v)}</span>${r.rec ? `<code>${E(r.rec)}</code>` : ""}</div>`).join(""); };
  const verdictBox = () => {
    const lvl = score >= 45 ? "bad" : score >= 15 ? "warn" : "good";
    $("#verdict").className = "card verdict " + lvl;
    $("#verdict").innerHTML = `<h2>${E(t(lvl === "good" ? "vGood" : lvl === "warn" ? "vWarn" : "vBad"))}</h2><p>${E(t(lvl === "good" ? "vGoodT" : lvl === "warn" ? "vWarnT" : "vBadT"))}</p>`;
    $("#signs").innerHTML = signs.length ? signs.sort((a, b) => b[0] - a[0]).map(([p, s]) => `<li class="${p >= 25 ? "bad" : "warn"}">${E(s)}</li>`).join("") : `<li class="ok">${E(S.none)}</li>`;
  };
  $("#out").hidden = false; verdictBox(); $("#dns").innerHTML = "<p class='muted'>…</p>";
  if (fromD) {
    const jobs = [
      doh(mailfromD || fromD, "TXT").then(r => { const spfRec = r.txt.find(x => /^v=spf1/i.test(x)); dnsRows.push({ h: t("dnsSpf", { d: mailfromD || fromD }), v: r.nx ? t("nx") : spfRec ? t("found") : t("noRec"), rec: spfRec, cls: spfRec ? "ok" : "bad" }); }),
      doh("_dmarc." + fo, "TXT").then(r => {
        const rec = r.txt.find(x => /^v=DMARC1/i.test(x)), p = rec && ((rec.match(/\bp=(\w+)/i) || [])[1] || "").toLowerCase();
        dnsRows.push({ h: t("dnsDmarc", { d: fo }), v: rec ? (t("pol")[p] || rec) : t("noRec"), rec, cls: p === "reject" || p === "quarantine" ? "ok" : rec ? "warn" : "bad" });
        if (!rec && !r.nx) add(10, S.noDmarc); else if (p === "none" && dmarc !== "pass") add(5, S.dmarcNone);
      }),
      doh(fromD, "MX").then(r => { dnsRows.push({ h: t("dnsMx", { d: fromD }), v: r.nx ? t("nx") : r.mx.length ? r.mx.slice(0, 3).join(", ") : t("noRec"), cls: r.nx ? "bad" : r.mx.length ? "ok" : "warn" }); if (r.nx) add(30, S.nxFrom.replace("{d}", fromD)); })
    ];
    if (dkimD && dkimS) jobs.push(doh(`${dkimS}._domainkey.${dkimD}`, "TXT").then(r => { const rec = r.txt.find(x => /p=/.test(x)); const revoked = rec && /p=\s*(;|$)/.test(rec); dnsRows.push({ h: t("dnsDkim", { s: dkimS, d: dkimD }), v: !rec ? t("noRec") : revoked ? t("revoked") : `${t("found")} (${((rec.match(/k=(\w+)/) || [])[1] || "rsa").toUpperCase()})`, rec: rec ? rec.slice(0, 120) + (rec.length > 120 ? "…" : "") : "", cls: rec && !revoked ? "ok" : "bad" }); }));
    await Promise.allSettled(jobs);
  }
  dnsBox(); verdictBox();
}

$("#go").addEventListener("click", analyse);
$("#ex1").addEventListener("click", () => { $("#raw").value = EX1; analyse(); });
$("#ex2").addEventListener("click", () => { $("#raw").value = EX2; analyse(); });
$("#clear").addEventListener("click", () => { $("#raw").value = ""; $("#out").hidden = true; $("#raw").focus(); });
KIT.i18n(D, () => { $("#gloss").innerHTML = t("gloss").map(([a, b]) => `<dt>${E(a)}</dt><dd>${E(b)}</dd>`).join(""); if (!$("#out").hidden && $("#raw").value) analyse(); });
