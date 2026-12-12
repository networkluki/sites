// Pure logic for the image gallery: data validation, filtering, navigation,
// URL state and gesture classification. No DOM access, so Node can import it
// for unit tests.

export const DATA_VERSION = 1;
export const MAX_ENTRIES = 1000;
export const MAX_TEXT = 400;
export const MAX_SIDE = 20000;
export const ALL = null; // the "All" filter
export const PLACEHOLDER_ALT = "TODO: describe this photo";

const ID_RE = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const CATEGORY_RE = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;
// Only plain file names inside img/: no other folders, schemes or "..".
const SRC_RE = /^img\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.(?:webp|avif|jpe?g|png)$/;
const COLOR_RE = /^#[0-9a-f]{6}$/;

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validSize(value) {
  if (!isPlainObject(value)) return null;
  const { src, width, height } = value;
  if (typeof src !== "string" || !SRC_RE.test(src)) return null;
  const ok = (n) => Number.isInteger(n) && n >= 1 && n <= MAX_SIDE;
  if (!ok(width) || !ok(height)) return null;
  return { src, width, height };
}

/**
 * Validate one images.json entry. Returns a clean copy with only known keys,
 * or null when the entry is unusable.
 */
export function validateImage(entry) {
  if (!isPlainObject(entry)) return null;
  const { id, category, alt } = entry;
  const caption = entry.caption ?? "";
  if (typeof id !== "string" || !ID_RE.test(id)) return null;
  if (typeof category !== "string" || !CATEGORY_RE.test(category)) return null;
  if (typeof alt !== "string" || !alt.trim() || alt.length > MAX_TEXT) return null;
  if (typeof caption !== "string" || caption.length > MAX_TEXT) return null;
  const large = validSize(entry.large);
  const thumb = validSize(entry.thumb);
  if (!large || !thumb) return null;
  const image = { id, category, alt: alt.trim(), caption: caption.trim(), large, thumb };
  if (typeof entry.color === "string" && COLOR_RE.test(entry.color)) image.color = entry.color;
  return image;
}

/**
 * Validate the whole images.json document.
 * Returns { images, dropped, error }: invalid or duplicate entries are skipped
 * and counted; a wrong overall shape is an error with no images.
 */
export function parseGallery(data) {
  if (!isPlainObject(data)) return { images: [], dropped: 0, error: "the photo list has an unexpected format" };
  if (data.version !== DATA_VERSION) return { images: [], dropped: 0, error: "the photo list has an unsupported version" };
  if (!Array.isArray(data.images)) return { images: [], dropped: 0, error: "the photo list has no images array" };
  const images = [];
  const seen = new Set();
  let dropped = Math.max(0, data.images.length - MAX_ENTRIES);
  for (const entry of data.images.slice(0, MAX_ENTRIES)) {
    const image = validateImage(entry);
    if (!image || seen.has(image.id)) {
      dropped += 1;
      continue;
    }
    seen.add(image.id);
    images.push(image);
  }
  return { images, dropped, error: null };
}

/** "night-sky" -> "Night sky" */
export function categoryLabel(category) {
  const text = String(category).replace(/-+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Categories in order of first appearance, with counts: [{ id, label, count }]. */
export function countByCategory(images) {
  const counts = new Map();
  for (const image of images) counts.set(image.category, (counts.get(image.category) ?? 0) + 1);
  return [...counts].map(([id, count]) => ({ id, label: categoryLabel(id), count }));
}

export function filterImages(images, category) {
  return category ? images.filter((image) => image.category === category) : images.slice();
}

/** Index wrapped into 0..length-1 (also for negative numbers); -1 for an empty list. */
export function wrapIndex(index, length) {
  if (!Number.isInteger(length) || length <= 0) return -1;
  return ((index % length) + length) % length;
}

export function stepIndex(current, delta, length) {
  return wrapIndex(current + delta, length);
}

/** The previous and next images to preload; no duplicates, never the current one. */
export function neighbours(list, index) {
  if (list.length < 2 || index < 0) return [];
  const prev = list[wrapIndex(index - 1, list.length)];
  const next = list[wrapIndex(index + 1, list.length)];
  return prev === next ? [next] : [prev, next];
}

export function counterText(index, total) {
  return `${index + 1} / ${total}`;
}

/** Read the category from a query string; null (All) unless it names a known category. */
export function parseCategory(search, categories) {
  let value;
  try {
    value = new URLSearchParams(search).get("category");
  } catch {
    return ALL;
  }
  return value && categories.includes(value) ? value : ALL;
}

/** Query string with the category set (or removed for All), keeping other parameters. */
export function withCategory(search, category) {
  const params = new URLSearchParams(search);
  if (category) params.set("category", category);
  else params.delete("category");
  const text = params.toString();
  return text ? `?${text}` : "";
}

/** Parse "#photo=<id>"; returns the id only if it is well-formed and in validIds. */
export function parsePhotoHash(hash, validIds) {
  if (typeof hash !== "string" || hash.length > 200) return null;
  const match = /^#?photo=([a-z0-9-]+)$/.exec(hash);
  if (!match || !ID_RE.test(match[1])) return null;
  const has = validIds instanceof Set || validIds instanceof Map ? validIds.has(match[1]) : validIds.includes(match[1]);
  return has ? match[1] : null;
}

export function photoHash(id) {
  return `#photo=${id}`;
}

export function srcsetFor(image) {
  return `${image.thumb.src} ${image.thumb.width}w, ${image.large.src} ${image.large.width}w`;
}

/**
 * sizes for a grid thumbnail. The grid lays images out in justified rows about
 * 13rem (phones: 7rem) tall that can grow when a row has spare room, so the
 * displayed width is roughly ratio x 300px (phones: 200px), never wider than
 * the viewport.
 */
export function thumbSizes(image) {
  const ratio = image.thumb.width / image.thumb.height;
  const small = Math.round(ratio * 200);
  const large = Math.round(ratio * 300);
  return `(max-width: 40em) min(100vw, ${small}px), min(100vw, ${large}px)`;
}

/**
 * Classify a finished pointer gesture. Returns 1 (next: swiped left),
 * -1 (previous: swiped right) or 0 (too short or mostly vertical).
 */
export function swipeDirection(dx, dy, threshold = 50) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return 0;
  if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}
