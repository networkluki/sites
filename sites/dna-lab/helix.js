// The shape of the double helix (B-DNA), in units of one base pair along the axis. x points to the
// right along the axis, y up and z towards the viewer: a right-handed system, so that the winding
// can be checked by a test. Pure.
export const PER_TURN = 10.5; // base pairs in one turn
export const RADIUS = 1 / 0.34; // 1 nm, with 0.34 nm from one base pair to the next
export const MINOR = (2 * Math.PI * 1.2) / 3.4; // the strands are not opposite each other: a narrow and a wide groove

/** The place of the backbone at base pair i. strand 0 runs 5′→3′ to the right, strand 1 the other way. */
export function backbone(i, strand, turn = 0) {
  const angle = (2 * Math.PI * i) / PER_TURN + turn + (strand ? MINOR : 0);
  return { x: i, y: RADIUS * Math.cos(angle), z: RADIUS * Math.sin(angle) };
}
