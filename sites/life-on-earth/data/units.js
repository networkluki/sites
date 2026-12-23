// Eons, eras, periods and epochs with the ages (in millions of years, Ma) and the colours of the
// International Chronostratigraphic Chart, read from the ICS's own data file. This is the only
// place where they are written down.
export const CHART_VERSION = "2026-06";
export const RANKS = Object.freeze(["eon", "era", "period", "epoch"]);

const U = ([id, rank, parent, from, to, colour, en, sv]) => Object.freeze({ id, rank, parent, from, to, colour, en, sv });
export const UNITS = Object.freeze([
  // id, rank, parent, from (Ma), to (Ma), colour, English, Swedish
  ["hadean", "eon", null, 4567, 4031, "#AE027E", "Hadean", "Hadeikum"],
  ["archean", "eon", null, 4031, 2500, "#F0047F", "Archean", "Arkeikum"],
  ["proterozoic", "eon", null, 2500, 538.8, "#F73563", "Proterozoic", "Proterozoikum"],
  ["phanerozoic", "eon", null, 538.8, 0, "#9AD9DD", "Phanerozoic", "Fanerozoikum"],

  ["eoarchean", "era", "archean", 4031, 3600, "#DA037F", "Eoarchean", "Eoarkeikum"],
  ["paleoarchean", "era", "archean", 3600, 3200, "#F4449F", "Paleoarchean", "Paleoarkeikum"],
  ["mesoarchean", "era", "archean", 3200, 2800, "#F768A9", "Mesoarchean", "Mesoarkeikum"],
  ["neoarchean", "era", "archean", 2800, 2500, "#F99BC1", "Neoarchean", "Neoarkeikum"],
  ["paleoproterozoic", "era", "proterozoic", 2500, 1600, "#F74370", "Paleoproterozoic", "Paleoproterozoikum"],
  ["mesoproterozoic", "era", "proterozoic", 1600, 1000, "#FDB462", "Mesoproterozoic", "Mesoproterozoikum"],
  ["neoproterozoic", "era", "proterozoic", 1000, 538.8, "#FEB342", "Neoproterozoic", "Neoproterozoikum"],
  ["paleozoic", "era", "phanerozoic", 538.8, 251.902, "#99C08D", "Paleozoic", "Paleozoikum"],
  ["mesozoic", "era", "phanerozoic", 251.902, 66, "#67C5CA", "Mesozoic", "Mesozoikum"],
  ["cenozoic", "era", "phanerozoic", 66, 0, "#F2F91D", "Cenozoic", "Kenozoikum"],

  ["siderian", "period", "paleoproterozoic", 2500, 2300, "#F74F7C", "Siderian", "Siderium"],
  ["rhyacian", "period", "paleoproterozoic", 2300, 2050, "#F75B89", "Rhyacian", "Rhyacium"],
  ["orosirian", "period", "paleoproterozoic", 2050, 1800, "#F76898", "Orosirian", "Orosirium"],
  ["statherian", "period", "paleoproterozoic", 1800, 1600, "#F875A7", "Statherian", "Statherium"],
  ["calymmian", "period", "mesoproterozoic", 1600, 1400, "#FDC07A", "Calymmian", "Calymmium"],
  ["ectasian", "period", "mesoproterozoic", 1400, 1200, "#FDCC8A", "Ectasian", "Ectasium"],
  ["stenian", "period", "mesoproterozoic", 1200, 1000, "#FED99A", "Stenian", "Stenium"],
  ["tonian", "period", "neoproterozoic", 1000, 720, "#FEBF4E", "Tonian", "Tonium"],
  ["cryogenian", "period", "neoproterozoic", 720, 635, "#FECC5C", "Cryogenian", "Kryogenium"],
  ["ediacaran", "period", "neoproterozoic", 635, 538.8, "#FED96A", "Ediacaran", "Ediacara"],
  ["cambrian", "period", "paleozoic", 538.8, 486.85, "#7FA056", "Cambrian", "Kambrium"],
  ["ordovician", "period", "paleozoic", 486.85, 443.1, "#009270", "Ordovician", "Ordovicium"],
  ["silurian", "period", "paleozoic", 443.1, 419.62, "#B3E1B6", "Silurian", "Silur"],
  ["devonian", "period", "paleozoic", 419.62, 358.86, "#CB8C37", "Devonian", "Devon"],
  ["carboniferous", "period", "paleozoic", 358.86, 298.9, "#67A599", "Carboniferous", "Karbon"],
  ["permian", "period", "paleozoic", 298.9, 251.902, "#F04028", "Permian", "Perm"],
  ["triassic", "period", "mesozoic", 251.902, 201.4, "#812B92", "Triassic", "Trias"],
  ["jurassic", "period", "mesozoic", 201.4, 143.1, "#34B2C9", "Jurassic", "Jura"],
  ["cretaceous", "period", "mesozoic", 143.1, 66, "#7FC64E", "Cretaceous", "Krita"],
  ["paleogene", "period", "cenozoic", 66, 23.04, "#FD9A52", "Paleogene", "Paleogen"],
  ["neogene", "period", "cenozoic", 23.04, 2.58, "#FFE619", "Neogene", "Neogen"],
  ["quaternary", "period", "cenozoic", 2.58, 0, "#F9F97F", "Quaternary", "Kvartär"],

  ["paleocene", "epoch", "paleogene", 66, 56, "#FDA75F", "Paleocene", "Paleocen"],
  ["eocene", "epoch", "paleogene", 56, 33.9, "#FDB46C", "Eocene", "Eocen"],
  ["oligocene", "epoch", "paleogene", 33.9, 23.04, "#FEC07A", "Oligocene", "Oligocen"],
  ["miocene", "epoch", "neogene", 23.04, 5.333, "#FFFF00", "Miocene", "Miocen"],
  ["pliocene", "epoch", "neogene", 5.333, 2.58, "#FFFF99", "Pliocene", "Pliocen"],
  ["pleistocene", "epoch", "quaternary", 2.58, 0.0117, "#FFEFAF", "Pleistocene", "Pleistocen"],
  ["holocene", "epoch", "quaternary", 0.0117, 0, "#FEEBD2", "Holocene", "Holocen"],
].map(U));

const BY_ID = new Map(UNITS.map((u) => [u.id, u]));
export const getUnit = (id) => BY_ID.get(id) ?? null;
export const unitsOf = (rank) => UNITS.filter((u) => u.rank === rank);

/** The unit of a rank at a time, or null. A boundary belongs to the younger unit. */
export const unitAt = (ma, rank) => UNITS.find((u) => u.rank === rank && ma <= u.from && (ma > u.to || (u.to === 0 && ma === 0))) ?? null;

/** The names of the units at a time, from eon to epoch. */
export const unitPath = (ma) => RANKS.map((rank) => unitAt(ma, rank)).filter(Boolean);
