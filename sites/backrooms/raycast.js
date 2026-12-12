// Grid ray casting with the DDA (digital differential analyser) algorithm.
// Pure: the map is given as a function isSolid(tileX, tileY).

// Casts a ray from (ox, oy) along (dx, dy). Distances are measured in units of
// the direction vector: with a unit vector that is the Euclidean distance; with
// a camera ray (dir + plane * cameraX) it is the distance perpendicular to the
// camera plane, which avoids the fish-eye effect.
//
// Fills and returns `out`: { hit, dist, side, mapX, mapY, wallX, stepX, stepY }.
// side 0 means the ray crossed a vertical grid line (an east or west face),
// side 1 a horizontal one. wallX is where along that face the ray hit, 0..1.
export function castRay(isSolid, ox, oy, dx, dy, maxDist = 64, out = {}) {
  let mapX = Math.floor(ox);
  let mapY = Math.floor(oy);
  const deltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
  const deltaY = dy === 0 ? Infinity : Math.abs(1 / dy);
  let stepX;
  let stepY;
  let sideX;
  let sideY;
  if (dx < 0) {
    stepX = -1;
    sideX = (ox - mapX) * deltaX;
  } else {
    stepX = 1;
    sideX = (mapX + 1 - ox) * deltaX;
  }
  if (dy < 0) {
    stepY = -1;
    sideY = (oy - mapY) * deltaY;
  } else {
    stepY = 1;
    sideY = (mapY + 1 - oy) * deltaY;
  }

  out.hit = false;
  out.stepX = stepX;
  out.stepY = stepY;
  let side = 0;
  let dist = 0;
  // Bounded loop: each step crosses one grid line.
  for (let guard = 0; guard < 4096; guard += 1) {
    if (sideX < sideY) {
      dist = sideX;
      sideX += deltaX;
      mapX += stepX;
      side = 0;
    } else {
      dist = sideY;
      sideY += deltaY;
      mapY += stepY;
      side = 1;
    }
    if (dist > maxDist) break;
    if (isSolid(mapX, mapY)) {
      out.hit = true;
      break;
    }
  }
  out.dist = dist;
  out.side = side;
  out.mapX = mapX;
  out.mapY = mapY;
  const along = side === 0 ? oy + dist * dy : ox + dist * dx;
  out.wallX = along - Math.floor(along);
  return out;
}
