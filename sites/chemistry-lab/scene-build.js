// The molecule builder: a drawing surface, the shape in space and the buttons beside them.
import { MUTED, clear, disc, line, text } from "./draw.js?v=40013b9cc0";
import { $, h } from "./dom.js?v=40013b9cc0";
import { MORE_PARTS, PALETTE, PARTS } from "./elements.js?v=40013b9cc0";
import { fill, fixed } from "./format.js?v=40013b9cc0";
import { identify, sameFormula } from "./identify.js?v=40013b9cc0";
import { crossings, closest, tidy } from "./layout.js?v=40013b9cc0";
import { MAX_ATOMS, addAtom, attach, bondSum, completeWithHydrogen, components, countAtoms, emptyMolecule, findBond, hasRing, isComplete, massOf, missing, neighbours, removeAtom, room, setBond, usualFormula } from "./molecule.js?v=40013b9cc0";
import { MOLECULES, getMolecule } from "./molecules.js?v=40013b9cc0";
import { pretty } from "./equations.js?v=40013b9cc0";
import { embed, shapeAt } from "./shape.js?v=40013b9cc0";
import { fromSmiles } from "./smiles.js?v=40013b9cc0";

const MAX_HISTORY = 60;
const TILT = 0.35;
const HIT = 24; // px around an atom that count as the atom
const loaded = (id) => tidy(fromSmiles(getMolecule(id).smiles));

export function make({ example, mol }) {
  const given = mol ? tidy(mol) : loaded(example);
  // own: drawn by the visitor from an empty paper; only then the challenges count.
  return { mol: given, example, selected: given.atoms.length ? 0 : null, element: "C", order: 1, history: [], own: false, message: null, drag: null, turn: 0.6, tilt: TILT, places: null };
}
export const settingsOf = (world) => ({ example: world.example, mol: world.example === null ? world.mol : null });

// --- Changing the molecule -----------------------------------------------------------------------------------

/** Puts a new molecule in place. Returns false (with a message) when the change was refused. */
function put(world, next, selected = world.selected) {
  if (next.error) {
    world.message = { code: next.error, atom: next.atom ?? null };
    return false;
  }
  world.history.push({ mol: world.mol, selected: world.selected, example: world.example, own: world.own });
  if (world.history.length > MAX_HISTORY) world.history.shift();
  if (world.mol.atoms.length === 0) world.own = true;
  world.mol = next;
  world.example = null;
  world.places = null;
  world.message = null;
  world.selected = next.atoms[selected] ? selected : next.atoms.length ? next.atoms.length - 1 : null;
  return true;
}
/** Redraws neatly when atoms would lie on top of each other. */
const spaced = (mol) => (mol.error || (closest(mol.atoms) > 0.5 && crossings(mol.atoms, mol.bonds) === 0) ? mol : tidy(mol));

export function addElement(world, el) {
  world.element = el;
  const { mol, selected, order } = world;
  if (selected === null) return put(world, addAtom(mol, el), mol.atoms.length);
  const highest = PARTS[el].valences.at(-1);
  if (room(mol, selected) < 1) {
    world.message = { code: "valence", atom: selected };
    return false;
  }
  return put(world, spaced(attach(mol, selected, el, Math.min(order, highest, room(mol, selected)))), PARTS[el].valences.at(-1) > 1 ? mol.atoms.length : selected);
}
function placeFree(world, x, y) {
  return put(world, addAtom(world.mol, world.element, x, y), world.mol.atoms.length);
}
export const joinAtoms = (world, a, b, n) => put(world, setBond(world.mol, a, b, n), b);
export function cycleBond(world, a, b) {
  const { n } = findBond(world.mol, a, b);
  const more = Math.min(room(world.mol, a), room(world.mol, b)) > 0 && n < 3;
  return put(world, setBond(world.mol, a, b, more ? n + 1 : 1));
}
export function undo(world) {
  const last = world.history.pop();
  if (!last) return false;
  Object.assign(world, last, { places: null, message: null });
  return true;
}
function selectNext(world, by) {
  const n = world.mol.atoms.length;
  if (n) world.selected = ((world.selected ?? 0) + by + n) % n;
  world.message = null;
}

