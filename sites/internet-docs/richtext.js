// Plain-text views of the structured content, used by search, reading time and copy.
// Rich text is either a string or an array of segments: strings and one-key objects such as
// { b }, { i }, { code }, { hl }, { hl2 }, { hl3 }, { link, href } and { br: true }.

export const SEGMENT_KINDS = ["b", "i", "code", "hl", "hl2", "hl3", "link", "br"];

/** The text of one segment, or "" for a line break. */
export function segmentText(segment) {
  if (typeof segment === "string") return segment;
  if (!segment || typeof segment !== "object") return "";
  if (segment.br) return "";
  for (const kind of SEGMENT_KINDS) {
    if (typeof segment[kind] === "string") return segment[kind];
  }
  return "";
}

/** Plain text of rich text; a line break becomes `brText`. */
export function toPlain(rich, brText = " ") {
  if (typeof rich === "string") return rich;
  if (!Array.isArray(rich)) return "";
  return rich.map((s) => (s && typeof s === "object" && s.br ? brText : segmentText(s))).join("");
}

/** A table cell is rich text or { text, tone }. */
export function cellRich(cell) {
  return cell && typeof cell === "object" && !Array.isArray(cell) && "text" in cell ? cell.text : cell;
}

/** Plain text of a diagram, one line per line, exactly as it is drawn. */
export function diagramText(block) {
  return block.lines.map((line) => toPlain(line, "")).join("\n");
}

/** All readable text of a block, with parts separated by spaces. */
export function blockText(block) {
  switch (block.type) {
    case "lead":
    case "p":
    case "h3":
      return toPlain(block.text);
    case "box":
      return [block.title ?? "", toPlain(block.text)].filter(Boolean).join(" – ");
    case "cards":
      return block.items.map((c) => `${c.title}: ${toPlain(c.text)}`).join(" · ");
    case "table":
      return [block.head.join(" · "), ...block.rows.map((row) => row.map((c) => toPlain(cellRich(c))).join(" · "))].join(" · ");
    case "diagram":
      return block.lines.map((line) => toPlain(line, "")).join(" ");
    case "steps":
    case "list":
      return block.items.map((item) => toPlain(item)).join(" · ");
    case "settings":
      return block.items.map((s) => `${s.pill}: ${s.title}. ${s.text}`).join(" · ");
    default:
      return "";
  }
}

/** All body text of a section (without the title), whitespace collapsed. */
export function sectionText(section) {
  return section.blocks.map(blockText).join(" ").replace(/\s+/g, " ").trim();
}

/** Words in a text: runs of letters or digits (box-drawing art does not count). */
export function countWords(text) {
  const matches = String(text ?? "").match(/[\p{L}\p{N}][\p{L}\p{N}'’.,:/-]*/gu);
  return matches ? matches.length : 0;
}

export const WORDS_PER_MINUTE = 200;

/** Reading time in whole minutes at WORDS_PER_MINUTE, at least 1 when there is any text. */
export function readingMinutes(words) {
  if (!Number.isFinite(words) || words <= 0) return 0;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}
