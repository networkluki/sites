// The course seen from above, and the robot on its way between two squares.

export const INK = Object.freeze({ stage: "#101a2c", floor: "#223353", line: "#2e4369", wall: "#5b74a6", top: "#7f98cb", trail: "#ffc14d", gem: "#7fe3ff", goal: "#7ddc9f", robot: "#ffc14d", dark: "#0b1322", text: "#ffffff", bad: "#ff928c" });

export function drawCourse(p, w, pose, { label = "" } = {}) {
  p.clear(INK.stage);
  const s = Math.floor(Math.min(p.w / w.wide, p.h / w.high));
  const [ox, oy] = [(p.w - s * w.wide) / 2, (p.h - s * w.high) / 2];
  const at = (x, y) => [ox + (x + 0.5) * s, oy + (y + 0.5) * s];
  for (let y = 0; y < w.high; y += 1) for (let x = 0; x < w.wide; x += 1) {
    const [px, py] = [ox + x * s, oy + y * s];
    if (w.wall.has(`${x},${y}`)) {
      p.rect(px, py, s, s, { fill: INK.wall });
      p.rect(px, py, s, Math.max(2, s * 0.16), { fill: INK.top });
    } else {
      p.rect(px, py, s, s, { fill: INK.line });
      p.rect(px + 1, py + 1, s - 2, s - 2, { fill: INK.floor });
    }
  }
  if (w.trail.length > 1) p.path(w.trail.slice(0, -1).map(([x, y]) => at(x, y)).concat([at(pose.x, pose.y)]), { stroke: INK.trail, width: Math.max(2, s * 0.08), alpha: 0.45 });
  if (w.goal) {
    const [x, y] = at(...w.goal.split(",").map(Number));
    p.circle(x, y, s * 0.36, { stroke: INK.goal, width: Math.max(2, s * 0.09) });
    p.circle(x, y, s * 0.16, { fill: INK.goal });
  }
  for (const key of w.gems) {
    const [x, y] = at(...key.split(",").map(Number));
    const r = s * 0.26;
    p.path([[x, y - r], [x + r, y], [x, y + r], [x - r, y]], { fill: INK.gem, close: true, stroke: INK.dark, width: 1.5 });
  }
  const [x, y] = at(pose.x, pose.y);
  const turn = (a, b) => [x + (a * Math.cos(pose.a) - b * Math.sin(pose.a)) * s, y + (a * Math.sin(pose.a) + b * Math.cos(pose.a)) * s];
  const box = (a0, b0, a1, b1, fill) => p.path([turn(a0, b0), turn(a1, b0), turn(a1, b1), turn(a0, b1)], { fill, close: true });
  box(-0.3, -0.38, 0.3, -0.24, INK.dark);
  box(-0.3, 0.24, 0.3, 0.38, INK.dark);
  box(-0.3, -0.27, 0.26, 0.27, w.state === "crash" || w.state === "nothing" ? INK.bad : INK.robot);
  p.path([turn(0.42, 0), turn(0.2, -0.2), turn(0.2, 0.2)], { fill: INK.text, close: true, stroke: INK.dark, width: 1.5 });
  for (const b of [-0.12, 0.12]) p.circle(...turn(0.02, b), s * 0.055, { fill: INK.dark });
  if (label) p.label(label, p.w / 2, p.h / 2, { color: INK.text, edge: INK.dark, size: Math.min(34, p.w / 11), bold: true });
}