// --- What it is --------------------------------------------------------------------------------------------------

/** One line per separate molecule: { mol, entry, complete }. */
export const partsOf = (mol) => components(mol).map((part) => ({ mol: part, complete: isComplete(part), entry: identify(part) }));
/** Formulas as usually written where the name is known. */
const formulaOf = ({ mol, entry }) => pretty(entry?.formula || usualFormula(countAtoms(mol)));
const atomName = (mol, i, lang) => `${mol.atoms[i].el}${i + 1} (${PARTS[mol.atoms[i].el][lang]})`;

export function solved({ world }) {
  if (!world.own) return [];
  const out = [];
  for (const { mol, entry, complete } of partsOf(world.mol)) {
    if (!complete) continue;
    if (entry && ["water", "ethanol"].includes(entry.id)) out.push(entry.id);
    if (entry?.id === "dimethyl-ether") out.push("ether");
    if (mol.bonds.some((b) => b.n === 3)) out.push("triple");
    if (hasRing(mol)) out.push("ring");
  }
  return out;
}
export function look({ world, t, lang }) {
  const words = t.build;
  const { mol, message } = world;
  if (message) return [words.no, message.code === "valence" && message.atom !== null ? fill(words.errors.valence, { atom: atomName(mol, message.atom, lang), n: PARTS[mol.atoms[message.atom].el].valences.at(-1) }) : fill(words.errors[message.code] ?? words.errors.other, { max: MAX_ATOMS })];
  if (!mol.atoms.length) return [words.empty, words.emptyHelp];
  const parts = partsOf(mol);
  if (parts.length > 1) return [fill(words.several, { n: parts.length }), parts.slice(0, 4).map((p) => (p.entry ? `${p.entry[lang].name} (${formulaOf(p)})` : formulaOf(p))).join(" + ")];
  const [part] = parts;
  const head = `${formulaOf(part)}, ${fixed(massOf(mol), lang, 2)} g/mol:`;
  if (part.entry) return [head, `${part.entry[lang].name}. ${part.entry[lang].note}${part.entry.kind === "ion" ? ` ${words.ion}` : ""}${part.entry.kind === "3d" ? ` ${words.stereo}` : ""}`];
  if (!part.complete) return [head, words.unfinished];
  const others = sameFormula(mol).map((x) => x[lang].name);
  return [head, others.length ? fill(words.isomer, { list: others.join(", ") }) : words.unknown];
}
export function summary(s) {
  const { world, t, lang } = s;
  const [lead, words] = look(s);
  const at = world.selected;
  return `${lead} ${words}${at === null ? "" : ` ${fill(t.build.selectedIs, { atom: atomName(world.mol, at, lang), n: room(world.mol, at) })}`}`;
}
export function readings({ world, t, lang }) {
  const { mol, selected } = world;
  const shape = selected === null ? null : shapeAt(mol, selected);
  const counts = countAtoms(mol);
  const total = massOf(mol);
  return [
    ["formula", mol.atoms.length ? partsOf(mol).slice(0, 4).map(formulaOf).join(" + ") : "–"],
    ["mass", mol.atoms.length ? `${fixed(total, lang, 3)} g/mol` : "–"],
    ["atoms", `${mol.atoms.length} / ${MAX_ATOMS}`],
    ["shares", Object.keys(counts).length ? Object.keys(counts).map((el) => `${el} ${fixed((massOf({ atoms: Array(counts[el]).fill({ el }) }) / total) * 100, lang, 1)} %`).join(", ") : "–"],
    ["shape", shape ? fill(t.build.shape, { name: t.build.shapes[shape.key], angle: fixed(shape.angle, lang, 1) }) : t.build.noShape],
    ["free", selected === null ? "–" : missing(mol, selected) ? fill(t.build.freeBonds, { n: missing(mol, selected) }) : t.build.allBonds],
  ];
}
export function table({ world, t, lang }) {
  const { mol } = world;
  return {
    caption: t.build.tableCaption,
    head: [t.build.atom, t.build.bondsTo, t.build.bondCount],
    rows: mol.atoms.map((_, i) => [atomName(mol, i, lang), neighbours(mol, i).map((x) => `${mol.atoms[x.i].el}${x.i + 1} ${["", "–", "=", "≡"][x.n]}`).join(", ") || "–", `${bondSum(mol, i)}`]),
  };
}

