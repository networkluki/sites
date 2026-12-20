// Glossary terms in both languages, searchable. Pure data and a pure search function.
import { fold } from "./logic.js?v=3a2698969e";

export const MAX_GLOSSARY_QUERY = 60;
const t = (id, enTerm, enDef, svTerm, svDef) => Object.freeze({ id, en: Object.freeze({ term: enTerm, def: enDef }), sv: Object.freeze({ term: svTerm, def: svDef }) });

export const GLOSSARY = Object.freeze([
  t("infrared", "Infrared", "Light with longer wavelengths than red light, invisible to our eyes. We feel some of it as heat.", "Infrarött", "Ljus med längre våglängd än rött ljus, osynligt för våra ögon. En del av det känner vi som värme."),
  t("nearir", "Near-infrared", "Infrared light just beyond red, roughly up to a few microns. NIRCam, NIRSpec and NIRISS work here.", "Nära infrarött", "Infrarött ljus strax bortom rött, ungefär upp till några mikrometer. NIRCam, NIRSpec och NIRISS arbetar här."),
  t("midir", "Mid-infrared", "Longer infrared wavelengths; for Webb, MIRI covers 5 to 28 microns. Warm dust glows here.", "Mellaninfrarött", "Längre infraröda våglängder; för Webb täcker MIRI 5 till 28 mikrometer. Varmt stoft lyser här."),
  t("micron", "Micron (µm)", "A millionth of a metre. Visible light is about 0.4–0.7 microns.", "Mikrometer (µm)", "En miljondels meter. Synligt ljus är ungefär 0,4–0,7 mikrometer."),
  t("wavelength", "Wavelength", "The distance between two wave crests of light. It decides the colour, or the kind of light.", "Våglängd", "Avståndet mellan två vågtoppar i ljuset. Den avgör färgen, eller vilket slags ljus det är."),
  t("filter", "Filter", "A piece of glass or coating that lets through only a chosen band of wavelengths. Webb names them like F200W.", "Filter", "Glas eller beläggning som bara släpper igenom ett valt band av våglängder. Webb namnger dem som F200W."),
  t("representative", "Representative colour", "Colours chosen to stand for invisible wavelengths, usually red for the longest and blue for the shortest.", "Representativ färg", "Färger som valts för att stå för osynliga våglängder, oftast rött för de längsta och blått för de kortaste."),
  t("redshift", "Redshift", "Light from distant galaxies is stretched to longer wavelengths as the Universe expands, so visible light ends up in the infrared.", "Rödförskjutning", "Ljus från avlägsna galaxer sträcks ut till längre våglängder när universum expanderar, så synligt ljus hamnar i det infraröda."),
  t("dust", "Cosmic dust", "Tiny grains of carbon and silicates between the stars. It blocks visible light but lets much infrared through.", "Kosmiskt stoft", "Små korn av kol och silikater mellan stjärnorna. Det stoppar synligt ljus men släpper igenom mycket infrarött."),
  t("l2", "L2", "The second Sun–Earth Lagrange point, about 1.5 million km from Earth, where Webb orbits.", "L2", "Den andra lagrangepunkten mellan solen och jorden, omkring 1,5 miljoner km från jorden, där Webb kretsar."),
  t("segment", "Mirror segment", "One of the 18 hexagonal pieces of Webb's 6.5-metre primary mirror.", "Spegelsegment", "En av de 18 sexkantiga delarna av Webbs 6,5 meter stora huvudspegel."),
  t("sunshield", "Sunshield", "Webb's five-layer shade, 22 by 12 metres, that keeps the telescope cold.", "Solskydd", "Webbs solskärm i fem lager, 22 gånger 12 meter, som håller teleskopet kallt."),
  t("nircam", "NIRCam", "Near-Infrared Camera, Webb's main camera.", "NIRCam", "Kameran för nära infrarött, Webbs huvudkamera."),
  t("miri", "MIRI", "Mid-Infrared Instrument: camera, coronagraph and spectrograph for 5–28 microns.", "MIRI", "Instrumentet för mellaninfrarött: kamera, koronagraf och spektrograf för 5–28 mikrometer."),
  t("nirspec", "NIRSpec", "Near-Infrared Spectrograph; it can take spectra of up to nearly 200 objects at once.", "NIRSpec", "Spektrografen för nära infrarött; den kan ta spektrum av upp till nästan 200 objekt på en gång."),
  t("niriss", "NIRISS", "Near-Infrared Imager and Slitless Spectrograph, provided by Canada; used for example for exoplanet atmospheres.", "NIRISS", "Kamera och spaltlös spektrograf för nära infrarött från Kanada; används till exempel för exoplaneters atmosfärer."),
  t("coronagraph", "Coronagraph", "A mask that blocks a star's light so faint planets or discs next to it can be seen.", "Koronagraf", "En mask som skärmar av en stjärnas ljus så att svaga planeter eller skivor bredvid den syns."),
  t("spike", "Diffraction spikes", "The star-shaped spikes around bright stars, caused by the telescope's structure. Webb's stars have eight.", "Diffraktionsspikar", "Stjärnformade spikar kring ljusa stjärnor som teleskopets konstruktion orsakar. Webbs stjärnor har åtta."),
  t("lensing", "Gravitational lensing", "Mass bends space, so a galaxy cluster can magnify and distort galaxies far behind it.", "Gravitationslinsning", "Massa böjer rummet, så en galaxhop kan förstora och förvränga galaxer långt bakom den."),
  t("deepfield", "Deep field", "A long exposure of a small patch of sky that shows very faint, distant galaxies.", "Djupfält", "En lång exponering av en liten bit himmel som visar mycket svaga, avlägsna galaxer."),
  t("nebula", "Nebula", "A cloud of gas and dust in space, where stars are born or which a dying star has thrown off.", "Nebulosa", "Ett moln av gas och stoft i rymden, där stjärnor föds eller som en döende stjärna har kastat av sig."),
  t("planetary", "Planetary nebula", "Glowing shells of gas thrown off by a dying Sun-like star; nothing to do with planets.", "Planetarisk nebulosa", "Lysande gasskal som en döende solliknande stjärna kastat av sig; har inget med planeter att göra."),
  t("whitedwarf", "White dwarf", "The small, hot core left when a Sun-like star has shed its outer layers.", "Vit dvärg", "Den lilla, heta kärna som blir kvar när en solliknande stjärna har kastat av sig sina yttre lager."),
  t("supernova", "Supernova remnant", "The expanding cloud left after a massive star explodes, like Cassiopeia A or the Crab Nebula.", "Supernovarest", "Det expanderande molnet som blir kvar när en tung stjärna exploderar, som Cassiopeia A eller Krabbnebulosan."),
  t("protostar", "Protostar", "A star still forming inside its cloud, growing as gas falls onto it.", "Protostjärna", "En stjärna som fortfarande bildas inne i sitt moln och växer när gas faller ner på den."),
  t("lightyear", "Light-year", "The distance light travels in a year, about 9.46 trillion km.", "Ljusår", "Den sträcka ljuset färdas på ett år, omkring 9 460 miljarder km."),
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
