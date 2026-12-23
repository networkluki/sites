// The things to compare with, drawn in the same way as the animals. The sizes of the car and the bus are
// typical ones that we have chosen ourselves; the person has the height that the reader sets.
import { bounds, closed, ellipse, tube } from "./geometry.js?v=f4486934cb";

export const PROP_IDS = Object.freeze(["human", "car", "bus"]);
export const PROP_SIZE = Object.freeze({ car: Object.freeze({ length: 4.5, height: 1.5 }), bus: Object.freeze({ length: 12, height: 3.1 }) });
export const HUMAN = Object.freeze({ min: 80, max: 220, start: 170 }); // centimetres

const wheel = (x, r) => ({ kind: "hole", points: ellipse(x, r, r * 0.45, r * 0.45, 20) });
const SHAPES = {
  // One high. A person standing with one arm a little out.
  human: () => ({
    parts: [
      { layer: "far", points: tube([[0.225, 0.5, 0.085], [0.235, 0.28, 0.066], [0.24, 0.05, 0.042]]) }, { layer: "far", points: [[0.215, 0.045], [0.265, 0.045], [0.315, 0.012], [0.315, 0], [0.215, 0]] },
      { layer: "far", points: tube([[0.27, 0.79, 0.05], [0.325, 0.63, 0.04], [0.35, 0.47, 0.034]]) },
      { layer: "body", points: ellipse(0.2, 0.932, 0.054, 0.068) }, { layer: "body", points: tube([[0.2, 0.89, 0.05], [0.2, 0.83, 0.06]]) },
      { layer: "body", points: closed([[0.12, 0.815], [0.2, 0.84], [0.28, 0.815], [0.275, 0.68], [0.262, 0.58], [0.276, 0.47], [0.2, 0.45], [0.124, 0.47], [0.138, 0.58], [0.125, 0.68]], 5) },
      { layer: "body", points: tube([[0.165, 0.5, 0.09], [0.16, 0.28, 0.068], [0.155, 0.05, 0.044]]) }, { layer: "body", points: [[0.13, 0.045], [0.18, 0.045], [0.235, 0.012], [0.235, 0], [0.13, 0]] },
      { layer: "near", points: tube([[0.135, 0.79, 0.052], [0.105, 0.63, 0.042], [0.1, 0.47, 0.034]]) },
    ], lines: [] }),
  // In metres, then scaled to one long.
  car: () => ({
    parts: [
      { layer: "body", points: closed([[0.02, 0.45], [0.02, 0.8], [0.12, 0.98], [0.75, 1.02], [1.25, 1.42], [1.9, 1.5], [2.5, 1.46], [3.15, 1.04], [4.0, 0.92], [4.42, 0.74], [4.5, 0.5], [4.4, 0.26], [2.2, 0.22], [0.14, 0.26]], 4).map(([x, y]) => [Math.min(4.5, Math.max(0, x)), Math.min(1.5, y)]) },
      { layer: "near", points: ellipse(0.95, 0.32, 0.32, 0.32) }, { layer: "near", points: ellipse(3.6, 0.32, 0.32, 0.32) },
    ].map((p) => ({ ...p, points: p.points.map(([x, y]) => [x / 4.5, y / 4.5]) })),
    lines: [wheel(0.95, 0.32), wheel(3.6, 0.32), { kind: "hole", points: [[0.98, 1.04], [1.36, 1.36], [1.88, 1.39], [1.88, 1.04]] }, { kind: "hole", points: [[2, 1.04], [2, 1.39], [2.42, 1.36], [2.9, 1.04]] }].map((l) => ({ ...l, points: l.points.map(([x, y]) => [x / 4.5, y / 4.5]) })),
  }),
  bus: () => {
    const at = (list) => list.map(([x, y]) => [x / 12, y / 12]);
    return {
      parts: [
        { layer: "body", points: at([[0, 0.4], [0, 2.95], [0.15, 3.1], [11.7, 3.1], [11.9, 2.95], [12, 1.4], [12, 0.4], [11.8, 0.32], [0.15, 0.32]]) },
        { layer: "near", points: at(ellipse(3, 0.5, 0.5, 0.5)) }, { layer: "near", points: at(ellipse(9.6, 0.5, 0.5, 0.5)) },
      ],
      lines: [{ kind: "hole", points: at(ellipse(3, 0.5, 0.22, 0.22, 20)) }, { kind: "hole", points: at(ellipse(9.6, 0.5, 0.22, 0.22, 20)) },
        ...[0.4, 2, 3.6, 5.2, 6.8, 8.4].map((x) => ({ kind: "hole", points: at([[x, 1.6], [x, 2.7], [x + 1.35, 2.7], [x + 1.35, 1.6]]) })),
        { kind: "hole", points: at([[10.1, 0.55], [10.1, 2.7], [10.95, 2.7], [10.95, 0.55]]) }, { kind: "hole", points: at([[11.25, 1.5], [11.25, 2.7], [11.72, 2.7], [11.85, 1.5]]) }],
    };
  },
};
const cache = new Map();
/** The drawing of a person (one high), the car or the bus (one long). */
export function propDrawing(id) {
  if (!PROP_IDS.includes(id)) return null;
  if (!cache.has(id)) {
    const raw = SHAPES[id]();
    const box = bounds(raw.parts.map((p) => p.points));
    const shift = ([x, y]) => [x - box.left, y];
    const parts = raw.parts.map((p) => ({ layer: p.layer, points: p.points.map(shift) }));
    cache.set(id, Object.freeze({ by: id === "human" ? "height" : "length", parts, lines: raw.lines.map((l) => ({ kind: l.kind, points: l.points.map(shift) })), box: bounds(parts.map((p) => p.points)), outer: bounds(parts.map((p) => p.points)) }));
  }
  return cache.get(id);
}
