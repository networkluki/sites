// The glossary in both languages. Pure data and a search.
import { fold } from "./logic.js?v=79f08a5021";

export const MAX_GLOSSARY_QUERY = 60;
const t = (id, enTerm, enDef, svTerm, svDef) => Object.freeze({ id, en: Object.freeze({ term: enTerm, def: enDef }), sv: Object.freeze({ term: svTerm, def: svDef }) });

export const GLOSSARY = Object.freeze([
  t("antivenom", "Antivenom", "Medicine with antibodies that bind snake venom. It is given in hospital and works best early.", "Motgift (serum)", "Läkemedel med antikroppar som binder ormgift. Det ges på sjukhus och verkar bäst tidigt."),
  t("ambush", "Ambush predator", "An animal that waits still for prey instead of searching for it.", "Bakhållsjägare", "Ett djur som väntar stilla på byten i stället för att leta upp dem."),
  t("bigfour", "Big Four", "The four snakes blamed for most serious bites in India: Indian cobra, common krait, Russell's viper and saw-scaled viper.", "De fyra stora", "De fyra ormar som ligger bakom de flesta svåra bett i Indien: glasögonorm, Bungarus caeruleus, Russells huggorm och sandrasselorm."),
  t("brille", "Brille (spectacle)", "The clear scale that covers a snake's eye. Snakes have no eyelids.", "Ögonfjäll", "Det genomskinliga fjäll som täcker ormens öga. Ormar har inga ögonlock."),
  t("camouflage", "Camouflage", "Colours and patterns that make an animal hard to see.", "Kamouflage", "Färger och mönster som gör ett djur svårt att upptäcka."),
  t("colubrid", "Colubrids", "The largest snake family, Colubridae. Most are not dangerous to people, but some, such as the boomslang, are.", "Snokar", "Den största ormfamiljen, Colubridae. De flesta är inte farliga för människor, men några, som boomslang, är det."),
  t("constriction", "Constriction", "Killing prey by squeezing it in coils of the body.", "Konstriktion", "Att döda byten genom att krama dem med slingor av kroppen."),
  t("cytotoxin", "Cytotoxin", "A toxin that destroys cells and tissue around the bite.", "Cellgift (cytotoxin)", "Ett gift som förstör celler och vävnad runt bettet."),
  t("diurnal", "Diurnal", "Active by day.", "Dagaktiv", "Aktiv på dagen."),
  t("elapid", "Elapids", "The family Elapidae: cobras, mambas, kraits, coral snakes, taipans and sea snakes. They have fixed fangs at the front of the mouth.", "Giftsnokar", "Familjen Elapidae: kobror, mambor, kraiter, korallormar, taipaner och havsormar. De har fasta gifttänder längst fram i munnen."),
  t("envenoming", "Envenoming", "Illness caused by venom that has entered the body. Not every bite injects venom, but you cannot know that at once.", "Förgiftning av ormbett", "Sjukdom som orsakas av gift som kommit in i kroppen. Alla bett innehåller inte gift, men det går inte att veta direkt."),
  t("fang", "Fang", "A long tooth with a channel or groove that leads venom into the prey.", "Gifttand", "En lång tand med kanal eller fåra som leder in gift i bytet."),
  t("fridlyst", "Protected by law", "In Sweden, a protected (fridlyst) animal may not be killed, harmed or caught.", "Fridlyst", "Ett fridlyst djur får inte dödas, skadas eller fångas."),
  t("haemotoxin", "Haemotoxin", "A toxin that disturbs blood clotting or damages blood vessels.", "Blodgift (hemotoxin)", "Ett gift som stör blodets levring eller skadar blodkärlen."),
  t("heatpit", "Heat pit", "A small pit on the face that senses infrared heat from warm animals.", "Värmegrop", "En liten grop i ansiktet som känner av värmestrålning från varma djur."),
  t("hood", "Hood", "The flattened neck that cobras spread when threatened.", "Nacksköld", "Den tillplattade nacken som kobror breder ut när de är hotade."),
  t("invasive", "Invasive species", "A species that people have moved to a new place, where it spreads and does harm.", "Invasiv art", "En art som människor flyttat till en ny plats, där den sprider sig och gör skada."),
  t("iucn", "IUCN Red List", "An international list of how threatened species are. LC means least concern, NT near threatened and VU vulnerable.", "IUCN:s rödlista", "En internationell lista över hur hotade arter är. LC betyder livskraftig, NT nära hotad och VU sårbar."),
  t("jacobson", "Jacobson's organ", "A scent organ in the roof of the mouth that analyses particles from the tongue.", "Jacobsons organ", "Ett luktorgan i gommen som analyserar partiklar från tungan."),
  t("keel", "Keeled scales", "Scales with a ridge along the middle. They feel rough and look dull.", "Kölade fjäll", "Fjäll med en ås längs mitten. De känns sträva och ser matta ut."),
  t("ld50", "LD50", "The dose that kills half of the animals in a laboratory test. It says nothing certain about how dangerous a snake is to people.", "LD50", "Den dos som dödar hälften av djuren i ett laboratorieförsök. Det säger inget säkert om hur farlig ormen är för människor."),
  t("livebearing", "Live-bearing", "Giving birth to live young instead of laying eggs.", "Levandefödande", "Föder levande ungar i stället för att lägga ägg."),
  t("melanistic", "Melanistic", "Unusually dark or black. Black adders are common in some populations.", "Melanistisk", "Ovanligt mörk eller svart. Svarta huggormar är vanliga i vissa bestånd."),
  t("mimicry", "Mimicry", "When one species looks like another, for example a snake without venom that resembles a venomous one.", "Mimikry", "När en art liknar en annan, till exempel en giftfri orm som liknar en giftorm."),
  t("neurotoxin", "Neurotoxin", "A toxin that blocks signals between nerves and muscles and can cause paralysis.", "Nervgift (neurotoxin)", "Ett gift som blockerar signaler mellan nerver och muskler och kan ge förlamning."),
  t("nocturnal", "Nocturnal", "Active at night.", "Nattaktiv", "Aktiv på natten."),
  t("ntd", "Neglected tropical disease", "WHO's term for diseases that hit poor areas hard but get little money and attention.", "Försummad tropisk sjukdom", "WHO:s beteckning på sjukdomar som slår hårt mot fattiga områden men får lite pengar och uppmärksamhet."),
  t("parthenogenesis", "Parthenogenesis", "When eggs develop without being fertilised by a male.", "Partenogenes", "När ägg utvecklas utan att ha befruktats av en hane."),
  t("pitviper", "Pit vipers", "Vipers with heat pits, such as rattlesnakes, lanceheads and the copperhead.", "Gropormar", "Huggormsarter med värmegropar, till exempel skallerormar, lansormar och kopparhuvud."),
  t("rearfanged", "Rear-fanged", "With venom teeth far back in the mouth.", "Med bakre gifttänder", "Med gifttänderna långt bak i munnen."),
  t("viper", "Vipers", "The family Viperidae: stout snakes with long fangs that fold back against the roof of the mouth.", "Huggormar", "Familjen Viperidae: kraftiga ormar med långa gifttänder som fälls bakåt mot gommen."),
]);

/** Terms whose term or definition (in either language) contains every folded word of the query. */
export function searchGlossary(query, terms = GLOSSARY) {
  const words = fold(String(query ?? "").slice(0, MAX_GLOSSARY_QUERY)).split(" ").filter(Boolean);
  if (!words.length) return [...terms];
  return terms.filter((term) => {
    const hay = fold(`${term.en.term} ${term.en.def} ${term.sv.term} ${term.sv.def}`);
    return words.every((w) => hay.includes(w));
  });
}
