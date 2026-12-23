// Volcano types and well-known volcanoes. Pure data in two languages, no DOM.
export const TYPES = Object.freeze(["shield", "strato", "cinder", "caldera", "fissure", "submarine", "super"]);

// [id, name, longitude, latitude, type, country en, country sv, known for en, known for sv]. Places are
// rounded to half degrees and are meant for finding the way on a world map.
const ROWS = [
  ["sthelens", "Mount St. Helens", -122, 46, "strato", "USA", "USA", "lost its top and north side in 1980", "förlorade toppen och norra sidan 1980"],
  ["rainier", "Mount Rainier", -121.5, 47, "strato", "USA", "USA", "covered in ice, with mudflows as the main danger", "täckt av is, med slamströmmar som största fara"],
  ["yellowstone", "Yellowstone", -110.5, 44.5, "super", "USA", "USA", "three huge eruptions in 2.1 million years, and geysers today", "tre enorma utbrott på 2,1 miljoner år, och gejsrar i dag"],
  ["novarupta", "Novarupta", -155, 58.5, "caldera", "Alaska, USA", "Alaska, USA", "the largest eruption of the 20th century, in 1912", "1900-talets största utbrott, 1912"],
  ["kilauea", "Kīlauea", -155.5, 19.5, "shield", "Hawaii, USA", "Hawaii, USA", "one of the most active volcanoes on Earth", "en av jordens mest aktiva vulkaner"],
  ["maunaloa", "Mauna Loa", -156, 19, "shield", "Hawaii, USA", "Hawaii, USA", "the largest active volcano above the sea", "den största aktiva vulkanen ovan havet"],
  ["paricutin", "Parícutin", -102, 19.5, "cinder", "Mexico", "Mexiko", "was born in a cornfield in 1943", "föddes i en majsåker 1943"],
  ["popocatepetl", "Popocatépetl", -98.5, 19, "strato", "Mexico", "Mexiko", "stands near Mexico City and has been active since 1994", "ligger nära Mexico City och har varit aktiv sedan 1994"],
  ["elchichon", "El Chichón", -93, 17.5, "strato", "Mexico", "Mexiko", "a sulphur-rich eruption in 1982", "ett svavelrikt utbrott 1982"],
  ["fuego", "Fuego", -91, 14.5, "strato", "Guatemala", "Guatemala", "small explosions almost every day, and a deadly one in 2018", "små explosioner nästan varje dag, och en dödlig 2018"],
  ["pelee", "Mont Pelée", -61, 15, "strato", "Martinique, France", "Martinique, Frankrike", "destroyed Saint-Pierre in 1902", "förstörde Saint-Pierre 1902"],
  ["soufrierehills", "Soufrière Hills", -62, 16.5, "strato", "Montserrat, UK", "Montserrat, Storbritannien", "a growing dome and explosions from 1995", "en växande lavadom och explosioner från 1995"],
  ["ruiz", "Nevado del Ruiz", -75.5, 5, "strato", "Colombia", "Colombia", "the mudflows of 1985", "slamströmmarna 1985"],
  ["cotopaxi", "Cotopaxi", -78.5, -0.5, "strato", "Ecuador", "Ecuador", "a tall ice-covered cone near Quito", "en hög istäckt kon nära Quito"],
  ["cordoncaulle", "Puyehue-Cordón Caulle", -72, -40.5, "fissure", "Chile", "Chile", "ash around the southern hemisphere in 2011", "aska runt södra halvklotet 2011"],
  ["grimsvotn", "Grímsvötn", -17.5, 64.5, "caldera", "Iceland", "Island", "erupts through a glacier", "får utbrott genom en glaciär"],
  ["laki", "Laki", -18, 64, "fissure", "Iceland", "Island", "a row of craters with 14.7 km³ of lava in 1783–84", "en kraterrad med 14,7 km³ lava 1783–84"],
  ["hekla", "Hekla", -19.5, 64, "strato", "Iceland", "Island", "often gives little warning", "ger ofta kort förvarning"],
  ["surtsey", "Surtsey", -20.5, 63.5, "submarine", "Iceland", "Island", "an island that rose from the sea in 1963", "en ö som steg ur havet 1963"],
  ["vesuvius", "Vesuvius", 14.5, 41, "strato", "Italy", "Italien", "Pompeii in the year 79, and a dense population today", "Pompeji år 79, och tät bebyggelse i dag"],
  ["campi", "Campi Flegrei", 14, 40.5, "caldera", "Italy", "Italien", "ground that rises and sinks by metres", "mark som höjs och sjunker med flera meter"],
  ["stromboli", "Stromboli", 15, 39, "strato", "Italy", "Italien", "small bursts several times an hour, as it has for many centuries", "små utbrott flera gånger i timmen, sedan många århundraden"],
  ["etna", "Etna", 15, 37.5, "strato", "Italy", "Italien", "Europe's most active large volcano", "Europas mest aktiva stora vulkan"],
  ["santorini", "Santorini", 25.5, 36.5, "caldera", "Greece", "Grekland", "a huge Bronze Age eruption", "ett enormt utbrott under bronsåldern"],
  ["lapalma", "Cumbre Vieja", -18, 28.5, "cinder", "La Palma, Spain", "La Palma, Spanien", "85 days of lava in 2021", "85 dygn av lava 2021"],
  ["nyiragongo", "Nyiragongo", 29, -1.5, "strato", "DR Congo", "Kongo-Kinshasa", "a lava lake with unusually runny lava", "en lavasjö med ovanligt lättflytande lava"],
  ["ertaale", "Erta Ale", 40.5, 13.5, "shield", "Ethiopia", "Etiopien", "a lava lake in the desert where plates pull apart", "en lavasjö i öknen där plattor dras isär"],
  ["kilimanjaro", "Kilimanjaro", 37.5, -3, "strato", "Tanzania", "Tanzania", "Africa's highest mountain, asleep for a very long time", "Afrikas högsta berg, vilande sedan mycket länge"],
  ["toba", "Toba", 99, 2.5, "super", "Indonesia", "Indonesien", "the largest eruption of the last 100,000 years", "det största utbrottet på 100\u00a0000 år"],
  ["krakatau", "Krakatau", 105.5, -6, "caldera", "Indonesia", "Indonesien", "1883, and its child Anak Krakatau in 2018", "1883, och dess barn Anak Krakatau 2018"],
  ["merapi", "Merapi", 110.5, -7.5, "strato", "Indonesia", "Indonesien", "domes that collapse into hot avalanches", "lavadomer som rasar och blir askflöden"],
  ["tambora", "Tambora", 118, -8, "caldera", "Indonesia", "Indonesien", "the largest eruption in written history, 1815", "det största utbrottet i skriven historia, 1815"],
  ["pinatubo", "Pinatubo", 120.5, 15, "strato", "Philippines", "Filippinerna", "a successful forecast in 1991", "en lyckad prognos 1991"],
  ["fuji", "Fuji", 138.5, 35.5, "strato", "Japan", "Japan", "last eruption in 1707", "senaste utbrottet 1707"],
  ["sakurajima", "Sakurajima", 130.5, 31.5, "strato", "Japan", "Japan", "frequent ash over the city of Kagoshima", "aska ofta över staden Kagoshima"],
  ["rabaul", "Rabaul", 152, -4, "caldera", "Papua New Guinea", "Papua Nya Guinea", "a harbour town inside a caldera", "en hamnstad inuti en kaldera"],
  ["taupo", "Taupō", 176, -39, "super", "New Zealand", "Nya Zeeland", "a lake in the hollow after a VEI 8 eruption", "en sjö i sänkan efter ett utbrott med VEI 8"],
  ["whakaari", "Whakaari / White Island", 177, -37.5, "strato", "New Zealand", "Nya Zeeland", "a steam explosion with visitors on the island in 2019", "en ångexplosion med besökare på ön 2019"],
  ["hunga", "Hunga Tonga–Hunga Haʻapai", 184.5, -20.5, "submarine", "Tonga", "Tonga", "a plume of 57 km in 2022, the highest ever measured", "en 57 km hög plym 2022, den högsta som mätts"],
  ["erebus", "Erebus", 167, -77.5, "strato", "Antarctica", "Antarktis", "a lava lake surrounded by ice", "en lavasjö omgiven av is"],
];
export const VOLCANOES = Object.freeze(ROWS.map(([id, name, lon, lat, type, en, sv, enText, svText]) => Object.freeze({ id, name, lon, lat, type, en: Object.freeze({ country: en, text: enText }), sv: Object.freeze({ country: sv, text: svText }) })));
export const getVolcano = (id) => VOLCANOES.find((v) => v.id === id) ?? null;

export const MAP = Object.freeze({ west: -170, east: 190, north: 84, south: -84 });
/** Place on the map, both from 0 to 1 (equal steps in degrees). Longitudes west of −170 are moved a lap. */
export function project([lon, lat]) {
  const x = lon < MAP.west ? lon + 360 : lon;
  return [(x - MAP.west) / (MAP.east - MAP.west), (MAP.north - lat) / (MAP.north - MAP.south)];
}
/** The volcano nearest to a place on the map (0–1), or null when none is within `limit` (share of the width). */
export function nearest(fx, fy, limit = 0.05) {
  const ratio = (MAP.north - MAP.south) / (MAP.east - MAP.west);
  let best = null;
  let least = limit;
  for (const v of VOLCANOES) {
    const [x, y] = project([v.lon, v.lat]);
    const d = Math.hypot(x - fx, (y - fy) * ratio);
    if (d < least) [best, least] = [v, d];
  }
  return best;
}
