/* Skärmläsarsimulatorn: renders pasted HTML in a sandboxed frame (no scripts), builds a simplified accessibility tree
   (role, accessible name, states) and reads it out in browse-mode order with speechSynthesis, plus quick-navigation lists and problems. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Skärmläsarsimulatorn", h: "Skärmläsarsimulatorn", back: "← Alla sidor", h1: "Skärmläsarsimulatorn",
    lead: "Blinda och många synsvaga använder en skärmläsare som läser upp webbsidor. Den ser inte färger eller layout, bara koden: rubriker, länktexter, knappar, etiketter och alt-texter. Klistra in HTML och se vad den får fram.",
    exL: "Exempel:", exBad: "Krånglig kafésida", exGood: "Samma sida, rättad", exForm: "Formulär och tabell",
    srcH: "Din HTML", safe: "Koden körs aldrig. Skript tas bort, och sidan visas i en låst ram som inte får köra skript eller skicka formulär.",
    prevH: "Så ser den ut", prevA: "Förhandsvisning av din HTML", srH: "Så hör en skärmläsare den", outA: "Uppläsning, använd piltangenterna",
    prevItem: "⏮ Föregående", play: "▶ Läs upp", stop: "⏸ Stoppa", nextItem: "Nästa ⏭", rateL: "Hastighet",
    keys: "Klicka i listan och använd tangenterna som i en skärmläsare: ↓ ↑ nästa och föregående, H rubrik, K länk, F formulärfält, B knapp, D landmärke. Skift går bakåt. Mellanslag läser upp.",
    noVoice: "Webbläsaren har ingen svensk röst, så texten visas bara.", voiceOk: "Röst: {v}", noSpeech: "Webbläsaren saknar talsyntes, så texten visas bara.",
    tab: { all: "Uppläsning", head: "Rubriker", land: "Landmärken", link: "Länkar", form: "Formulärfält", tab: "Tabbordning", prob: "Problem" },
    none: { head: "Inga rubriker. En skärmläsaranvändare kan inte hoppa mellan avsnitt.", land: "Inga landmärken. Lägg till header, nav, main och footer.", link: "Inga länkar.", form: "Inga formulärfält.", tab: "Inget går att nå med Tab-tangenten.", prob: "✅ Inga problem hittades.", all: "Sidan är tom." },
    r: { link: "länk", button: "knapp", img: "bild", textbox: "redigerbar text", searchbox: "sökfält", spinbutton: "rotationsfält", checkbox: "kryssruta", radio: "alternativknapp", combobox: "kombinationsruta", listbox: "listruta", slider: "skjutreglage", list: "lista med {n} objekt", table: "tabell med {r} rader och {c} kolumner", navigation: "navigering", main: "huvudinnehåll", banner: "sidhuvud", contentinfo: "sidfot", complementary: "kompletterande", region: "region", form: "formulär", search: "sök", group: "grupp", dialog: "dialogruta", heading: "rubrik nivå {n}", summary: "utfällbar", separator: "avskiljare", progressbar: "förloppsindikator", tab: "flik", tablist: "flikar", menu: "meny", menuitem: "menyval", option: "alternativ", landmark: "landmärke", clickable: "klickbar" },
    s: { checked: "markerad", unchecked: "inte markerad", required: "obligatorisk", disabled: "inte tillgänglig", expanded: "expanderad", collapsed: "komprimerad", pressed: "nedtryckt", invalid: "ogiltig", empty: "tomt", current: "aktuell", multiline: "flera rader", readonly: "skrivskyddad", selected: "vald" },
    howH: "Om skärmläsare",
    how1: "De vanligaste skärmläsarna är NVDA och JAWS på Windows, VoiceOver på Mac och iPhone och TalkBack på Android. De läser sidan uppifrån och ned, men de flesta användare hoppar mellan rubriker, landmärken och länkar för att hitta rätt.",
    how2: "Därför betyder rätt kod så mycket. En div som ser ut som en knapp går inte att nå med tangentbordet och läses inte som knapp. En länk som heter ”Klicka här” säger ingenting när den läses utan sitt sammanhang.",
    how3: "Simulatorn räknar ut roll, namn och tillstånd ungefär som webbläsarens tillgänglighetsträd och läser upp dem med webbläsarens talsyntes. Riktiga skärmläsare säger saker på lite olika sätt och har många fler funktioner, så se det här som en förenkling.",
    how4: "Bästa testet är att prova själv: starta NVDA (gratis) eller VoiceOver (Cmd+F5 på Mac) och navigera din sida med tangentbordet.",
    noName: "(namnlös)", submit: "Skicka", reset: "Återställ", bullet: "punkt", endOf: "slut på {x}",
    p: {
      imgNoAlt: ["fel", "Bild utan alt-text", "Skärmläsaren läser filnamnet ”{x}”. Beskriv bilden i alt, eller skriv alt=\"\" om den bara är dekoration."],
      imgBadAlt: ["varning", "Alt-texten säger inget", "”{x}” beskriver inte vad bilden visar."],
      linkNoName: ["fel", "Länk utan namn", "Länken innehåller bara en bild utan alt-text eller är tom. Den läses som ”länk” utan namn."],
      linkVague: ["varning", "Länktext som inte säger vart den går", "”{x}” säger ingenting när länkarna listas för sig. Skriv vad länken leder till."],
      btnNoName: ["fel", "Knapp utan namn", "Knappen har bara en ikon utan alt-text. Ge den en text, aria-label eller alt på bilden."],
      fieldNoLabel: ["fel", "Formulärfält utan etikett", "Fältet läses bara som ”{x}”. Koppla en label med for och id."],
      fieldPlaceholder: ["varning", "Bara platshållartext", "”{x}” försvinner när man skriver och läses inte alltid upp. Använd en label."],
      fakeButton: ["fel", "Klickbart element som inte är en knapp", "”{x}” reagerar på klick men går inte att nå med Tab och läses inte som knapp. Använd <button>."],
      fakeHeading: ["varning", "Ser ut som en rubrik men är det inte", "”{x}” är stor och fet text men är inte märkt som rubrik, så den går inte att hoppa till."],
      noH1: ["varning", "Ingen h1", "Sidan saknar en huvudrubrik."],
      manyH1: ["varning", "Flera h1", "Sidan har {x} huvudrubriker. Oftast räcker en."],
      skip: ["varning", "Rubriknivå hoppas över", "Efter en h{a} kommer en h{b}. Använd nivåerna i ordning."],
      noMain: ["varning", "Inget huvudinnehåll", "Sidan saknar <main>, så det går inte att hoppa direkt till innehållet."],
      tabindex: ["varning", "tabindex större än 0", "Det ändrar tabbordningen så att den inte följer sidan."],
      hiddenFocus: ["fel", "Dold för skärmläsare men går att tabba till", "”{x}” har aria-hidden men kan få fokus. Användaren hamnar på något som inte läses upp."],
      tableNoTh: ["varning", "Tabell utan rubrikceller", "Använd <th> så att varje cell läses med sin kolumnrubrik."],
      dupId: ["varning", "Samma id flera gånger", "id=\"{x}\" finns flera gånger, så etiketter och aria-hänvisningar kan peka fel."],
      noLang: ["varning", "Språket anges inte", "<html> saknar lang, så skärmläsaren kan läsa texten med fel röst och uttal."]
    } },
  en: { title: "Screen reader simulator", h: "Screen reader simulator", back: "← All sites", h1: "Screen reader simulator",
    lead: "Blind and many partially sighted people use a screen reader that reads web pages aloud. It does not see colours or layout, only the code: headings, link texts, buttons, labels and alt texts. Paste HTML and see what it gets.",
    exL: "Examples:", exBad: "Awkward café page", exGood: "The same page, fixed", exForm: "Form and table",
    srcH: "Your HTML", safe: "The code is never run. Scripts are removed, and the page is shown in a locked frame that may not run scripts or submit forms.",
    prevH: "How it looks", prevA: "Preview of your HTML", srH: "How a screen reader hears it", outA: "Speech output, use the arrow keys",
    prevItem: "⏮ Previous", play: "▶ Read aloud", stop: "⏸ Stop", nextItem: "Next ⏭", rateL: "Speed",
    keys: "Click in the list and use the keys as in a screen reader: ↓ ↑ next and previous, H heading, K link, F form field, B button, D landmark. Shift goes back. Space reads aloud.",
    noVoice: "The browser has no English voice, so the text is only shown.", voiceOk: "Voice: {v}", noSpeech: "The browser has no speech synthesis, so the text is only shown.",
    tab: { all: "Speech", head: "Headings", land: "Landmarks", link: "Links", form: "Form fields", tab: "Tab order", prob: "Problems" },
    none: { head: "No headings. A screen reader user cannot jump between sections.", land: "No landmarks. Add header, nav, main and footer.", link: "No links.", form: "No form fields.", tab: "Nothing can be reached with the Tab key.", prob: "✅ No problems found.", all: "The page is empty." },
    r: { link: "link", button: "button", img: "graphic", textbox: "edit text", searchbox: "search field", spinbutton: "spin button", checkbox: "check box", radio: "radio button", combobox: "combo box", listbox: "list box", slider: "slider", list: "list with {n} items", table: "table with {r} rows and {c} columns", navigation: "navigation", main: "main", banner: "banner", contentinfo: "content info", complementary: "complementary", region: "region", form: "form", search: "search", group: "grouping", dialog: "dialog", heading: "heading level {n}", summary: "disclosure", separator: "separator", progressbar: "progress bar", tab: "tab", tablist: "tab list", menu: "menu", menuitem: "menu item", option: "option", landmark: "landmark", clickable: "clickable" },
    s: { checked: "checked", unchecked: "not checked", required: "required", disabled: "unavailable", expanded: "expanded", collapsed: "collapsed", pressed: "pressed", invalid: "invalid", empty: "blank", current: "current", multiline: "multi line", readonly: "read only", selected: "selected" },
    howH: "About screen readers",
    how1: "The most common screen readers are NVDA and JAWS on Windows, VoiceOver on Mac and iPhone and TalkBack on Android. They read the page from top to bottom, but most users jump between headings, landmarks and links to find their way.",
    how2: "That is why the right code matters so much. A div that looks like a button cannot be reached with the keyboard and is not read as a button. A link called “Click here” says nothing when read out of context.",
    how3: "The simulator works out role, name and state roughly like the browser's accessibility tree and reads them with the browser's speech synthesis. Real screen readers say things in slightly different ways and have many more features, so treat this as a simplification.",
    how4: "The best test is to try it yourself: start NVDA (free) or VoiceOver (Cmd+F5 on a Mac) and navigate your page with the keyboard.",
    noName: "(unnamed)", submit: "Submit", reset: "Reset", bullet: "bullet", endOf: "end of {x}",
    p: {
      imgNoAlt: ["error", "Image without alt text", "The screen reader reads the file name “{x}”. Describe the image in alt, or write alt=\"\" if it is only decoration."],
      imgBadAlt: ["warning", "The alt text says nothing", "“{x}” does not describe what the image shows."],
      linkNoName: ["error", "Link without a name", "The link only contains an image without alt text or is empty. It is read as “link” with no name."],
      linkVague: ["warning", "Link text that does not say where it goes", "“{x}” says nothing when links are listed on their own. Write what the link leads to."],
      btnNoName: ["error", "Button without a name", "The button only has an icon without alt text. Give it text, aria-label or alt on the image."],
      fieldNoLabel: ["error", "Form field without a label", "The field is only read as “{x}”. Connect a label with for and id."],
      fieldPlaceholder: ["warning", "Only placeholder text", "“{x}” disappears when you type and is not always read. Use a label."],
      fakeButton: ["error", "Clickable element that is not a button", "“{x}” reacts to clicks but cannot be reached with Tab and is not read as a button. Use <button>."],
      fakeHeading: ["warning", "Looks like a heading but is not one", "“{x}” is large bold text but not marked as a heading, so you cannot jump to it."],
      noH1: ["warning", "No h1", "The page has no main heading."],
      manyH1: ["warning", "Several h1", "The page has {x} main headings. Usually one is enough."],
      skip: ["warning", "Heading level skipped", "An h{a} is followed by an h{b}. Use the levels in order."],
      noMain: ["warning", "No main content", "The page has no <main>, so you cannot jump straight to the content."],
      tabindex: ["warning", "tabindex greater than 0", "It changes the tab order so it no longer follows the page."],
      hiddenFocus: ["error", "Hidden from screen readers but focusable", "“{x}” has aria-hidden but can get focus. The user lands on something that is not read."],
      tableNoTh: ["warning", "Table without header cells", "Use <th> so each cell is read with its column header."],
      dupId: ["warning", "The same id more than once", "id=\"{x}\" appears several times, so labels and aria references can point wrong."],
      noLang: ["warning", "The language is not set", "<html> has no lang, so the screen reader may use the wrong voice and pronunciation."]
    } }
};

/* ---------- examples ---------- */
const EX = {
  sv: {
    bad: `<div class="top" style="display:flex;justify-content:space-between;align-items:center;background:#fdf6e9;padding:10px">
  <img src="logo.svg">
  <div><span onclick="visa('meny')" style="margin:0 8px;color:#2b5fab;cursor:pointer">Meny</span>
  <span onclick="visa('boka')" style="color:#2b5fab;cursor:pointer">Boka bord</span></div>
</div>
<div style="font-size:28px;font-weight:bold;margin:16px 0 4px">Välkommen till Kafé Solsidan</div>
<p>Vi har öppet alla dagar 8–18. <a href="/meny">Klicka här</a> för att se menyn.</p>
<h4>Veckans bulle</h4>
<img src="bulle.svg">
<p>Kardemummabulle med apelsinskal. <a href="/bulle">Läs mer</a></p>
<div onclick="boka()" style="display:inline-block;background:#2b5fab;color:#fff;padding:8px 16px;border-radius:6px">Boka</div>
<p><input type="text" placeholder="Din e-post"> <button><img src="skicka.svg"></button></p>`,
    good: `<header style="display:flex;justify-content:space-between;align-items:center;background:#fdf6e9;padding:10px">
  <a href="/"><img src="logo.svg" alt="Kafé Solsidan, startsidan"></a>
  <nav aria-label="Huvudmeny"><ul style="display:flex;gap:16px;list-style:none;margin:0;padding:0">
    <li><a href="/meny">Meny</a></li><li><a href="/boka">Boka bord</a></li></ul></nav>
</header>
<main>
  <h1 style="font-size:28px;margin:16px 0 4px">Välkommen till Kafé Solsidan</h1>
  <p>Vi har öppet alla dagar 8–18. <a href="/meny">Se hela menyn</a>.</p>
  <h2>Veckans bulle</h2>
  <img src="bulle.svg" alt="Kardemummabulle med pärlsocker på ett blått fat">
  <p>Kardemummabulle med apelsinskal. <a href="/bulle">Läs mer om veckans bulle</a></p>
  <button type="button" style="background:#2b5fab;color:#fff;padding:8px 16px;border:0;border-radius:6px">Boka bord</button>
  <form aria-label="Nyhetsbrev" style="margin-top:12px">
    <label for="mail">Din e-post</label> <input id="mail" type="email" autocomplete="email" required>
    <button><img src="skicka.svg" alt="Prenumerera"></button>
  </form>
</main>
<footer><p>Kafé Solsidan · Storgatan 1</p></footer>`,
    form: `<main>
<h1>Anmälan till bakkurs</h1>
<form>
  <p><label for="namn">Namn</label><br><input id="namn" required></p>
  <p><label for="tel">Telefon</label><br><input id="tel" type="tel" aria-describedby="telHint"> <small id="telHint">Vi ringer bara om kursen ställs in.</small></p>
  <fieldset><legend>Vilken kurs?</legend>
    <label><input type="radio" name="kurs" checked> Bullar</label>
    <label><input type="radio" name="kurs"> Surdeg</label>
  </fieldset>
  <p><input type="checkbox" id="villkor"> Jag godkänner villkoren</p>
  <p><select><option>Lördag</option><option>Söndag</option></select></p>
  <button>Skicka anmälan</button>
</form>
<h2>Kursdagar</h2>
<table border="1" style="border-collapse:collapse">
  <tr><th>Kurs</th><th>Dag</th><th>Pris</th></tr>
  <tr><td>Bullar</td><td>Lördag</td><td>450 kr</td></tr>
  <tr><td>Surdeg</td><td>Söndag</td><td>550 kr</td></tr>
</table>
</main>`
  },
  en: {
    bad: `<div class="top" style="display:flex;justify-content:space-between;align-items:center;background:#fdf6e9;padding:10px">
  <img src="logo.svg">
  <div><span onclick="show('menu')" style="margin:0 8px;color:#2b5fab;cursor:pointer">Menu</span>
  <span onclick="show('book')" style="color:#2b5fab;cursor:pointer">Book a table</span></div>
</div>
<div style="font-size:28px;font-weight:bold;margin:16px 0 4px">Welcome to Café Solsidan</div>
<p>We are open every day 8–18. <a href="/menu">Click here</a> to see the menu.</p>
<h4>Bun of the week</h4>
<img src="bulle.svg">
<p>Cardamom bun with orange peel. <a href="/bun">Read more</a></p>
<div onclick="book()" style="display:inline-block;background:#2b5fab;color:#fff;padding:8px 16px;border-radius:6px">Book</div>
<p><input type="text" placeholder="Your email"> <button><img src="skicka.svg"></button></p>`,
    good: `<header style="display:flex;justify-content:space-between;align-items:center;background:#fdf6e9;padding:10px">
  <a href="/"><img src="logo.svg" alt="Café Solsidan, home page"></a>
  <nav aria-label="Main menu"><ul style="display:flex;gap:16px;list-style:none;margin:0;padding:0">
    <li><a href="/menu">Menu</a></li><li><a href="/book">Book a table</a></li></ul></nav>
</header>
<main>
  <h1 style="font-size:28px;margin:16px 0 4px">Welcome to Café Solsidan</h1>
  <p>We are open every day 8–18. <a href="/menu">See the full menu</a>.</p>
  <h2>Bun of the week</h2>
  <img src="bulle.svg" alt="Cardamom bun with pearl sugar on a blue plate">
  <p>Cardamom bun with orange peel. <a href="/bun">Read more about the bun of the week</a></p>
  <button type="button" style="background:#2b5fab;color:#fff;padding:8px 16px;border:0;border-radius:6px">Book a table</button>
  <form aria-label="Newsletter" style="margin-top:12px">
    <label for="mail">Your email</label> <input id="mail" type="email" autocomplete="email" required>
    <button><img src="skicka.svg" alt="Subscribe"></button>
  </form>
</main>
<footer><p>Café Solsidan · Storgatan 1</p></footer>`,
    form: `<main>
<h1>Sign up for a baking class</h1>
<form>
  <p><label for="name">Name</label><br><input id="name" required></p>
  <p><label for="tel">Phone</label><br><input id="tel" type="tel" aria-describedby="telHint"> <small id="telHint">We only call if the class is cancelled.</small></p>
  <fieldset><legend>Which class?</legend>
    <label><input type="radio" name="class" checked> Buns</label>
    <label><input type="radio" name="class"> Sourdough</label>
  </fieldset>
  <p><input type="checkbox" id="terms"> I accept the terms</p>
  <p><select><option>Saturday</option><option>Sunday</option></select></p>
  <button>Send sign-up</button>
</form>
<h2>Class days</h2>
<table border="1" style="border-collapse:collapse">
  <tr><th>Class</th><th>Day</th><th>Price</th></tr>
  <tr><td>Buns</td><td>Saturday</td><td>450 SEK</td></tr>
  <tr><td>Sourdough</td><td>Sunday</td><td>550 SEK</td></tr>
</table>
</main>`
  }
};

