// Player movement against a tile grid. Pure: the map is isSolid(tileX, tileY).
// The player is a square of half-size `radius` centred on (x, y).

export const PLAYER_RADIUS = 0.3;
const EPSILON = 1e-6;

export function overlapsSolid(isSolid, x, y, radius = PLAYER_RADIUS) {
  const x0 = Math.floor(x - radius);
  const x1 = Math.floor(x + radius - EPSILON);
  const y0 = Math.floor(y - radius);
  const y1 = Math.floor(y + radius - EPSILON);
  for (let ty = y0; ty <= y1; ty += 1) {
    for (let tx = x0; tx <= x1; tx += 1) {
      if (isSolid(tx, ty)) return true;
    }
  }
  return false;
}

// Moves one axis by a small step (never more than the radius), stopping flush
// against the first solid tile.
function stepAxis(isSolid, x, y, delta, radius, horizontal) {
  const nx = horizontal ? x + delta : x;
  const ny = horizontal ? y : y + delta;
  if (!overlapsSolid(isSolid, nx, ny, radius)) return { x: nx, y: ny, blocked: false };
  const pos = horizontal ? nx : ny;
  // Snap to the tile edge in the direction of travel.
  const snapped = delta > 0 ? Math.floor(pos + radius) - radius - EPSILON : Math.floor(pos - radius) + 1 + radius + EPSILON;
  const sx = horizontal ? snapped : x;
  const sy = horizontal ? y : snapped;
  const moved = horizontal ? (snapped - x) * delta > 0 : (snapped - y) * delta > 0;
  if (moved && !overlapsSolid(isSolid, sx, sy, radius)) return { x: sx, y: sy, blocked: true };
  return { x, y, blocked: true };
}

// Moves by (dx, dy) with wall sliding: each axis is resolved separately, so
// pushing diagonally into a wall keeps the motion along it. Long moves are
// split into sub-steps shorter than the radius, so fast movement cannot jump
// through a one-tile wall.
export function moveWithCollision(isSolid, x, y, dx, dy, radius = PLAYER_RADIUS) {
  const length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || length === 0) return { x, y, blockedX: false, blockedY: false };
  const steps = Math.max(1, Math.ceil(length / (radius * 0.5)));
  const sx = dx / steps;
  const sy = dy / steps;
  let px = x;
  let py = y;
  let blockedX = false;
  let blockedY = false;
  for (let i = 0; i < steps; i += 1) {
    if (sx !== 0) {
      const r = stepAxis(isSolid, px, py, sx, radius, true);
      px = r.x;
      blockedX ||= r.blocked;
    }
    if (sy !== 0) {
      const r = stepAxis(isSolid, px, py, sy, radius, false);
      py = r.y;
      blockedY ||= r.blocked;
    }
  }
  return { x: px, y: py, blockedX, blockedY };
}
