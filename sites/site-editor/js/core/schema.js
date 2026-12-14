// Schemas for messages from the sandboxed preview agent. Anything that does not match a
// schema exactly (type, field types, lengths, enums, array sizes) is ignored by the editor.

const ID = { type: "string", max: 12, pattern: /^e\d{1,9}$/ };
const OPT_ID = { ...ID, optional: true };
const NUM = { type: "number", min: -1e6, max: 1e6 };
const RECT = { type: "object", fields: { x: NUM, y: NUM, w: { ...NUM, min: 0 }, h: { ...NUM, min: 0 } } };
const BOX = { type: "array", max: 4, of: { type: "number", min: 0, max: 1e5 } };
const REQ = { type: "number", min: 0, max: 1e9 };
const MOD = { type: "object", optional: true, fields: { shift: { type: "boolean" }, ctrl: { type: "boolean" }, meta: { type: "boolean" }, alt: { type: "boolean" } } };
const LEVELS = ["log", "info", "warn", "error", "debug"];

const RECT_ENTRY = {
  type: "object",
  fields: {
    id: ID, x: NUM, y: NUM, w: { ...NUM, min: 0 }, h: { ...NUM, min: 0 },
    tag: { type: "string", max: 40, optional: true },
    margin: { ...BOX, optional: true }, padding: { ...BOX, optional: true }, border: { ...BOX, optional: true },
    position: { type: "string", max: 12, optional: true },
    display: { type: "string", max: 24, optional: true },
    parentRect: { ...RECT, optional: true },
    siblings: { type: "array", max: 60, optional: true, of: RECT },
  },
};

export const AGENT_MESSAGES = {
  ready: {},
  rendered: { title: { type: "string", max: 300 }, seq: REQ, width: NUM, height: NUM },
  rects: { reqId: { ...REQ, optional: true }, rects: { type: "array", max: 200, of: RECT_ENTRY }, viewport: { ...RECT, optional: true } },
  hover: { id: { ...ID, nullable: true } },
  select: { id: ID, mod: MOD },
  dblclick: { id: ID },
  contextmenu: { id: ID, x: NUM, y: NUM, mod: MOD },
  hit: { reqId: REQ, id: { ...ID, nullable: true }, position: { type: "enum", values: ["before", "after", "inside", null] }, line: { ...RECT, optional: true, nullable: true }, targetId: { ...ID, nullable: true } },
  dragstart: { id: ID, x: NUM, y: NUM },
  dragmove: { targetId: { ...ID, nullable: true }, position: { type: "enum", values: ["before", "after", "inside", null] }, line: { ...RECT, nullable: true } },
  dragend: { id: ID, targetId: { ...ID, nullable: true }, position: { type: "enum", values: ["before", "after", "inside", null] } },
  textcommit: { id: ID, text: { type: "string", max: 20000 }, html: { type: "string", max: 50000, optional: true }, rich: { type: "boolean" } },
  textcancel: { id: ID },
  key: { key: { type: "string", max: 24 }, code: { type: "string", max: 32, optional: true }, mod: MOD },
  scroll: { x: NUM, y: NUM },
  console: {
    level: { type: "enum", values: LEVELS },
    text: { type: "string", max: 4000 },
    file: { type: "string", max: 200, optional: true },
    line: { type: "number", min: 0, max: 1e7, optional: true },
    column: { type: "number", min: 0, max: 1e7, optional: true },
    uncaught: { type: "boolean", optional: true },
  },
  evalResult: { reqId: REQ, ok: { type: "boolean" }, text: { type: "string", max: 4000 } },
  navigate: { page: { type: "string", max: 180 } },
  pinch: { scale: { type: "number", min: 0.1, max: 10 } },
  contrast: { reqId: REQ, samples: { type: "array", max: 500, of: { type: "object", fields: { id: ID, color: { type: "string", max: 60 }, background: { type: "string", max: 60, nullable: true }, fontSize: NUM, bold: { type: "boolean" } } } } },
  resizeend: { id: ID, left: NUM, top: NUM, width: { ...NUM, min: 0 }, height: { ...NUM, min: 0 } },
};

function check(value, spec) {
  if (value === null) return Boolean(spec.nullable) || (spec.type === "enum" && spec.values.includes(null));
  if (value === undefined) return Boolean(spec.optional);
  switch (spec.type) {
    case "string":
      return typeof value === "string" && value.length <= spec.max && (!spec.pattern || spec.pattern.test(value));
    case "number":
      return typeof value === "number" && Number.isFinite(value) && value >= spec.min && value <= spec.max;
    case "boolean":
      return typeof value === "boolean";
    case "enum":
      return spec.values.includes(value);
    case "array":
      return Array.isArray(value) && value.length <= spec.max && value.every((v) => check(v, spec.of));
    case "object": {
      if (!value || typeof value !== "object" || Array.isArray(value)) return false;
      for (const k of Object.keys(value)) if (!spec.fields[k]) return false;
      return Object.entries(spec.fields).every(([k, s]) => check(value[k], s));
    }
    default:
      return false;
  }
}

/**
 * Validate a message from the agent. Returns the message when it matches the schema and the
 * channel token, otherwise null.
 */
export function validateAgentMessage(data, token) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const { type, token: t, ...rest } = data;
  if (typeof type !== "string" || !Object.prototype.hasOwnProperty.call(AGENT_MESSAGES, type)) return null;
  const spec = AGENT_MESSAGES[type];
  if (type === "ready") return Object.keys(rest).length === 0 && t === undefined ? { type } : null;
  if (typeof token !== "string" || t !== token) return null;
  for (const k of Object.keys(rest)) if (!spec[k]) return null;
  for (const [k, s] of Object.entries(spec)) if (!check(rest[k], s)) return null;
  return { type, ...rest };
}

export function newToken() {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}
