const $ = s => document.querySelector(s), E = KIT.esc;
const L = () => KIT.lang === "en" ? 1 : 0;
/* header explanations [sv, en] */
const HX = {
  "host":["Vilken sajt förfrågan gäller – en server kan ha många sajter på samma IP-adress.","Which site the request is for – one server can host many sites on the same IP."],
  "user-agent":["Vilken webbläsare och vilket operativsystem du använder.","Which browser and operating system you use."],
  "accept":["Vilka format webbläsaren kan ta emot, t.ex. HTML eller JSON.","Which formats the browser accepts, e.g. HTML or JSON."],
  "accept-encoding":["Vilka komprimeringar webbläsaren klarar (gzip, br) – sparar bandbredd.","Which compressions the browser supports (gzip, br) – saves bandwidth."],
  "accept-language":["Vilket språk du föredrar.","Which language you prefer."],
  "cookie":["Kakor som webbläsaren skickar tillbaka – ofta ett sessions-ID som visar att du är inloggad.","Cookies the browser sends back – often a session ID showing you are logged in."],
  "content-type":["Vilket format innehållet har, t.ex. text/html eller application/json.","The format of the body, e.g. text/html or application/json."],
  "content-length":["Hur många byte innehållet är.","How many bytes the body is."],
  "set-cookie":["Servern ber webbläsaren spara en kaka. Secure = bara över HTTPS, HttpOnly = JavaScript kan inte läsa den (skydd mot XSS), SameSite = skickas inte med från andra sajter (skydd mot CSRF).","The server asks the browser to store a cookie. Secure = HTTPS only, HttpOnly = JavaScript can't read it (XSS protection), SameSite = not sent from other sites (CSRF protection)."],
  "location":["Vart webbläsaren ska gå istället (används vid omdirigering 3xx).","Where the browser should go instead (used with 3xx redirects)."],
  "cache-control":["Regler för cachning: hur länge svaret får sparas och av vem.","Caching rules: how long the response may be stored and by whom."],
  "etag":["Ett ”fingeravtryck” av innehållet. Webbläsaren kan fråga om det ändrats och få 304 istället för hela filen.","A fingerprint of the content. The browser can ask if it changed and get 304 instead of the whole file."],
  "if-none-match":["Webbläsaren skickar sin sparade ETag: ”skicka bara om det ändrats”.","The browser sends its saved ETag: “only send it if it changed”."],
  "origin":["Vilken sajt som gör anropet. Servern använder den för att avgöra CORS.","Which site is making the call. The server uses it to decide CORS."],
  "access-control-allow-origin":["CORS: vilka andra sajter som får läsa svaret. * betyder alla.","CORS: which other sites may read the response. * means everyone."],
  "access-control-allow-methods":["CORS: vilka metoder (GET, POST, PUT …) som är tillåtna från andra sajter.","CORS: which methods (GET, POST, PUT …) are allowed from other sites."],
  "access-control-allow-headers":["CORS: vilka egna huvuden andra sajter får skicka.","CORS: which custom headers other sites may send."],
  "access-control-request-method":["Preflight: webbläsaren frågar i förväg om metoden är tillåten.","Preflight: the browser asks in advance whether the method is allowed."],
  "access-control-request-headers":["Preflight: webbläsaren frågar om de här huvudena är tillåtna.","Preflight: the browser asks whether these headers are allowed."],
  "access-control-max-age":["Hur länge svaret på preflight får sparas.","How long the preflight answer may be cached."],
  "authorization":["Inloggningsuppgifter, t.ex. en Bearer-token (JWT). Måste skickas över HTTPS.","Credentials, e.g. a Bearer token (JWT). Must be sent over HTTPS."],
  "www-authenticate":["Servern talar om hur du ska logga in.","The server tells you how to authenticate."],
  "strict-transport-security":["HSTS: webbläsaren ska alltid använda HTTPS för sajten – skyddar mot nedgraderingsattacker.","HSTS: the browser must always use HTTPS for the site – protects against downgrade attacks."],
  "content-security-policy":["CSP: vilka källor som får ladda skript, bilder m.m. Ett av de starkaste skydden mot XSS.","CSP: which sources may load scripts, images etc. One of the strongest protections against XSS."],
  "x-frame-options":["Hindrar att sidan visas i en iframe på andra sajter (skydd mot clickjacking).","Stops the page being shown in an iframe on other sites (clickjacking protection)."],
  "x-content-type-options":["nosniff: webbläsaren får inte gissa filtyp – stoppar vissa attacker.","nosniff: the browser must not guess the file type – stops some attacks."],
  "referrer-policy":["Hur mycket av adressen som skickas vidare när man klickar på en länk.","How much of the URL is passed on when following a link."],
  "permissions-policy":["Vilka funktioner (kamera, mikrofon, plats) sidan får använda.","Which features (camera, microphone, location) the page may use."],
  "server":["Vilken serverprogramvara som används. Bra att inte avslöja version.","Which server software is used. Better not to reveal the version."],
  "retry-after":["Hur länge klienten ska vänta innan nytt försök.","How long the client should wait before retrying."],
  "date":["När svaret skapades.","When the response was created."],"connection":["Om anslutningen ska hållas öppen för fler förfrågningar.","Whether the connection should stay open for more requests."],
  "x-ratelimit-remaining":["Hur många anrop du har kvar innan du blir begränsad.","How many calls you have left before being rate limited."]
};
const SC = [
  { k:"get", n:["Hämta en sida (200 OK)","Load a page (200 OK)"], req:"GET /index.html HTTP/1.1\nHost: exempel.se\nUser-Agent: Mozilla/5.0 (Windows NT 10.0) Firefox/133.0\nAccept: text/html\nAccept-Encoding: gzip, br\nAccept-Language: sv-SE,sv", res:"HTTP/1.1 200 OK\nDate: Wed, 16 Dec 2026 10:00:00 GMT\nContent-Type: text/html; charset=utf-8\nContent-Length: 5120\nCache-Control: max-age=600\nETag: \"a1b2c3\"\nStrict-Transport-Security: max-age=63072000\n\n<!DOCTYPE html>…",
    steps:[["req",0,["Webbläsaren skickar metoden GET, sökvägen och HTTP-versionen.","The browser sends the method GET, the path and the HTTP version."]],["req",1],["req",2],["req",4],["res",0,["Servern svarar med statuskod 200 = allt gick bra.","The server answers with status 200 = all good."]],["res",2],["res",4],["res",5],["res",6],["res",8,["Efter en tom rad kommer själva innehållet (body).","After an empty line comes the body itself."]]] },
  { k:"login", n:["Logga in (POST + kaka)","Log in (POST + cookie)"], req:"POST /login HTTP/1.1\nHost: bank.exempel.se\nContent-Type: application/x-www-form-urlencoded\nContent-Length: 31\n\nanvandare=anna&losenord=********", res:"HTTP/1.1 303 See Other\nLocation: /konto\nSet-Cookie: sid=9f8e7d6c; Secure; HttpOnly; SameSite=Lax; Path=/\nCache-Control: no-store",
    steps:[["req",0,["POST skickar data till servern – här användarnamn och lösenord.","POST sends data to the server – here username and password."]],["req",2],["req",5,["Lösenordet ligger i klartext i förfrågan – därför MÅSTE inloggning ske över HTTPS.","The password is in plain text in the request – that is why login MUST use HTTPS."]],["res",0,["303 = gå vidare till en annan sida (efter lyckad inloggning).","303 = go to another page (after successful login)."]],["res",1],["res",2],["res",3,["no-store: sidan med kontoinfo får inte sparas i cachen.","no-store: the account page must not be cached."]]] },
  { k:"redir", n:["HTTP → HTTPS (301)","HTTP → HTTPS (301)"], req:"GET / HTTP/1.1\nHost: exempel.se", res:"HTTP/1.1 301 Moved Permanently\nLocation: https://exempel.se/\nContent-Length: 0",
    steps:[["req",0,["Du skrev adressen utan https:// – förfrågan går okrypterat.","You typed the address without https:// – the request is unencrypted."]],["res",0,["301 = flyttad permanent.","301 = moved permanently."]],["res",1],["note",null,["Med HSTS hoppar webbläsaren över det här osäkra steget nästa gång.","With HSTS the browser skips this insecure step next time."]]] },
  { k:"cache", n:["Cachad fil (304)","Cached file (304)"], req:"GET /style.css HTTP/1.1\nHost: exempel.se\nIf-None-Match: \"a1b2c3\"", res:"HTTP/1.1 304 Not Modified\nETag: \"a1b2c3\"\nCache-Control: max-age=600",
    steps:[["req",2],["res",0,["304 = inte ändrad. Inget innehåll skickas – webbläsaren använder sin sparade kopia.","304 = not modified. No body is sent – the browser uses its saved copy."]],["res",1]] },
  { k:"cors", n:["CORS-preflight (OPTIONS)","CORS preflight (OPTIONS)"], req:"OPTIONS /api/data HTTP/1.1\nHost: api.exempel.se\nOrigin: https://app.exempel.se\nAccess-Control-Request-Method: PUT\nAccess-Control-Request-Headers: content-type, authorization", res:"HTTP/1.1 204 No Content\nAccess-Control-Allow-Origin: https://app.exempel.se\nAccess-Control-Allow-Methods: GET, PUT, DELETE\nAccess-Control-Allow-Headers: content-type, authorization\nAccess-Control-Max-Age: 600",
    steps:[["note",null,["JavaScript på app.exempel.se vill anropa api.exempel.se – en annan origin. För ”icke-enkla” anrop frågar webbläsaren först.","JavaScript on app.exempel.se wants to call api.exempel.se – a different origin. For “non-simple” calls the browser asks first."]],["req",0,["OPTIONS = preflight, ingen riktig data skickas än.","OPTIONS = preflight, no real data is sent yet."]],["req",2],["req",3],["req",4],["res",0],["res",1],["res",2],["res",3],["note",null,["Allt tillåtet – nu skickar webbläsaren den riktiga PUT-förfrågan. Annars hade den blockerats.","All allowed – now the browser sends the real PUT. Otherwise it would have been blocked."]]] },
  { k:"auth", n:["Saknar inloggning (401)","Not logged in (401)"], req:"GET /api/profil HTTP/1.1\nHost: api.exempel.se\nAccept: application/json", res:"HTTP/1.1 401 Unauthorized\nWWW-Authenticate: Bearer realm=\"api\"\nContent-Type: application/json\n\n{\"error\":\"token saknas\"}",
    steps:[["req",0],["res",0,["401 = du är inte inloggad (403 = inloggad men saknar behörighet).","401 = you are not logged in (403 = logged in but not allowed)."]],["res",1],["note",null,["Nästa försök skickar Authorization: Bearer <token> – prova JWT-avkodaren!","The next attempt sends Authorization: Bearer <token> – try the JWT decoder!"]]] },
  { k:"rate", n:["För många anrop (429)","Too many requests (429)"], req:"GET /api/sok?q=katt HTTP/1.1\nHost: api.exempel.se", res:"HTTP/1.1 429 Too Many Requests\nRetry-After: 30\nX-RateLimit-Remaining: 0",
    steps:[["res",0,["429 = du har gjort för många anrop – skydd mot överbelastning och brute force.","429 = you made too many calls – protection against overload and brute force."]],["res",1],["res",2]] },
  { k:"err", n:["Serverfel (500)","Server error (500)"], req:"GET /rapport HTTP/1.1\nHost: exempel.se", res:"HTTP/1.1 500 Internal Server Error\nServer: Apache/2.4.29 (Ubuntu)\nContent-Type: text/html\n\nFatal error: Uncaught PDOException in /var/www/db.php:12",
    steps:[["res",0,["500 = något gick fel på servern.","500 = something broke on the server."]],["res",1,["Versionen avslöjas – en angripare kan leta efter kända sårbarheter i just den.","The version is revealed – an attacker can look up known vulnerabilities for it."]],["res",4,["Felmeddelandet läcker sökvägar och databasinfo. Visa ett generiskt fel och logga detaljerna internt.","The error leaks paths and database info. Show a generic error and log details internally."]]] }
];
const CODES = [[100,"Continue",["Fortsätt skicka.","Keep sending."]],[101,"Switching Protocols",["Byter t.ex. till WebSocket.","Switching e.g. to WebSocket."]],[200,"OK",["Allt gick bra.","Everything worked."]],[201,"Created",["Något skapades (efter POST).","Something was created (after POST)."]],[204,"No Content",["Lyckades, inget innehåll.","Succeeded, no content."]],[206,"Partial Content",["En del av filen (t.ex. video).","Part of the file (e.g. video)."]],[301,"Moved Permanently",["Flyttad för alltid.","Moved for good."]],[302,"Found",["Tillfällig omdirigering.","Temporary redirect."]],[303,"See Other",["Gå till annan sida efter POST.","Go to another page after POST."]],[304,"Not Modified",["Använd din cache.","Use your cache."]],[307,"Temporary Redirect",["Tillfällig, behåll metoden.","Temporary, keep the method."]],[308,"Permanent Redirect",["Permanent, behåll metoden.","Permanent, keep the method."]],[400,"Bad Request",["Felaktig förfrågan.","Malformed request."]],[401,"Unauthorized",["Inte inloggad.","Not authenticated."]],[403,"Forbidden",["Inloggad men saknar behörighet.","Authenticated but not allowed."]],[404,"Not Found",["Finns inte.","Does not exist."]],[405,"Method Not Allowed",["Metoden tillåts inte här.","Method not allowed here."]],[408,"Request Timeout",["Klienten var för långsam.","The client was too slow."]],[409,"Conflict",["Krock, t.ex. samtidig ändring.","Conflict, e.g. concurrent edit."]],[410,"Gone",["Borttagen för alltid.","Removed for good."]],[413,"Content Too Large",["För stor uppladdning.","Upload too large."]],[418,"I'm a teapot",["Ett skämt från 1998 (RFC 2324).","A 1998 joke (RFC 2324)."]],[422,"Unprocessable Content",["Rätt format men ogiltig data.","Right format but invalid data."]],[429,"Too Many Requests",["För många anrop.","Too many calls."]],[451,"Unavailable For Legal Reasons",["Blockerad av juridiska skäl.","Blocked for legal reasons."]],[500,"Internal Server Error",["Fel på servern.","Server failure."]],[501,"Not Implemented",["Stöds inte.","Not supported."]],[502,"Bad Gateway",["Mellanservern fick dåligt svar.","The gateway got a bad answer."]],[503,"Service Unavailable",["Överbelastad eller underhåll.","Overloaded or maintenance."]],[504,"Gateway Timeout",["Mellanservern fick inget svar i tid.","The gateway got no answer in time."]]];
const D = {
  sv:{title:"HTTP-inspektören",h:"HTTP-inspektören",back:"← Alla sidor",tabs:["Steg för steg","Analysera headers","Live-test","Statuskoder"],scen:"Scenario",play:"▶ Spela upp",step:"Nästa steg",req:"Förfrågan (request)",res:"Svar (response)",client:"💻 Webbläsare",server:"🖥️ Server",clickHint:"Klicka på en rad för att få den förklarad, eller tryck Spela upp.",
    anaIntro:"Klistra in svarshuvuden (response headers) från webbläsarens utvecklarverktyg (F12 → Nätverk), eller testa den här sajten.",self:"Testa nqu97.github.io",sample:"Exempel med brister",goodB:"Exempel som är bra",
    liveIntro:"Gör en riktig fetch() från din webbläsare. Andra sajter skickar ofta inga CORS-huvuden – då stoppar webbläsaren dig från att läsa svaret. Det är CORS i praktiken.",send:"Skicka",search:"Sök statuskod eller ord …",
    status:"Status",time:"Tid",type:"Typ",readable:"Huvuden JavaScript får läsa",corsOk:"✔ Servern tillåter CORS – svaret kunde läsas.",corsBlock:"✘ Blockerat av webbläsaren. Troligen saknar servern Access-Control-Allow-Origin för den här sajten (CORS) – eller så går den inte att nå.",opaque:"Bara CORS-säkra huvuden syns för JavaScript, om servern inte exponerar fler.",body:"Början av svaret",
    gradeT:"Säkerhetsbetyg",missing:"Saknas",present:"Finns",weak:"Svag inställning",
    c:{hsts:["HSTS (Strict-Transport-Security)","Tvingar HTTPS. Rekommenderat: max-age=31536000; includeSubDomains"],csp:["Content-Security-Policy","Begränsar vilka skript som får köras – starkt skydd mot XSS."],xfo:["Skydd mot clickjacking","X-Frame-Options: DENY eller CSP frame-ancestors."],xcto:["X-Content-Type-Options","Ska vara nosniff."],ref:["Referrer-Policy","T.ex. strict-origin-when-cross-origin."],perm:["Permissions-Policy","Stänger av kamera, mikrofon m.m. som inte behövs."],cookie:["Kakor (Set-Cookie)","Bör ha Secure, HttpOnly och SameSite."],server:["Serverversion","Avslöja inte exakt version i Server / X-Powered-By."],cors:["CORS","Access-Control-Allow-Origin: * tillsammans med inloggning är riskabelt."]},
    selfNote:"GitHub Pages låter inte sajtägaren sätta egna huvuden – därför saknas t.ex. CSP. Det här är huvudena din webbläsare fick:",selfFail:"Kunde inte läsa huvudena."},
  en:{title:"HTTP inspector",h:"HTTP inspector",back:"← All sites",tabs:["Step by step","Analyse headers","Live test","Status codes"],scen:"Scenario",play:"▶ Play",step:"Next step",req:"Request",res:"Response",client:"💻 Browser",server:"🖥️ Server",clickHint:"Click a line to get it explained, or press Play.",
    anaIntro:"Paste response headers from your browser's developer tools (F12 → Network), or test this site.",self:"Test nqu97.github.io",sample:"Example with flaws",goodB:"Good example",
    liveIntro:"Make a real fetch() from your browser. Other sites often send no CORS headers – then the browser stops you reading the response. That is CORS in practice.",send:"Send",search:"Search status code or word …",
    status:"Status",time:"Time",type:"Type",readable:"Headers JavaScript may read",corsOk:"✔ The server allows CORS – the response could be read.",corsBlock:"✘ Blocked by the browser. The server probably lacks Access-Control-Allow-Origin for this site (CORS) – or it can't be reached.",opaque:"Only CORS-safe headers are visible to JavaScript unless the server exposes more.",body:"Start of the response",
    gradeT:"Security grade",missing:"Missing",present:"Present",weak:"Weak setting",
    c:{hsts:["HSTS (Strict-Transport-Security)","Forces HTTPS. Recommended: max-age=31536000; includeSubDomains"],csp:["Content-Security-Policy","Limits which scripts may run – strong XSS protection."],xfo:["Clickjacking protection","X-Frame-Options: DENY or CSP frame-ancestors."],xcto:["X-Content-Type-Options","Should be nosniff."],ref:["Referrer-Policy","E.g. strict-origin-when-cross-origin."],perm:["Permissions-Policy","Turns off camera, microphone etc. that aren't needed."],cookie:["Cookies (Set-Cookie)","Should have Secure, HttpOnly and SameSite."],server:["Server version","Don't reveal the exact version in Server / X-Powered-By."],cors:["CORS","Access-Control-Allow-Origin: * together with login is risky."]},
    selfNote:"GitHub Pages doesn't let site owners set their own headers – that is why e.g. CSP is missing. These are the headers your browser received:",selfFail:"Could not read the headers."}
};
const t = (k, v) => KIT.t(k, v);
let tab = 0, sc = SC[0], si = -1, timer = null;
function tabs(){ $("#tabs").innerHTML = t("tabs").map((x, i) => `<button type="button" role="tab" aria-selected="${i === tab}" data-i="${i}">${E(x)}</button>`).join(""); ["walk", "ana", "live", "codes"].forEach((p, i) => $("#p-" + p).hidden = i !== tab); }
$("#tabs").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { tab = +b.dataset.i; tabs(); } });
function rawHtml(text, side){ return text.split("\n").map((line, i) => { const m = line.match(/^([A-Za-z-]+):\s?(.*)$/); const cls = i === 0 ? "st" : ""; const inner = m && i > 0 ? `<span class="hk">${E(m[1])}</span>: ${E(m[2])}` : E(line || " "); return `<span data-s="${side}" data-l="${i}" class="${cls}">${inner}</span>`; }).join("\n"); }
function walkUI(){
  $("#scen").innerHTML = SC.map(s => `<option value="${s.k}">${E(s.n[L()])}</option>`).join(""); $("#scen").value = sc.k;
  $("#req").innerHTML = rawHtml(sc.req, "req"); $("#res").innerHTML = rawHtml(sc.res, "res");
  $("#flow").innerHTML = `<span class="n">${E(t("client"))}</span><span class="arr"><i id="dot" style="left:0"></i></span><span class="n">${E(t("server"))}</span>`;
  si = -1; $("#explain").textContent = t("clickHint"); dim(false);
}
function dim(on){ document.querySelectorAll(".raw").forEach(r => r.querySelectorAll("span[data-l]").forEach(s => s.classList.remove("on"))); }
function explainLine(side, l, custom){
  dim(); const text = (side === "req" ? sc.req : sc.res).split("\n")[l] ?? "";
  const el = document.querySelector(`#${side} span[data-l="${l}"]`); if (el) el.classList.add("on");
  const m = text.match(/^([A-Za-z-]+):/), key = m && m[1].toLowerCase();
  let ex = custom ? custom[L()] : key && HX[key] ? HX[key][L()] : "";
  if (!ex && l === 0) { const code = text.match(/HTTP\/[\d.]+ (\d{3})/); const c = code && CODES.find(x => x[0] === +code[1]); ex = c ? `${c[0]} ${c[1]}: ${c[2][L()]}` : (KIT.lang === "en" ? "Request line: method, path and HTTP version." : "Förfrågningsraden: metod, sökväg och HTTP-version."); }
  if (!ex) ex = text.trim() ? (KIT.lang === "en" ? "Body – the actual content." : "Body – själva innehållet.") : (KIT.lang === "en" ? "An empty line separates headers from the body." : "En tom rad skiljer huvuden från innehållet.");
  $("#explain").innerHTML = `<b>${E(text || "⏎")}</b><br>${E(ex)}`;
  const dot = $("#dot"); if (dot) dot.style.left = side === "req" ? "calc(100% - 16px)" : "0";
}
function step(){
  si++; if (si >= sc.steps.length) { clearInterval(timer); timer = null; si = sc.steps.length - 1; return false; }
  const [side, l, custom] = sc.steps[si];
  if (side === "note") { dim(); $("#explain").innerHTML = `💡 ${E(custom[L()])}`; } else explainLine(side, l, custom);
  return true;
}
$("#scen").addEventListener("change", () => { sc = SC.find(s => s.k === $("#scen").value); clearInterval(timer); walkUI(); });
$("#stepB").addEventListener("click", () => { clearInterval(timer); timer = null; if (si >= sc.steps.length - 1) si = -1; step(); });
$("#play").addEventListener("click", () => { clearInterval(timer); si = -1; step(); timer = setInterval(() => { if (!step()) { clearInterval(timer); timer = null; } }, 2600); });
document.querySelectorAll(".raw").forEach(r => r.addEventListener("click", e => { const s = e.target.closest("span[data-l]"); if (s) { clearInterval(timer); explainLine(s.dataset.s, +s.dataset.l); } }));

