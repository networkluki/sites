// Schematic vegetation-zone boundaries for the map overlay. APPROXIMATE: drawn by hand from
// the general descriptions in Skogsstyrelsen's "Forest management in Sweden" (2020) and
// Skogskunskap. The real boundaries are wide transitions, not lines. Points are
// [longitude, latitude]; each line runs past Sweden's edges and is clipped to the outline.

export const ZONE_LINES = [
  // South of this line: nemoral (southern broadleaf) zone – most of Skåne, the south-west coast.
  { id: "nemoral", points: [[11.0, 57.5], [12.3, 57.0], [13.3, 56.6], [14.5, 56.3], [16.8, 56.0]] },
  // Limes norrlandicus: hemiboreal (south) / boreal (north).
  { id: "limes", points: [[11.0, 60.0], [12.4, 60.3], [13.8, 60.3], [15.5, 60.4], [17.4, 60.65], [19.5, 60.6]] },
  // Southern / northern boreal (very approximate).
  { id: "boreal", points: [[11.5, 61.9], [14.5, 63.6], [17.5, 64.7], [21.0, 65.8], [24.5, 65.9]] },
  // West of this line: mountain birch forest and bare mountains along the Scandes.
  { id: "mountain", points: [[11.5, 61.6], [12.6, 61.9], [12.9, 62.9], [13.9, 64.0], [15.2, 65.4], [16.8, 66.6], [18.4, 67.6], [20.6, 68.3], [22.6, 69.4]] },
];

// Label positions inside each zone; anchor is the SVG text-anchor. The mountain label ends
// just west of its line, so it reads over the mountains and the empty space beyond them.
export const ZONE_LABELS = [
  { id: "nemoral", at: [13.6, 55.75], anchor: "middle" },
  { id: "hemiboreal", at: [14.6, 58.4], anchor: "middle" },
  { id: "southernBoreal", at: [15.9, 62.2], anchor: "middle" },
  { id: "northernBoreal", at: [20.6, 66.5], anchor: "middle" },
  { id: "mountainBirch", at: [15.7, 66.2], anchor: "end" },
];
