// Where the pages of a B+tree are drawn. Pure: takes a snapshot from btree.js, returns boxes.
export const LEVEL = 56; // from one level to the next
const BOX = 26;
const GAP = 10;
const PAD = 5;
export const WIDEST = 2600; // wider trees are drawn small: every page a bar that shows how full it is
const SMALL = { width: 13, gap: 4 };

/**
 * { width, height, small, cell, boxes: [{ id, level, leaf, x, y, width, height, keys, fill, next, slots }] }.
 * slots: for inner pages the x of each child's branch. `capacity(leaf)` gives the most keys a page can hold.
 */
export function treeLayout(rows, order) {
  const digits = String(Math.max(0, ...rows.at(-1).flatMap((page) => page.keys))).length;
  const cell = digits * 8 + 9;
  const widthOf = (page) => Math.max(1, page.keys.length) * cell + 2 * PAD;
  const wide = rows.at(-1).reduce((sum, page) => sum + widthOf(page) + GAP, 0) + GAP;
  const small = wide > WIDEST;
  const boxes = new Map();
  let x = GAP;
  for (const page of rows.at(-1)) {
    const width = small ? SMALL.width : widthOf(page);
    boxes.set(page.id, make(page, rows.length - 1, x, width));
    x += width + (small ? SMALL.gap : GAP);
  }
  function make(page, level, left, width) {
    return { id: page.id, level, leaf: page.leaf, x: left, y: GAP + level * LEVEL, width, height: BOX, keys: page.keys, children: page.children, next: page.next, fill: page.leaf ? page.keys.length / (order - 1) : page.children.length / order };
  }
  for (let level = rows.length - 2; level >= 0; level -= 1) {
    let left = 0; // boxes of one level never overlap, even when an inner page is wider than its children
    for (const page of rows[level]) {
      const [first, last] = [boxes.get(page.children[0]), boxes.get(page.children.at(-1))];
      const width = small ? SMALL.width : widthOf(page);
      const middle = (first.x + last.x + last.width) / 2;
      const box = make(page, level, Math.max(left, middle - width / 2), width);
      left = box.x + width + (small ? 2 : GAP / 2);
      boxes.set(page.id, box);
    }
  }
  for (const box of boxes.values()) if (!box.leaf) box.slots = box.children.map((_, i) => (small ? box.x + (box.width * (i + 0.5)) / box.children.length : box.x + PAD + i * cell));
  const list = [...boxes.values()];
  return { width: Math.max(...list.map((b) => b.x + b.width)) + GAP, height: rows.length * LEVEL - LEVEL + BOX + 2 * GAP, small, cell, pad: PAD, boxes: list };
}
