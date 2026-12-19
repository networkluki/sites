// Glossary terms in both languages, searchable. Pure data and a pure search function.
import { fold } from "./logic.js?v=1f8c5b05c1";

const t = (id, enTerm, enDef, svTerm, svDef) => Object.freeze({ id, en: Object.freeze({ term: enTerm, def: enDef }), sv: Object.freeze({ term: svTerm, def: svDef }) });

export const GLOSSARY = Object.freeze([
  t("exoplanet", "Exoplanet", "A planet that orbits a star other than the Sun (or drifts freely between stars).", "Exoplanet", "En planet som kretsar kring en annan stjärna än solen (eller driver fritt mellan stjärnorna)."),
  t("transit", "Transit", "A planet passing in front of its star as seen from Earth, which dims the star slightly.", "Transit (passage)", "När en planet passerar framför sin stjärna sett från jorden, så att stjärnan blir lite svagare."),
  t("rv", "Radial velocity", "The speed of a star towards or away from us, measured from shifts in its spectrum. A planet makes it wobble.", "Radialhastighet", "En stjärnas hastighet mot eller från oss, mätt genom förskjutningar i spektrumet. En planet får den att gunga."),
  t("imaging", "Direct imaging", "Taking a picture of the planet itself, after blocking or subtracting the far brighter starlight.", "Direkt avbildning", "Att ta en bild av själva planeten, efter att det mycket starkare stjärnljuset blockerats eller dragits bort."),
  t("microlensing", "Microlensing", "A foreground star's gravity briefly magnifies a background star; a planet adds a short extra blip.", "Mikrolinsning", "En förgrundsstjärnas gravitation förstärker tillfälligt en bakgrundsstjärna; en planet ger en kort extra topp."),
  t("astrometry", "Astrometry", "Precise measurement of star positions on the sky; a planet makes its star trace a tiny loop.", "Astrometri", "Noggrann mätning av stjärnors positioner på himlen; en planet får sin stjärna att rita en liten slinga."),
  t("timing", "Pulsar timing", "Measuring when a pulsar's pulses arrive; a planet makes them arrive slightly early or late.", "Pulsartiming", "Att mäta när en pulsars pulser kommer fram; en planet gör att de kommer lite för tidigt eller för sent."),
  t("pulsar", "Pulsar", "A rapidly spinning neutron star, the remnant of an exploded star, that sends out regular radio pulses.", "Pulsar", "En snabbt roterande neutronstjärna, resten av en exploderad stjärna, som sänder ut regelbundna radiopulser."),
  t("hz", "Habitable zone", "The range of distances from a star where a planet's surface could be warm enough, but not too warm, for liquid water.", "Beboelig zon", "Avstånden från en stjärna där en planets yta kan vara lagom varm för flytande vatten."),
  t("hotjupiter", "Hot Jupiter", "A gas giant orbiting very close to its star, with an orbit of a few days.", "Het Jupiter", "En gasjätte som kretsar mycket nära sin stjärna, med ett varv på några dygn."),
  t("superearth", "Super-Earth", "A planet more massive than Earth but lighter than Neptune; it may be rocky or not.", "Superjord", "En planet tyngre än jorden men lättare än Neptunus; den kan vara stenig eller inte."),
  t("minineptune", "Mini-Neptune", "A planet smaller than Neptune with a thick, gas-rich envelope.", "Mini-Neptunus", "En planet mindre än Neptunus med ett tjockt, gasrikt hölje."),
  t("reddwarf", "Red dwarf (M dwarf)", "A small, cool, dim star; the most common kind of star in the Milky Way.", "Röd dvärg (M-dvärg)", "En liten, sval och ljussvag stjärna; den vanligaste sortens stjärna i Vintergatan."),
  t("browndwarf", "Brown dwarf", "An object too heavy to be a planet but too light to fuse hydrogen like a star.", "Brun dvärg", "Ett objekt för tungt för att vara en planet men för lätt för att fusionera väte som en stjärna."),
  t("whitedwarf", "White dwarf", "The dense, Earth-sized remnant left when a Sun-like star dies.", "Vit dvärg", "Den täta, jordstora rest som blir kvar när en solliknande stjärna dör."),
  t("circumbinary", "Circumbinary planet", "A planet that orbits around both stars of a binary star.", "Cirkumbinär planet", "En planet som kretsar kring båda stjärnorna i en dubbelstjärna."),
  t("transmission", "Transmission spectrum", "Starlight filtered through a planet's atmosphere during transit; molecules absorb certain colours.", "Transmissionsspektrum", "Stjärnljus som silats genom en planets atmosfär under en passage; molekyler absorberar vissa färger."),
  t("eclipse", "Secondary eclipse", "When the planet passes behind its star; the drop in light shows how much the planet itself emits.", "Sekundärförmörkelse", "När planeten passerar bakom sin stjärna; ljusminskningen visar hur mycket planeten själv strålar."),
  t("photochem", "Photochemistry", "Chemical reactions driven by light, such as starlight breaking molecules apart.", "Fotokemi", "Kemiska reaktioner som drivs av ljus, till exempel när stjärnljus bryter sönder molekyler."),
  t("biosig", "Biosignature", "A sign, such as a gas, that could indicate life; it must be shown that nothing else can explain it.", "Biosignatur", "Ett tecken, till exempel en gas, som skulle kunna tyda på liv; man måste visa att inget annat kan förklara det."),
  t("dms", "DMS (dimethyl sulphide)", "A sulphur gas that on Earth is mostly made by marine life.", "DMS (dimetylsulfid)", "En svavelgas som på jorden mest bildas av liv i havet."),
  t("hycean", "Hycean world", "A proposed type of planet with a water ocean under a hydrogen-rich atmosphere.", "Hycean-värld", "En föreslagen typ av planet med ett vattenhav under en väterik atmosfär."),
  t("candidate", "Candidate", "A signal that may be a planet but has not yet been confirmed by other data.", "Kandidat", "En signal som kan vara en planet men som ännu inte bekräftats med andra data."),
  t("falsepos", "False positive", "A signal that looks like a planet but has another cause, such as stellar activity or a binary star.", "Falsklarm", "En signal som liknar en planet men har en annan orsak, till exempel stjärnaktivitet eller en dubbelstjärna."),
  t("sigma", "Sigma (σ)", "A measure of how unlikely a signal is to be chance; 5σ is the usual bar for a discovery.", "Sigma (σ)", "Ett mått på hur osannolikt det är att en signal beror på slumpen; 5σ är den vanliga gränsen för en upptäckt."),
  t("minmass", "Minimum mass", "Radial velocity gives a planet's mass only as a lower limit, because the tilt of the orbit is unknown.", "Minimimassa", "Radialhastighet ger planetens massa bara som en undre gräns, eftersom banans lutning är okänd."),
  t("lightyear", "Light-year", "The distance light travels in a year, about 9.46 trillion kilometres.", "Ljusår", "Sträckan ljuset färdas på ett år, ungefär 9,46 biljoner kilometer."),
  t("coronagraph", "Coronagraph", "A device in a telescope that blocks the light of a star so faint objects next to it can be seen.", "Koronagraf", "En anordning i ett teleskop som blockerar en stjärnas ljus så att svaga objekt intill den syns."),
  t("protoplanet", "Protoplanet", "A planet still forming in the disc of gas and dust around a young star.", "Protoplanet", "En planet som fortfarande bildas i skivan av gas och stoft kring en ung stjärna."),
  t("archive", "NASA Exoplanet Archive", "The catalogue at Caltech/IPAC that keeps NASA's official count of confirmed exoplanets.", "NASA Exoplanet Archive", "Katalogen vid Caltech/IPAC som för NASA:s officiella räkning av bekräftade exoplaneter."),
]);

export const MAX_GLOSSARY_QUERY = 60;

/** Terms whose term or definition (in either language) contains the folded query. */
export function searchGlossary(query, terms = GLOSSARY) {
  const words = fold(String(query ?? "").slice(0, MAX_GLOSSARY_QUERY)).split(" ").filter(Boolean);
  if (!words.length) return [...terms];
  return terms.filter((term) => {
    const hay = fold(`${term.en.term} ${term.en.def} ${term.sv.term} ${term.sv.def}`);
    return words.every((w) => hay.includes(w));
  });
}
