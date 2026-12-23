// Playback of a voyage: the whole route takes RUN seconds, however long it was. Pure functions.
export const RUN = 24;
export const FRAME_CAP_MS = 100; // one frame never counts for more (a tab that slept does not jump)
/** The share (0–1) after a frame. */
export function advance(share, dtMs) {
  const now = Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : 0;
  const dt = typeof dtMs === "number" && Number.isFinite(dtMs) && dtMs > 0 ? Math.min(FRAME_CAP_MS, dtMs) : 0;
  return Math.min(1, now + dt / 1000 / RUN);
}
/** The next stop after a share, or the previous one before it. */
export const nextStop = (shares, share) => shares.find((s) => s > share + 1e-6) ?? 1;
export const previousStop = (shares, share) => [...shares].reverse().find((s) => s < share - 1e-6) ?? 0;
/** The index of the stop that was reached last. */
export const reached = (shares, share) => shares.reduce((last, s, i) => (share >= s - 1e-6 ? i : last), 0);
