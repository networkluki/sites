// Eight missions. The page notices by itself when one is done (see app.js); check functions are pure.
const M = (id, target, en, sv) => Object.freeze({ id, target, en, sv });
export const MISSIONS = Object.freeze([
  M("filter", "evidence", ["Turn on the filter for evidence from the time itself, and read what disappears.", "The names in the Vinland story go first."], ["Slå på filtret för belägg från själva tiden och läs vad som försvinner.", "Namnen i berättelsen om Vinland går först."]),
  M("seven", "map", ["Sail from Hedeby to Truso so that Wulfstan’s seven days fit in the range.", "He said that they were under sail all the night too."], ["Segla från Hedeby till Truso så att Wulfstans sju dygn ryms i spannet.", "Han sade att de seglade även på natten."]),
  M("newfoundland", "map", ["Follow the route over the North Atlantic to the last stop.", "Use Next stop, or play the whole voyage."], ["Följ vägen över Nordatlanten till det sista stoppet.", "Använd Nästa stopp eller spela hela resan."]),
  M("winds", "map", ["Compare a fair wind with a headwind on the same route.", "See how much the longest time grows."], ["Jämför medvind med motvind på samma väg.", "Se hur mycket den längsta tiden växer."]),
  M("build", "ships", ["Build the ship to the last step.", "What is the right side of a ship called, and why?"], ["Bygg skeppet till sista steget.", "Vad heter ett skepps högra sida, och varför?"]),
  M("greece", "runes", ["Find the stone of the man who led a troop in Greece.", "It stands in Ed in Uppland."], ["Hitta stenen efter mannen som ledde en trupp i Grekland.", "Den står i Ed i Uppland."]),
  M("ways", "runes", ["Write a word that can be spelled in at least 100 ways.", "Long words with many vowels work well."], ["Skriv ett ord som kan stavas på minst 100 sätt.", "Långa ord med många vokaler fungerar bra."]),
  M("scales", "silver", ["Make the scales balance.", "Cut a piece in half if no piece fits."], ["Få vågen i jämvikt.", "Klipp en bit mitt itu om ingen bit passar."]),
]);
export const MISSION_IDS = Object.freeze(MISSIONS.map((m) => m.id));
