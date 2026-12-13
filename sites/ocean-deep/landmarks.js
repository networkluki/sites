// Scale landmarks: silhouettes hung upside down from the surface, so their heights can
// be compared with depths. Pure: no DOM access, so Node can unit-test the geometry.
//
// Outlines are drawn here by hand and are stylised, not surveyed. Each point is
// [x, f]: x from -1 (left) to 1 (right) of the silhouette's half-width, and f the
// fraction of the height from the base (0, at the surface) to the top (1, the deepest
// point). The heights themselves live in content.js with their sources.
//
// The page's depth scale is not linear (see SEGMENTS in depth.js), so every point is
// mapped through depthToY, and edges that cross a segment boundary get an extra point
// there. That keeps each part of a silhouette at its true depth.
import { SEGMENTS, depthToY } from "./depth.js";

export const LANDMARK_SHAPES = Object.freeze({
  maunakea: {
    halfWidth: 78,
    points: [
      [-1, 0], [-0.86, 0.22], [-0.7, 0.46], [-0.52, 0.68], [-0.36, 0.84], [-0.22, 0.93], [-0.13, 0.97],
      [-0.09, 1], [-0.04, 0.985], [0.03, 1], [0.08, 0.98], [0.18, 0.95], [0.34, 0.87], [0.5, 0.72],
      [0.68, 0.5], [0.85, 0.25], [1, 0],
    ],
  },
  fuji: {
    halfWidth: 62,
    points: [
      [-1, 0], [-0.72, 0.16], [-0.48, 0.38], [-0.3, 0.62], [-0.18, 0.84], [-0.11, 0.97], [-0.06, 1],
      [-0.02, 0.985], [0.02, 0.985], [0.06, 1], [0.11, 0.97], [0.18, 0.84], [0.3, 0.62], [0.48, 0.38],
      [0.72, 0.16], [1, 0],
    ],
  },
  everest: {
    halfWidth: 50,
    points: [
      [-1, 0], [-0.84, 0.12], [-0.72, 0.18], [-0.64, 0.32], [-0.5, 0.4], [-0.42, 0.54], [-0.3, 0.6],
      [-0.24, 0.74], [-0.13, 0.82], [-0.06, 0.94], [0, 1], [0.07, 0.92], [0.15, 0.87], [0.21, 0.76],
      [0.32, 0.69], [0.4, 0.55], [0.52, 0.47], [0.6, 0.35], [0.73, 0.25], [0.86, 0.13], [1, 0],
    ],
  },
  burj: {
    halfWidth: 15,
    points: [
      [-1, 0], [-1, 0.08], [-0.8, 0.1], [-0.8, 0.25], [-0.62, 0.27], [-0.62, 0.42], [-0.46, 0.44],
      [-0.46, 0.56], [-0.32, 0.58], [-0.32, 0.68], [-0.2, 0.7], [-0.2, 0.76], [-0.1, 0.78], [-0.06, 0.86],
      [-0.025, 0.9], [0, 1], [0.025, 0.9], [0.06, 0.86], [0.1, 0.78], [0.2, 0.76], [0.2, 0.7],
      [0.32, 0.68], [0.32, 0.58], [0.46, 0.56], [0.46, 0.44], [0.62, 0.42], [0.62, 0.27], [0.8, 0.25],
      [0.8, 0.1], [1, 0.08], [1, 0],
    ],
  },
  eiffel: {
    halfWidth: 24,
    points: [
      [-1, 0], [-0.72, 0.06], [-0.52, 0.12], [-0.44, 0.17], [-0.52, 0.175], [-0.52, 0.19], [-0.36, 0.195],
      [-0.27, 0.3], [-0.23, 0.345], [-0.28, 0.35], [-0.28, 0.365], [-0.17, 0.37], [-0.1, 0.6],
      [-0.065, 0.83], [-0.1, 0.835], [-0.1, 0.85], [-0.045, 0.855], [-0.03, 0.92], [-0.012, 0.925],
      [-0.012, 1], [0.012, 1], [0.012, 0.925], [0.03, 0.92], [0.045, 0.855], [0.1, 0.85], [0.1, 0.835],
      [0.065, 0.83], [0.1, 0.6], [0.17, 0.37], [0.28, 0.365], [0.28, 0.35], [0.23, 0.345], [0.27, 0.3],
      [0.36, 0.195], [0.52, 0.19], [0.52, 0.175], [0.44, 0.17], [0.52, 0.12], [0.72, 0.06], [1, 0],
      // the arch between the legs
      [0.6, 0], [0.48, 0.05], [0.32, 0.09], [0.16, 0.115], [0, 0.12], [-0.16, 0.115], [-0.32, 0.09],
      [-0.48, 0.05], [-0.6, 0],
    ],
  },
  statue: {
    halfWidth: 13,
    points: [
      [-1, 0], [-1, 0.12], [-0.72, 0.14], [-0.72, 0.48], [-0.46, 0.5], [-0.42, 0.6], [-0.34, 0.7],
      [-0.26, 0.73], [-0.12, 0.745], [-0.14, 0.79], [-0.26, 0.815], [-0.1, 0.82], [-0.08, 0.85],
      [0, 0.83], [0.06, 0.85], [0.1, 0.82], [0.22, 0.815], [0.13, 0.79], [0.12, 0.745], [0.22, 0.73],
      [0.28, 0.9], [0.25, 0.93], [0.3, 0.965], [0.35, 1], [0.4, 0.965], [0.44, 0.93], [0.4, 0.9],
      [0.34, 0.88], [0.3, 0.72], [0.36, 0.66], [0.42, 0.58], [0.46, 0.5], [0.72, 0.48], [0.72, 0.14],
      [1, 0.12], [1, 0],
    ],
  },
});

// Depths where the page's px-per-metre changes.
const BREAKS = SEGMENTS.slice(0, -1).map(([, to]) => to);

// Points [x, depth in m] with extra points where an edge crosses a scale boundary.
export function outlineDepths(points, height) {
  const out = [];
  points.forEach(([x0, f0], i) => {
    const [x1, f1] = points[(i + 1) % points.length];
    const d0 = f0 * height;
    const d1 = f1 * height;
    out.push([x0, d0]);
    const between = BREAKS.filter((b) => b > Math.min(d0, d1) && b < Math.max(d0, d1));
    if (d1 < d0) between.reverse();
    for (const b of between) out.push([x0 + ((x1 - x0) * (b - d0)) / (d1 - d0), b]);
  });
  return out;
}

// SVG path for a silhouette in px: x around cx, y from the surface (0) down.
export function landmarkPath(points, height, halfWidth, cx, mapY = depthToY) {
  const coords = outlineDepths(points, height).map(([x, d]) => `${(cx + x * halfWidth).toFixed(1)} ${mapY(d).toFixed(1)}`);
  return `M${coords.join("L")}Z`;
}
