// Where everything is in the picture: homes above and below, school, workplaces and shops in the
// middle. Pure geometry in CSS pixels; the places have nothing to do with who infects whom.
import { chance } from "./prng.js?v=337c859c29";
import { CHILD, D, WORKER, isIsolated } from "./town.js?v=337c859c29";

const GAP = 10; // between two towns
const MIDDLE = 0.42; // the share of the height that the public buildings take
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

/** The largest square cell with which `count` cells fit in `rowsOf` areas of w × h each. */
function cellSize(count, w, h, areas = 2) {
  for (let size = Math.min(w, h, 60); size > 6; size -= 0.5) if (areas * Math.floor(h / size) * Math.floor(w / size) >= count) return size;
  return 6;
}
function townBoxes(places, ids, x, y, w, h, boxes) {
  const homes = ids.filter((id) => places[id].kind === "home");
  const middle = h * MIDDLE;
  const side = (h - middle) / 2;
  const size = cellSize(homes.length, w, side);
  const cols = Math.max(1, Math.floor(w / size));
  const rows = Math.max(1, Math.floor(side / size));
  const step = w / cols;
  homes.forEach((id, k) => {
    const row = Math.floor(k / cols);
    const top = row < rows ? y + row * size : y + h - (2 * rows - row) * size;
    boxes[id] = { x: x + (k % cols) * step + (step - size) / 2 + 1, y: top + 1, w: size - 2, h: size - 2 };
  });
  const pad = 3;
  const put = (id, bx, by, bw, bh) => (boxes[id] = { x: bx + pad, y: by + pad, w: Math.max(4, bw - 2 * pad), h: Math.max(4, bh - 2 * pad) });
  const top = y + side;
  const [school] = ids.filter((id) => places[id].kind === "school");
  const works = ids.filter((id) => places[id].kind === "work");
  const shops = ids.filter((id) => places[id].kind === "shop");
  put(school, x, top, w * 0.27, middle);
  const across = Math.ceil(works.length / 2);
  works.forEach((id, k) => put(id, x + w * (0.27 + (0.5 * (k % across)) / across), top + (Math.floor(k / across) * middle) / 2, (w * 0.5) / across, middle / 2));
  shops.forEach((id, k) => put(id, x + w * 0.77, top + (k * middle) / shops.length, w * 0.23, middle / shops.length));
  return size;
}
/** The boxes of all places, and the size of a person: { boxes, radius, towns: [{x, y, w, h}] }. */
export function layout(town, width, height) {
  const w = Math.max(40, width - 8);
  const h = Math.max(40, height - 8);
  const boxes = [];
  if (town.setup === "mixed") {
    boxes.push({ x: 4, y: 4, w, h });
    return { boxes, radius: clamp(Math.sqrt((w * h) / town.n) * 0.17, 2.2, 6), towns: [boxes[0]] };
  }
  const beside = town.towns === 1 || width >= height;
  const tw = town.towns === 2 && beside ? (w - GAP) / 2 : w;
  const th = town.towns === 2 && !beside ? (h - GAP) / 2 : h;
  const towns = [];
  let size = Infinity;
  for (let t = 0; t < town.towns; t += 1) {
    const box = { x: 4 + (beside ? t * (tw + GAP) : 0), y: 4 + (beside ? 0 : t * (th + GAP)), w: tw, h: th };
    towns.push(box);
    const ids = town.places.map((p, id) => id).filter((id) => town.places[id].town === t);
    size = Math.min(size, townBoxes(town.places, ids, box.x, box.y, box.w, box.h, boxes));
  }
  return { boxes, radius: clamp((size - 4) * 0.145, 1.9, 6), towns };
}

/** Where a person is drawn: { place }. With `commute` off everybody is where they are at noon. */
function placeOf(town, i, s, commute) {
  if (town.state[i] === D) return town.home[i];
  if (commute) return town.place[i];
  if (isIsolated(town, i, s)) return town.home[i];
  if (town.role[i] === CHILD && !s.school) return town.schools[town.town[i]];
  if (town.role[i] === WORKER && !s.work) return town.works[town.town[i]][town.day[i]];
  return town.home[i];
}
/** Fills x and y with the place of every person. */
export function positions(town, s, plan, commute, x, y) {
  if (town.setup === "mixed") {
    const box = plan.boxes[0];
    const m = plan.radius * 1.6;
    const moment = commute ? Math.floor(town.hour / 24) : 0;
    for (let i = 0; i < town.n; i += 1) {
      const still = town.state[i] === D || isIsolated(town, i, s);
      x[i] = box.x + m + chance(town.seed, i, still ? 0 : moment, 31) * (box.w - 2 * m);
      y[i] = box.y + m + chance(town.seed, i, still ? 0 : moment, 32) * (box.h - 2 * m);
    }
    return;
  }
  const at = new Int16Array(town.n);
  const count = new Int16Array(town.places.length);
  for (let i = 0; i < town.n; i += 1) {
    at[i] = placeOf(town, i, s, commute);
    count[at[i]] += 1;
  }
  const seat = new Int16Array(town.places.length);
  for (let i = 0; i < town.n; i += 1) {
    const p = at[i];
    const box = plan.boxes[p];
    const home = town.places[p].kind === "home";
    const seats = Math.max(count[p], town.places[p].members, home ? 6 : 4);
    const strip = home ? 0 : labelHeight(box);
    const cols = Math.max(1, home ? 3 : Math.round(Math.sqrt((seats * box.w) / Math.max(1, box.h - strip))));
    const rows = Math.max(1, Math.ceil(seats / cols));
    const k = seat[p]++;
    x[i] = box.x + ((k % cols) + 0.5) * (box.w / cols);
    y[i] = box.y + strip + (Math.floor(k / cols) + 0.5) * ((box.h - strip) / rows);
  }
}
/** Room for the name of a public building, when it is big enough to have one. */
export const labelHeight = (box) => (box.h >= 40 && box.w >= 30 ? 13 : 0);
