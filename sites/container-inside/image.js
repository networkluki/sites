// Real image bytes: a layer is a tar archive, and everything is named after its own SHA-256
// (OCI image specification). Pure. The same files always give the same bytes, so the same names.
import { digest, utf8 } from "./sha256.js?v=c8717b70ed";

export const LAYER_TYPE = "application/vnd.oci.image.layer.v1.tar";
export const CONFIG_TYPE = "application/vnd.oci.image.config.v1+json";
export const MANIFEST_TYPE = "application/vnd.oci.image.manifest.v1+json";
const EPOCH = "1970-01-01T00:00:00Z";

const octal = (value, width) => `${value.toString(8).padStart(width - 1, "0")}\0`;
export function concat(parts) {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** One entry of a tar archive in the ustar format. A name that ends in "/" is a folder. */
function entry(name, body, mode) {
  if (utf8(name).length > 100) throw new RangeError("name too long");
  const folder = name.endsWith("/");
  const head = new Uint8Array(512);
  const put = (at, text) => head.set(utf8(text), at);
  put(0, name);
  put(100, octal(mode ?? (folder ? 0o755 : 0o644), 8));
  put(108, octal(0, 8)); // owner: root
  put(116, octal(0, 8));
  put(124, octal(body.length, 12));
  put(136, octal(0, 12)); // time: always 0, so that the digest depends on the files alone
  put(148, "        ");
  put(156, folder ? "5" : "0");
  put(257, "ustar\0");
  put(263, "00");
  put(148, `${octal(head.reduce((sum, byte) => sum + byte, 0), 7)} `);
  return [head, body, new Uint8Array(-body.length & 511)];
}

/** A tar archive from [[name, text or bytes, mode?], …]. */
export const tar = (entries) => concat([...entries.flatMap(([name, body, mode]) => entry(name, typeof body === "string" ? utf8(body) : body, mode)), new Uint8Array(1024)]);

/** Where a deletion goes in a layer: a whiteout file, ".wh." and the name (OCI image spec, layer.md). */
export const whiteoutName = (path) => path.replace(/([^/]+)$/, ".wh.$1");

/**
 * The parts of an image: layers is [{ bytes }], config is what goes under "config" and history is
 * [{ created_by, empty_layer? }]. Returns { layers: [{ digest, size }], config, manifest } with bytes and digests.
 */
export function makeImage(layers, config, history) {
  const blobs = layers.map(({ bytes }) => ({ digest: digest(bytes), size: bytes.length, bytes }));
  const configBytes = utf8(JSON.stringify({ created: EPOCH, architecture: "amd64", os: "linux", config, rootfs: { type: "layers", diff_ids: blobs.map((b) => b.digest) }, history: history.map((h) => ({ created: EPOCH, ...h })) }));
  const configBlob = { digest: digest(configBytes), size: configBytes.length, bytes: configBytes };
  const manifestBytes = utf8(JSON.stringify({
    schemaVersion: 2,
    mediaType: MANIFEST_TYPE,
    config: { mediaType: CONFIG_TYPE, digest: configBlob.digest, size: configBlob.size },
    layers: blobs.map((b) => ({ mediaType: LAYER_TYPE, digest: b.digest, size: b.size })),
  }));
  return { layers: blobs, config: configBlob, manifest: { digest: digest(manifestBytes), size: manifestBytes.length, bytes: manifestBytes } };
}

/** The image as one file in the OCI layout, which "docker load" and "podman load" read. */
export function imageFile(image, tag) {
  const blobs = new Map([...image.layers, image.config, image.manifest].map((b) => [`blobs/${b.digest.replace(":", "/")}`, b.bytes]));
  return tar([
    ["oci-layout", '{"imageLayoutVersion":"1.0.0"}'],
    ["index.json", JSON.stringify({ schemaVersion: 2, manifests: [{ mediaType: MANIFEST_TYPE, digest: image.manifest.digest, size: image.manifest.size, annotations: { "io.containerd.image.name": `docker.io/library/${tag}`, "org.opencontainers.image.ref.name": tag.split(":")[1] } }] })],
    ["blobs/", ""],
    ["blobs/sha256/", ""],
    ...blobs,
  ]);
}