/* header analyser */
function parse(text){ const h = {}; text.split(/\r?\n/).forEach(line => { const m = line.match(/^\s*([A-Za-z0-9-]+)\s*:\s*(.*)$/); if (m) { const k = m[1].toLowerCase(); h[k] = h[k] ? h[k] + "\n" + m[2] : m[2]; } }); return h; }
function analyse(){
  const h = parse($("#hdrs").value), C = t("c"), res = [];
  const add = (k, state, detail) => res.push({ k, state, detail });
  const hsts = h["strict-transport-security"]; add("hsts", !hsts ? 0 : /max-age=(\d+)/.test(hsts) && +hsts.match(/max-age=(\d+)/)[1] >= 15552000 ? 2 : 1, hsts);
  const csp = h["content-security-policy"]; add("csp", !csp ? 0 : /unsafe-inline|unsafe-eval|\*/.test(csp) ? 1 : 2, csp);
  const xfo = h["x-frame-options"], fa = csp && /frame-ancestors/.test(csp); add("xfo", xfo || fa ? 2 : 0, xfo || (fa ? "CSP frame-ancestors" : ""));
  const xcto = h["x-content-type-options"]; add("xcto", !xcto ? 0 : /nosniff/i.test(xcto) ? 2 : 1, xcto);
  const ref = h["referrer-policy"]; add("ref", !ref ? 0 : /unsafe-url|no-referrer-when-downgrade/.test(ref) ? 1 : 2, ref);
  const perm = h["permissions-policy"]; add("perm", perm ? 2 : 0, perm);
  if (h["set-cookie"]) { const cs = h["set-cookie"].split("\n"), bad = cs.filter(c => !/;\s*secure/i.test(c) || !/;\s*httponly/i.test(c) || !/samesite/i.test(c)); add("cookie", bad.length ? 1 : 2, bad.length ? bad.join("\n") : cs.join("\n")); }
  const srv = [h["server"], h["x-powered-by"]].filter(Boolean).join(" · "); if (srv) add("server", /\d/.test(srv) ? 1 : 2, srv);
  if (h["access-control-allow-origin"]) add("cors", h["access-control-allow-origin"].trim() === "*" && h["access-control-allow-credentials"] ? 1 : 2, h["access-control-allow-origin"]);
  const core = res.filter(r => ["hsts", "csp", "xfo", "xcto", "ref", "perm"].includes(r.k)), pts = res.reduce((a, r) => a + (r.k === "server" || r.k === "cors" || r.k === "cookie" ? (r.state === 1 ? -1 : 0) : r.state), 0);
  const max = core.length * 2, pct = Math.max(0, pts) / max, g = pct >= .9 ? "A" : pct >= .75 ? "B" : pct >= .55 ? "C" : pct >= .35 ? "D" : pct >= .15 ? "E" : "F";
  const col = { A:"#46e0a0", B:"#9be38f", C:"#ffd84d", D:"#ffb35a", E:"#ff9a4d", F:"#ff5b6b" }[g];
  $("#grade").innerHTML = Object.keys(h).length ? `<b style="background:${col}">${g}</b><span>${E(t("gradeT"))}</span>` : "";
  $("#checks").innerHTML = Object.keys(h).length ? res.map(r => `<div class="chk"><span class="i">${["❌", "⚠️", "✅"][r.state]}</span><div><h3>${E(C[r.k][0])} – ${E([t("missing"), t("weak"), t("present")][r.state])}</h3><p>${E(C[r.k][1])}</p>${r.detail ? `<p><code>${E(r.detail)}</code></p>` : ""}</div></div>`).join("") : "";
}
const BAD = "HTTP/1.1 200 OK\nServer: Apache/2.4.29 (Ubuntu)\nX-Powered-By: PHP/7.2.24\nContent-Type: text/html\nSet-Cookie: PHPSESSID=abc123; path=/\nAccess-Control-Allow-Origin: *\nAccess-Control-Allow-Credentials: true";
const GOOD = "HTTP/2 200\ncontent-type: text/html; charset=utf-8\nstrict-transport-security: max-age=63072000; includeSubDomains; preload\ncontent-security-policy: default-src 'self'; script-src 'self'; frame-ancestors 'none'; object-src 'none'\nx-content-type-options: nosniff\nreferrer-policy: strict-origin-when-cross-origin\npermissions-policy: camera=(), microphone=(), geolocation=()\nset-cookie: sid=9f8e; Secure; HttpOnly; SameSite=Lax; Path=/\nserver: nginx";
$("#hdrs").addEventListener("input", analyse);
$("#sample").onclick = () => { $("#hdrs").value = BAD; analyse(); };
$("#good").onclick = () => { $("#hdrs").value = GOOD; analyse(); };
$("#self").onclick = async () => { try { const r = await fetch(location.href, { cache:"no-store" }); let s = `HTTP ${r.status}\n`; r.headers.forEach((v, k) => s += `${k}: ${v}\n`); $("#hdrs").value = s; analyse(); $("#checks").insertAdjacentHTML("afterbegin", `<p class="muted small">${E(t("selfNote"))}</p>`); } catch (e) { $("#checks").textContent = t("selfFail"); } };

