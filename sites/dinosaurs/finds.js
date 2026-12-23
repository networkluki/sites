// Where the animals were found. Positions are rounded, and the words about the land of that time are
// general knowledge, simplified. Row: [id, longitude, latitude, land, [English place, then], [Swedish]]
// land: which continent today, used only to say whether two animals were found near each other.
const ROWS = [
  ["ischigualasto", -68, -30, "south-america", ["Ischigualasto, Argentina", "Then in the south-west of Pangaea, the one great continent, on a river plain with volcanoes near by."], ["Ischigualasto, Argentina", "Då i sydvästra delen av Pangea, den enda stora kontinenten, på en flodslätt med vulkaner i närheten."]],
  ["ghostranch", -106.5, 36.3, "north-america", ["Ghost Ranch, New Mexico, USA", "Then close to the equator, in western Pangaea, with a dry and a rainy season."], ["Ghost Ranch, New Mexico, USA", "Då nära ekvatorn, i västra Pangea, med torrtid och regntid."]],
  ["trossingen", 8.6, 48.1, "europe", ["Trossingen in Germany and Frick in Switzerland", "Then further south than today, in the middle of Pangaea, on dry plains with muddy hollows."], ["Trossingen i Tyskland och Frick i Schweiz", "Då längre söderut än i dag, mitt i Pangea, på torra slätter med leriga sänkor."]],
  ["kayenta", -110.5, 35.8, "north-america", ["Kayenta Formation, Arizona, USA", "Then in the tropics, with rivers between fields of sand dunes. Pangaea was beginning to split."], ["Kayentaformationen, Arizona, USA", "Då i tropikerna, med floder mellan fält av sanddyner. Pangea började spricka upp."]],
  ["kirkpatrick", 166, -84, "antarctica", ["Mount Kirkpatrick, Antarctica", "Then part of the southern land Gondwana, still far south but forested and without a great ice sheet."], ["Mount Kirkpatrick, Antarktis", "Då en del av sydlandet Gondwana, långt söderut även då men med skog och utan stor inlandsis."]],
  ["elliot", 27.5, -30.5, "africa", ["Elliot and Clarens Formations, South Africa", "Then inside Gondwana, joined to South America and Antarctica. It was becoming a desert."], ["Elliot- och Clarensformationerna, Sydafrika", "Då inne i Gondwana, hopsatt med Sydamerika och Antarktis. Det höll på att bli öken."]],
  ["kulinda", 115, 51.5, "asia", ["Kulinda, south-east Siberia, Russia", "Then near the shore of an ocean that has since closed between Siberia and Mongolia, among volcanoes."], ["Kulinda, sydöstra Sibirien, Ryssland", "Då nära kusten till ett hav som sedan slutits mellan Sibirien och Mongoliet, bland vulkaner."]],
  ["tiaojishan", 119.5, 41, "asia", ["Tiaojishan Formation, Liaoning, China", "Then forest and lakes at about the same distance from the equator as today, with volcanoes."], ["Tiaojishanformationen, Liaoning, Kina", "Då skog och sjöar på ungefär samma avstånd från ekvatorn som i dag, med vulkaner."]],
  ["morrison", -108.5, 40, "north-america", ["Morrison Formation, western USA; some of its animals also in Portugal", "Then a wide, partly dry plain with rivers. The Atlantic was still narrow, so animals could spread between America and Europe."], ["Morrisonformationen, västra USA; en del av djuren också i Portugal", "Då en vid, delvis torr slätt med floder. Atlanten var ännu smal, så djur kunde sprida sig mellan Amerika och Europa."]],
  ["tendaguru", 39, -9.7, "africa", ["Tendaguru, Tanzania", "Then on the coast of a new sea, as Africa was coming apart from Madagascar and India."], ["Tendaguru, Tanzania", "Då vid kusten av ett nytt hav, när Afrika höll på att skiljas från Madagaskar och Indien."]],
  ["langenberg", 10.5, 51.9, "europe", ["Langenberg quarry, Lower Saxony, Germany", "Then islands in a warm shallow sea. Most of Europe was islands."], ["Stenbrottet Langenberg, Niedersachsen, Tyskland", "Då öar i ett varmt, grunt hav. Större delen av Europa bestod av öar."]],
  ["solnhofen", 11, 48.9, "europe", ["Solnhofen area, Bavaria, Germany; Canjuers, France", "Then lagoons between reefs and low islands. Salty, still water let fine details be preserved."], ["Solnhofenområdet, Bayern, Tyskland; Canjuers, Frankrike", "Då laguner mellan rev och låga öar. Salt, stilla vatten gjorde att fina detaljer bevarades."]],
  ["surrey", -0.4, 51.2, "europe", ["Smokejacks pit, Surrey, England", "Then wetlands and rivers a little further south than today."], ["Lertaget Smokejacks, Surrey, England", "Då våtmarker och floder lite längre söderut än i dag."]],
  ["cedarmountain", -109.7, 38.8, "north-america", ["Cedar Mountain Formation, Utah, USA", "Then river plains, before the inland sea had cut North America in two."], ["Cedar Mountain-formationen, Utah, USA", "Då flodslätter, innan innanhavet hade delat Nordamerika i två."]],
  ["bernissart", 3.65, 50.5, "europe", ["Bernissart, Belgium; also England and Spain", "Then marshes and lakes on one of Europe's larger islands."], ["Bernissart, Belgien; också England och Spanien", "Då träsk och sjöar på en av Europas större öar."]],
  ["yixian", 121, 41.4, "asia", ["Yixian Formation, Liaoning, China", "Then lakes and forest beneath active volcanoes. Fine ash and mud preserved skin and feathers."], ["Yixianformationen, Liaoning, Kina", "Då sjöar och skog under verksamma vulkaner. Fin aska och lera bevarade hud och fjädrar."]],
  ["jiufotang", 120.3, 41.6, "asia", ["Jiufotang Formation, Liaoning, China", "Then the same lake country as the Yixian Formation, a little later."], ["Jiufotangformationen, Liaoning, Kina", "Då samma sjölandskap som Yixianformationen, lite senare."]],
  ["cloverly", -108.5, 45, "north-america", ["Cloverly Formation, Montana and Wyoming, USA", "Then river plains west of a growing inland sea."], ["Cloverlyformationen, Montana och Wyoming, USA", "Då flodslätter väster om ett växande innanhav."]],
  ["fortmcmurray", -111.5, 57, "north-america", ["Oil-sand mine north of Fort McMurray, Alberta, Canada", "Then the bottom of the inland sea. The body had drifted out from the coast before it sank."], ["Oljesandsgruva norr om Fort McMurray, Alberta, Kanada", "Då botten av innanhavet. Kroppen hade drivit ut från kusten innan den sjönk."]],
  ["lospozos", -68.5, -43.5, "south-america", ["La Flecha ranch, Chubut, Argentina", "Then a river plain with forest. South America had almost come free from Africa."], ["Gården La Flecha, Chubut, Argentina", "Då en flodslätt med skog. Sydamerika hade nästan skilts från Afrika."]],
  ["kemkem", -4.2, 31, "africa", ["Kem Kem beds, Morocco, and Bahariya, Egypt", "Then great river deltas on the north coast of Africa, full of large fish and crocodiles, where the Sahara is now."], ["Kem Kem-lagren, Marocko, och Bahariya, Egypten", "Då stora floddeltan på Afrikas nordkust, fulla av stora fiskar och krokodiler, där Sahara ligger nu."]],
  ["candeleros", -68.8, -39.3, "south-america", ["Candeleros Formation, Neuquén, Argentina", "Then rivers and dunes. South America had almost come free from Africa."], ["Candelerosformationen, Neuquén, Argentina", "Då floder och dyner. Sydamerika hade nästan skilts från Afrika."]],
  ["huincul", -69.2, -38.6, "south-america", ["Huincul Formation, Neuquén, Argentina", "Then wooded river plains, a few million years after the Candeleros Formation."], ["Huinculformationen, Neuquén, Argentina", "Då skogiga flodslätter, några miljoner år efter Candelerosformationen."]],
  ["twomedicine", -112.5, 48, "north-america", ["Two Medicine Formation, Montana, USA", "Then higher ground between young mountains and the inland sea. North America was two lands."], ["Two Medicine-formationen, Montana, USA", "Då högre mark mellan unga berg och innanhavet. Nordamerika var två landmassor."]],
  ["dinosaurpark", -111.5, 50.8, "north-america", ["Dinosaur Park Formation, Alberta, Canada", "Then a warm, wet coastal plain on the western shore of the inland sea."], ["Dinosaur Park-formationen, Alberta, Kanada", "Då en varm och våt kustslätt på innanhavets västra strand."]],
  ["djadochta", 103.7, 44.2, "asia", ["Djadochta Formation, Gobi Desert, Mongolia", "Then a desert with dunes, as today. Animals were sometimes buried by collapsing or wet sand."], ["Djadochtaformationen, Gobiöknen, Mongoliet", "Då en öken med dyner, som i dag. Djur begravdes ibland av sand som rasade eller var blöt."]],
  ["nemegt", 101, 43.4, "asia", ["Nemegt Formation, Gobi Desert, Mongolia", "Then rivers and wet woodland, in a wetter time than the Djadochta Formation."], ["Nemegtformationen, Gobiöknen, Mongoliet", "Då floder och fuktig skog, i en blötare tid än Djadochtaformationen."]],
  ["hellcreek", -106.5, 47.3, "north-america", ["Hell Creek Formation, Montana and the Dakotas, USA; also Canada", "Then a warm, wooded lowland. The inland sea was drawing back."], ["Hell Creek-formationen, Montana och Dakota, USA; också Kanada", "Då ett varmt, skogigt lågland. Innanhavet höll på att dra sig tillbaka."]],
  ["lacolonia", -67.5, -42.6, "south-america", ["La Colonia Formation, Chubut, Argentina", "Then a coastal plain. South America was an island continent, or nearly so."], ["La Colonia-formationen, Chubut, Argentina", "Då en kustslätt. Sydamerika var en ökontinent, eller nästan."]],
  ["texas", -99.5, 33.7, "north-america", ["Red beds of Texas and Oklahoma, USA", "Then near the equator in the young Pangaea, long before the first dinosaur."], ["Röda lager i Texas och Oklahoma, USA", "Då nära ekvatorn i det unga Pangea, långt före den första dinosaurien."]],
  ["somerset", -3, 51.1, "europe", ["Somerset and Dorset, England", "Then a shallow sea with islands."], ["Somerset och Dorset, England", "Då ett grunt hav med öar."]],
  ["kansas", -100.5, 38.8, "north-america", ["Chalk and shale of Kansas, USA", "Then the middle of the inland sea, far from any shore."], ["Krita och skiffer i Kansas, USA", "Då mitt i innanhavet, långt från land."]],
  ["maastricht", 5.7, 50.8, "europe", ["Maastricht, the Netherlands", "Then a warm chalk sea."], ["Maastricht, Nederländerna", "Då ett varmt krithav."]],
  ["bigbend", -103.2, 29.3, "north-america", ["Big Bend, Texas, USA", "Then a river plain, no longer at the sea shore."], ["Big Bend, Texas, USA", "Då en flodslätt, inte längre vid havet."]],
  ["kristianstad", 14.2, 56.05, "europe", ["Kristianstad Basin, Scania, Sweden", "Then rocky islands and shores in a warm sea, about 80 million years ago."], ["Kristianstadsbassängen, Skåne, Sverige", "Då klippiga öar och stränder i ett varmt hav, för ungefär 80 miljoner år sedan."]],
  ["vallakra", 12.85, 55.95, "europe", ["Vallåkra and Höganäs, Scania, Sweden", "Then a delta with coal swamps, about 200 million years ago."], ["Vallåkra och Höganäs, Skåne, Sverige", "Då ett delta med kolträsk, för ungefär 200 miljoner år sedan."]],
];
export const PLACES = Object.freeze(ROWS.map(([id, lon, lat, land, en, sv]) => Object.freeze({ id, lon, lat, land, en: Object.freeze({ name: en[0], then: en[1] }), sv: Object.freeze({ name: sv[0], then: sv[1] }) })));
export const getPlace = (id) => PLACES.find((p) => p.id === id) ?? null;

export const MAP = Object.freeze({ west: -170, east: 190, north: 84, south: -88 });
/** Longitude and latitude to a share of the map's width and height. */
export function project([lon, lat]) {
  const x = lon < MAP.west ? lon + 360 : lon;
  return [(x - MAP.west) / (MAP.east - MAP.west), (MAP.north - lat) / (MAP.north - MAP.south)];
}
/** The place nearest to a point on the map (shares of width and height), within a limit; else null. */
export function nearestPlace(fx, fy, limit = 0.05) {
  let best = null;
  for (const p of PLACES) {
    const [x, y] = project([p.lon, p.lat]);
    const d = Math.hypot(x - fx, (y - fy) * ((MAP.north - MAP.south) / (MAP.east - MAP.west)));
    if (d <= limit && (!best || d < best.d)) best = { id: p.id, d };
  }
  return best?.id ?? null;
}
