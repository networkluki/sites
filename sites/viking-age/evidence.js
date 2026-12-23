// The labels that say what a statement rests on. Every label has a word and a shape of its own, so
// that nothing depends on colour. "near" marks the three kinds that come from the time itself.
export const EVIDENCE = Object.freeze([
  { id: "arch", near: true, shape: "M3 3H13V13H3Z", en: "Archaeology", sv: "Arkeologi",
    enText: "Things from the time itself: houses, graves, ships, bones, coins. They are real, but they do not speak: somebody has to interpret them.",
    svText: "Saker från själva tiden: hus, gravar, skepp, ben, mynt. De är äkta, men de talar inte själva: någon måste tolka dem." },
  { id: "rune", near: true, shape: "M8 1V15M3 5L13 11", line: true, en: "Runic inscription", sv: "Runinskrift",
    enText: "Words the people themselves carved. Short, often praising the dead, and mostly from the end of the period.",
    svText: "Ord som människorna själva ristade. Korta, ofta berömmande om de döda och mest från slutet av tiden." },
  { id: "written", near: true, shape: "M8 2A6 6 0 1 0 8 14A6 6 0 1 0 8 2Z", en: "Written at the time", sv: "Skrivet i samtiden",
    enText: "Texts from abroad, written within about a lifetime. Most writers were victims, monks or travellers, and they saw the Norse from outside.",
    svText: "Texter från andra länder, skrivna inom ungefär en livstid. De flesta skrevs av drabbade, munkar eller resande, som såg nordborna utifrån." },
  { id: "later", near: false, shape: "M8 1L15 8L8 15L1 8Z", hollow: true, en: "Written long after", sv: "Skrivet långt efteråt",
    enText: "Sagas, Snorri and chronicles, mostly from the 12th and 13th centuries. They can hold old memories, but they are not witnesses.",
    svText: "Sagor, Snorre och krönikor, mest från 1100- och 1200-talen. De kan bära gamla minnen, men de är inga ögonvittnen." },
  { id: "research", near: false, shape: "M8 2L15 14H1Z", hollow: true, en: "Modern research", sv: "Modern forskning",
    enText: "Conclusions, comparisons and estimates made today. Good research says how sure it is, and it can change.",
    svText: "Slutsatser, jämförelser och beräkningar som görs i dag. Bra forskning säger hur säker den är, och den kan ändras." },
  { id: "myth", near: false, shape: "M3 3L13 13M13 3L3 13", line: true, en: "Myth or invention", sv: "Myt eller påhitt",
    enText: "Something many believe that the evidence does not support.",
    svText: "Något som många tror men som beläggen inte stöder." },
]);
export const EVIDENCE_IDS = Object.freeze(EVIDENCE.map((e) => e.id));
export const evidenceOf = (id) => EVIDENCE.find((e) => e.id === id);
/** True when every label comes from the time itself: a statement that also needs a later text does not count. */
export const isNear = (labels) => labels.every((id) => evidenceOf(id).near);
