# Regex inifrån

Skriv ett reguljärt uttryck (JavaScript-syntax) och en text, och se uttrycket förklarat, ritat och kört steg för steg.

- **Träffar:**
  - Webbläsarens egen `RegExp` körs i en Web Worker (`match.js`) med flaggan `d` för gruppernas positioner.
  - Svarar den inte inom 0,8 s avbryts workern och sidan förklarar att mönstret fastnat i exponentiell backtracking. Därför kan sidan aldrig låsa sig, ens med `^(a+)+$`.
  - Visar upp till 1 000 träffar med grupper.
- **Egen tolk** för JavaScript-syntax:
  - tecken, escape-sekvenser (`\d \w \s \b \xHH \uHHHH \u{…} \p{…} \cX`), teckenklasser med intervall och negation, `.` `^` `$`
  - grupper (fångande, icke-fångande och namngivna), alternativ, kvantifierare (`* + ? {n} {n,} {n,m}` och lata varianter)
  - bakåtreferenser (`\1`, `\k<namn>`), framåt- och bakåtblickar
  - Fel visas på svenska eller engelska.
- **Förklaring:** ett träd i klartext där bokstavstecken i följd slås ihop till en text, och flaggorna förklaras.
- **Automat:**
  - Thompsons konstruktion ritad som SVG.
  - Tillstånden placeras i lager efter längsta väg framåt, och bakåt- och överhoppspilar ritas som bågar.
  - Stora upprepningar som `\d{4}` ritas som en enda pil. Fler än 70 tillstånd ritas inte.
- **Steg för steg:**
  - En egen backtracking-motor loggar varje försök: vilken del av mönstret som provas, var i texten, och om det lyckades.
  - Upp till 4 000 steg och de 120 första tecknen visas, med reglage, stegknappar och uppspelning.
  - Bakåtblickar stöds inte i den här visningen, och sidan säger det.
- **ReDoS:** ett diagram med logaritmisk skala över antal steg för `^(a+)+$` och `^a+$` mot `aaa…a!` med 4–20 a. Med 20 a krävs 9 437 226 steg mot 107.

Den egna motorn är kontrollerad mot webbläsarens `RegExp` med 24 mönster: grupper, alternativ, lata kvantifierare, bakåtreferenser, framåtblickar, flaggorna `i`, `m` och `s`, Unicode-escape, tomma mönster och namngivna grupper. Alla gav samma träff.
