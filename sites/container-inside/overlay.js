// How overlayfs joins layers: read-only lower layers, one writable upper layer, and the merged view.
// Pure. A layer is a Map from path to { t: "f", data } (file), { t: "d", opaque } (folder) or
// { t: "w" } (whiteout: "this name is gone"). Layers are listed with the top one first.
// tests/overlay-replay.json holds what a real overlayfs did with the same steps.

export const PATH_RE = /^(?:\/[a-z0-9][a-z0-9._-]{0,30}){1,4}$/;
export const MAX_DATA = 4000;

const parentOf = (path) => path.slice(0, path.lastIndexOf("/"));
const isFile = (data) => ({ t: "f", data });
const FOLDER = Object.freeze({ t: "d", opaque: false });
const OPAQUE = Object.freeze({ t: "d", opaque: true });
const WHITEOUT = Object.freeze({ t: "w" });

/** A layer from { "/etc/app.conf": "text", "/var/log": null }: null is an empty folder. */
export function makeLayer(files = {}) {
  const layer = new Map();
  for (const [path, data] of Object.entries(files)) {
    if (!PATH_RE.test(path)) throw new RangeError(`bad path ${path}`);
    for (let p = parentOf(path); p; p = parentOf(p)) if (!layer.has(p)) layer.set(p, FOLDER);
    layer.set(path, data === null ? FOLDER : isFile(String(data)));
  }
  return layer;
}

/** The layers that make up a folder in the merged view, top first; [] if it is not a folder there. */
function foldersAt(layers, path) {
  let open = layers;
  for (let end = 0; end < path.length; ) {
    end = path.indexOf("/", end + 1) === -1 ? path.length : path.indexOf("/", end + 1);
    const name = path.slice(0, end);
    const next = [];
    for (const layer of open) {
      const entry = layer.get(name);
      if (!entry) continue;
      if (entry.t === "d") next.push(layer);
      if (entry.t !== "d" || entry.opaque) break;
    }
    if (!next.length) return [];
    open = next;
  }
  return open;
}

/** What the merged view shows at a path: { t, data?, layer (the layer object it comes from) } or null. */
export function lookup(layers, path) {
  for (const layer of foldersAt(layers, parentOf(path))) {
    const entry = layer.get(path);
    if (entry?.t === "w") return null;
    if (entry) return { ...entry, layer };
  }
  return null;
}

/** Every path in the merged view, sorted: [{ path, t, data?, layer }]. */
export function merged(layers) {
  const paths = [...new Set(layers.flatMap((layer) => [...layer.keys()]))].sort();
  return paths.map((path) => ({ path, ...lookup(layers, path) })).filter((entry) => entry.t);
}

/** A container: its own empty upper layer on top of the layers of an image. */
export const makeContainer = (lower) => ({ upper: new Map(), lower });
export const layersOf = (c) => [c.upper, ...c.lower];

/** Is there something in the image under this name, so that deleting it needs a whiteout? */
function inLower(c, path) {
  const parents = foldersAt(layersOf(c), parentOf(path)).filter((layer) => layer !== c.upper);
  for (const layer of parents) if (layer.has(path)) return layer.get(path).t !== "w";
  return false;
}
/** Copies up the folders on the way to a path (only the folders, not what is in them). */
function parentsUp(c, path) {
  for (let p = parentOf(path); p; p = parentOf(p)) if (!c.upper.has(p)) c.upper.set(p, FOLDER);
}
const inside = (path) => (key) => key.startsWith(`${path}/`);

/**
 * One operation in a container: "read", "append", "write" (a new file), "rm" (a file), "rmdir" (a
 * folder with everything in it) or "mkdir". Changes c.upper only. Returns { ok, copied } where copied
 * is the number of bytes that were copied up from the image, or -1 when nothing was copied.
 */
export function act(c, op, path, data = "") {
  const no = { ok: false, copied: -1 };
  if (!PATH_RE.test(path) || String(data).length > MAX_DATA) return no;
  const now = lookup(layersOf(c), path);
  const parentOk = parentOf(path) === "" || lookup(layersOf(c), parentOf(path))?.t === "d";
  if (op === "read") return { ok: now?.t === "f", copied: -1 };
  if (op === "append") {
    if (now?.t !== "f" || now.data.length + data.length > MAX_DATA) return no;
    const copied = now.layer === c.upper ? -1 : now.data.length;
    parentsUp(c, path);
    c.upper.set(path, isFile(now.data + data));
    return { ok: true, copied };
  }
  if (op === "write") {
    if (now || !parentOk) return no;
    parentsUp(c, path);
    c.upper.set(path, isFile(String(data)));
    return { ok: true, copied: -1 };
  }
  if (op === "mkdir") {
    if (now || !parentOk) return no;
    const opaque = c.upper.get(path)?.t === "w"; // a new folder over a whiteout must not show what was there
    parentsUp(c, path);
    c.upper.set(path, opaque ? OPAQUE : FOLDER);
    return { ok: true, copied: -1 };
  }
  if (op === "rm" || op === "rmdir") {
    if (now?.t !== (op === "rm" ? "f" : "d")) return no;
    const hide = inLower(c, path);
    for (const key of [...c.upper.keys()].filter(inside(path))) c.upper.delete(key);
    if (hide) {
      parentsUp(c, path);
      c.upper.set(path, WHITEOUT);
    } else c.upper.delete(path);
    return { ok: true, copied: -1 };
  }
  return no;
}

/** Bytes of file data in a layer. */
export const sizeOf = (layer) => [...layer.values()].reduce((sum, entry) => sum + (entry.t === "f" ? entry.data.length : 0), 0);

/** A layer as text, one entry per line: "f /a 12", "d /b", "o /b" (opaque) or "w /c". For tests and lists. */
export const dump = (layer) => [...layer].sort(([a], [b]) => (a < b ? -1 : 1)).map(([path, e]) => (e.t === "f" ? `f ${path} ${e.data.length}` : `${e.t === "w" ? "w" : e.opaque ? "o" : "d"} ${path}`));