/* live */
$("#lf").addEventListener("submit", async e => {
  e.preventDefault(); let u = $("#url").value.trim(); if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  const out = $("#live"); out.innerHTML = "…"; const t0 = performance.now();
  try { const r = await fetch(u, { method:$("#meth").value, cache:"no-store", redirect:"follow" }); const ms = Math.round(performance.now() - t0); const hs = []; r.headers.forEach((v, k) => hs.push([k, v]));
    const body = $("#meth").value === "HEAD" ? "" : (await r.text()).slice(0, 400);
    out.innerHTML = `<p class="ok">${E(t("corsOk"))}</p><dl class="kv"><dt>${E(t("status"))}</dt><dd>${r.status} ${E(r.statusText || (CODES.find(c => c[0] === r.status) || [0, ""])[1])}</dd><dt>${E(t("time"))}</dt><dd>${ms} ms</dd><dt>URL</dt><dd>${E(r.url)}</dd>${hs.map(([k, v]) => `<dt>${E(k)}</dt><dd>${E(v)}</dd>`).join("")}</dl><p class="muted small">${E(t("opaque"))}</p>${body ? `<h3>${E(t("body"))}</h3><pre class="raw">${E(body)}</pre>` : ""}`;
  } catch (err) { out.innerHTML = `<p class="bad">${E(t("corsBlock"))}</p><p class="muted small">${E(String(err.message || err))}</p>`; }
});
function codes(){ const q = $("#cq").value.trim().toLowerCase(); $("#codes").innerHTML = CODES.filter(c => !q || (c[0] + " " + c[1] + " " + c[2][L()]).toLowerCase().includes(q)).map(c => `<div class="c${String(c[0])[0]}"><b>${c[0]}</b>${E(c[1])}<p>${E(c[2][L()])}</p></div>`).join(""); }
$("#cq").addEventListener("input", codes);
KIT.i18n(D, () => { tabs(); walkUI(); analyse(); codes(); });
