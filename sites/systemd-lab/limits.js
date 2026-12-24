// What happens at a resource limit. A simple model of what systemd.resource-control(5) and the kernel's cgroup v2 text
// describe: it shows the order of events, not exact numbers for a real computer.

export const MEMORY = { high: [50, 2000, 10, 400], max: [50, 2000, 10, 500], start: [20, 1000, 10, 150], growth: [0, 60, 1, 12] };
export const SECONDS = 120;
/** The kernel holds a process back for at most this long each time it goes over MemoryHigh=. */
export const MOST_PAUSE = 2;

/**
 * Memory over time, in steps of half a second. The program wants `start` MiB and `growth` MiB more every second. With
 * `free` (MiB) of the memory being file cache, the kernel can take that back first. Returns { samples, events }.
 */
export function memoryRun({ high, max, start, growth, free = 60, restart = true, restartSec = 5 }) {
  const samples = [], events = [];
  let own = start, held = false, down = 0, kills = 0;
  for (let step = 0; step <= SECONDS * 2; step += 1) {
    const time = step / 2;
    if (down > 0) {
      down -= 0.5;
      samples.push({ time, used: 0, wanted: 0, state: 'down' });
      if (down <= 0 && restart) { own = start; held = false; events.push({ time, code: 'again' }); }
      continue;
    }
    if (step) {
      // the further above the soft limit, the longer every request for more memory waits
      const over = Math.max(0, own - high) / high;
      const pace = over > 0 ? 1 / (1 + (over * 40) ** 2 * MOST_PAUSE) : 1;
      own += (growth / 2) * pace;
    }
    const cache = Math.max(0, Math.min(free, high - own, max - own));
    if (!held && own > high) { held = true; events.push({ time, code: 'slow', high }); }
    if (own > max) {
      kills += 1;
      samples.push({ time, used: max, wanted: own, state: 'killed' });
      events.push({ time, code: 'killed', max });
      if (!restart) { down = Infinity; } else down = restartSec;
      continue;
    }
    samples.push({ time, used: own + cache, wanted: own, state: held ? 'slow' : 'ok' });
  }
  return { samples, events, kills };
}

export const CPU = { quota: [5, 400, 5, 40], threads: [1, 8, 1, 1], work: [10, 1000, 10, 100] };
export const PERIOD = 100;
/**
 * A job of `work` ms of CPU time, split over `threads`, under CPUQuota=`quota`%. The quota is handed out anew every 100 ms.
 * Returns the stretches in which it runs or waits, and how long the job takes from start to end (ms).
 */
export function cpuRun({ quota, threads, work }) {
  const bars = [];
  const perPeriod = quota; // ms of CPU time in every 100 ms, for all threads together
  const running = Math.min(PERIOD, perPeriod / threads);
  let left = work, time = 0;
  while (left > 1e-9) {
    const need = left / threads;
    const run = Math.min(need, running);
    bars.push({ from: time, to: time + run, state: 'run' });
    left -= run * threads;
    if (left <= 1e-9) { time += run; break; }
    if (run < PERIOD) bars.push({ from: time + run, to: time + PERIOD, state: 'wait' });
    time += PERIOD;
  }
  return { bars, total: time, free: work / threads };
}

export const TASKS = { max: [5, 500, 5, 60], wanted: [1, 500, 1, 90] };
/** Processes and threads: what goes over the limit is refused, what is there stays. */
export const tasksRun = ({ max, wanted }) => ({ made: Math.min(max, wanted), refused: Math.max(0, wanted - max) });

export const IO = { mine: [1, 1000, 1, 50], other: [1, 1000, 1, 100] };
/** The share of a busy disk for this service, next to one other. */
export const ioShare = ({ mine, other }) => mine / (mine + other);

export const LIMIT_DEFAULTS = {
  memory: { high: MEMORY.high[3], max: MEMORY.max[3], start: MEMORY.start[3], growth: MEMORY.growth[3] },
  cpu: { quota: CPU.quota[3], threads: CPU.threads[3], work: CPU.work[3] },
  tasks: { max: TASKS.max[3], wanted: TASKS.wanted[3] },
  io: { mine: IO.mine[3], other: IO.other[3] },
};
export const LIMIT_RANGES = { memory: MEMORY, cpu: CPU, tasks: TASKS, io: IO };
export const LIMIT_IDS = Object.keys(LIMIT_RANGES);

/** The settings that belong to what the sliders show. */
export function limitLines(kind, v) {
  if (kind === 'memory') return [`MemoryHigh=${v.high}M`, `MemoryMax=${v.max}M`];
  if (kind === 'cpu') return [`CPUQuota=${v.quota}%`];
  if (kind === 'tasks') return [`TasksMax=${v.max}`];
  return [`IOWeight=${v.mine}`];
}
