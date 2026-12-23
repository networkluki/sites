// Four ships that have been found, with their measurements (metres) and where those come from.
// null: not known from the find (no sail has been preserved whole; those with a figure are estimates
// made for reconstructions). side, mast and curl only shape the drawing.
// The drawings are our own side views: length, sides and mast are to scale, details are simplified.
export const SHIPS = Object.freeze([
  { id: "oseberg", kind: "both", length: 21.6, beam: 5.1, oars: 30, crew: null, sail: null, cargo: null, side: 1.5, mast: 9.5, curl: 2.6, found: 1904, sources: ["khm"] },
  { id: "gokstad", kind: "both", length: 23.2, beam: 5.2, oars: 32, crew: null, sail: null, cargo: null, side: 1.9, mast: 12, curl: 1.4, found: 1880, sources: ["khm"] },
  { id: "skuldelev1", kind: "cargo", length: 16, beam: 4.8, oars: null, crew: [6, 8], sail: [90, 90], cargo: [20, 25], side: 2.1, mast: 11, curl: 0.7, found: 1962, sources: ["vsm"] },
  { id: "skuldelev2", kind: "long", length: 30, beam: 3.8, oars: 60, crew: [65, 70], sail: [112, 120], cargo: null, side: 1.8, mast: 13, curl: 1.1, found: 1962, sources: ["vsm"] },
]);
export const SHIP_BY_ID = Object.freeze(Object.fromEntries(SHIPS.map((ship) => [ship.id, ship])));
export const BUILD_STEPS = 7;
