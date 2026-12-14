// Line-based diff with Myers' O(ND) algorithm ("An O(ND) Difference Algorithm and Its
// Variations", 1986), plus helpers for unified and side-by-side views.

export const MAX_DIFF_LINES = 20000;
export const MAX_EDIT_DISTANCE = 3000;

export function splitLines(text) {
  const s = String(text ?? "").replace(/\r\n?/g, "\n");
  if (s === "") return [];
  const lines = s.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}

/**
 * Diff two arrays of lines. Returns [{ op: "equal"|"insert"|"delete", a, b, text }] where a/b
 * are 1-based line numbers in the old/new text (null where the line does not exist).
 */
export function diffLines(oldLines, newLines) {
  const a = oldLines;
  const b = newLines;
  if (a.length > MAX_DIFF_LINES || b.length > MAX_DIFF_LINES) throw new Error(`Files with more than ${MAX_DIFF_LINES} lines cannot be compared.`);
  // Trim the common prefix and suffix first; it keeps the search small for typical edits.
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA -= 1; endB -= 1; }
  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);
  const ops = myers(midA, midB);
  const out = [];
  for (let i = 0; i < start; i += 1) out.push({ op: "equal", a: i + 1, b: i + 1, text: a[i] });
  let ia = start;
  let ib = start;
  for (const op of ops) {
    if (op === "=") { out.push({ op: "equal", a: ia + 1, b: ib + 1, text: a[ia] }); ia += 1; ib += 1; }
    else if (op === "-") { out.push({ op: "delete", a: ia + 1, b: null, text: a[ia] }); ia += 1; }
    else { out.push({ op: "insert", a: null, b: ib + 1, text: b[ib] }); ib += 1; }
  }
  for (let i = endA, j = endB; i < a.length; i += 1, j += 1) out.push({ op: "equal", a: i + 1, b: j + 1, text: a[i] });
  return out;
}

function myers(a, b) {
  const n = a.length;
  const m = b.length;
  if (n === 0) return Array(m).fill("+");
  if (m === 0) return Array(n).fill("-");
  const max = n + m;
  const limit = Math.min(max, MAX_EDIT_DISTANCE);
  const offset = max + 1;
  const v = new Int32Array(2 * max + 3);
  // trace[d] holds V as it was before step d, for k in [-d-1, d+1] (index k + d + 1).
  const trace = [];
  let found = -1;
  for (let d = 0; d <= limit && found < 0; d += 1) {
    trace.push(v.slice(offset - d - 1, offset + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x;
      if (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])) x = v[offset + k + 1];
      else x = v[offset + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) { x += 1; y += 1; }
      v[offset + k] = x;
      if (x >= n && y >= m) { found = d; break; }
    }
  }
  if (found < 0) {
    // Too different to search fully: report a replacement of the whole middle.
    return [...Array(n).fill("-"), ...Array(m).fill("+")];
  }
  const ops = [];
  let x = n;
  let y = m;
  for (let d = found; d > 0; d -= 1) {
    const w = trace[d];
    const at = (k) => w[k + d + 1];
    const k = x - y;
    const prevK = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1;
    const prevX = at(prevK);
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) { ops.push("="); x -= 1; y -= 1; }
    if (x === prevX) { ops.push("+"); y -= 1; } else { ops.push("-"); x -= 1; }
  }
  while (x > 0 && y > 0) { ops.push("="); x -= 1; y -= 1; }
  return ops.reverse();
}

export function diffText(oldText, newText) {
  return diffLines(splitLines(oldText), splitLines(newText));
}

export function diffStats(ops) {
  let added = 0;
  let removed = 0;
  for (const o of ops) { if (o.op === "insert") added += 1; else if (o.op === "delete") removed += 1; }
  return { added, removed, changed: added + removed > 0 };
}

/** Group a diff into hunks with `context` unchanged lines around each change. */
export function hunks(ops, context = 3) {
  const out = [];
  let current = null;
  let lastChange = -Infinity;
  ops.forEach((o, i) => {
    if (o.op === "equal") return;
    const from = Math.max(0, i - context);
    if (current && from <= lastChange + context + 1) {
      for (let j = current.end; j <= i; j += 1) current.lines.push(ops[j]);
      current.end = i + 1;
    } else {
      if (current) out.push(close(current));
      current = { start: from, end: i + 1, lines: ops.slice(from, i + 1) };
    }
    lastChange = i;
  });
  if (current) out.push(close(current));
  function close(h) {
    const tail = ops.slice(h.end, Math.min(ops.length, h.end + context));
    h.lines.push(...tail);
    h.end += tail.length;
    const firstA = h.lines.find((l) => l.a !== null);
    const firstB = h.lines.find((l) => l.b !== null);
    h.oldStart = firstA ? firstA.a : 0;
    h.newStart = firstB ? firstB.b : 0;
    h.oldCount = h.lines.filter((l) => l.op !== "insert").length;
    h.newCount = h.lines.filter((l) => l.op !== "delete").length;
    return h;
  }
  return out;
}

/** Unified diff text (like `diff -u`). */
export function unifiedDiff(oldText, newText, oldName = "a", newName = "b", context = 3) {
  const ops = diffText(oldText, newText);
  const hs = hunks(ops, context);
  if (!hs.length) return "";
  const lines = [`--- ${oldName}`, `+++ ${newName}`];
  for (const h of hs) {
    lines.push(`@@ -${h.oldStart},${h.oldCount} +${h.newStart},${h.newCount} @@`);
    for (const l of h.lines) lines.push(`${l.op === "insert" ? "+" : l.op === "delete" ? "-" : " "}${l.text}`);
  }
  return `${lines.join("\n")}\n`;
}

/** Pair deletions with insertions for a side-by-side view: [{ left, right }] rows. */
export function sideBySide(ops) {
  const rows = [];
  let i = 0;
  while (i < ops.length) {
    if (ops[i].op === "equal") { rows.push({ left: ops[i], right: ops[i] }); i += 1; continue; }
    const dels = [];
    const ins = [];
    while (i < ops.length && ops[i].op === "delete") dels.push(ops[i++]);
    while (i < ops.length && ops[i].op === "insert") ins.push(ops[i++]);
    const n = Math.max(dels.length, ins.length);
    for (let k = 0; k < n; k += 1) rows.push({ left: dels[k] || null, right: ins[k] || null });
  }
  return rows;
}