/* ---------- sanitising and rendering in the locked frame ---------- */
const BASE_CSS = "body{font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;color:#1b1f27;background:#fff;margin:12px}img{max-width:100%}a{color:#2b5fab}.srs-hl{outline:3px solid #d6336c!important;outline-offset:2px;background:#ffe3ec!important}";
function sanitise(html) {
  // rename event-handler attributes before parsing, so the browser never even compiles them
  const pre = html.replace(/<[a-z][^>]*>/gi, tag => tag.replace(/(\s)on([a-z]+)(\s*=)/gi, "$1data-srs-on$2$3"));
  const doc = new DOMParser().parseFromString(pre, "text/html");
  doc.querySelectorAll("script,iframe,frame,object,embed,base,meta[http-equiv],link").forEach(n => n.remove());
  doc.querySelectorAll("*").forEach(el => {
    for (const a of [...el.attributes]) {
      const ev = /^(?:data-srs-)?on([a-z]+)$/i.exec(a.name);
      if (ev) { if (/^(click|mousedown|mouseup|pointerdown|pointerup|touchstart|keydown|keyup)$/i.test(ev[1])) el.setAttribute("data-srs-click", "1"); el.removeAttribute(a.name); }
      else if (/^(href|src|action|formaction|xlink:href)$/i.test(a.name) && /^\s*(javascript|vbscript|data:text\/html)/i.test(a.value)) el.setAttribute(a.name, "#");
    }
  });
  const hadLang = /<html[^>]*\slang\s*=/i.test(html), hasHtml = /<html[\s>]/i.test(html);
  const st = doc.createElement("style"); st.textContent = BASE_CSS; doc.head.prepend(st);
  if (!hasHtml) doc.documentElement.setAttribute("lang", KIT.lang); // a fragment: assume the page language
  return { html: "<!DOCTYPE html>" + doc.documentElement.outerHTML, noLang: hasHtml && !hadLang };
}

