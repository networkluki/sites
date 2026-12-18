/* XSS-labbet: six cross-site scripting levels against a deliberately vulnerable app (lab.html) running in a sandboxed
   iframe without same-origin. A successful payload calls win() / alert(), which posts a message back here. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const L = {
  sv: [
    { t: "Sökrutan", m: "Sökrutan visar vad du sökte på. Få sidan att köra din egen kod.",
      code: 'resultat.innerHTML = "Inga recept hittades för <b>" + sökord + "</b>";',
      h: ["innerHTML tolkar texten som HTML. Vad händer om du söker på <code>&lt;i&gt;kursiv&lt;/i&gt;</code>?", "En <code>&lt;script&gt;</code>-tagg körs inte när den läggs in med innerHTML. Men en bild som inte går att ladda utlöser sin <code>onerror</code>.", "Sök på <code>&lt;img src=x onerror=win()&gt;</code>"],
      kind: "Reflekterad XSS", why: "Det du skickar in visas direkt på sidan som HTML. På en riktig webbplats kan angriparen lägga attacken i en länk (till exempel ?q=…) och lura någon att klicka. Skriptet körs då som om det kom från webbplatsen och kan läsa sidan, ta över inloggningen eller skicka formulär i offrets namn.",
      fix: 'resultat.textContent = "Inga recept hittades för " + sökord;', fixWhy: "textContent visar alltid text som text. Behöver du bygga HTML: escapa <, >, &, \" och ' först." },
    { t: "Gästboken", m: "Gästboken sparar kommentarer och visar dem för alla. Skriv en kommentar som kör din kod.",
      code: 'lista.innerHTML += "<li><b>" + namn + "</b>: " + text + "</li>";',
      h: ["Både namnet och kommentaren hamnar i HTML precis som du skrev dem.", "Prova <code>&lt;script&gt;alert(1)&lt;/script&gt;</code>. Den syns inte, men körs inte heller, eftersom innerHTML aldrig kör script-taggar.", "Skriv <code>&lt;img src=x onerror=win()&gt;</code> som kommentar."],
      kind: "Lagrad XSS", why: "Attacken sparas och körs för varje besökare som öppnar sidan, utan att de behöver klicka på något. Därför räknas lagrad XSS som den farligaste sorten.",
      fix: 'const li = document.createElement("li");\nli.append(Object.assign(document.createElement("b"), { textContent: namn }), ": " + text);\nlista.append(li);', fixWhy: "Bygg elementen med DOM-metoder och textContent. Om användare ska få skriva HTML, rensa den med ett beprövat bibliotek som DOMPurify." },
    { t: "Filtret", m: "Utvecklaren har lärt sig av gästboken och lagt till ett filter som tar bort <script> och onerror. Ta dig förbi filtret.",
      code: 'text = text.replace(/<script>/g, "").replace(/onerror/g, "");\nruta.innerHTML = text;',
      h: ["Filtret letar efter exakt de orden, med små bokstäver.", "HTML bryr sig inte om stora och små bokstäver i attributnamn. Och det finns många fler händelser än onerror.", "<code>&lt;img src=x OnError=win()&gt;</code> eller <code>&lt;svg onload=win()&gt;</code>"],
      kind: "Svartlista som går att kringgå", why: "Att försöka ta bort farliga ord fungerar nästan aldrig. Det finns hundratals sätt att köra kod i HTML (onload, onfocus, onmouseover, javascript:-länkar …), och webbläsare är förlåtande med stavning och skiftläge.",
      fix: "ruta.textContent = text;", fixWhy: "Escapa allt i stället för att leta efter farliga ord. Behövs HTML, tillåt bara en kort lista med säkra taggar med ett bibliotek som DOMPurify." },
    { t: "Attributet", m: "Profilsidan lägger ditt namn i ett textfält. Tecknen < och > tas bort, men något annat glömdes.",
      code: 'const säkert = namn.replace(/[<>]/g, "");\nprofil.innerHTML = \'<label>Namn <input value="\' + säkert + \'"></label>\';',
      h: ["Namnet hamnar inuti ett attribut, mellan två citattecken.", "Ett citattecken avslutar attributet. Det du skriver efter blir nya attribut på samma input.", "Spara namnet <code>\" onfocus=\"win()</code> och klicka sedan i textfältet."],
      kind: "XSS i ett attribut", why: "Vilka tecken som är farliga beror på var texten hamnar. Inuti ett attribut räcker ett citattecken för att ta sig ut, även utan < och >.",
      fix: 'const input = document.createElement("input");\ninput.value = namn; // en egenskap, aldrig HTML', fixWhy: "Sätt värden via DOM-egenskaper. Bygger du HTML-strängar måste du escapa \" och ' också, inte bara < och >." },
    { t: "Länken", m: "Du kan ange din hemsida och få en länk på profilen. Alla tecken som kan bryta sig ur HTML escapas korrekt. Kan du ändå köra kod? Du behöver klicka på länken.",
      code: 'profil.innerHTML = \'<a href="\' + escapeHtml(adress) + \'">Min hemsida</a>\';',
      h: ["Escapingen stoppar nya taggar och attribut. Men vad får stå i href?", "En länk kan ha andra protokoll än https:.", "Spara <code>javascript:win()</code> som hemsida och klicka på länken."],
      kind: "Farligt protokoll i en länk", why: "Escaping skyddar inte innehållet i en adress. Länkar som börjar med javascript: kör kod när någon klickar på dem.",
      fix: 'const u = new URL(adress);\nif (u.protocol === "https:" || u.protocol === "http:") länk.href = u.href;', fixWhy: "Tillåt bara kända protokoll, och kontrollera dem med new URL() i stället för med egna textjämförelser." },
    { t: "Adressfältet", m: "Sidan hälsar välkommen med namnet i adressen (?namn=Kim). Ändra adressen i appens adressfält så att din kod körs.",
      code: 'const namn = new URLSearchParams(location.search).get("namn");\nhälsning.innerHTML = "Välkommen, " + namn + "!";',
      h: ["Allt efter namn= hamnar på sidan som HTML.", "Du behöver inte koda om tecknen. Webbläsaren gör det åt dig.", "Skriv <code>namn=&lt;img src=x onerror=win()&gt;</code> i adressfältet och tryck Gå."],
      kind: "DOM-baserad XSS", why: "Attacken sker helt i webbläsaren. Servern ser den kanske aldrig, särskilt om den ligger efter # i adressen, så serverns filter hjälper inte.",
      fix: 'hälsning.textContent = "Välkommen, " + namn + "!";', fixWhy: "Samma regel som överallt: text in via textContent. Verktyg som Trusted Types i webbläsaren kan stoppa innerHTML med osäker text helt." }
  ],
  en: [
    { t: "The search box", m: "The search box shows what you searched for. Make the page run your own code.",
      code: 'result.innerHTML = "No recipes found for <b>" + term + "</b>";',
      h: ["innerHTML treats the text as HTML. What happens if you search for <code>&lt;i&gt;italic&lt;/i&gt;</code>?", "A <code>&lt;script&gt;</code> tag does not run when inserted with innerHTML. But an image that cannot load fires its <code>onerror</code>.", "Search for <code>&lt;img src=x onerror=win()&gt;</code>"],
      kind: "Reflected XSS", why: "What you send in is shown straight on the page as HTML. On a real site the attacker can put the attack in a link (for example ?q=…) and trick someone into clicking. The script then runs as if it came from the site and can read the page, take over the login or submit forms in the victim's name.",
      fix: 'result.textContent = "No recipes found for " + term;', fixWhy: "textContent always shows text as text. If you must build HTML, escape <, >, &, \" and ' first." },
    { t: "The guestbook", m: "The guestbook stores comments and shows them to everyone. Write a comment that runs your code.",
      code: 'list.innerHTML += "<li><b>" + name + "</b>: " + text + "</li>";',
      h: ["Both the name and the comment end up in HTML exactly as you wrote them.", "Try <code>&lt;script&gt;alert(1)&lt;/script&gt;</code>. It does not show, but it does not run either, because innerHTML never runs script tags.", "Write <code>&lt;img src=x onerror=win()&gt;</code> as a comment."],
      kind: "Stored XSS", why: "The attack is saved and runs for every visitor who opens the page, without them clicking anything. That is why stored XSS counts as the most dangerous kind.",
      fix: 'const li = document.createElement("li");\nli.append(Object.assign(document.createElement("b"), { textContent: name }), ": " + text);\nlist.append(li);', fixWhy: "Build elements with DOM methods and textContent. If users may write HTML, clean it with a proven library such as DOMPurify." },
    { t: "The filter", m: "The developer learnt from the guestbook and added a filter that removes <script> and onerror. Get past the filter.",
      code: 'text = text.replace(/<script>/g, "").replace(/onerror/g, "");\nbox.innerHTML = text;',
      h: ["The filter looks for exactly those words, in lower case.", "HTML does not care about upper and lower case in attribute names. And there are many more events than onerror.", "<code>&lt;img src=x OnError=win()&gt;</code> or <code>&lt;svg onload=win()&gt;</code>"],
      kind: "A blocklist that can be bypassed", why: "Trying to remove dangerous words almost never works. There are hundreds of ways to run code in HTML (onload, onfocus, onmouseover, javascript: links …), and browsers are forgiving about spelling and case.",
      fix: "box.textContent = text;", fixWhy: "Escape everything instead of looking for dangerous words. If HTML is needed, allow only a short list of safe tags with a library such as DOMPurify." },
    { t: "The attribute", m: "The profile page puts your name in a text field. The characters < and > are removed, but something else was forgotten.",
      code: 'const safe = name.replace(/[<>]/g, "");\nprofile.innerHTML = \'<label>Name <input value="\' + safe + \'"></label>\';',
      h: ["The name ends up inside an attribute, between two quotes.", "A quote ends the attribute. What you write after it becomes new attributes on the same input.", "Save the name <code>\" onfocus=\"win()</code> and then click in the text field."],
      kind: "XSS in an attribute", why: "Which characters are dangerous depends on where the text ends up. Inside an attribute a quote is enough to get out, even without < and >.",
      fix: 'const input = document.createElement("input");\ninput.value = name; // a property, never HTML', fixWhy: "Set values through DOM properties. If you build HTML strings you must escape \" and ' too, not only < and >." },
    { t: "The link", m: "You can enter your website and get a link on your profile. Every character that could break out of the HTML is escaped correctly. Can you still run code? You need to click the link.",
      code: 'profile.innerHTML = \'<a href="\' + escapeHtml(address) + \'">My website</a>\';',
      h: ["The escaping stops new tags and attributes. But what may go in href?", "A link can use other protocols than https:.", "Save <code>javascript:win()</code> as your website and click the link."],
      kind: "Dangerous protocol in a link", why: "Escaping does not protect what goes inside an address. Links starting with javascript: run code when someone clicks them.",
      fix: 'const u = new URL(address);\nif (u.protocol === "https:" || u.protocol === "http:") link.href = u.href;', fixWhy: "Allow only known protocols, and check them with new URL() rather than your own string comparisons." },
    { t: "The address bar", m: "The page welcomes you with the name in the address (?name=Kim). Change the address in the app's address bar so your code runs.",
      code: 'const name = new URLSearchParams(location.search).get("name");\ngreeting.innerHTML = "Welcome, " + name + "!";',
      h: ["Everything after name= ends up on the page as HTML.", "You do not need to encode the characters. The browser does it for you.", "Type <code>name=&lt;img src=x onerror=win()&gt;</code> in the address bar and press Go."],
      kind: "DOM-based XSS", why: "The attack happens entirely in the browser. The server may never see it, especially if it is after # in the address, so server-side filters do not help.",
      fix: 'greeting.textContent = "Welcome, " + name + "!";', fixWhy: "The same rule everywhere: text goes in through textContent. Browser features such as Trusted Types can block innerHTML with unsafe text entirely." }
  ]
};
const D = {
  sv: { title: "XSS-labbet", h: "XSS-labbet", back: "← Alla sidor", h1: "XSS-labbet",
    lead: "Cross-site scripting (XSS) är ett av de vanligaste säkerhetshålen på webben: en angripare får en webbplats att köra sin egen JavaScript-kod hos besökarna. Här får du själv hitta hålen i en låtsasapp, och se hur de täpps till.",
    sandbox: "🔒 Appen körs i en avskild sandlåda (en iframe utan tillgång till den här sajten, dina kakor eller lagrad data). Koden du skriver kan inte nå något utanför labbet. Testa bara på system du har tillåtelse att testa.",
    lvH: "Nivåer", lvBtn: "{n}. {t}", progress: "{n} av 6 klarade", goal: "Mål: få appen att köra funktionen win(), eller det klassiska alert(1).",
    codeH: "Koden i appen", hint: "Ledtråd {n}", reload: "↻ Ladda om appen", labA: "Övningsappen", modeV: "⚠️ Sårbar version", modeS: "🔒 Säker version",
    won: "🎉 Det fungerade! Din kod kördes i appen.", kind: "Typ av hål:", fixH: "Så täpps hålet till", trySafe: "Prova samma attack mot den säkra versionen", backVuln: "Tillbaka till den sårbara versionen", next: "Nästa nivå →",
    safeTest: "Nu körs den säkra versionen. Den visar din kod som vanlig text, och sidans säkerhetsregel (CSP) stoppar dessutom inbyggda skript. Prova samma sak igen: ingenting ska hända.", safeWon: "Oväntat: koden kördes även i den säkra versionen.",
    defH: "Så skyddar man sig",
    d1: "<b>Text in som text.</b> Använd textContent och DOM-egenskaper. Escapa efter sammanhang när du bygger HTML.", d2: "<b>Rensa HTML</b> som användare får skriva med ett beprövat bibliotek, till exempel DOMPurify. Skriv inga egna filter.",
    d3: "<b>Kontrollera adresser</b> med new URL() och tillåt bara http: och https:.", d4: "<b>Content Security Policy</b> utan 'unsafe-inline' stoppar inbyggda skript och onerror-attribut även om ett hål finns.",
    d5: "<b>Begränsa skadan:</b> HttpOnly-kakor kan inte läsas av skript, och ramverk som React och Vue escapar automatiskt, utom i dangerouslySetInnerHTML och v-html.",
    defNote: "Den här sajten har en sådan säkerhetsregel (CSP) på varje sida. Därför körs labbet i en separat fil som saknar regeln med avsikt." },
  en: { title: "XSS lab", h: "XSS lab", back: "← All sites", h1: "XSS lab",
    lead: "Cross-site scripting (XSS) is one of the most common security holes on the web: an attacker makes a website run their own JavaScript for its visitors. Here you find the holes in a practice app yourself, and see how they are fixed.",
    sandbox: "🔒 The app runs in an isolated sandbox (an iframe with no access to this site, your cookies or stored data). The code you write cannot reach anything outside the lab. Only test systems you have permission to test.",
    lvH: "Levels", lvBtn: "{n}. {t}", progress: "{n} of 6 solved", goal: "Goal: make the app run the function win(), or the classic alert(1).",
    codeH: "The code in the app", hint: "Hint {n}", reload: "↻ Reload the app", labA: "The practice app", modeV: "⚠️ Vulnerable version", modeS: "🔒 Safe version",
    won: "🎉 It worked! Your code ran in the app.", kind: "Kind of hole:", fixH: "How the hole is fixed", trySafe: "Try the same attack on the safe version", backVuln: "Back to the vulnerable version", next: "Next level →",
    safeTest: "The safe version is running now. It shows your code as plain text, and the page's security rule (CSP) also blocks inline scripts. Try the same thing again: nothing should happen.", safeWon: "Unexpected: the code also ran in the safe version.",
    defH: "How to protect yourself",
    d1: "<b>Put text in as text.</b> Use textContent and DOM properties. Escape for the context when you build HTML.", d2: "<b>Clean HTML</b> that users may write with a proven library such as DOMPurify. Do not write your own filters.",
    d3: "<b>Check addresses</b> with new URL() and allow only http: and https:.", d4: "<b>A Content Security Policy</b> without 'unsafe-inline' blocks inline scripts and onerror attributes even if a hole exists.",
    d5: "<b>Limit the damage:</b> HttpOnly cookies cannot be read by scripts, and frameworks like React and Vue escape automatically, except in dangerouslySetInnerHTML and v-html.",
    defNote: "This site has such a security rule (CSP) on every page. That is why the lab runs in a separate file that lacks the rule on purpose." }
};
let loads = 0, level = 1, safe = false, solved = new Set(KIT.store.get("xss:solved", []));
const lv = () => L[KIT.lang === "en" ? "en" : "sv"][level - 1];
function levelsBar() {
  $("#levels").innerHTML = L[KIT.lang === "en" ? "en" : "sv"].map((x, i) => `<button type="button" data-l="${i + 1}" aria-pressed="${i + 1 === level}">${E(t("lvBtn", { n: i + 1, t: x.t }))}${solved.has(i + 1) ? ' <span class="done" aria-label="✓">✓</span>' : ""}</button>`).join("");
  $("#progress").textContent = t("progress", { n: solved.size });
}
function loadLab() {
  const f = $("#lab"); f.src = `${safe ? "lab-safe.html" : "lab.html"}?r=${++loads}#${level}-${KIT.lang === "en" ? "en" : "sv"}`; // the query forces a fresh document even when only the level changes
  $("#labMode").textContent = safe ? t("modeS") : t("modeV");
}
function show(keepResult) {
  const x = lv();
  $("#lvTitle").textContent = `${level}. ${x.t}`; $("#lvMission").textContent = x.m; $("#lvCode").textContent = x.code;
  $("#hints").innerHTML = x.h.map((h, i) => `<details><summary>${E(t("hint", { n: i + 1 }))}</summary><p>${h}</p></details>`).join("");
  levelsBar(); if (!keepResult) { $("#result").hidden = true; safe = false; } loadLab();
}
function win() {
  const x = lv(), r = $("#result");
  if (safe) { r.className = "result"; r.innerHTML = `<p>${E(t("safeWon"))}</p>`; r.hidden = false; return; }
  solved.add(level); KIT.store.set("xss:solved", [...solved]); levelsBar();
  r.className = "result"; r.hidden = false;
  r.innerHTML = `<h3>${E(t("won"))}</h3><p><b>${E(t("kind"))}</b> ${E(x.kind)}. ${E(x.why)}</p><h4>${E(t("fixH"))}</h4><pre class="code">${E(x.fix)}</pre><p>${E(x.fixWhy)}</p>
    <div class="row"><button type="button" id="trySafe">${E(t("trySafe"))}</button>${level < 6 ? `<button type="button" class="primary" id="nextLv">${E(t("next"))}</button>` : ""}</div>`;
  $("#trySafe").addEventListener("click", () => { safe = true; loadLab(); r.className = "result safe-test"; r.innerHTML = `<p>${E(t("safeTest"))}</p><div class="row"><button type="button" id="backV">${E(t("backVuln"))}</button></div>`; $("#backV").addEventListener("click", () => { safe = false; loadLab(); r.hidden = true; }); });
  const n = $("#nextLv"); if (n) n.addEventListener("click", () => { level++; show(); $("#lvTitle").scrollIntoView({ block: "nearest" }); });
}
window.addEventListener("message", e => {
  if (e.source !== $("#lab").contentWindow || !e.data || e.data.xssLab !== "win" || e.data.level !== level) return;
  win();
});
$("#levels").addEventListener("click", e => { const b = e.target.closest("[data-l]"); if (!b) return; level = +b.dataset.l; show(); });
$("#reload").addEventListener("click", loadLab);
KIT.i18n(D, () => show());
