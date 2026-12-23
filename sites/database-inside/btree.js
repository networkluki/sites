// A B+tree of whole-number keys. Pure and deterministic; pages live in a map, as they would in a file.
//
// Order m: an inner page has at most m children (m − 1 separators), a leaf at most m − 1 keys.
// Every page except the root keeps at least half: ⌈m/2⌉ children, or ⌊m/2⌋ keys in a leaf.
// Keys smaller than a separator are to its left, keys equal to or larger than it to its right.
// The leaves hold all keys and are linked in both directions.
//
// This is the textbook tree. PostgreSQL never borrows or merges half-empty pages (it only removes
// pages that are quite empty); InnoDB merges below MERGE_THRESHOLD. See the text on the page.
export const MIN_ORDER = 3;
export const MAX_ORDER = 512;

export const maxLeafKeys = (order) => order - 1;
export const minLeafKeys = (order) => Math.floor(order / 2);
export const minChildren = (order) => Math.ceil(order / 2);

const INNER_FILL = 0.7;
/**
 * rightFill: null for even splits, or a fraction such as 0.9: when the last leaf is full, that part
 * of it stays in the left page, because more keys are expected at the end (what PostgreSQL does;
 * 70 % for the last inner page).
 */
export function createTree(order, { rightFill = null } = {}) {
  if (!Number.isInteger(order) || order < MIN_ORDER || order > MAX_ORDER) throw new RangeError("order");
  const root = { id: 1, leaf: true, keys: [], children: null, next: null, prev: null };
  return { order, rightFill, pages: new Map([[1, root]]), root: 1, nextId: 2, size: 0, splits: 0 };
}

const page = (tree, id) => tree.pages.get(id);
function newPage(tree, leaf) {
  const node = { id: tree.nextId, leaf, keys: [], children: leaf ? null : [], next: null, prev: null };
  tree.nextId += 1;
  tree.pages.set(node.id, node);
  return node;
}