// --- Drawing --------------------------------------------------------------------------------------------------------

/** Where the paper is on the picture: { scale, left, top }. */
export function fit(mol, w, h) {
  const xs = mol.atoms.map((a) => a.x);
  const ys = mol.atoms.map((a) => a.y);
  const [x0, x1, y0, y1] = mol.atoms.length ? [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] : [0, 0, 0, 0];
  const scale = Math.min(66, w / (x1 - x0 + 1.4), h / (y1 - y0 + 1.4));
  return { scale, left: w / 2 - ((x0 + x1) / 2) * scale, top: h / 2 - ((y0 + y1) / 2) * scale };
}
export function draw(c, { world, t }) {
  const { ctx, w, h } = c;
  clear(c);
  const { mol, selected, drag } = world;
  if (!mol.atoms.length) {
    text(ctx, t.build.empty, w / 2, h / 2, { size: 15, colour: MUTED, align: "center", max: w - 20 });
    return;
  }
  const f = fit(mol, w, h);
  const at = mol.atoms.map((a) => [f.left + a.x * f.scale, f.top + a.y * f.scale]);
  const r = Math.max(8, Math.min(19, f.scale * 0.3));
  for (const { a, b, n } of mol.bonds) {
    const [p, q] = [at[a], at[b]];
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const [nx, ny] = [-(q[1] - p[1]) / d, (q[0] - p[0]) / d];
    const gap = Math.max(3.5, r * 0.36);
    for (let k = 0; k < n; k += 1) {
      const off = (k - (n - 1) / 2) * gap;
      line(ctx, [[p[0] + nx * off, p[1] + ny * off], [q[0] + nx * off, q[1] + ny * off]], "#c8cde0", Math.max(1.5, r * 0.14));
    }
  }
  if (drag?.to) line(ctx, [at[drag.from], drag.to], "#ffb48a", 2.5, [5, 5]);
  mol.atoms.forEach(({ el }, i) => {
    const [x, y] = at[i];
    const size = el === "H" ? r * 0.8 : r;
    if (i === selected) disc(ctx, x, y, size + 5, "transparent", "#ffb48a", 3);
    disc(ctx, x, y, size, PARTS[el].fill, "#0b1022", 1.5);
    text(ctx, el, x, y + 0.5, { size: Math.max(9, size * (el.length > 1 ? 0.95 : 1.15)), weight: 700, colour: PARTS[el].ink, align: "center" });
    // Open places are shown as small dots, one for every missing bond.
    const open = missing(mol, i);
    for (let k = 0; k < open; k += 1) disc(ctx, x + (k - (open - 1) / 2) * 6, y + size + (i === selected ? 10 : 6), 2, "#ffb48a");
  });
}
export function drawSide(c, { world, t }) {
  const { ctx, w, h } = c;
  clear(c);
  const { mol } = world;
  text(ctx, t.build.threeD, 8, 12, { size: 12, weight: 600, colour: MUTED, max: w - 16 });
  if (!mol.atoms.length) return;
  world.places ??= embed(mol);
  const [cy, sy, cx, sx] = [Math.cos(world.turn), Math.sin(world.turn), Math.cos(world.tilt), Math.sin(world.tilt)];
  const reach = Math.max(1.4, ...world.places.map((p, i) => Math.hypot(p.x, p.y, p.z) + PARTS[mol.atoms[i].el].radius * 0.6));
  const scale = Math.min(w, h * 0.96) / 2 / reach / 1.08;
  const turned = world.places.map((p) => {
    const [x, z] = [p.x * cy + p.z * sy, -p.x * sy + p.z * cy];
    return [x, p.y * cx - z * sx, p.y * sx + z * cx];
  });
  const project = ([x, y, z]) => {
    const near = 1 + z / (reach * 7);
    return { x: w / 2 + x * scale * near, y: h / 2 + 6 + y * scale * near, z, near };
  };
  const points = turned.map(project);
  const ball = (i) => 0.17 + PARTS[mol.atoms[i].el].radius * 0.28;
  const size = (i) => Math.max(3, ball(i) * scale * points[i].near);
  // A bond is drawn from the surface of one atom to the surface of the other, not to their centres.
  const stick = ({ a, b }) => {
    const [p, q] = [turned[a], turned[b]];
    const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1;
    const along = (part) => project(p.map((v, i) => v + (q[i] - v) * part));
    return [along(Math.min(0.45, (ball(a) * 0.9) / d)), along(Math.max(0.55, 1 - (ball(b) * 0.9) / d))];
  };
  const parts = [
    ...mol.bonds.map((bond) => ({ z: (points[bond.a].z + points[bond.b].z) / 2 - 0.05, bond })),
    ...points.map((p, i) => ({ z: p.z, atom: i })),
  ].sort((a, b) => a.z - b.z);
  for (const { bond, atom } of parts) {
    if (bond) {
      const [p, q] = stick(bond);
      const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const width = Math.max(1.5, scale * 0.1);
      for (let k = 0; k < bond.n; k += 1) {
        const off = (k - (bond.n - 1) / 2) * width * 1.7;
        const [ox, oy] = [(-(q.y - p.y) / d) * off, ((q.x - p.x) / d) * off];
        line(ctx, [[p.x + ox, p.y + oy], [q.x + ox, q.y + oy]], "#9aa3c0", width);
      }
    } else {
      const p = points[atom];
      const { fill: colour, ink } = PARTS[mol.atoms[atom].el];
      const r = size(atom);
      disc(ctx, p.x, p.y, r, colour, "#0b1022", 1);
      disc(ctx, p.x - r * 0.35, p.y - r * 0.35, r * 0.22, "rgba(255, 255, 255, 0.55)");
      if (r > 8) text(ctx, mol.atoms[atom].el, p.x, p.y + 0.5, { size: Math.min(14, r), weight: 700, colour: ink, align: "center" });
    }
  }
}
/** Turns the shape by dx and dy (radians). */
export function turnBy(world, dx, dy) {
  world.turn = (world.turn + dx) % (2 * Math.PI);
  world.tilt = Math.max(-1.5, Math.min(1.5, world.tilt + dy));
}

