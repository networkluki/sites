// Thin lines of smoke that follow the air.
const LINES = 20;
const EVERY = 14; // steps between two puffs
export function makeSmoke(flow, right) {
  const start = Array.from({ length: LINES }, (_, i) => 3 + ((i + 0.5) * (flow.NY - 6)) / LINES);
  const smoke = { lines: start.map(() => []), clear, step };
  function clear() {
    smoke.lines = start.map(() => []);
  }
  /** Call after every second step of the flow. */
  function step() {
    for (let i = 0; i < LINES; i += 1) {
      const line = smoke.lines[i];
      if (flow.steps % EVERY < 2) line.push([1, start[i]]);
      for (const p of line) {
        const [u, v] = flow.speed(p[0], p[1]);
        p[0] += 2 * u;
        p[1] = Math.max(1, Math.min(flow.NY - 2, p[1] + 2 * v));
      }
      smoke.lines[i] = line.filter((p, j) => p[0] < right && !(line.length > 320 && j < 20));
    }
  }
  return smoke;
}
