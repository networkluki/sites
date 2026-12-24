// The example image of the overlay part, and what happens there in words' keys. Pure.
import { act, layersOf, lookup, makeContainer, makeLayer } from "./overlay.js?v=c8717b70ed";

const SERVER = `#!/bin/sh\n${Array.from({ length: 12 }, (_, i) => `echo "line ${i + 1} of the server"\n`).join("")}`;
/** Top layer first. The numbers on the page count from the bottom, like in a build. */
export const makeImageLayers = () => [makeLayer({ "/app/config": "color=red\n" }), makeLayer({ "/app/config": "color=blue\n", "/app/server": SERVER, "/data": null }), makeLayer({ "/etc/os": "a small linux\n" })];
export const FILES = Object.freeze(["/app/config", "/app/server", "/etc/os", "/data/new"]);
export const OPS = Object.freeze(["read", "change", "delete"]);
export function makeLab() {
  const image = makeImageLayers();
  return { image, a: makeContainer(image), b: makeContainer(image) };
}
/** Does something in container "a" or "b". Returns { kind, who, path, n?, bytes?, text? }: kind names a sentence in ovLog. */
export function doOp(lab, who, op, path) {
  const c = lab[who];
  const before = lookup(layersOf(c), path);
  const event = { who: who.toUpperCase(), path };
  if (op === "read") {
    if (!before) return { ...event, kind: "missing" };
    return before.layer === c.upper ? { ...event, kind: "readUpper", text: before.data } : { ...event, kind: "readLower", n: lab.image.length - lab.image.indexOf(before.layer), text: before.data };
  }
  if (op === "delete") {
    if (!before) return { ...event, kind: "missing" };
    act(c, "rm", path);
    return { ...event, kind: c.upper.get(path)?.t === "w" ? "whiteout" : "removed" };
  }
  const line = `${who} was here\n`;
  if (before && before.data.length > 2000) return { ...event, kind: "full" };
  const result = act(c, before ? "append" : "write", path, line);
  return !before ? { ...event, kind: "created" } : result.copied >= 0 ? { ...event, kind: "copied", bytes: result.copied } : { ...event, kind: "changed" };
}
