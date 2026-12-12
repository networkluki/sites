// Keyboard adjacency graphs for detecting keyboard walks (qwerty, asdf, 1qaz).
// Built the same way zxcvbn builds them: each key's neighbours in a fixed
// direction order, so a walk's "turns" can be counted.

// A US QWERTY keyboard. Each row is indented one more space than the one
// above, which models the physical slant of the rows.
const QWERTY_ROWS = [
  "",
  "`~ 1! 2@ 3# 4$ 5% 6^ 7& 8* 9( 0) -_ =+",
  "    qQ wW eE rR tT yY uU iI oO pP [{ ]} \\|",
  "     aA sS dD fF gG hH jJ kK lL ;: '\"",
  "      zZ xX cC vV bB nN mM ,< .> /?",
];

// A numeric keypad (keys are aligned in a grid).
const KEYPAD_ROWS = [
  "",
  "  / * -",
  "7 8 9 +",
  "4 5 6",
  "1 2 3",
  "  0 .",
];

function slantedNeighbours(x, y) {
  return [[x - 1, y], [x, y - 1], [x + 1, y - 1], [x + 1, y], [x, y + 1], [x - 1, y + 1]];
}

function alignedNeighbours(x, y) {
  return [[x - 1, y], [x - 1, y - 1], [x, y - 1], [x + 1, y - 1], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x - 1, y + 1]];
}

// Returns { char: [neighbour token or null, ...] }. A token is the string of
// characters on one key, unshifted first ("qQ"). Both characters of a key map
// to the same neighbour list.
export function buildGraph(rows, slanted) {
  const positions = new Map();
  const tokenSize = rows.join(" ").trim().split(/\s+/)[0].length;
  const xUnit = tokenSize + 1;
  rows.forEach((line, y) => {
    const slant = slanted ? y - 1 : 0;
    for (const match of line.matchAll(/\S+/g)) {
      const offset = match.index - slant;
      if (offset % xUnit !== 0 || match[0].length !== tokenSize) throw new Error(`bad keyboard layout near ${match[0]}`);
      positions.set(`${offset / xUnit},${y}`, match[0]);
    }
  });
  const graph = {};
  for (const [key, token] of positions) {
    const [x, y] = key.split(",").map(Number);
    const coords = slanted ? slantedNeighbours(x, y) : alignedNeighbours(x, y);
    const neighbours = coords.map(([cx, cy]) => positions.get(`${cx},${cy}`) ?? null);
    for (const ch of token) graph[ch] = neighbours;
  }
  return Object.freeze(graph);
}

function stats(graph) {
  const keys = Object.keys(graph);
  const degreeSum = keys.reduce((sum, k) => sum + graph[k].filter(Boolean).length, 0);
  return { startingPositions: keys.length, averageDegree: degreeSum / keys.length };
}

const qwerty = buildGraph(QWERTY_ROWS, true);
const keypad = buildGraph(KEYPAD_ROWS, false);

export const KEYBOARDS = Object.freeze({
  qwerty: Object.freeze({ name: "qwerty", label: "QWERTY keyboard", graph: qwerty, shiftable: true, ...stats(qwerty) }),
  keypad: Object.freeze({ name: "keypad", label: "number keypad", graph: keypad, shiftable: false, ...stats(keypad) }),
});