/* ---------- accessibility tree (simplified) ---------- */
const LANDMARK = new Set(["navigation", "main", "banner", "contentinfo", "complementary", "region", "form", "search"]);
const NAME_FROM_CONTENT = new Set(["button", "link", "heading", "cell", "columnheader", "rowheader", "option", "summary", "tab", "menuitem", "listitem"]);
const FIELD = new Set(["textbox", "searchbox", "spinbutton", "checkbox", "radio", "combobox", "listbox", "slider"]);
const ws = s => s.replace(/\s+/g, " ").trim();
let W = null; // frame window
function hidden(el) {
  if (el.hidden || el.getAttribute("aria-hidden") === "true") return true;
  const cs = W.getComputedStyle(el); return cs.display === "none" || cs.visibility === "hidden";
}
function role(el) {
  const r = (el.getAttribute("role") || "").trim().split(/\s+/)[0]; if (r && r !== "none" && r !== "presentation") return r;
  if (r === "none" || r === "presentation") return null;
  const tag = el.tagName.toLowerCase(), type = (el.getAttribute("type") || "text").toLowerCase();
  switch (tag) {
    case "a": case "area": return el.hasAttribute("href") ? "link" : null;
    case "button": return "button";
    case "input":
      if (type === "hidden") return null;
      if (["button", "submit", "reset", "image"].includes(type)) return "button";
      if (type === "checkbox") return "checkbox"; if (type === "radio") return "radio"; if (type === "range") return "slider";
      if (type === "number") return "spinbutton"; if (type === "search") return "searchbox"; return "textbox";
    case "textarea": return "textbox";
    case "select": return el.multiple || +el.size > 1 ? "listbox" : "combobox";
    case "img": return el.getAttribute("alt") === "" ? null : "img";
    case "svg": return el.getAttribute("aria-label") ? "img" : null;
    case "h1": case "h2": case "h3": case "h4": case "h5": case "h6": return "heading";
    case "ul": case "ol": return "list"; case "li": return "listitem";
    case "nav": return "navigation"; case "main": return "main"; case "aside": return "complementary"; case "search": return "search";
    case "header": return el.closest("article,aside,main,nav,section") ? null : "banner";
    case "footer": return el.closest("article,aside,main,nav,section") ? null : "contentinfo";
    case "section": return accName(el, true) ? "region" : null;
    case "form": return accName(el, true) ? "form" : null;
    case "table": return "table"; case "tr": return "row"; case "td": return "cell";
    case "th": return el.getAttribute("scope") === "row" ? "rowheader" : "columnheader";
    case "fieldset": return "group"; case "dialog": return "dialog"; case "summary": return "summary"; case "hr": return "separator"; case "progress": return "progressbar";
    case "option": return "option";
  }
  return null;
}
function textOf(node, depth = 0) {
  if (depth > 40) return "";
  if (node.nodeType === 3) return node.nodeValue;
  if (node.nodeType !== 1 || hidden(node)) return "";
  const el = node, tag = el.tagName.toLowerCase();
  if (tag === "script" || tag === "style") return "";
  if (el.getAttribute("aria-label")) return " " + el.getAttribute("aria-label") + " ";
  if (tag === "img") return " " + (el.getAttribute("alt") || "") + " ";
  if (tag === "input") { const ty = (el.type || "").toLowerCase(); if (["button", "submit", "reset"].includes(ty)) return " " + (el.value || "") + " "; if (ty === "image") return " " + (el.alt || "") + " "; return " " + (el.value || "") + " "; }
  if (tag === "select") return " " + (el.selectedOptions[0] ? el.selectedOptions[0].textContent : "") + " ";
  const block = W.getComputedStyle(el).display !== "inline";
  let s = ""; for (const c of el.childNodes) s += textOf(c, depth + 1);
  return block ? " " + s + " " : s;
}
function labelFor(el) {
  const d = el.ownerDocument; let s = "";
  if (el.id) d.querySelectorAll("label").forEach(l => { if (l.htmlFor === el.id) s += " " + textOf(l); });
  const wrap = el.closest("label"); if (wrap) { const c = wrap.cloneNode(true); c.querySelectorAll("input,select,textarea").forEach(x => x.remove()); s += " " + c.textContent; }
  return ws(s);
}
function accName(el, quiet) {
  const d = el.ownerDocument;
  const lb = el.getAttribute("aria-labelledby");
  if (lb) { const s = ws(lb.split(/\s+/).map(id => { const r = d.getElementById(id); return r ? textOf(r) : ""; }).join(" ")); if (s) return { name: s, from: "labelledby" }; }
  const al = ws(el.getAttribute("aria-label") || ""); if (al) return { name: al, from: "aria-label" };
  const tag = el.tagName.toLowerCase(), type = (el.getAttribute("type") || "").toLowerCase();
  if (quiet) return null;
  if (["input", "select", "textarea"].includes(tag)) {
    if (["submit", "reset", "button"].includes(type)) return { name: el.value || (type === "submit" ? t("submit") : type === "reset" ? t("reset") : ""), from: "value" };
    if (type === "image") return { name: el.alt || "", from: "alt" };
    const l = labelFor(el); if (l) return { name: l, from: "label" };
  }
  if (tag === "img" || tag === "area") { if (el.hasAttribute("alt")) return { name: ws(el.alt), from: "alt" }; }
  if (tag === "fieldset") { const lg = el.querySelector(":scope>legend"); if (lg) return { name: ws(textOf(lg)), from: "legend" }; }
  if (tag === "table") { const c = el.querySelector(":scope>caption"); if (c) return { name: ws(textOf(c)), from: "caption" }; }
  const r = role(el);
  if (NAME_FROM_CONTENT.has(r) || ["a", "button", "summary"].includes(tag)) { const s = ws(textOf(el)); if (s) return { name: s, from: "content" }; }
  if (el.title) return { name: ws(el.title), from: "title" };
  if ((tag === "input" || tag === "textarea") && el.placeholder) return { name: ws(el.placeholder), from: "placeholder" };
  if (tag === "img" && el.getAttribute("src")) return { name: el.getAttribute("src").split(/[/?#]/).filter(Boolean).pop() || "", from: "file" };
  return { name: "", from: "" };
}
function states(el, r) {
  const s = [], S = t("s"), tag = el.tagName.toLowerCase();
  if (r === "checkbox" || r === "radio") s.push(el.checked || el.getAttribute("aria-checked") === "true" ? S.checked : S.unchecked);
  if (el.getAttribute("aria-pressed") === "true") s.push(S.pressed);
  if (el.hasAttribute("aria-expanded")) s.push(el.getAttribute("aria-expanded") === "true" ? S.expanded : S.collapsed);
  if (tag === "summary") s.push(el.parentElement && el.parentElement.open ? S.expanded : S.collapsed);
  if (el.required || el.getAttribute("aria-required") === "true") s.push(S.required);
  if (el.disabled || el.getAttribute("aria-disabled") === "true") s.push(S.disabled);
  if (el.getAttribute("aria-invalid") === "true") s.push(S.invalid);
  if (el.readOnly && FIELD.has(r)) s.push(S.readonly);
  if (el.hasAttribute("aria-current") && el.getAttribute("aria-current") !== "false") s.push(S.current);
  if (tag === "textarea") s.push(S.multiline);
  if ((r === "textbox" || r === "searchbox" || r === "spinbutton") && !el.value) s.push(S.empty);
  if ((r === "textbox" || r === "searchbox" || r === "spinbutton") && el.value) s.push(el.value);
  if (r === "combobox" && el.selectedOptions && el.selectedOptions[0]) s.push(ws(el.selectedOptions[0].textContent));
  if (r === "slider") s.push(el.value);
  const desc = el.getAttribute("aria-describedby");
  if (desc) { const x = ws(desc.split(/\s+/).map(id => { const n = el.ownerDocument.getElementById(id); return n ? textOf(n) : ""; }).join(" ")); if (x) s.push(x); }
  return s;
}
function focusable(el) {
  if (el.disabled) return false;
  const ti = el.getAttribute("tabindex"); if (ti !== null && +ti < 0) return false;
  if (ti !== null) return true;
  const tag = el.tagName.toLowerCase();
  if ((tag === "a" || tag === "area") && el.hasAttribute("href")) return true;
  if (["button", "select", "textarea", "summary", "iframe"].includes(tag)) return true;
  if (tag === "input") return el.type !== "hidden";
  return el.isContentEditable;
}

const VAGUE = /^(klicka här|här|läs mer|mer|länk|klicka|click here|here|read more|more|link|click|this|this link|denna länk|info)$/i;
let items = [], probs = [], cur = 0, tabKind = "all";
function build(doc, noLang) {
  items = []; probs = [];
  const R = t("r"), push = o => { items.push(o); return o; };
  const prob = (k, el, x) => { const [sev, title, text] = t("p")[k]; probs.push({ k, sev, title, text: text.replace(/\{x\}/g, x ?? ""), el }); };
  let line = "", lineEl = null, bulletNext = false;
  const flush = () => { const s = ws(line); if (s) push({ kind: "text", name: (bulletNext ? "• " : "") + s, el: lineEl }); if (s) bulletNext = false; line = ""; lineEl = null; };
  const bodyFont = parseFloat(W.getComputedStyle(doc.body).fontSize) || 16;
  function walk(el) {
    for (const node of el.childNodes) {
      if (node.nodeType === 3) { if (node.nodeValue.trim()) { line += node.nodeValue; lineEl = lineEl || node.parentElement; } else line += " "; continue; }
      if (node.nodeType !== 1) continue;
      const n = node, tag = n.tagName.toLowerCase();
      if (["script", "style", "template", "noscript", "head"].includes(tag)) continue;
      if (hidden(n)) { if (n.getAttribute("aria-hidden") === "true" && (focusable(n) || n.querySelector("a[href],button,input,select,textarea,[tabindex]"))) { const f = focusable(n) ? n : n.querySelector("a[href],button,input,select,textarea,[tabindex]"); prob("hiddenFocus", f, ws(textOf(f)) || f.tagName.toLowerCase()); } continue; }
      const r = role(n), disp = W.getComputedStyle(n).display, block = disp !== "inline" && disp !== "inline-block" && disp !== "contents";
      if (n.getAttribute("tabindex") && +n.getAttribute("tabindex") > 0) prob("tabindex", n);
      // clickable div/span with no role and no focus: the classic fake button
      if (!r && n.hasAttribute("data-srs-click") && !focusable(n)) { flush(); const s = ws(textOf(n)); push({ kind: "role", role: "clickable", label: R.clickable, name: s, el: n, warn: true }); prob("fakeButton", n, s); continue; }
      // big bold text that is not a heading
      if (!r && block && n.children.length === 0 && ws(n.textContent)) { const cs = W.getComputedStyle(n); if (parseFloat(cs.fontSize) >= bodyFont * 1.35 && +cs.fontWeight >= 600) prob("fakeHeading", n, ws(n.textContent)); }
      if (r && (LANDMARK.has(r) || ["list", "table", "group", "dialog"].includes(r))) {
        flush(); const nm = accName(n) || { name: "" };
        let label;
        if (r === "list") label = R.list.replace("{n}", n.querySelectorAll(":scope>li").length);
        else if (r === "table") { const rows = n.querySelectorAll("tr"), cols = Math.max(0, ...[...rows].map(x => x.children.length)); label = R.table.replace("{r}", rows.length).replace("{c}", cols); if (!n.querySelector("th")) prob("tableNoTh", n); }
        else label = R[r] || r;
        push({ kind: "role", role: r, label, name: nm.name, el: n, landmark: LANDMARK.has(r) });
        if (r === "table") { tableCells(n); continue; }
        walk(n); flush();
        if (r === "list" || LANDMARK.has(r)) push({ kind: "end", name: t("endOf", { x: r === "list" ? label.split(" ")[0] : label }), el: n });
        continue;
      }
      if (r === "listitem") { flush(); bulletNext = true; walk(n); flush(); bulletNext = false; continue; }
      if (r && r !== "row" && r !== "cell" && r !== "columnheader" && r !== "rowheader" && r !== "option" && r !== "separator") {
        flush(); const nm = accName(n), st = states(n, r);
        const label = r === "heading" ? R.heading.replace("{n}", n.getAttribute("aria-level") || n.tagName[1] || 2) : (R[r] || r);
        const it = push({ kind: "role", role: r, label, name: nm.name, from: nm.from, states: st, el: n, level: r === "heading" ? +(n.getAttribute("aria-level") || n.tagName[1] || 2) : 0 });
        if (r === "img") { if (nm.from === "file") { prob("imgNoAlt", n, nm.name); it.warn = true; } else if (/^(bild|image|img|foto|photo|picture|grafik|logo|ikon|icon)$/i.test(nm.name) || /\.(png|jpe?g|gif|svg|webp)$/i.test(nm.name)) { prob("imgBadAlt", n, nm.name); it.warn = true; } }
        if (r === "link") { if (!nm.name) { prob("linkNoName", n); it.warn = true; } else if (VAGUE.test(nm.name)) { prob("linkVague", n, nm.name); it.warn = true; } }
        if (r === "button" && !nm.name) { prob("btnNoName", n); it.warn = true; }
        if (FIELD.has(r)) { if (!nm.name) { prob("fieldNoLabel", n, label); it.warn = true; } else if (nm.from === "placeholder") { prob("fieldPlaceholder", n, nm.name); it.warn = true; } }
        continue;
      }
      if (block) flush();
      walk(n);
      if (block) flush();
    }
  }
  function tableCells(tb) {
    const rows = [...tb.querySelectorAll("tr")], head = [];
    rows.forEach((tr, ri) => [...tr.children].forEach((c, ci) => {
      if (hidden(c)) return; const txt = ws(textOf(c)); if (!txt) return;
      if (c.tagName === "TH") { head[ci] = txt; push({ kind: "role", role: "columnheader", label: "", name: txt, el: c, cell: true }); }
      else push({ kind: "text", name: (head[ci] ? head[ci] + ": " : "") + txt, el: c, cell: true });
    }));
    push({ kind: "end", name: t("endOf", { x: t("r").table.split(" ")[0] }), el: tb });
  }
  walk(doc.body); flush();
  // document-level checks
  const hs = items.filter(i => i.role === "heading");
  const h1 = hs.filter(h => h.level === 1).length;
  if (!h1) prob("noH1", doc.body); else if (h1 > 1) prob("manyH1", hs.find(h => h.level === 1).el, h1);
  for (let i = 1; i < hs.length; i++) if (hs[i].level > hs[i - 1].level + 1) { const [sev, title, text] = t("p").skip; probs.push({ k: "skip", sev, title, text: text.replace("{a}", hs[i - 1].level).replace("{b}", hs[i].level), el: hs[i].el }); }
  if (!items.some(i => i.role === "main")) prob("noMain", doc.body);
  if (noLang) prob("noLang", doc.documentElement);
  const ids = new Map(); doc.querySelectorAll("[id]").forEach(e => ids.set(e.id, (ids.get(e.id) || 0) + 1));
  for (const [id, n] of ids) if (n > 1) prob("dupId", doc.getElementById(id), id);
  const order = { fel: 0, error: 0 }; probs.sort((a, b) => (order[a.sev] ?? 1) - (order[b.sev] ?? 1));
}
function tabOrder(doc) {
  const all = [...doc.body.querySelectorAll("*")].filter(el => focusable(el) && !hidden(el) && !el.closest("[hidden],[inert]"));
  const pos = all.filter(e => +e.getAttribute("tabindex") > 0).sort((a, b) => +a.getAttribute("tabindex") - +b.getAttribute("tabindex"));
  return [...pos, ...all.filter(e => !(+e.getAttribute("tabindex") > 0))];
}

/* ---------- views ---------- */
const NEEDS_NAME = new Set(["link", "button", "img", "heading", "clickable", ...FIELD]);
const nameShown = it => it.name || (NEEDS_NAME.has(it.role) ? t("noName") : "");
const sayOf = it => (it.kind === "text" || it.kind === "end") ? it.name : [it.label, nameShown(it), ...(it.states || [])].filter(Boolean).join(", ");
let view = [];
function listFor(kind) {
  if (kind === "all") return items.map((it, i) => ({ it, i }));
  if (kind === "head") return items.map((it, i) => ({ it, i })).filter(x => x.it.role === "heading");
  if (kind === "land") return items.map((it, i) => ({ it, i })).filter(x => x.it.landmark);
  if (kind === "link") return items.map((it, i) => ({ it, i })).filter(x => x.it.role === "link");
  if (kind === "form") return items.map((it, i) => ({ it, i })).filter(x => FIELD.has(x.it.role) || (x.it.role === "button"));
  if (kind === "tab") return tabOrder(W.document).map(el => { const r = role(el) || "generic", nm = accName(el); return { it: { kind: "role", role: r, label: t("r")[r] || "", name: nm.name, states: states(el, r), el } }; });
  return [];
}
function renderTabs() {
  const kinds = ["all", "head", "land", "link", "form", "tab", "prob"], T = t("tab");
  const cnt = { all: items.length, head: listFor("head").length, land: listFor("land").length, link: listFor("link").length, form: listFor("form").length, tab: W ? tabOrder(W.document).length : 0, prob: probs.length };
  $("#tabs").innerHTML = kinds.map(k => `<button type="button" role="tab" id="tab-${k}" aria-selected="${k === tabKind}" aria-controls="out" data-k="${k}">${E(T[k])} <span class="cnt${k === "prob" && probs.some(p => /^(fel|error)$/.test(p.sev)) ? " bad" : ""}">${cnt[k]}</span></button>`).join("");
  $("#out").setAttribute("aria-labelledby", "tab-" + tabKind);
}
function renderOut() {
  const out = $("#out"); $("#player").hidden = tabKind === "prob";
  if (tabKind === "prob") {
    view = probs.map(p => ({ it: { el: p.el }, p }));
    out.innerHTML = probs.length ? probs.map((p, i) => `<li class="prob ${/^(fel|error)$/.test(p.sev) ? "err" : "warn"}" data-v="${i}"><b><span class="sev">${E(p.sev)}</span>${E(p.title)}</b>${E(p.text)}</li>`).join("") : `<li class="empty">${E(t("none").prob)}</li>`;
    return;
  }
  view = listFor(tabKind);
  out.innerHTML = view.length ? view.map((v, j) => {
    const it = v.it, lvl = tabKind === "head" ? `style="padding-left:${(it.level - 1) * 1.1 + .55}rem"` : "";
    if (it.kind === "text" || it.kind === "end") return `<li class="txt" data-v="${j}"><span class="n${it.kind === "end" ? " s" : ""}">${E(it.name)}</span></li>`;
    return `<li data-v="${j}" ${lvl}><span class="r">${E(it.label || "")}</span><span class="n">${E(nameShown(it))}</span>${it.states && it.states.length ? `<span class="s">${E(it.states.join(", "))}</span>` : ""}${it.warn ? '<span class="w" aria-hidden="true">⚠️</span>' : ""}</li>`;
  }).join("") : `<li class="empty">${E(t("none")[tabKind])}</li>`;
  setCur(Math.min(cur, Math.max(0, view.length - 1)), false);
}
function highlight(el) {
  if (!W) return; W.document.querySelectorAll(".srs-hl").forEach(x => x.classList.remove("srs-hl"));
  if (el && el.nodeType === 1 && el !== W.document.body && el !== W.document.documentElement) {
    el.classList.add("srs-hl"); // scroll only the frame, never the page around it
    const r = el.getBoundingClientRect(), vh = W.innerHeight;
    if (r.top < 0 || r.bottom > vh) W.scrollTo({ top: Math.max(0, W.scrollY + r.top - vh / 3), behavior: "smooth" });
  }
}
function setCur(j, speakIt) {
  cur = j; $$("#out li").forEach(li => li.classList.toggle("cur", +li.dataset.v === j));
  const li = $(`#out li[data-v="${j}"]`), out = $("#out");
  if (li) { const top = li.offsetTop; if (top < out.scrollTop) out.scrollTop = top - 4; else if (top + li.offsetHeight > out.scrollTop + out.clientHeight) out.scrollTop = top + li.offsetHeight - out.clientHeight + 4; }
  const v = view[j]; if (v) highlight(v.it.el);
  if (speakIt && v) speak(v.p ? v.p.title + ". " + v.p.text : sayOf(v.it));
}

/* ---------- speech ---------- */
const synth = window.speechSynthesis; let reading = false;
function voice() {
  if (!synth) return null; const want = KIT.lang === "sv" ? "sv" : "en";
  const vs = synth.getVoices().filter(v => v.lang && v.lang.toLowerCase().startsWith(want));
  return vs.find(v => /sv-SE|en-GB/i.test(v.lang)) || vs[0] || null;
}
function voiceInfo() { const v = voice(); $("#voiceInfo").textContent = !synth ? t("noSpeech") : v ? t("voiceOk", { v: v.name }) : t("noVoice"); }
function speak(text, onend) {
  if (!synth) { if (onend) setTimeout(onend, 600); return; }
  synth.cancel(); const v = voice(); if (!v) { if (onend) setTimeout(onend, 500 + text.length * 30); return; }
  const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = +$("#rate").value; if (onend) u.onend = onend; synth.speak(u);
}
function readFrom(j) {
  if (!reading || j >= view.length) { stopReading(); return; }
  setCur(j, false); const v = view[j]; speak(sayOf(v.it), () => { if (reading) readFrom(j + 1); });
}
function stopReading() { reading = false; if (synth) synth.cancel(); $("#play").textContent = t("play"); }
$("#play").addEventListener("click", () => { if (reading) { stopReading(); return; } reading = true; $("#play").textContent = t("stop"); readFrom(cur >= view.length - 1 ? 0 : cur); });
$("#nextItem").addEventListener("click", () => { stopReading(); if (cur < view.length - 1) setCur(cur + 1, true); });
$("#prevItem").addEventListener("click", () => { stopReading(); if (cur > 0) setCur(cur - 1, true); });
if (synth) synth.addEventListener?.("voiceschanged", voiceInfo);

/* ---------- interaction ---------- */
$("#tabs").addEventListener("click", e => { const b = e.target.closest("[data-k]"); if (!b) return; stopReading(); tabKind = b.dataset.k; cur = 0; renderTabs(); renderOut(); });
$("#tabs").addEventListener("keydown", e => {
  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return; const bs = $$("#tabs button"), i = bs.findIndex(b => b.dataset.k === tabKind);
  const nb = bs[(i + (e.key === "ArrowRight" ? 1 : bs.length - 1)) % bs.length]; nb.click(); $(`#tab-${nb.dataset.k}`).focus();
});
$("#out").addEventListener("click", e => { const li = e.target.closest("li[data-v]"); if (!li) return; stopReading(); setCur(+li.dataset.v, true); });
const QUICK = { h: it => it.role === "heading", k: it => it.role === "link", f: it => FIELD.has(it.role), b: it => it.role === "button", d: it => it.landmark };
$("#out").addEventListener("keydown", e => {
  const k = e.key.toLowerCase();
  if (e.key === "ArrowDown") { e.preventDefault(); stopReading(); if (cur < view.length - 1) setCur(cur + 1, true); }
  else if (e.key === "ArrowUp") { e.preventDefault(); stopReading(); if (cur > 0) setCur(cur - 1, true); }
  else if (e.key === " ") { e.preventDefault(); $("#play").click(); }
  else if (QUICK[k] && !e.ctrlKey && !e.metaKey && !e.altKey && tabKind !== "prob") {
    e.preventDefault(); stopReading(); const dir = e.shiftKey ? -1 : 1;
    for (let j = cur + dir; j >= 0 && j < view.length; j += dir) if (QUICK[k](view[j].it)) { setCur(j, true); return; }
  }
});

/* ---------- pipeline ---------- */
let timer = 0, lastNoLang = false;
function update() {
  const { html, noLang } = sanitise($("#src").value); lastNoLang = noLang;
  const fr = $("#prev"); fr.onload = () => {
    W = fr.contentWindow; const d = fr.contentDocument; if (!d || !d.body) return;
    d.addEventListener("click", e => { if (e.target.closest("a,button,input[type=submit],summary")) e.preventDefault(); }, true);
    d.addEventListener("submit", e => e.preventDefault(), true);
    build(d, lastNoLang); cur = 0; stopReading(); renderTabs(); renderOut();
  };
  fr.srcdoc = html;
  KIT.store.set("srs:html", $("#src").value);
}
$("#src").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(update, 450); });
$$("[data-ex]").forEach(b => b.addEventListener("click", () => { $("#src").value = EX[KIT.lang === "en" ? "en" : "sv"][b.dataset.ex]; update(); }));

KIT.i18n(D, () => {
  if (!$("#src").value) $("#src").value = KIT.store.get("srs:html", "") || EX[KIT.lang === "en" ? "en" : "sv"].bad;
  $("#play").textContent = reading ? t("stop") : t("play"); voiceInfo(); update();
});
