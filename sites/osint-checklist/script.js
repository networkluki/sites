const $ = s => document.querySelector(s), E = KIT.esc, L = () => KIT.lang === "en" ? 1 : 0;
/* [id, impact h/m/l, [sv title, en title], [sv why, en why], [[sv step...],[en step...]]] */
const CATS = [
 ["acc", ["🔑 Konton och lösenord","🔑 Accounts and passwords"], [
  ["pwm","h",["Använd en lösenordshanterare","Use a password manager"],["Unika lösenord överallt gör att ett läckt lösenord inte öppnar alla dina konton.","Unique passwords everywhere mean one leaked password doesn't open all your accounts."],[["Välj t.ex. Bitwarden, 1Password eller den inbyggda i din webbläsare/telefon.","Byt först lösenord på e-post, bank och sociala medier.","Låt hanteraren skapa långa slumpade lösenord."],["Pick e.g. Bitwarden, 1Password or the one built into your browser/phone.","First change passwords for email, bank and social media.","Let the manager generate long random passwords."]]],
  ["mfa","h",["Slå på tvåstegsverifiering (MFA)","Turn on multi-factor authentication (MFA)"],["Även om lösenordet läcker kommer ingen in utan din telefon eller nyckel.","Even if the password leaks nobody gets in without your phone or key."],[["Börja med e-posten – den kan återställa allt annat.","Använd en app (t.ex. Microsoft/Google Authenticator) eller passkeys hellre än SMS.","Spara reservkoderna säkert."],["Start with email – it can reset everything else.","Use an app (e.g. Microsoft/Google Authenticator) or passkeys rather than SMS.","Store the backup codes safely."]]],
  ["hibp","h",["Kolla om du finns i dataläckor","Check whether you are in data breaches"],["Läckta lösenord och e-postadresser säljs och används för attacker.","Leaked passwords and emails are sold and used in attacks."],[["Sök på din e-post på haveibeenpwned.com.","Byt lösenord på de tjänster som läckt.","Slå på bevakning så du får mejl vid nya läckor."],["Search your email at haveibeenpwned.com.","Change passwords on breached services.","Turn on notifications for new breaches."]]],
  ["old","m",["Radera gamla konton du inte använder","Delete old accounts you don't use"],["Bortglömda konton läcker data och kan kapas.","Forgotten accounts leak data and can be hijacked."],[["Sök i din e-post efter ”välkommen” och ”bekräfta”.","Radera kontot via tjänstens inställningar (se t.ex. justdeleteme.xyz)."],["Search your email for “welcome” and “confirm”.","Delete accounts via each service's settings (see e.g. justdeleteme.xyz)."]]],
  ["rec","m",["Säkra återställning av konton","Secure account recovery"],["Säkerhetsfrågor som ”första husdjur” går ofta att hitta på sociala medier.","Security questions like “first pet” can often be found on social media."],[["Uppdatera reservmejl och telefonnummer.","Svara på säkerhetsfrågor med slumpade svar som du sparar i lösenordshanteraren."],["Update backup email and phone number.","Answer security questions with random answers saved in your password manager."]]]]],
 ["soc", ["👥 Sociala medier","👥 Social media"], [
  ["priv","h",["Gör profilerna privata","Make profiles private"],["Offentliga profiler är den största källan för OSINT.","Public profiles are the biggest OSINT source."],[["Gå igenom sekretessinställningarna på Facebook, Instagram, TikTok m.fl.","Begränsa vem som ser vänlistan, födelsedag och telefonnummer."],["Go through privacy settings on Facebook, Instagram, TikTok etc.","Limit who sees your friends list, birthday and phone number."]]],
  ["old","m",["Rensa gamla inlägg","Clean up old posts"],["Gamla inlägg avslöjar adresser, skolor, rutiner och semestrar.","Old posts reveal addresses, schools, routines and holidays."],[["Använd ”begränsa tidigare inlägg” eller arkivera.","Ta bort bilder som visar hem, bil eller registreringsskylt."],["Use “limit past posts” or archive.","Remove photos showing your home, car or licence plate."]]],
  ["tag","m",["Godkänn taggningar","Review tags"],["Andra kan tagga dig i bilder och platser.","Others can tag you in photos and places."],[["Slå på granskning av taggar innan de visas."],["Turn on tag review before tags appear."]]],
  ["live","h",["Dela inte var du är i realtid","Don't share your location in real time"],["”Nu på semester i 2 veckor” = tomt hus.","“On holiday for 2 weeks” = empty house."],[["Posta semesterbilder efteråt.","Stäng av platsdelning i appar som Snapchat (Ghost Mode)."],["Post holiday photos afterwards.","Turn off location sharing in apps like Snapchat (Ghost Mode)."]]],
  ["sec","l",["Använd olika användarnamn","Use different usernames"],["Samma användarnamn överallt gör det lätt att koppla ihop alla dina konton.","The same username everywhere makes it easy to link all your accounts."],[["Sök ditt vanligaste användarnamn – hur många träffar får du?"],["Search your usual username – how many hits do you get?"]]]]],
 ["pub", ["🔎 Söktjänster och register","🔎 People-search sites and records"], [
  ["se","h",["Kolla upplysningssajter","Check people-search sites"],["I Sverige visar sajter som Ratsit, Merinfo, Hitta, Eniro och MrKoll adress, ålder och telefon.","In Sweden sites like Ratsit, Merinfo, Hitta, Eniro and MrKoll show address, age and phone."],[["Sök på dig själv på varje sajt.","Flera har ett formulär för att dölja eller ta bort uppgifter – använd det.","Om du är utsatt för hot: kontakta Skatteverket om skyddade personuppgifter."],["Search for yourself on each site.","Several have a form to hide or remove details – use it.","If you face threats: ask Skatteverket about protected personal data."]]],
  ["phone","m",["Dölj telefonnumret","Hide your phone number"],["Ditt nummer kopplas ihop med namn och adress.","Your number is linked to your name and address."],[["Be din operatör om hemligt nummer.","Begär borttagning hos nummerupplysningar."],["Ask your carrier for an unlisted number.","Request removal from directory services."]]],
  ["goog","m",["Sök på dig själv","Search for yourself"],["Se vad en främling hittar på fem minuter.","See what a stranger finds in five minutes."],[["Använd sökfälten ovan.","Begär borttagning av gamla resultat via Googles formulär om det gäller personuppgifter."],["Use the search fields above.","Request removal of old results via Google's form for personal data."]]]]],
 ["dev", ["📱 Telefon, bilder och plats","📱 Phone, photos and location"], [
  ["exif","h",["Ta bort platsdata från bilder","Remove location data from photos"],["Bilder kan innehålla GPS-koordinater (EXIF) som visar exakt var de togs.","Photos can contain GPS coordinates (EXIF) showing exactly where they were taken."],[["Stäng av plats i kamerans inställningar.","De flesta sociala medier tar bort EXIF – men inte e-post, moln-delning eller chattar med ”original”."],["Turn off location in the camera settings.","Most social networks strip EXIF – but not email, cloud sharing or chats sending “originals”."]]],
  ["apps","m",["Gå igenom appbehörigheter","Review app permissions"],["Appar som inte behöver plats, mikrofon eller kontakter ska inte ha det.","Apps that don't need location, microphone or contacts shouldn't have them."],[["Inställningar → Integritet → Plats/Mikrofon/Kontakter.","Välj ”bara när appen används”."],["Settings → Privacy → Location/Microphone/Contacts.","Choose “only while using the app”."]]],
  ["ads","l",["Begränsa annonsspårning","Limit ad tracking"],["Annons-ID:n kopplar ihop din aktivitet mellan appar.","Advertising IDs link your activity across apps."],[["iPhone: be appar att inte spåra. Android: radera annons-ID."],["iPhone: ask apps not to track. Android: delete the advertising ID."]]],
  ["wifi","l",["Glöm gamla wifi-nätverk","Forget old Wi-Fi networks"],["Sparade nätverk kan avslöja var du bor och jobbar.","Saved networks can reveal where you live and work."],[["Radera nätverk du inte använder."],["Delete networks you don't use."]]]]],
 ["mail", ["✉️ E-post och webb","✉️ Email and web"], [
  ["alias","m",["Använd e-postalias","Use email aliases"],["Ett alias per tjänst gör att läckor och spam går att spåra och stänga av.","One alias per service lets you trace and shut off leaks and spam."],[["Använd t.ex. Apple ”Dölj min e-post”, Firefox Relay eller plus-adresser (namn+tjänst@)."],["Use e.g. Apple Hide My Email, Firefox Relay or plus addressing (name+service@)."]]],
  ["brow","m",["Skydda webbläsaren","Harden your browser"],["Tredjepartskakor och spårare bygger profiler om dig.","Third-party cookies and trackers build profiles about you."],[["Blockera tredjepartskakor.","Installera en innehållsblockerare som uBlock Origin."],["Block third-party cookies.","Install a content blocker such as uBlock Origin."]]],
  ["phish","h",["Lär dig känna igen nätfiske","Learn to spot phishing"],["Mycket OSINT används för att skräddarsy falska mejl till just dig.","Much OSINT is used to tailor fake emails to you."],[["Kontrollera avsändare och länkar.","Prova phishing-quizet på den här sajten!"],["Check senders and links.","Try the phishing quiz on this site!"]]]]],
 ["fam", ["🏠 Hem och familj","🏠 Home and family"], [
  ["kids","m",["Tänk på barnens fotavtryck","Mind your children's footprint"],["Bilder med skolmärken, namn och platser följer barnen i många år.","Photos with school logos, names and places follow children for years."],[["Dela bilder i privata grupper istället för offentligt.","Undvik fullständiga namn och skolor."],["Share photos in private groups instead of publicly.","Avoid full names and schools."]]],
  ["home","m",["Visa inte hemmet","Don't show your home"],["Bilder på husfasad, gatuskyltar och utsikt avslöjar adressen.","Photos of the facade, street signs and views reveal your address."],[["Kontrollera bakgrunden innan du postar."],["Check the background before posting."]]],
  ["mail2","l",["Skydda posten","Protect your mail"],["Kuvert med namn och adress i soporna eller på bilder.","Envelopes with name and address in the bin or in photos."],[["Riv eller makulera papper med personuppgifter."],["Shred papers with personal details."]]]]]
];
const W = { h:3, m:2, l:1 };
const D = {
  sv:{title:"Ditt digitala fotavtryck",h:"Ditt digitala fotavtryck",back:"← Alla sidor",reset:"↺ Nollställ",print:"🖨 Skriv ut",hideDone:"Dölj klara",searchH:"Sök efter dig själv",searchIntro:"Se vad andra hittar. Sökningarna öppnas i en ny flik – inget sparas här.",whoPh:"Ditt namn eller användarnamn",cityPh:"Ort (valfritt)",note:"Allt sparas bara i din webbläsare. Tipsen är allmänna och ersätter inte juridisk rådgivning.",
    st:["Inte än","Klar","Ej relevant"],imp:{h:"Viktig",m:"Medel",l:"Bonus"},why:"Varför?",how:"Gör så här",lv:["Synlig för alla 👀","På gång 🛠️","Bra skydd 🛡️","Svår att hitta 🕵️","Spöke 👻"],sum:"{d} av {n} åtgärder klara · {p} poäng av {m}",confirm:"Nollställa alla svar?",
    q:[["Google","\"{n}\""],["Google + ort","\"{n}\" \"{c}\""],["Bilder","\"{n}\""],["Användarnamn","\"{n}\" site:instagram.com OR site:tiktok.com OR site:x.com OR site:github.com"],["Dokument","\"{n}\" filetype:pdf"],["Ratsit","ratsit"],["Merinfo","merinfo"],["Hitta","hitta"],["Have I Been Pwned","hibp"]]},
  en:{title:"Your digital footprint",h:"Your digital footprint",back:"← All sites",reset:"↺ Reset",print:"🖨 Print",hideDone:"Hide done",searchH:"Search for yourself",searchIntro:"See what others find. Searches open in a new tab – nothing is stored here.",whoPh:"Your name or username",cityPh:"City (optional)",note:"Everything is stored only in your browser. The tips are general and not legal advice.",
    st:["Not yet","Done","Not relevant"],imp:{h:"Important",m:"Medium",l:"Bonus"},why:"Why?",how:"How to",lv:["Visible to everyone 👀","Getting there 🛠️","Well protected 🛡️","Hard to find 🕵️","Ghost 👻"],sum:"{d} of {n} actions done · {p} points of {m}",confirm:"Reset all answers?",
    q:[["Google","\"{n}\""],["Google + city","\"{n}\" \"{c}\""],["Images","\"{n}\""],["Usernames","\"{n}\" site:instagram.com OR site:tiktok.com OR site:x.com OR site:github.com"],["Documents","\"{n}\" filetype:pdf"],["Ratsit","ratsit"],["Merinfo","merinfo"],["Hitta","hitta"],["Have I Been Pwned","hibp"]]}
};
const t = (k, v) => KIT.t(k, v);
let S = KIT.store.get("osint-state", {});
function render(){
  const hide = $("#hideDone").checked; let pts = 0, max = 0, done = 0, n = 0;
  $("#cats").innerHTML = CATS.map(([cid, cname, items]) => {
    let cp = 0, cm = 0;
    const rows = items.map(([id, imp, ti, why, steps]) => { const key = cid + "." + id, s = S[key] || 0; if (s !== 2) { cm += W[imp]; max += W[imp]; n++; if (s === 1) { cp += W[imp]; pts += W[imp]; done++; } }
      if (hide && s) return "";
      return `<details class="item ${s === 1 ? "done" : s === 2 ? "na" : ""}"><summary><span class="t">${E(ti[L()])}</span><span class="imp ${imp}">${E(t("imp")[imp])}</span><span class="st" data-k="${key}">${t("st").map((x, i) => `<button type="button" data-v="${i}" aria-pressed="${s === i}">${E(x)}</button>`).join("")}</span></summary><div class="body"><p><b>${E(t("why"))}</b> ${E(why[L()])}</p><p><b>${E(t("how"))}</b></p><ol>${steps[L()].map(x => `<li>${E(x)}</li>`).join("")}</ol></div></details>`; }).join("");
    return `<section class="card cat"><h2>${E(cname[L()])}<small>${cp}/${cm}</small></h2><div class="bar"><i style="width:${cm ? cp / cm * 100 : 100}%"></i></div>${rows}</section>`;
  }).join("");
  const p = max ? pts / max : 0, col = p < .25 ? "#ff5b6b" : p < .5 ? "#ffb35a" : p < .75 ? "#ffd84d" : p < .95 ? "#9be38f" : "#46e0a0";
  $("#ring").style.background = `conic-gradient(${col} ${p * 360}deg, #1f2b40 0)`;
  $("#ring").innerHTML = `<div style="background:var(--pn);width:104px;height:104px;border-radius:50%;display:grid;place-items:center"><div>${Math.round(p * 100)}%</div></div>`;
  $("#lvl").textContent = t("lv")[Math.min(4, Math.floor(p * 5))];
  $("#sum").textContent = t("sum", { d:done, n, p:pts, m:max });
}
$("#cats").addEventListener("click", e => { const b = e.target.closest(".st button"); if (!b) return; e.preventDefault(); S[b.parentElement.dataset.k] = +b.dataset.v; KIT.store.set("osint-state", S); const open = [...document.querySelectorAll("details[open]")].map(d => d.querySelector(".st").dataset.k); render(); open.forEach(k => { const d = document.querySelector(`.st[data-k="${k}"]`); if (d) d.closest("details").open = true; }); });
$("#hideDone").addEventListener("change", render);
$("#reset").onclick = () => { if (confirm(t("confirm"))) { S = {}; KIT.store.set("osint-state", S); render(); } };
$("#print").onclick = () => { document.querySelectorAll("details").forEach(d => d.open = true); print(); };
function links(){
  const n = $("#who").value.trim(), c = $("#city").value.trim();
  $("#links").innerHTML = t("q").map(([label, q]) => {
    let url;
    if (q === "ratsit") url = "https://www.ratsit.se/sok/person?vem=" + encodeURIComponent(n);
    else if (q === "merinfo") url = "https://www.merinfo.se/search?q=" + encodeURIComponent(n);
    else if (q === "hitta") url = "https://www.hitta.se/s%C3%B6k?vad=" + encodeURIComponent(n);
    else if (q === "hibp") url = "https://haveibeenpwned.com/";
    else { if (q.includes("{c}") && !c) return ""; url = "https://www.google.com/search?" + (label.match(/Bild|Image/) ? "tbm=isch&" : "") + "q=" + encodeURIComponent(q.replace("{n}", n).replace("{c}", c)); }
    return n || q === "hibp" ? `<a class="btn" href="${E(url)}" target="_blank" rel="noopener noreferrer">${E(label)} ↗</a>` : "";
  }).join("");
}
$("#who").addEventListener("input", links); $("#city").addEventListener("input", links);
$("#sf").addEventListener("submit", e => e.preventDefault());
KIT.i18n(D, () => { render(); links(); });