// --- Buttons ----------------------------------------------------------------------------------------------------------

/** Builds the controls. ctx: { s, act }: act(change) runs a change and refreshes the page. */
export function panel({ s, act, setSpin }) {
  const { t, lang } = s;
  const words = t.build;
  const press = (id, label, action, extra = {}) => {
    const button = h("button", { type: "button", class: "btn", id, text: label, ...extra });
    button.addEventListener("click", () => act(action));
    return button;
  };
  const element = (el) => {
    const button = h("button", { type: "button", class: "btn atom", text: el, attrs: { "data-el": el, "aria-label": fill(words.add, { name: PARTS[el][lang] }) } });
    button.style.setProperty("--atom", PARTS[el].fill);
    button.addEventListener("click", () => act((world) => addElement(world, el)));
    return button;
  };
  const more = h("select", { id: "more-atoms", attrs: { "aria-label": words.more } }, h("option", { value: "", text: words.moreShort }), ...MORE_PARTS.map((el) => h("option", { value: el, text: `${el} ${PARTS[el][lang]}` })));
  more.addEventListener("change", () => {
    const el = more.value;
    more.value = "";
    if (el) act((world) => addElement(world, el));
  });
  const order = (n) => {
    const button = h("button", { type: "button", class: "btn", text: ["", "–", "=", "≡"][n], attrs: { "data-order": String(n), "aria-label": words.orders[n], "aria-pressed": "false" } });
    button.addEventListener("click", () => act((world) => (world.order = n)));
    return button;
  };
  const example = h("select", { id: "example" }, h("option", { value: "", text: words.ownChoice }), ...[...MOLECULES].sort((a, b) => a[lang].name.localeCompare(b[lang].name, lang)).map((m) => h("option", { value: m.id, text: m[lang].name })));
  example.addEventListener("change", () => example.value && act((world) => {
    put(world, loaded(example.value), 0);
    Object.assign(world, { example: example.value, own: false });
  }));
  const partner = h("select", { id: "partner" });
  const join = (n, label) => press(`join-${n}`, label, (world) => partner.value !== "" && joinAtoms(world, world.selected, Number(partner.value), n ? world.order : 0));
  const spin = h("button", { type: "button", class: "btn", id: "spin", text: words.spin, attrs: { "aria-pressed": "false" } });
  spin.addEventListener("click", () => setSpin(spin.getAttribute("aria-pressed") !== "true"));
  return [
    h("div", { class: "atoms", attrs: { role: "group", "aria-label": words.atomsLabel } }, ...PALETTE.map(element), more),
    h("div", { class: "row tight" },
      h("span", { class: "segment", attrs: { role: "group", "aria-label": words.orderLabel } }, order(1), order(2), order(3)),
      press("complete", words.complete, (world) => {
        const full = completeWithHydrogen(world.mol);
        if (!full.error && full.atoms.length === world.mol.atoms.length) return void (world.message = { code: "nothing", atom: null });
        put(world, spaced(full));
      }, { class: "btn primary slim" }),
      press("undo", words.undo, undo), press("delete", words.remove, (world) => world.selected !== null && put(world, removeAtom(world.mol, world.selected))),
      press("empty", words.clear, (world) => {
        if (world.mol.atoms.length) put(world, emptyMolecule(), null);
        world.selected = null;
        world.own = true;
      })),
    h("div", { class: "row" }, h("label", { class: "field", htmlFor: "example" }, h("span", { text: words.example }), example), press("tidy", words.tidy, (world) => {
      const { selected } = world;
      world.mol = tidy(world.mol);
      world.selected = selected;
    }), spin),
    h("div", { class: "row picker" },
      h("span", { class: "tool-group" }, press("previous", "‹", (world) => selectNext(world, -1), { class: "btn square", attrs: { "aria-label": words.previous } }), h("strong", { id: "selected-name", class: "selected" }), press("next", "›", (world) => selectNext(world, 1), { class: "btn square", attrs: { "aria-label": words.next } })),
      h("label", { class: "field", htmlFor: "partner" }, h("span", { text: words.bondWith }), partner), join(1, words.join), join(0, words.cut)),
    h("p", { class: "note", text: words.help }),
  ];
}
export function refresh({ world, t, lang }) {
  const { mol, selected } = world;
  for (const button of document.querySelectorAll("[data-order]")) button.setAttribute("aria-pressed", String(Number(button.dataset.order) === world.order));
  for (const button of document.querySelectorAll("[data-el]")) button.classList.toggle("current", button.dataset.el === world.element);
  $("example").value = world.example ?? "";
  $("undo").disabled = !world.history.length;
  $("delete").disabled = selected === null;
  $("empty").disabled = !mol.atoms.length;
  $("tidy").disabled = mol.atoms.length < 2;
  $("complete").disabled = !mol.atoms.length;
  $("previous").disabled = $("next").disabled = mol.atoms.length < 2;
  $("selected-name").textContent = selected === null ? t.none : atomName(mol, selected, lang);
  const keep = $("partner").value;
  const others = mol.atoms.map((_, i) => i).filter((i) => i !== selected);
  $("partner").replaceChildren(...others.map((i) => h("option", { value: String(i), text: `${mol.atoms[i].el}${i + 1}` })));
  if (others.includes(Number(keep)) && keep !== "") $("partner").value = keep;
  const joinable = selected !== null && others.length > 0;
  $("join-1").disabled = $("join-0").disabled = $("partner").disabled = !joinable;
}

