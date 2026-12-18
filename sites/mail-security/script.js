/* E-postsäkerhetskollen: checks a domain's MX, SPF (with recursive DNS-lookup count), DMARC, DKIM (common selectors),
   MTA-STS, TLS-RPT, BIMI and DNSSEC over DNS-over-HTTPS (Cloudflare JSON API) and suggests fixes. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "E-postsäkerhetskollen", h: "E-postsäkerhetskollen", back: "← Alla sidor", h1: "E-postsäkerhetskollen",
    lead: "Kan någon skicka mejl som ser ut att komma från din domän? Skriv domänen så kollar sidan de DNS-poster som skyddar mot förfalskade avsändare och avlyssning.",
    domL: "Domän", domP: "exempel.se eller namn@exempel.se", go: "Kolla", tryL: "Prova:",
    privacy: "Frågorna går till Cloudflares DNS-tjänst (1.1.1.1) över HTTPS. Sidan läser bara offentliga DNS-poster och skickar inga mejl.",
    badDom: "Det där ser inte ut som en domän.", net: "DNS-frågan misslyckades: {e}", nx: "Domänen {d} finns inte i DNS.",
    resH: "Resultat för {d}", prog: "Frågar DNS … {n} svar", done: "{n} DNS-frågor klara.",
    sum: { A: "Mycket bra skydd mot förfalskade mejl.", B: "Bra skydd, men något kan förbättras.", C: "Delvis skyddad. Någon kan troligen förfalska mejl från domänen i vissa fall.", D: "Svagt skydd. Mejl från domänen är lätta att förfalska.", F: "Inget skydd. Vem som helst kan skicka mejl som ser ut att komma från domänen." },
    st: { good: "Bra", warn: "Kan förbättras", bad: "Saknas eller fel", info: "Info" },
    fix: "Så rättar du", rec: "Exempel på DNS-post:",
    mx: { h: "Tar emot mejl (MX)", none: "Domänen har inga MX-poster och tar troligen inte emot mejl.", nullmx: "Domänen har en null-MX (”0 .”) och säger uttryckligen att den inte tar emot mejl.", list: "Mejl till domänen går till: {x}" },
    spf: { h: "SPF: vilka servrar får skicka", none: "Det finns ingen SPF-post. Mottagare kan inte se vilka servrar som får skicka mejl för domänen.", many: "Det finns {n} SPF-poster. Det ger fel (PermError) och då ignoreras SPF.",
      hard: "Slutar med -all: mejl från andra servrar ska avvisas.", soft: "Slutar med ~all (softfail): mejl från andra servrar markeras men släpps oftast igenom. Med DMARC är det vanligt och okej.", neutral: "Slutar med ?all: säger ingenting om andra servrar.", plus: "Slutar med +all: VEM SOM HELST får skicka. Det är farligare än att inte ha SPF.", noall: "Saknar all på slutet, så andra servrar behandlas som neutrala.",
      lookups: "{n} av högst 10 DNS-uppslag.", over: "{n} DNS-uppslag. Gränsen är 10, så SPF ger fel (PermError) hos mottagaren.", ptr: "Använder ptr, som är förlegat och långsamt.", tree: "Visa hela kedjan", nosend: "Posten säger att domänen inte skickar några mejl alls. Bra för domäner som inte används för e-post.",
      fixNone: "Lägg till en TXT-post på domänen som listar din e-posttjänst och slutar med -all eller ~all. Skickar domänen inga mejl, skriv bara v=spf1 -all.", fixMany: "Slå ihop posterna till en enda.", fixPlus: "Byt +all mot -all eller ~all.", fixOver: "Ta bort tjänster du inte använder, eller byt include mot ip4/ip6." },
    dmarc: { h: "DMARC: vad som händer med förfalskningar", none: "Det finns ingen DMARC-post. Mottagare får själva gissa vad de ska göra med mejl som inte klarar SPF och DKIM.", org: "Domänen har ingen egen post, så policyn för {o} gäller.",
      reject: "p=reject: förfalskade mejl ska avvisas.", quarantine: "p=quarantine: förfalskade mejl ska hamna i skräpposten.", pnone: "p=none: bara övervakning. Förfalskade mejl levereras som vanligt.", pct: "Gäller bara {n} % av mejlen (pct).",
      rua: "Rapporter skickas till {x}.", norua: "Inga rapporter begärs (rua saknas), så du ser inte vem som skickar i domänens namn.", sp: "Underdomäner: sp={x}.", strict: "Strikt matchning av domän för {x}.",
      fixNone: "Börja med p=none och rapporter, läs rapporterna några veckor och höj sedan till quarantine och reject.", fixNoneP: "Höj policyn till quarantine och sedan reject när rapporterna visar att alla dina egna utskick klarar SPF eller DKIM." },
    dkim: { h: "DKIM: digitala signaturer", found: "Hittade nycklar för {x}.", none: "Hittade ingen DKIM-nyckel bland {n} vanliga namn (selektorer). Det betyder inte att DKIM saknas, eftersom namnet kan vara vad som helst.", weak: "Nyckeln {s} är cirka {b} bitar. Använd minst 2048 bitar.", rev: "Nyckeln {s} är återkallad (tom p=).", wildRev: "Domänen svarar med en tom nyckel för alla selektorer, alltså är alla DKIM-nycklar återkallade. Det är rätt för en domän som inte skickar mejl.", wild: "Domänen svarar med samma DKIM-post för alla selektorer (jokertecken), så sidan kan inte se vilka nycklar som används.", key: "{s}: {k}" },
    sts: { h: "MTA-STS: kräver kryptering", yes: "Domänen har MTA-STS ({x}). Andra servrar ska bara leverera över krypterad och verifierad anslutning.", no: "Ingen MTA-STS. Mejl till domänen kan i teorin avlyssnas om någon tvingar bort krypteringen på vägen.", file: "Policyfilen på https://mta-sts.{d}/.well-known/mta-sts.txt går inte att läsa härifrån, eftersom webbläsaren stoppar anropet.", fix: "Lägg upp policyfilen och en TXT-post på _mta-sts." },
    tls: { h: "TLS-rapporter", yes: "Rapporter om krypteringsproblem skickas till {x}.", no: "Inga TLS-rapporter. De talar om när andra servrar inte kan leverera krypterat." },
    sec: { h: "DNSSEC: signerad DNS", yes: "Svaren är signerade och kontrollerade (DNSSEC). Ingen kan förfalska domänens DNS-poster på vägen.", no: "DNS-svaren är inte signerade. Den som kan styra DNS-trafiken kan i värsta fall skicka falska svar.", fix: "Slå på DNSSEC hos den som sköter domänens DNS." },
    bimi: { h: "BIMI: logga i inkorgen", yes: "Domänen har BIMI, så vissa e-posttjänster kan visa dess logga.", no: "Ingen BIMI. Det är frivilligt och kräver DMARC med quarantine eller reject." },
    aboutH: "Om kontrollerna",
    ab1: "<b>SPF</b> är en lista över servrar som får skicka mejl för domänen. Varje include och liknande kostar ett DNS-uppslag, och fler än 10 gör att hela posten ignoreras.",
    ab2: "<b>DKIM</b> signerar varje mejl. Den publika nyckeln ligger i DNS under ett valfritt namn (selektor), så sidan kan bara prova vanliga namn som google, selector1 och k1.",
    ab3: "<b>DMARC</b> knyter ihop SPF och DKIM med avsändaradressen som syns och säger vad mottagaren ska göra när de inte stämmer: inget, skräppost eller avvisa.",
    ab4: "<b>MTA-STS</b> och <b>TLS-RPT</b> handlar om kryptering mellan e-postservrar: kräv den, och få rapport när den inte fungerar.",
    ab5: "<b>DNSSEC</b> signerar själva DNS-svaren så att ingen kan förfalska dem.",
    ab6: "Betyget är en förenkling: SPF 25 poäng, DMARC 35, DNSSEC 15, MTA-STS 10, DKIM 10 och TLS-RPT 5. En domän som inte skickar mejl och säger det i SPF och DMARC får högsta betyg.",
    detLink: "Har du fått ett misstänkt mejl? Granska rubrikerna i Mejldetektiven →", provider: "<din-e-posttjänst>" },
  en: { title: "Email security checker", h: "Email security checker", back: "← All sites", h1: "Email security checker",
    lead: "Can someone send email that looks like it comes from your domain? Enter the domain and the page checks the DNS records that protect against forged senders and eavesdropping.",
    domL: "Domain", domP: "example.com or name@example.com", go: "Check", tryL: "Try:",
    privacy: "The queries go to Cloudflare's DNS service (1.1.1.1) over HTTPS. The page only reads public DNS records and sends no email.",
    badDom: "That does not look like a domain.", net: "The DNS query failed: {e}", nx: "The domain {d} does not exist in DNS.",
    resH: "Result for {d}", prog: "Asking DNS … {n} answers", done: "{n} DNS queries done.",
    sum: { A: "Very good protection against forged email.", B: "Good protection, but something can be improved.", C: "Partly protected. Someone can probably forge email from the domain in some cases.", D: "Weak protection. Email from the domain is easy to forge.", F: "No protection. Anyone can send email that looks like it comes from the domain." },
    st: { good: "Good", warn: "Can be improved", bad: "Missing or wrong", info: "Info" },
    fix: "How to fix it", rec: "Example DNS record:",
    mx: { h: "Receives email (MX)", none: "The domain has no MX records and probably does not receive email.", nullmx: "The domain has a null MX (“0 .”) and says explicitly that it does not receive email.", list: "Email to the domain goes to: {x}" },
    spf: { h: "SPF: which servers may send", none: "There is no SPF record. Receivers cannot see which servers may send email for the domain.", many: "There are {n} SPF records. That is an error (PermError) and SPF is then ignored.",
      hard: "Ends with -all: email from other servers should be rejected.", soft: "Ends with ~all (softfail): email from other servers is marked but usually let through. With DMARC this is common and fine.", neutral: "Ends with ?all: says nothing about other servers.", plus: "Ends with +all: ANYONE may send. That is more dangerous than having no SPF.", noall: "Has no all at the end, so other servers are treated as neutral.",
      lookups: "{n} of at most 10 DNS lookups.", over: "{n} DNS lookups. The limit is 10, so SPF fails (PermError) at the receiver.", ptr: "Uses ptr, which is deprecated and slow.", tree: "Show the whole chain", nosend: "The record says the domain sends no email at all. Good for domains not used for email.",
      fixNone: "Add a TXT record on the domain that lists your email service and ends with -all or ~all. If the domain sends no email, just write v=spf1 -all.", fixMany: "Merge the records into one.", fixPlus: "Replace +all with -all or ~all.", fixOver: "Remove services you do not use, or replace include with ip4/ip6." },
    dmarc: { h: "DMARC: what happens to forgeries", none: "There is no DMARC record. Receivers have to guess what to do with email that fails SPF and DKIM.", org: "The domain has no record of its own, so the policy for {o} applies.",
      reject: "p=reject: forged email should be rejected.", quarantine: "p=quarantine: forged email should go to spam.", pnone: "p=none: monitoring only. Forged email is delivered as usual.", pct: "Only applies to {n}% of email (pct).",
      rua: "Reports are sent to {x}.", norua: "No reports are requested (rua missing), so you do not see who sends in the domain's name.", sp: "Subdomains: sp={x}.", strict: "Strict domain alignment for {x}.",
      fixNone: "Start with p=none and reports, read the reports for a few weeks, then raise it to quarantine and reject.", fixNoneP: "Raise the policy to quarantine and then reject when the reports show that all your own mail passes SPF or DKIM." },
    dkim: { h: "DKIM: digital signatures", found: "Found keys for {x}.", none: "Found no DKIM key among {n} common names (selectors). That does not mean DKIM is missing, since the name can be anything.", weak: "The key {s} is about {b} bits. Use at least 2048 bits.", rev: "The key {s} is revoked (empty p=).", wildRev: "The domain answers with an empty key for every selector, so all DKIM keys are revoked. That is right for a domain that sends no email.", wild: "The domain answers with the same DKIM record for every selector (wildcard), so the page cannot see which keys are used.", key: "{s}: {k}" },
    sts: { h: "MTA-STS: requires encryption", yes: "The domain has MTA-STS ({x}). Other servers should only deliver over an encrypted, verified connection.", no: "No MTA-STS. Email to the domain could in theory be intercepted if someone strips the encryption on the way.", file: "The policy file at https://mta-sts.{d}/.well-known/mta-sts.txt cannot be read from here, because the browser blocks the request.", fix: "Publish the policy file and a TXT record at _mta-sts." },
    tls: { h: "TLS reports", yes: "Reports about encryption problems are sent to {x}.", no: "No TLS reports. They tell you when other servers cannot deliver encrypted." },
    sec: { h: "DNSSEC: signed DNS", yes: "The answers are signed and validated (DNSSEC). Nobody can forge the domain's DNS records on the way.", no: "The DNS answers are not signed. Whoever controls the DNS traffic could in the worst case send false answers.", fix: "Turn on DNSSEC with whoever runs the domain's DNS." },
    bimi: { h: "BIMI: logo in the inbox", yes: "The domain has BIMI, so some email services can show its logo.", no: "No BIMI. It is optional and requires DMARC with quarantine or reject." },
    aboutH: "About the checks",
    ab1: "<b>SPF</b> is a list of servers allowed to send email for the domain. Each include and similar costs a DNS lookup, and more than 10 makes the whole record ignored.",
    ab2: "<b>DKIM</b> signs each email. The public key is in DNS under a free-form name (selector), so the page can only try common names like google, selector1 and k1.",
    ab3: "<b>DMARC</b> ties SPF and DKIM to the visible sender address and tells the receiver what to do when they do not match: nothing, spam or reject.",
    ab4: "<b>MTA-STS</b> and <b>TLS-RPT</b> are about encryption between mail servers: require it, and get a report when it does not work.",
    ab5: "<b>DNSSEC</b> signs the DNS answers themselves so nobody can forge them.",
    ab6: "The grade is a simplification: SPF 25 points, DMARC 35, DNSSEC 15, MTA-STS 10, DKIM 10 and TLS-RPT 5. A domain that sends no email and says so in SPF and DMARC gets the top grade.",
    detLink: "Got a suspicious email? Inspect its headers in the Mail detective →", provider: "<your-mail-provider>" }
};
const SELECTORS = ["default", "google", "selector1", "selector2", "k1", "k2", "k3", "s1", "s2", "dkim", "mail", "smtp", "mx", "zoho", "protonmail", "protonmail2", "fm1", "fm2", "fm3", "sig1", "mandrill", "everlytickey1", "mxvault", "key1", "key2", "smtpapi", "pm", "litesrv", "dk"];

/* ---------- DNS over HTTPS ---------- */
let queries = 0;
async function doh(name, type) {
  const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`, { headers: { Accept: "application/dns-json" }, referrerPolicy: "no-referrer" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  queries++; $("#prog").textContent = t("prog", { n: queries });
  return r.json();
}
const txtData = d => (d.match(/"((?:[^"\\]|\\.)*)"/g) || [d]).map(x => x.replace(/^"|"$/g, "").replace(/\\(.)/g, "$1")).join("");
async function txt(name) { const j = await doh(name, "TXT"); return { status: j.Status, ad: j.AD, txt: (j.Answer || []).filter(a => a.type === 16).map(a => txtData(a.data)) }; }
const tags = s => Object.fromEntries(s.split(";").map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf("="); return i < 0 ? [x.toLowerCase(), ""] : [x.slice(0, i).trim().toLowerCase(), x.slice(i + 1).trim()]; }));

/* ---------- SPF lookup counting ---------- */
async function spfTree(domain, depth = 0, seen = new Set()) {
  const node = { domain, record: null, lookups: 0, kids: [], ptr: false, err: null };
  if (depth > 10 || seen.has(domain)) { node.err = "loop"; return node; }
  seen.add(domain);
  let recs; try { recs = (await txt(domain)).txt.filter(x => /^v=spf1(\s|$)/i.test(x)); } catch (e) { node.err = "dns"; return node; }
  if (!recs.length) { node.err = "none"; return node; }
  node.record = recs[0];
  const terms = node.record.split(/\s+/).slice(1);
  for (const term of terms) {
    const m = /^([+\-~?]?)(include|a|mx|ptr|exists|redirect)\b[:=]?(.*)$/i.exec(term); if (!m) continue;
    const mech = m[2].toLowerCase(); node.lookups++;
    if (mech === "ptr") node.ptr = true;
    if ((mech === "include" || mech === "redirect") && m[3] && !/%\{/.test(m[3])) node.kids.push(await spfTree(m[3].toLowerCase(), depth + 1, seen));
  }
  return node;
}
const totalLookups = n => n.lookups + n.kids.reduce((a, k) => a + totalLookups(k), 0);
const treeHtml = n => `<li>${E(n.domain)}${n.record ? ` <span class="muted">(${n.lookups})</span>` : n.err === "none" ? " <span class=\"muted\">–</span>" : ""}${n.kids.length ? `<ul class="tree">${n.kids.map(treeHtml).join("")}</ul>` : ""}</li>`;

/* ---------- the check ---------- */
function cleanDomain(v) {
  v = v.trim().toLowerCase(); if (!v) return null;
  if (v.includes("@")) v = v.split("@").pop();
  v = v.replace(/^[a-z]+:\/\//, "").split(/[/?#:]/)[0].replace(/\.$/, "");
  try { v = new URL("http://" + v).hostname; } catch (e) { return null; }
  return /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(v) ? v : null;
}
const orgDomain = d => d.split(".").slice(-2).join(".");
let running = false, lastR = null;
async function check(domain) {
  if (running) return; running = true; queries = 0;
  $("#err").hidden = true; $("#res").hidden = false; $("#checks").innerHTML = ""; $("#grade").textContent = "…"; $("#grade").className = "grade";
  $("#resH").textContent = t("resH", { d: domain }); $("#sum").textContent = "";
  try {
    const [mx, root, dm, sts, tls, bimi] = await Promise.all([doh(domain, "MX"), txt(domain), txt("_dmarc." + domain), txt("_mta-sts." + domain), txt("_smtp._tls." + domain), txt("default._bimi." + domain)]);
    if (mx.Status === 3 && root.status === 3) { $("#res").hidden = true; showErr(t("nx", { d: domain })); return; }
    let dmarc = dm.txt.filter(x => /^v=DMARC1/i.test(x)), dmarcOrg = null;
    if (!dmarc.length && orgDomain(domain) !== domain) { const o = await txt("_dmarc." + orgDomain(domain)); dmarc = o.txt.filter(x => /^v=DMARC1/i.test(x)); if (dmarc.length) dmarcOrg = orgDomain(domain); }
    const spfRecs = root.txt.filter(x => /^v=spf1(\s|$)/i.test(x));
    const tree = spfRecs.length === 1 ? await spfTree(domain) : null;
    const probe = await txt(`nq${Math.random().toString(36).slice(2, 9)}._domainkey.${domain}`).catch(() => ({ txt: [] }));
    const wild = probe.txt.find(x => /(^|;)\s*(v=DKIM1|k=|p=)/i.test(x)) || null; // a wildcard answers every selector
    const dk = wild ? [] : await Promise.all(SELECTORS.map(s => txt(`${s}._domainkey.${domain}`).then(r => ({ s, recs: r.txt.filter(x => /(^|;)\s*(v=DKIM1|k=|p=)/i.test(x)) })).catch(() => ({ s, recs: [] }))));
    lastR = { d: domain, r: { mx, spfRecs, tree, dmarc, dmarcOrg, dkim: dk.filter(x => x.recs.length), dkimWild: wild, sts: sts.txt.filter(x => /^v=STSv1/i.test(x)), tls: tls.txt.filter(x => /^v=TLSRPTv1/i.test(x)), bimi: bimi.txt.filter(x => /^v=BIMI1/i.test(x)), ad: !!(mx.AD || root.ad) } };
    render(lastR.d, lastR.r);
    $("#prog").textContent = t("done", { n: queries });
  } catch (e) { showErr(t("net", { e: e.message })); $("#res").hidden = true; }
  finally { running = false; }
}
function showErr(m) { const el = $("#err"); el.textContent = m; el.hidden = false; }
function item(cls, title, paras, fix, rec) {
  const st = t("st")[cls], ic = { good: "✅", warn: "⚠️", bad: "❌", info: "ℹ️" }[cls];
  return `<li class="${cls}"><div class="ck"><span class="ic" aria-hidden="true">${ic}</span><b>${E(title)}</b><span class="st">${E(st)}</span></div>${paras.map(p => `<p>${p}</p>`).join("")}${fix ? `<details><summary>${E(t("fix"))}</summary><p>${E(fix)}</p>${rec ? `<p class="muted small">${E(t("rec"))}</p><code class="rec">${E(rec)}</code>` : ""}</details>` : ""}</li>`;
}
function render(d, r) {
  const out = [], X = (k, v) => t(k)[v];
  let score = 0;
  // MX
  const mxs = (r.mx.Answer || []).filter(a => a.type === 15).map(a => a.data);
  const nullMx = mxs.length === 1 && /^0\s+\.$/.test(mxs[0].trim());
  out.push(item("info", X("mx", "h"), [E(nullMx ? X("mx", "nullmx") : mxs.length ? t("mx").list.replace("{x}", mxs.map(m => m.split(/\s+/).pop().replace(/\.$/, "")).join(", ")) : X("mx", "none"))]));
  // SPF
  const S = t("spf");
  if (!r.spfRecs.length) out.push(item("bad", S.h, [E(S.none)], S.fixNone, `${d}. TXT "v=spf1 include:${t("provider")} -all"`));
  else if (r.spfRecs.length > 1) out.push(item("bad", S.h, [E(S.many.replace("{n}", r.spfRecs.length)), ...r.spfRecs.map(x => `<code class="rec">${E(x)}</code>`)], S.fixMany));
  else {
    const rec = r.spfRecs[0], all = /([+\-~?]?)all\b/i.exec(rec), q = all ? (all[1] || "+") : null, n = r.tree ? totalLookups(r.tree) : 0, paras = [`<code class="rec">${E(rec)}</code>`];
    let cls = "good", pts = 25, fix = null;
    if (/^v=spf1\s+-all$/i.test(rec.trim())) paras.push(E(S.nosend));
    else if (q === "-") paras.push(E(S.hard));
    else if (q === "~") { paras.push(E(S.soft)); pts = 22; }
    else if (q === "?") { paras.push(E(S.neutral)); cls = "warn"; pts = 10; }
    else if (q === "+") { paras.push(E(S.plus)); cls = "bad"; pts = 0; fix = S.fixPlus; }
    else if (!/redirect=/i.test(rec)) { paras.push(E(S.noall)); cls = "warn"; pts = 10; }
    if (n > 10) { paras.push(E(S.over.replace("{n}", n))); cls = "bad"; pts = 0; fix = S.fixOver; } else if (n) paras.push(E(S.lookups.replace("{n}", n)));
    if (r.tree && (function anyPtr(x) { return x.ptr || x.kids.some(anyPtr); })(r.tree)) { paras.push(E(S.ptr)); if (cls === "good") cls = "warn"; }
    if (r.tree && r.tree.kids.length) paras.push(`<details><summary>${E(S.tree)}</summary><ul class="tree">${treeHtml(r.tree)}</ul></details>`);
    score += pts; out.push(item(cls, S.h, paras, fix));
  }
  // DMARC
  const M = t("dmarc");
  if (!r.dmarc.length) out.push(item("bad", M.h, [E(M.none)], M.fixNone, `_dmarc.${d}. TXT "v=DMARC1; p=none; rua=mailto:dmarc@${d}"`));
  else {
    const tg = tags(r.dmarc[0]), p = (tg.p || "").toLowerCase(), pct = tg.pct ? +tg.pct : 100, paras = [`<code class="rec">${E(r.dmarc[0])}</code>`];
    if (r.dmarcOrg) paras.push(E(M.org.replace("{o}", r.dmarcOrg)));
    let cls, pts, fix = null;
    if (p === "reject") { paras.push(E(M.reject)); cls = "good"; pts = 35; }
    else if (p === "quarantine") { paras.push(E(M.quarantine)); cls = "good"; pts = 30; }
    else { paras.push(E(M.pnone)); cls = "warn"; pts = 12; fix = M.fixNoneP; }
    if (pct < 100) { paras.push(E(M.pct.replace("{n}", pct))); if (cls === "good") cls = "warn"; pts = Math.round(pts * pct / 100); }
    if (tg.sp) paras.push(E(M.sp.replace("{x}", tg.sp)));
    const strict = ["adkim", "aspf"].filter(k => (tg[k] || "").toLowerCase() === "s").map(k => k === "adkim" ? "DKIM" : "SPF"); if (strict.length) paras.push(E(M.strict.replace("{x}", strict.join(" + "))));
    paras.push(E(tg.rua ? M.rua.replace("{x}", tg.rua.replace(/mailto:/gi, "")) : M.norua));
    score += pts; out.push(item(cls, M.h, paras, fix, fix ? `_dmarc.${d}. TXT "v=DMARC1; p=quarantine; rua=mailto:dmarc@${d}"` : null));
  }
  // DKIM
  const K = t("dkim"), noSend = r.spfRecs.length === 1 && /^v=spf1\s+-all$/i.test(r.spfRecs[0].trim());
  if (r.dkimWild) {
    const revoked = !(tags(r.dkimWild).p || "").trim();
    if (revoked) score += noSend ? 10 : 0;
    out.push(item(revoked && noSend ? "good" : "info", K.h, [`<code class="rec">${E(r.dkimWild)}</code>`, E(revoked ? K.wildRev : K.wild)]));
  } else if (r.dkim.length) {
    const paras = [E(K.found.replace("{x}", r.dkim.map(x => x.s).join(", ")))]; let cls = "good";
    for (const x of r.dkim) { const tg = tags(x.recs[0]), p = (tg.p || "").replace(/\s/g, ""), kt = (tg.k || "rsa").toLowerCase();
      if (!p) { paras.push(E(K.rev.replace("{s}", x.s))); continue; }
      const bits = kt === "rsa" ? (p.length > 600 ? 4096 : p.length > 350 ? 2048 : p.length > 200 ? 1024 : 512) : 256;
      paras.push(E(K.key.replace("{s}", x.s).replace("{k}", `${kt.toUpperCase()} ~${bits} bit`)));
      if (kt === "rsa" && bits < 2048) { paras.push(E(K.weak.replace("{s}", x.s).replace("{b}", bits))); cls = "warn"; } }
    score += cls === "good" ? 10 : 6; out.push(item(cls, K.h, paras));
  } else { if (noSend) score += 10; out.push(item("info", K.h, [E(K.none.replace("{n}", SELECTORS.length))])); }
  // MTA-STS
  const T = t("sts");
  if (r.sts.length) { score += 10; out.push(item("good", T.h, [E(T.yes.replace("{x}", r.sts[0])), `<span class="muted small">${E(T.file.replace("{d}", d))}</span>`])); }
  else { if (nullMx || !mxs.length) score += 10; out.push(item(nullMx || !mxs.length ? "info" : "warn", T.h, [E(T.no)], nullMx || !mxs.length ? null : T.fix, nullMx || !mxs.length ? null : `_mta-sts.${d}. TXT "v=STSv1; id=${new Date().toISOString().slice(0, 10).replace(/-/g, "")}"`)); }
  // TLS-RPT
  const L = t("tls");
  if (r.tls.length) { score += 5; const tg = tags(r.tls[0]); out.push(item("good", L.h, [E(L.yes.replace("{x}", (tg.rua || "").replace(/mailto:/gi, "")))])); }
  else { if (nullMx || !mxs.length) score += 5; out.push(item("info", L.h, [E(L.no)], null)); }
  // DNSSEC
  const Q = t("sec");
  if (r.ad) { score += 15; out.push(item("good", Q.h, [E(Q.yes)])); } else out.push(item("warn", Q.h, [E(Q.no)], Q.fix));
  // BIMI
  const B = t("bimi"); out.push(item("info", B.h, [E(r.bimi.length ? B.yes : B.no)]));
  const g = score >= 85 ? "A" : score >= 70 ? "B" : score >= 50 ? "C" : score >= 30 ? "D" : "F";
  $("#grade").textContent = g; $("#grade").className = "grade " + g;
  $("#sum").textContent = `${t("sum")[g]} (${score}/100)`;
  $("#checks").innerHTML = out.join("");
  $("#resH").textContent = t("resH", { d });
}

/* ---------- wiring ---------- */
$("#f").addEventListener("submit", e => { e.preventDefault(); const d = cleanDomain($("#dom").value); if (!d) { showErr(t("badDom")); return; } KIT.store.set("ms:dom", d); check(d); });
$$("[data-d]").forEach(b => b.addEventListener("click", () => { $("#dom").value = b.dataset.d; $("#f").requestSubmit(); }));
KIT.i18n(D, () => {
  if (lastR) { render(lastR.d, lastR.r); $("#prog").textContent = t("done", { n: queries }); return; }
  if (!$("#dom").value) $("#dom").value = KIT.store.get("ms:dom", "example.com");
  const d = cleanDomain($("#dom").value); if (d) check(d);
});
