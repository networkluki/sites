// The editor side of the sandbox channel. Each PreviewFrame owns one
// <iframe sandbox="allow-scripts" src="preview.html"> and a random token. Messages are
// accepted only when event.source is that iframe's window, the token matches and the
// payload passes the schema in core/schema.js. targetOrigin must be "*" for an opaque
// origin, so nothing secret is ever sent.

import { newToken, validateAgentMessage } from "../core/schema.js";
import { PHRASING, PHRASING_ONLY } from "../core/rules.js";
import { VOID_TAGS } from "../core/html.js";

const RULES = {
  phrasing: [...PHRASING],
  phrasingOnly: [...PHRASING_ONLY],
  void: [...VOID_TAGS],
  noChildren: ["script", "style", "textarea", "title", "iframe", "noscript", "template", "html", "head", "option"],
  noSelfNest: ["a", "button", "form", "label", "main", "p"],
  onlyChildren: {
    ul: ["li", "script", "template"], ol: ["li", "script", "template"], menu: ["li", "script", "template"],
    dl: ["dt", "dd", "div", "script", "template"], table: ["caption", "colgroup", "thead", "tbody", "tfoot", "tr", "script", "template"],
    thead: ["tr"], tbody: ["tr"], tfoot: ["tr"], tr: ["td", "th", "script", "template"], colgroup: ["col"],
    select: ["option", "optgroup", "hr"], optgroup: ["option"], datalist: ["option"], picture: ["source", "img"],
  },
  onlyParents: {
    li: ["ul", "ol", "menu"], tr: ["table", "thead", "tbody", "tfoot"], td: ["tr"], th: ["tr"], thead: ["table"], tbody: ["table"],
    tfoot: ["table"], caption: ["table"], colgroup: ["table"], col: ["colgroup"], option: ["select", "optgroup", "datalist"],
    optgroup: ["select"], dt: ["dl", "div"], dd: ["dl", "div"], figcaption: ["figure"], summary: ["details"], legend: ["fieldset"],
    source: ["picture", "video", "audio"], track: ["video", "audio"],
  },
};

const hashes = new WeakMap();

/** Cheap content hash for blob-URL caching in the agent (FNV-1a over text, or length+sample for bytes). */
export function fileHash(f) {
  if (hashes.has(f)) return hashes.get(f);
  let h = 2166136261;
  if (typeof f.text === "string") {
    const s = f.text;
    for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h = `t${(h >>> 0).toString(36)}-${s.length}`;
  } else {
    const d = f.data instanceof Uint8Array ? f.data : new Uint8Array(f.data || []);
    const step = Math.max(1, Math.floor(d.length / 4096));
    for (let i = 0; i < d.length; i += step) { h ^= d[i]; h = Math.imul(h, 16777619); }
    h = `b${(h >>> 0).toString(36)}-${d.length}`;
  }
  if (typeof f === "object") hashes.set(f, h);
  return h;
}

export class PreviewFrame {
  /**
   * mode: "design" (canvas), "run" (live preview with scripts) or "thumb" (static thumbnail).
   */
  constructor({ mode, title, container, className = "" }) {
    this.mode = mode;
    this.token = newToken();
    this.handlers = new Map();
    this.pending = new Map();
    this.reqId = 0;
    this.ready = false;
    this.queue = [];
    this.seq = 0;
    this.iframe = document.createElement("iframe");
    this.iframe.setAttribute("sandbox", "allow-scripts");
    this.iframe.setAttribute("title", title);
    this.iframe.setAttribute("referrerpolicy", "no-referrer");
    this.iframe.setAttribute("allow", "");
    if (className) this.iframe.className = className;
    this.iframe.name = `se-${mode}`;
    this.iframe.src = "preview.html";
    this.onMessage = this.onMessage.bind(this);
    window.addEventListener("message", this.onMessage);
    if (container) container.append(this.iframe);
    this.readyPromise = new Promise((resolve) => { this.resolveReady = resolve; });
  }

  on(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type).add(fn);
    return () => this.handlers.get(type).delete(fn);
  }

  onMessage(event) {
    if (!this.iframe.contentWindow || event.source !== this.iframe.contentWindow) return;
    const msg = validateAgentMessage(event.data, this.token);
    if (!msg) return;
    if (msg.type === "ready") {
      if (this.ready) return;
      this.ready = true;
      this.post({ type: "init", mode: this.mode, rules: RULES });
      for (const m of this.queue.splice(0)) this.post(m);
      this.resolveReady();
      this.emit("ready", msg);
      return;
    }
    if (typeof msg.reqId === "number" && this.pending.has(msg.reqId) && ["hit", "evalResult", "contrast", "rects"].includes(msg.type)) {
      const { resolve, timer } = this.pending.get(msg.reqId);
      clearTimeout(timer);
      this.pending.delete(msg.reqId);
      resolve(msg);
      if (msg.type !== "rects") return;
    }
    this.emit(msg.type, msg);
  }

  emit(type, msg) {
    for (const fn of this.handlers.get(type) || []) {
      try { fn(msg); } catch (error) { console.error(error); }
    }
  }

  post(msg) {
    const w = this.iframe.contentWindow;
    if (!w) return;
    w.postMessage({ ...msg, token: this.token }, "*");
  }

  send(msg) {
    if (!this.ready) { this.queue.push(msg); return; }
    this.post(msg);
  }

  request(type, payload = {}, timeoutMs = 3000) {
    this.reqId += 1;
    const reqId = this.reqId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(reqId); reject(new Error(`${type} timed out`)); }, timeoutMs);
      this.pending.set(reqId, { resolve, timer });
      this.send({ type, reqId, ...payload });
    });
  }

  /** Render a page: html with se-file: tokens, files { path: {mime, text|data} }. */
  render(html, files, page, opts = {}) {
    this.seq += 1;
    const payload = {};
    for (const [path, f] of Object.entries(files)) payload[path] = { ...f, hash: fileHash(f) };
    this.send({ type: "render", html, files: payload, page, seq: this.seq, keepScroll: opts.keepScroll !== false });
    return this.seq;
  }

  destroy() {
    window.removeEventListener("message", this.onMessage);
    for (const { timer } of this.pending.values()) clearTimeout(timer);
    this.pending.clear();
    this.iframe.remove();
  }
}
