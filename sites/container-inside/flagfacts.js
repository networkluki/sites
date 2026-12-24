// What one flag to "docker run" changes, measured: the questions of walls.js were asked from inside real
// containers (tests/flag-probes.json holds the same letters and says how). Pure.
import { ENOUGH, QUESTIONS } from "./walls.js?v=c8717b70ed";

/** One letter per question, in the order of QUESTIONS. y: it worked. It does not say whose thing it was. ?: it could not be asked. */
const DEFAULT = "nnnynnnynnyynnnnn";
const LETTERS = Object.freeze({
  privileged: "nnnyyynyynyyyyyyy",
  "net-host": "nnnynnyynnyynnnnn",
  "pid-host": "yynynnnynnyynnnnn",
  "ipc-host": "nnnynnnynyyynnnnn",
  "uts-host": "nnnynnnynnyynnnnn",
  "sys-admin": "nnnyyynynnyyynnny",
  "net-admin": "nnnynnnyynyynnnnn",
  "seccomp-off": "nnnynnnynnyyynnny",
  readonly: "nnnnnnnynnyynnnnn",
  nnp: "nnnynnnynnnynnnnn",
  pids: "nnnynnnynnynnnnnn",
  "cap-drop": "nnnynnnnnn?ynnnnn",
  user: "nnnnnnnnnnyynnnnn",
  remap: "nnnynnnynnyynnnnn",
});
export const MEASURED = Object.freeze(Object.keys(LETTERS));
export const lettersOf = (id) => (id === "default" ? DEFAULT : LETTERS[id]);
/** Compared with a plain "docker run": the questions that turned into yes, and those that turned into no. */
export function changes(id) {
  if (!Object.hasOwn(LETTERS, id)) throw new RangeError("unknown flag");
  const turned = (from, to) => QUESTIONS.filter((_, i) => DEFAULT[i] === from && LETTERS[id][i] === to);
  return { more: turned("n", "y"), less: turned("y", "n") };
}
/** Did the flag open one of the things that alone are enough to become root on the machine? "write" is left out: here it means the container's own files. */
export const opensAll = (id) => ENOUGH.some((q) => q !== "write" && changes(id).more.includes(q));

/**
 * Does an ordinary web server still work? nginx 1.24 with its usual settings, which writes a pid file in /run, logs in
 * /var/log/nginx and large uploads in /var/lib/nginx. Every line was run in Docker 29.9.3: one page was read and one upload
 * of 200,000 bytes was sent (tests/nginx-runs.json). ok: both worked. stop: what the first error was about.
 */
export const SURVIVES = Object.freeze([
  { flags: "--read-only", ok: false, stop: "temp" },
  { flags: "--read-only --tmpfs /run --tmpfs /var/lib/nginx --tmpfs /var/log/nginx", ok: true },
  { flags: "--cap-drop ALL", ok: false, stop: "chown" },
  { flags: "--cap-drop ALL --cap-add CHOWN --cap-add SETGID --cap-add SETUID", ok: true },
  { flags: "--user 1000:1000", ok: false, stop: "temp" },
  { flags: "--security-opt no-new-privileges", ok: true },
  { flags: "--pids-limit 100 --memory 256m --cpus 0.5", ok: true },
  { flags: "--read-only --tmpfs /run --tmpfs /var/lib/nginx --tmpfs /var/log/nginx --cap-drop ALL --cap-add CHOWN --cap-add SETGID --cap-add SETUID --security-opt no-new-privileges --pids-limit 100 --memory 256m --cpus 0.5", ok: true },
].map(Object.freeze));