// --- The hand ------------------------------------------------------------------------------------------------------------

/** What is under a point of the picture: { atom } or { bond: [a, b] } or {}. */
export function pick(world, w, h2, px, py) {
  const { mol } = world;
  const f = fit(mol, w, h2);
  let best = null;
  mol.atoms.forEach((a, i) => {
    const d = Math.hypot(f.left + a.x * f.scale - px, f.top + a.y * f.scale - py);
    if (d <= HIT && (!best || d < best.d)) best = { atom: i, d };
  });
  if (best) return { atom: best.atom };
  for (const { a, b } of mol.bonds) {
    const [p, q] = [mol.atoms[a], mol.atoms[b]].map((k) => [f.left + k.x * f.scale, f.top + k.y * f.scale]);
    const along = ((px - p[0]) * (q[0] - p[0]) + (py - p[1]) * (q[1] - p[1])) / ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 || 1);
    if (along > 0 && along < 1 && Math.hypot(p[0] + (q[0] - p[0]) * along - px, p[1] + (q[1] - p[1]) * along - py) < 12) return { bond: [a, b] };
  }
  return {};
}
export function pointerDown(world, size, px, py) {
  const { atom, bond } = pick(world, size.w, size.h, px, py);
  world.drag = { from: atom ?? null, bond: bond ?? null, start: [px, py], to: null };
  if (atom !== undefined) {
    world.selected = atom;
    world.message = null;
  }
  return atom !== undefined;
}
export function pointerMove(world, px, py) {
  const { drag } = world;
  if (!drag || drag.from === null) return false;
  if (drag.to || Math.hypot(px - drag.start[0], py - drag.start[1]) > 8) drag.to = [px, py];
  return drag.to !== null;
}
/** Finishes a tap or a drag. Returns true when something changed. */
export function pointerUp(world, size, px, py) {
  const { drag } = world;
  world.drag = null;
  if (!drag) return false;
  if (drag.from !== null) {
    if (!drag.to) return true;
    const target = pick(world, size.w, size.h, px, py).atom;
    if (target === drag.from) return true;
    if (target !== undefined) return joinAtoms(world, drag.from, target, world.order) || true;
    if (room(world.mol, drag.from) < 1) {
      world.message = { code: "valence", atom: drag.from };
      return true;
    }
    const f = fit(world.mol, size.w, size.h);
    const grown = addAtom(world.mol, world.element, (px - f.left) / f.scale, (py - f.top) / f.scale);
    const n = Math.min(world.order, PARTS[world.element].valences.at(-1), room(world.mol, drag.from));
    put(world, grown.error ? grown : setBond(grown, drag.from, grown.atoms.length - 1, n), world.mol.atoms.length);
    return true;
  }
  if (Math.hypot(px - drag.start[0], py - drag.start[1]) > 10) return false;
  if (drag.bond) return cycleBond(world, ...drag.bond) || true;
  const f = fit(world.mol, size.w, size.h);
  placeFree(world, (px - f.left) / f.scale, (py - f.top) / f.scale);
  return true;
}
/** Keys while the drawing has the focus. Returns true when the key was used. */
export function key(world, name) {
  const upper = name.toUpperCase();
  if (name === "ArrowRight" || name === "ArrowDown") selectNext(world, 1);
  else if (name === "ArrowLeft" || name === "ArrowUp") selectNext(world, -1);
  else if (["1", "2", "3"].includes(name)) world.order = Number(name);
  else if (name === "Delete" || name === "Backspace") {
    if (world.selected !== null) put(world, removeAtom(world.mol, world.selected));
  } else if (upper === "Z") undo(world);
  else if (name.length === 1 && PALETTE.includes(upper)) addElement(world, upper);
  else return false;
  return true;
}
