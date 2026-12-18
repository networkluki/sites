# Så ser andra färgerna

Visar en bild, kameran eller en färgpalett som personer med olika typer av färgseende ser dem. Allt körs i webbläsaren och inget laddas upp.

- **Bildkällor:**
  - En exempelbild som ritas i webbläsaren med trafikljus, linjediagram, statuskarta, bär och en prickbild med en dold siffra.
  - En egen bild, som skalas ner till högst 900 px.
  - Kameran, som visas i cirka 15 bilder per sekund.
- **Visning:** alla typer sida vid sida, eller en typ i taget med ett reglage som delar bilden mellan normalt och simulerat seende. Reglaget går att dra direkt i bilden eller med tangentbordet.
- **Typer:**
  - protanopi, deuteranopi och tritanopi, med styrka 10–100 %. Under 100 % visas de som protanomali, deuteranomali och tritanomali.
  - Akromatopsi visas som ljushet.
- **Palettkollen:**
  - Upp till 8 färger och en bakgrund visas för varje typ av färgseende.
  - Par som blir svåra att skilja åt varnas med färgskillnaden CIEDE2000: under 6 betyder nästan lika, under 12 svåra att skilja åt.
  - Färger med kontrast under 3:1 mot bakgrunden varnas också.
  - Gråskala varnas separat, eftersom den också gäller utskrift i svartvitt.
  - Tre färdiga paletter finns att prova. Den färgblindsvänliga är vald så att alla par har ΔE över 20 för varje typ och alla färger når 3:1 mot vitt.

## Metod

Färgerna görs om till linjär RGB och multipliceras med matriserna för fullt bortfall från Machado, Oliveira och Fernandes, *A Physiologically-based Model for Simulation of Color Vision Deficiency* (IEEE TVCG, 2009). Svagare former räknas ungefärligt som en linjär blandning mellan normalt seende och fullt bortfall. Artikelns egna matriser för varje styrka används alltså inte.

CIEDE2000-funktionen är kontrollerad mot testvärdena i Sharma, Wu och Dalal (2005).

Prickbilden är gjord för sidan. Siffran och bakgrunden har samma ljushet men skiljer sig i rött och grönt, så siffran försvinner i simuleringen av protan och deutan. Bilden är ingen synundersökning, och sidan säger det.

Förekomsten anges ungefärligt och gäller personer med nordeuropeiskt ursprung.