/** The place of the first key that is not smaller than `key`. */
export function lowerBound(keys, key) {
  let lo = 0;
  let hi = keys.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (keys[mid] < key) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
/** Which child to follow: the number of separators that are not larger than the key. */
export function childIndex(keys, key) {
  const i = lowerBound(keys, key);
  return i < keys.length && keys[i] === key ? i + 1 : i;
}

/** Levels from the root to the leaves, 1 for a tree of one page. */
export function height(tree) {
  let levels = 1;
  for (let node = page(tree, tree.root); !node.leaf; node = page(tree, node.children[0])) levels += 1;
  return levels;
}

const nothing = () => {};

/** Goes from the root to the leaf where `key` belongs: [{ node, index }], index = the child taken. */
function descend(tree, key, emit) {
  const path = [];
  let node = page(tree, tree.root);
  while (!node.leaf) {
    const index = childIndex(node.keys, key);
    path.push({ node, index });
    emit({ type: "read", page: node.id, child: index, to: node.children[index] });
    node = page(tree, node.children[index]);
  }
  path.push({ node, index: null });
  emit({ type: "read", page: node.id, child: null, to: null });
  return path;
}

/** True if the key is in the tree. Reads one page per level. */
export function lookup(tree, key, emit = nothing) {
  const path = descend(tree, key, emit);
  const { node } = path[path.length - 1];
  const found = node.keys[lowerBound(node.keys, key)] === key;
  emit({ type: found ? "found" : "absent", page: node.id, key });
  return found;
}

/** The keys from `from` to `to` in order, at most `limit`: down once, then along the leaves. */
export function range(tree, from, to, emit = nothing, limit = Infinity) {
  const out = [];
  if (from > to) return out;
  const path = descend(tree, from, emit);
  let { node } = path[path.length - 1];
  for (;;) {
    const start = lowerBound(node.keys, from);
    const taken = [];
    let more = true;
    for (let i = start; i < node.keys.length; i += 1) {
      if (node.keys[i] > to || out.length + taken.length >= limit) {
        more = false;
        break;
      }
      taken.push(node.keys[i]);
    }
    out.push(...taken);
    emit({ type: "take", page: node.id, keys: taken });
    if (!more || node.next === null || out.length >= limit) break;
    emit({ type: "next", page: node.next, from: node.id });
    node = page(tree, node.next);
  }
  return out;
}

/** Adds a key. Returns false if it was there already. */
export function insert(tree, key, emit = nothing) {
  const path = descend(tree, key, emit);
  let { node } = path.pop();
  const at = lowerBound(node.keys, key);
  if (node.keys[at] === key) {
    emit({ type: "exists", page: node.id, key });
    return false;
  }
  node.keys.splice(at, 0, key);
  tree.size += 1;
  emit({ type: "place", page: node.id, key });
  while (node.leaf ? node.keys.length > maxLeafKeys(tree.order) : node.children.length > tree.order) {
    const right = newPage(tree, node.leaf);
    const count = node.leaf ? node.keys.length : node.children.length;
    const last = tree.rightFill !== null && path.every((step) => step.index === step.node.children.length - 1);
    const share = node.leaf ? tree.rightFill : INNER_FILL;
    const keep = last ? Math.min(count - 1, Math.max(Math.ceil(count / 2), Math.floor(tree.order * share))) : Math.ceil(count / 2);
    let separator;
    if (node.leaf) {
      right.keys = node.keys.splice(keep);
      separator = right.keys[0]; // copied: the key itself stays in the leaf
      right.next = node.next;
      right.prev = node.id;
      if (right.next !== null) page(tree, right.next).prev = right.id;
      node.next = right.id;
    } else {
      right.children = node.children.splice(keep);
      right.keys = node.keys.splice(keep);
      separator = node.keys.pop(); // moved: a separator is needed only once
    }
    tree.splits += 1;
    emit({ type: "split", page: node.id, right: right.id, separator, leaf: node.leaf });
    const parent = path.pop();
    if (parent) {
      parent.node.keys.splice(parent.index, 0, separator);
      parent.node.children.splice(parent.index + 1, 0, right.id);
      emit({ type: "parent", page: parent.node.id, separator });
      node = parent.node;
    } else {
      const root = newPage(tree, false);
      root.keys = [separator];
      root.children = [node.id, right.id];
      tree.root = root.id;
      emit({ type: "newRoot", page: root.id, separator });
      break;
    }
  }
  return true;
}

const tooLow = (tree, node) => (node.leaf ? node.keys.length < minLeafKeys(tree.order) : node.children.length < minChildren(tree.order));
const canGive = (tree, node) => (node.leaf ? node.keys.length > minLeafKeys(tree.order) : node.children.length > minChildren(tree.order));

/** Moves one entry from a neighbour, by way of the separator in the parent. */
function borrow(node, giver, parent, separatorAt, fromLeft) {
  if (node.leaf) {
    if (fromLeft) {
      node.keys.unshift(giver.keys.pop());
      parent.keys[separatorAt] = node.keys[0];
    } else {
      node.keys.push(giver.keys.shift());
      parent.keys[separatorAt] = giver.keys[0];
    }
  } else if (fromLeft) {
    node.keys.unshift(parent.keys[separatorAt]);
    parent.keys[separatorAt] = giver.keys.pop();
    node.children.unshift(giver.children.pop());
  } else {
    node.keys.push(parent.keys[separatorAt]);
    parent.keys[separatorAt] = giver.keys.shift();
    node.children.push(giver.children.shift());
  }
}

/** Removes a key. Returns false if it was not there. */
export function remove(tree, key, emit = nothing) {
  const path = descend(tree, key, emit);
  let { node } = path.pop();
  const at = lowerBound(node.keys, key);
  if (node.keys[at] !== key) {
    emit({ type: "absent", page: node.id, key });
    return false;
  }
  node.keys.splice(at, 1);
  tree.size -= 1;
  emit({ type: "take-out", page: node.id, key });
  while (path.length && tooLow(tree, node)) {
    const { node: parent, index } = path.pop();
    const left = index > 0 ? page(tree, parent.children[index - 1]) : null;
    const right = index < parent.children.length - 1 ? page(tree, parent.children[index + 1]) : null;
    emit({ type: "low", page: node.id, sibling: (left ?? right).id });
    if (left && canGive(tree, left)) {
      borrow(node, left, parent, index - 1, true);
      emit({ type: "borrow", page: node.id, from: left.id, parent: parent.id, separator: parent.keys[index - 1] });
      return true;
    }
    if (right && canGive(tree, right)) {
      borrow(node, right, parent, index, false);
      emit({ type: "borrow", page: node.id, from: right.id, parent: parent.id, separator: parent.keys[index] });
      return true;
    }
    // Neither neighbour can spare anything: two pages become one.
    const [a, b, separatorAt] = left ? [left, node, index - 1] : [node, right, index];
    const [separator] = parent.keys.splice(separatorAt, 1);
    parent.children.splice(separatorAt + 1, 1);
    if (a.leaf) {
      a.keys.push(...b.keys);
      a.next = b.next;
      if (b.next !== null) page(tree, b.next).prev = a.id;
    } else {
      a.keys.push(separator, ...b.keys);
      a.children.push(...b.children);
    }
    tree.pages.delete(b.id);
    emit({ type: "merge", page: a.id, gone: b.id, parent: parent.id });
    node = parent;
  }
  const root = page(tree, tree.root);
  if (!root.leaf && root.children.length === 1) {
    tree.pages.delete(root.id);
    [tree.root] = root.children;
    emit({ type: "newRoot", page: tree.root, gone: root.id });
  }
  return true;
}

/** All pages by level, from the root down, each level from left to right. */
export function levels(tree) {
  const out = [];
  let row = [page(tree, tree.root)];
  while (row.length) {
    out.push(row);
    row = row[0].leaf ? [] : row.flatMap((node) => node.children.map((id) => page(tree, id)));
  }
  return out;
}
export const leaves = (tree) => levels(tree).at(-1);
export const allKeys = (tree) => leaves(tree).flatMap((leaf) => leaf.keys);

/** Pages, levels and how full the leaves are (0–1). */
export function stats(tree) {
  const rows = levels(tree);
  const last = rows.at(-1);
  return { levels: rows.length, pages: tree.pages.size, leaves: last.length, keys: tree.size, fill: tree.size / (last.length * maxLeafKeys(tree.order)) };
}

/** Which pages an operation read and wrote, from its events. */
export function touched(events) {
  const read = new Set();
  const written = new Set();
  for (const e of events) {
    if (e.type === "read" || e.type === "next") read.add(e.page);
    else if (e.type === "place" || e.type === "take-out" || e.type === "parent" || (e.type === "newRoot" && !e.gone)) written.add(e.page);
    else if (e.type === "split") {
      written.add(e.page);
      written.add(e.right);
    } else if (e.type === "low") read.add(e.sibling);
    else if (e.type === "borrow") {
      read.add(e.from);
      for (const id of [e.page, e.from, e.parent]) written.add(id);
    } else if (e.type === "merge") {
      read.add(e.page);
      for (const id of [e.page, e.parent]) written.add(id);
      written.delete(e.gone);
    }
  }
  return { read: [...read], written: [...written] };
}

/** A frozen picture of the tree for drawing: [[{ id, keys, children, next }]] by level. */
export const snapshot = (tree) => levels(tree).map((row) => row.map(({ id, leaf, keys, children, next }) => ({ id, leaf, keys: [...keys], children: children ? [...children] : null, next })));

/**
 * Everything that must hold in a correct tree; returns a list of faults (empty = correct).
 * A tree with rightFill may have a low page at the right edge.
 */
export function faults(tree) {
  const out = [];
  const bad = (text) => out.push(text);
  const rows = levels(tree);
  const seen = new Set();
  const last = rows.length - 1;
  rows.forEach((row, level) => {
    row.forEach((node, i) => {
      const edge = tree.rightFill !== null && i === row.length - 1;
      if (!node || seen.has(node.id)) return bad(`page ${node?.id} missing or used twice`);
      seen.add(node.id);
      if (node.leaf !== (level === last)) bad(`page ${node.id}: leaf on level ${level} of ${last}`);
      for (let k = 1; k < node.keys.length; k += 1) if (!(node.keys[k - 1] < node.keys[k])) bad(`page ${node.id}: keys out of order`);
      if (node.leaf) {
        if (node.keys.length > maxLeafKeys(tree.order)) bad(`leaf ${node.id} too full`);
        if (level > 0 && !edge && node.keys.length < minLeafKeys(tree.order)) bad(`leaf ${node.id} too empty`);
        if (node.prev !== (row[i - 1]?.id ?? null) || node.next !== (row[i + 1]?.id ?? null)) bad(`leaf ${node.id}: broken link`);
      } else {
        if (node.children.length !== node.keys.length + 1) bad(`page ${node.id}: ${node.children.length} children, ${node.keys.length} separators`);
        if (node.children.length > tree.order) bad(`page ${node.id} too full`);
        if (node.children.length < (level === 0 ? 2 : edge ? 1 : minChildren(tree.order))) bad(`page ${node.id} too empty`);
      }
    });
  });
  if (seen.size !== tree.pages.size) bad(`${tree.pages.size - seen.size} lost pages`);
  // Every key is where the separators above it say.
  const walk = (id, low, high) => {
    const node = page(tree, id);
    for (const key of node.keys) if (key < low || key >= high) bad(`page ${id}: ${key} outside ${low}…${high}`);
    node.children?.forEach((child, i) => walk(child, i ? node.keys[i - 1] : low, node.keys[i] ?? high));
  };
  walk(tree.root, -Infinity, Infinity);
  const keys = allKeys(tree);
  if (keys.length !== tree.size) bad(`${keys.length} keys, size says ${tree.size}`);
  for (let i = 1; i < keys.length; i += 1) if (!(keys[i - 1] < keys[i])) bad("keys out of order across leaves");
  return out;
}
