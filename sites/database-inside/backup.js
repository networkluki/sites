// What saves your data from what: mirrored disks, a replica and backups against five kinds of
// trouble. A small table of reasons, not a simulation of a real installation. Pure.
//
// The example: a backup every night at 02:00; the trouble comes at 14:00 and is noticed at 14:30.
export const SHIELDS = Object.freeze(["mirror", "replica", "nightly", "archive", "tested"]);
export const TROUBLES = Object.freeze(["disk", "server", "mistake", "bug", "fire"]);

/**
 * How it ends: { by, lost } with by = the shield that saves you, or null when all is lost.
 * lost: "nothing", "seconds" (what the replica had not received), "hours" (since the last backup),
 * "minutes" (the last bit of log not yet archived), "all" or "unknown" (a backup nobody has tried).
 */
export function outcome(trouble, have) {
  const has = (id) => have.includes(id);
  // Copies that follow at once also follow a mistake at once.
  if (trouble === "disk" && has("mirror")) return { by: "mirror", lost: "nothing" };
  if (["disk", "server", "fire"].includes(trouble) && has("replica")) return { by: "replica", lost: "seconds" };
  if (!has("nightly")) return { by: null, lost: "all" }; // an archive of the log is worth nothing without a backup to start from
  if (!has("tested")) return { by: "nightly", lost: "unknown" };
  if (!has("archive")) return { by: "nightly", lost: "hours" };
  // With the log one can stop just before the mistake; after a fire the last minutes are missing.
  return { by: "archive", lost: ["mistake", "bug"].includes(trouble) ? "point" : "minutes" };
}
