// A decision tree classifier for two classes: greedy splits that minimise Gini impurity.
import { checkInt, checkLabels, checkPoints, fail } from "./check.js?v=e2ef7af342";

export const MAX_DEPTH = 8;

/** Gini impurity 1 − Σp² of class counts [n0, n1]. 0 = pure, 0.5 = evenly mixed. */
export function gini(counts) {
  const total = counts[0] + counts[1];
  if (!(total > 0)) fail("empty");
  return 1 - (counts[0] / total) ** 2 - (counts[1] / total) ** 2;
}

/** Entropy −Σp·log2(p) of class counts, in bits. 0 = pure, 1 = evenly mixed. */
export function entropy(counts) {
  const total = counts[0] + counts[1];
  if (!(total > 0)) fail("empty");
  let h = 0;
  for (const c of counts) if (c > 0) h -= (c / total) * Math.log2(c / total);
  return h;
}

const countOf = (y, indices) => {
  const counts = [0, 0];
  for (const i of indices) counts[y[i]] += 1;
  return counts;
};

/**
 * The best split of the given rows: every feature, every midpoint between two neighbouring
 * different values; the lowest weighted Gini wins, the first one found on ties (feature 0 first,
 * then the lowest threshold). Null when no split is possible.
 */
export function bestSplit(X, y, indices) {
  let best = null;
  const total = countOf(y, indices);
  const n = indices.length;
  for (let feature = 0; feature < X[0].length; feature += 1) {
    const sorted = [...indices].sort((a, b) => X[a][feature] - X[b][feature] || a - b);
    const left = [0, 0];
    for (let i = 0; i < n - 1; i += 1) {
      left[y[sorted[i]]] += 1;
      const here = X[sorted[i]][feature];
      const next = X[sorted[i + 1]][feature];
      if (here === next) continue;
      const right = [total[0] - left[0], total[1] - left[1]];
      const nl = i + 1;
      const impurity = (nl / n) * gini(left) + ((n - nl) / n) * gini(right);
      if (best === null || impurity < best.impurity - 1e-12) {
        best = { feature, threshold: (here + next) / 2, impurity, parent: gini(total) };
      }
    }
  }
  return best;
}

/**
 * Grows a tree to maxDepth. Every node keeps its class counts and majority label (class 0 on a
 * tie), so the same tree can be read at any smaller depth.
 */
export function growTree(X, y, maxDepth) {
  checkPoints(X, 2);
  checkLabels(y, X.length);
  checkInt(maxDepth, 0, MAX_DEPTH, "bad-depth");
  const build = (indices, depth) => {
    const counts = countOf(y, indices);
    const node = { depth, counts, label: counts[1] > counts[0] ? 1 : 0, leaf: true };
    if (depth >= maxDepth || counts[0] === 0 || counts[1] === 0) return node;
    const split = bestSplit(X, y, indices);
    if (!split) return node;
    node.leaf = false;
    node.feature = split.feature;
    node.threshold = split.threshold;
    node.impurity = split.parent;
    node.left = build(indices.filter((i) => X[i][split.feature] <= split.threshold), depth + 1);
    node.right = build(indices.filter((i) => X[i][split.feature] > split.threshold), depth + 1);
    return node;
  };
  return build(X.map((_, i) => i), 0);
}

/** The predicted class of one point, reading the tree down to `depth` levels at most. */
export function treePredict(tree, point, depth = MAX_DEPTH) {
  let node = tree;
  while (!node.leaf && node.depth < depth) node = point[node.feature] <= node.threshold ? node.left : node.right;
  return node.label;
}

/** Accuracy on (X, y) for every depth 0…maxDepth of the same tree. */
export function accuracyByDepth(tree, X, y, maxDepth) {
  checkPoints(X, 2);
  checkLabels(y, X.length);
  checkInt(maxDepth, 0, MAX_DEPTH, "bad-depth");
  const out = [];
  for (let d = 0; d <= maxDepth; d += 1) {
    let hits = 0;
    for (let i = 0; i < X.length; i += 1) if (treePredict(tree, X[i], d) === y[i]) hits += 1;
    out.push(hits / X.length);
  }
  return out;
}

/** The rectangles the tree cuts the box into at a depth: [{ x0, x1, y0, y1, label, counts }]. */
export function treeRegions(tree, depth, [x0, x1], [y0, y1]) {
  const out = [];
  const walk = (node, box) => {
    if (node.leaf || node.depth >= depth) {
      out.push({ ...box, label: node.label, counts: node.counts });
      return;
    }
    const lo = node.feature === 0 ? "x0" : "y0";
    const hi = node.feature === 0 ? "x1" : "y1";
    const cut = Math.min(Math.max(node.threshold, box[lo]), box[hi]);
    walk(node.left, { ...box, [hi]: cut });
    walk(node.right, { ...box, [lo]: cut });
  };
  walk(tree, { x0, x1, y0, y1 });
  return out;
}

/** Number of leaves when the tree is read at a depth. */
export function leafCount(tree, depth) {
  const walk = (node) => (node.leaf || node.depth >= depth ? 1 : walk(node.left) + walk(node.right));
  return walk(tree);
}
