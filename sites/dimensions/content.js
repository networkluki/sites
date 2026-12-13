// Texts for each dimension and sentences built from the counts. Pure: no DOM access.

import { AXES, SHAPE_NAMES, elementCounts, jumpCounts } from "./ncube.js";
import { planesFor } from "./linalg.js";

const NOUNS = [
  ["vertex", "vertices"],
  ["edge", "edges"],
  ["square", "squares"],
  ["cube", "cubes"],
  ["tesseract", "tesseracts"],
  ["penteract", "penteracts"],
];

export function noun(k, count) {
  const [one, many] = NOUNS[k];
  return `${count} ${count === 1 ? one : many}`;
}

export const DIM_INFO = [
  {
    title: "0D · A point",
    text: "A point has no length, width or height: there is no direction to move in. Everything below starts from this one dot.",
    idle: "Press Next or the 1 key to drag the point into a line.",
  },
  {
    title: "1D · A line segment",
    text: "Drag the point one step along a new direction, X. The path it sweeps out is a line segment: two end points and the edge between them.",
    idle: "One direction only: there is no plane to rotate in yet.",
  },
  {
    title: "2D · A square",
    text: "Drag the segment along Y, at right angles to X. Both copies of the segment stay, and each end point leaves a trail. Four vertices, four edges, one square.",
    idle: "Edges along X are red, edges along Y are green.",
  },
  {
    title: "3D · A cube",
    text: "Drag the square along Z, at right angles to both X and Y. The two squares plus the four squares swept out by their edges make the six faces of a cube.",
    idle: "A flat screen shows a shadow of the cube: one coordinate is squashed away.",
  },
  {
    title: "4D · A tesseract",
    text: "Drag the cube along W, a fourth direction at right angles to X, Y and Z. Nobody can point in that direction, but the rule doesn't care: copy every vertex and join each one to its copy. What you see is a shadow. The copy nearer the light looks bigger, so it looks like a cube inside a cube, but all eight cubes are the same size.",
    idle: "Orange edges point along W. Try the XW or ZW slider.",
  },
  {
    title: "5D · A penteract",
    text: "Drag the tesseract along V, a fifth direction at right angles to all the others. 32 vertices, each one with 5 edges. Its shadow passes through two perspective steps (5D → 4D → 3D) before the usual one onto your screen.",
    idle: "Purple edges point along V. That is 32 vertices and 80 edges.",
  },
];

function listAxes(n) {
  const names = AXES.slice(0, n);
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** "Jump 3D → 4D: 8 vertices × 2 = 16 vertices · 12 edges × 2 + 8 trails = 32 edges · …" */
export function jumpSentence(n) {
  const parts = jumpCounts(n);
  if (!parts) return "This is where every jump starts.";
  const before = elementCounts(n - 1);
  const pieces = [];
  for (const { k, swept, total } of parts) {
    if (k === n) {
      if (n === 1) pieces.push("the trail is 1 edge");
      continue;
    }
    if (k === 0) {
      pieces.push(`${noun(0, before[0])} × 2 = ${noun(0, total)}`);
    } else {
      const label = k === 1 ? "trails" : "swept out";
      pieces.push(`${noun(k, before[k])} × 2 + ${swept} ${label} = ${noun(k, total)}`);
    }
  }
  return `Jump ${n - 1}D → ${n}D: ${pieces.join(" · ")}.`;
}

/** Short summary announced after a jump, e.g. "4D tesseract: 16 vertices, 32 edges, …". */
export function statusSentence(n) {
  // The shape itself is left out, except for the segment, whose one edge is the shape.
  const counts = elementCounts(n).slice(0, n === 1 ? 2 : Math.max(n, 1));
  const name = SHAPE_NAMES[n].toLowerCase();
  return `${n}D ${name}: ${counts.map((c, k) => noun(k, c)).join(", ")}.`;
}

export function canvasLabel(n, projection) {
  if (n === 0) return "A single point (0D)";
  const counts = elementCounts(n);
  const how = n <= 2 ? "drawn flat" : `${projection === "parallel" ? "parallel" : "perspective"} projection onto the screen`;
  return `${SHAPE_NAMES[n]} (${n}D), ${how}: ${noun(0, counts[0])} and ${noun(1, counts[1])}, coloured by direction`;
}

export function jumpCaption(from, to) {
  const high = Math.max(from, to);
  const axis = AXES[high - 1];
  if (to > from) {
    if (from === 0) return "Dragging the point along X";
    return `Dragging the ${SHAPE_NAMES[from].toLowerCase()} along ${axis}, at right angles to ${listAxes(from)}`;
  }
  return `Folding the ${axis} direction away: the ${SHAPE_NAMES[from].toLowerCase()} flattens into a ${SHAPE_NAMES[to].toLowerCase()}`;
}

export function planesHint(n) {
  const count = planesFor(n).length;
  if (n < 2) return "Rotation needs two directions to turn between, so a point or a segment has no plane to turn in yet.";
  const list = planesFor(n).map((p) => p.key).join(", ");
  return `${count} plane${count === 1 ? "" : "s"} of rotation in ${n}D (n·(n−1)/2): ${list}.`;
}
