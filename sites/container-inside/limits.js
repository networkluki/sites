// What the three common cgroup limits do to a program, in steps of a tenth of a second. Pure.
// A sketch with round numbers. The rules are the kernel's: over memory.max a process is killed, over cpu.max
// everybody waits for the next period, over pids.max no new process starts. tests/limits-real.json holds measurements.

export const HOST = Object.freeze({ memory: 2048, cpus: 2, pids: 4096 });
export const MEMORY = Object.freeze([0, 64, 128, 256, 512]); // MB, 0: no limit
export const CPU = Object.freeze([0, 0.2, 0.5, 1]);
export const PIDS = Object.freeze([0, 20, 100, 500]);
export const LOADS = Object.freeze(["calm", "leak", "spin", "bomb"]);
export const PERIOD = 100000; // microseconds, the kernel's default
export const MAX_STEPS = 300;

/** What the program wants in one period: memory in MB that it adds (more and more), threads that calculate all the time, copies per process. */
const WANTS = Object.freeze({ calm: { add: 0, spin: 0.1, split: false }, leak: { add: 5, spin: 0.3, split: false }, spin: { add: 0, spin: 2, split: false }, bomb: { add: 0, spin: 4, split: true } });
const EACH = 1; // MB per process of the fork bomb

export const isSetup = (s) => MEMORY.includes(s?.memory) && CPU.includes(s?.cpu) && PIDS.includes(s?.pids) && LOADS.includes(s?.load);
/** Before the first period. */
export const begin = (setup) => ({ ...setup, step: 0, used: 24, procs: 2, cpuTime: 0, share: 0, waited: 0, waitedPeriods: 0, refused: 0, kills: 0, ended: false, host: "ok" });

/** One period later. host: "ok", "slow" (the machine's processors are full) or "down" (memory or process numbers are used up). */
export function tick(s) {
  if (s.ended || s.step >= MAX_STEPS) return s;
  const want = WANTS[s.load];
  const next = { ...s, step: s.step + 1 };
  // Processes: a fork bomb doubles every third step until it is refused.
  if (want.split && s.step % 3 === 2) {
    const asked = s.procs * 2;
    const roof = s.pids || HOST.pids;
    next.procs = Math.min(asked, roof);
    next.refused += asked - next.procs;
  }
  // Memory.
  let used = want.split ? 22 + next.procs * EACH : s.used + want.add + (want.add ? Math.floor(s.used / 25) : 0);
  const roof = s.memory || HOST.memory;
  if (used > roof) {
    next.kills += 1;
    if (want.split) {
      // The killer takes processes one by one, and the bomb starts new ones in their place.
      next.procs = Math.max(2, Math.floor((roof - 22) / EACH));
      used = 22 + next.procs * EACH;
    } else {
      next.ended = true; // it was process 1: the container ends with 137
      next.procs = 0;
      used = 0;
    }
  }
  next.used = used;
  // Processor time.
  if (!next.ended) {
    const wish = Math.min(want.spin, HOST.cpus) * PERIOD;
    const quota = s.cpu ? s.cpu * PERIOD : Infinity;
    const got = Math.min(wish, quota);
    next.cpuTime += got;
    next.share = got / PERIOD;
    if (wish > quota) {
      next.waitedPeriods += 1;
      next.waited += PERIOD - got / Math.min(want.spin, HOST.cpus);
    }
  } else next.share = 0;
  const full = (!s.memory && next.kills > 0) || (!s.pids && next.procs >= HOST.pids);
  next.host = s.host === "down" || full ? "down" : next.share >= HOST.cpus ? "slow" : "ok";
  if (next.host === "down" && s.host !== "down" && !s.memory && !want.split) next.ended = true;
  return next;
}
export function runLimits(setup, steps) {
  let state = begin(setup);
  for (let i = 0; i < steps && !state.ended; i += 1) state = tick(state);
  return state;
}
/** How full a meter is, 0 to 1. */
export const level = (value, roof) => Math.min(1, Math.max(0, value / roof));
/** What the settings look like as flags and as cgroup files. */
export const limitFlags = ({ memory, cpu, pids }) => [memory ? `--memory ${memory}m --memory-swap ${memory}m` : null, cpu ? `--cpus ${cpu}` : null, pids ? `--pids-limit ${pids}` : null].filter(Boolean).join(" ");
export const limitFiles = ({ memory, cpu, pids }) => [`memory.max      ${memory ? memory * 1048576 : "max"}`, ...(memory ? ["memory.swap.max 0"] : []), `cpu.max         ${cpu ? Math.round(cpu * PERIOD) : "max"} ${PERIOD}`, `pids.max        ${pids || "max"}`].join("\n");
