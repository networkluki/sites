// Preview agent. Runs inside preview.html, which the editor loads in
// <iframe sandbox="allow-scripts"> (opaque origin). It renders the page the editor sends,
// reports element rectangles and pointer events in design mode, captures console output
// in run mode, and talks to the editor only through postMessage with a per-session token.
// Classic script (not a module): module scripts from an opaque origin would need CORS.
(function () {
  "use strict";

  // Fail closed unless this document is sandboxed (opaque origin) inside a frame. preview.html
  // lives on the origin that every site here shares: embedded without a sandbox by any other
  // page, it would run whatever that page posts with this origin's storage and cookies.
  // window.origin is "null" only for an opaque origin; an older browser without it is refused.
  if (window.origin !== "null" || window.parent === window) {
    var refuse = function () {
      document.body.textContent = "This page only works inside the site editor.";
    };
    if (document.body) refuse();
    else document.addEventListener("DOMContentLoaded", refuse);
    return;
  }

  var parentWin = window.parent;
  var post = parentWin.postMessage.bind(parentWin);
  // Captured before any page script runs (page code shares this realm in run mode).
  var defineProp = Object.defineProperty;
  var token = null;
  var mode = "design";
  var rules = null;
  var docUrl = String(location.href);
  var blobByPath = {}; // path -> { hash, url }
  var pathByBlob = {}; // url -> path
  var missingReported = {};
  var tracked = [];
  var selected = [];
  var headKey = null;
  var renderSeq = 0;
  var pagePath = "index.html";
  var editing = null;
  var drag = null;
  var press = null;
  var pinch = null;
  var hoverId = null;
  var frameQueued = false;
  var origConsole = {};
  var MAX_TEXT = 3900;

  function send(msg) {
    if (!token && msg.type !== "ready") return;
    // defineProperty, not assignment: a setter planted on Object.prototype cannot see the token.
    if (token) defineProp(msg, "token", { value: token, enumerable: true, configurable: true, writable: true });
    try { post(msg, "*"); } catch (e) { /* the editor went away */ }
  }

  function str(v, max) {
    var s = String(v);
    return s.length > max ? s.slice(0, max - 1) + "…" : s;
  }

  function num(v) {
    var n = Number(v);
    return isFinite(n) ? Math.round(n * 100) / 100 : 0;
  }

  // --- message validation (editor -> agent) ---------------------------------------------

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function isId(v) { return typeof v === "string" && /^e\d{1,9}$/.test(v); }
  function isIdList(v) { return Array.isArray(v) && v.length <= 500 && v.every(isId); }

  function validIncoming(d) {
    if (!isObj(d) || typeof d.type !== "string") return false;
    if (d.type === "init") return token === null && typeof d.token === "string" && /^[0-9a-f]{32}$/.test(d.token) && ["design", "run", "thumb"].indexOf(d.mode) >= 0;
    if (d.token !== token || token === null) return false;
    switch (d.type) {
      case "render": return typeof d.html === "string" && d.html.length < 8e6 && isObj(d.files) && typeof d.page === "string" && d.page.length <= 200 && typeof d.seq === "number";
      case "track": return isIdList(d.ids) && isIdList(d.selected);
      case "hitTest": return typeof d.reqId === "number" && typeof d.x === "number" && typeof d.y === "number" && typeof d.dragTag === "string" && d.dragTag.length < 40 && isIdList(d.exclude);
      case "view": return typeof d.outline === "boolean" && typeof d.xray === "boolean" && typeof d.spacing === "boolean";
      case "edit": return isId(d.id) && typeof d.rich === "boolean";
      case "format": return ["bold", "italic", "link", "unlink"].indexOf(d.cmd) >= 0 && (d.href === undefined || (typeof d.href === "string" && d.href.length < 2000));
      case "commitEdit": case "cancelEdit": return true;
      case "scrollTo": return isId(d.id);
      case "eval": return typeof d.reqId === "number" && typeof d.expr === "string" && d.expr.length <= 2000;
      case "contrast": return typeof d.reqId === "number";
      case "replay": return isId(d.id);
      case "tempStyle": return isId(d.id) && isObj(d.props);
      default: return false;
    }
  }

  // --- files and tokens ---------------------------------------------------------------------

  function safePath(p) { return typeof p === "string" && p.length <= 200 && /^[^\u0000-\u001f"'<>\\]+$/.test(p) && p.indexOf("..") < 0; }

  function urlFor(path, files, stack) {
    var f = files[path];
    if (!f || !safePath(path)) return "data:,";
    var cached = blobByPath[path];
    if (cached && cached.hash === f.hash && f.hash) return cached.url;
    if ((stack || []).indexOf(path) >= 0) return "data:,";
    var body;
    if (typeof f.text === "string") {
      body = /\.css$/i.test(path) ? replaceTokens(f.text, files, (stack || []).concat(path)) : f.text;
    } else if (f.data && (f.data instanceof ArrayBuffer || ArrayBuffer.isView(f.data))) {
      body = f.data;
    } else {
      return "data:,";
    }
    var type = typeof f.mime === "string" && /^[\w.+-]+\/[\w.+-]+$/.test(f.mime) ? f.mime : "application/octet-stream";
    var url = URL.createObjectURL(new Blob([body], { type: type }));
    if (cached) { delete pathByBlob[cached.url]; try { URL.revokeObjectURL(cached.url); } catch (e) { /* ignore */ } }
    blobByPath[path] = { hash: f.hash, url: url };
    pathByBlob[url] = path;
    return url;
  }

  function replaceTokens(text, files, stack) {
    return String(text).replace(/se-(file|missing):([^"'\s)<>]+)/g, function (all, kind, token) {
      // Paths are percent-encoded in tokens (encodePathToken in core/paths.js).
      var path;
      try { path = decodeURIComponent(token); } catch (e) { path = token; }
      if (kind === "file") return urlFor(path, files, stack);
      if (!missingReported[path]) {
        missingReported[path] = true;
        send({ type: "console", level: "warn", text: str("Missing file: " + path + " (referenced from " + pagePath + ")", MAX_TEXT), file: pagePath });
      }
      return "data:,";
    });
  }

  // --- rendering -----------------------------------------------------------------------------

  var AGENT_CSS = [
    "html.se-design:not(.se-replay) [data-anim] { animation: none !important; }",
    "html.se-design [data-se-hidden] { visibility: hidden !important; }",
    "html.se-outline [data-se-id] { outline: 1px dashed rgba(13, 110, 253, .5) !important; outline-offset: -1px; }",
    "html.se-xray [data-se-id] { background-image: linear-gradient(rgba(214, 51, 132, .06), rgba(214, 51, 132, .06)) !important; outline: 1px solid rgba(214, 51, 132, .35) !important; outline-offset: -1px; }",
    "html.se-design [contenteditable] { outline: 2px solid #0d6efd !important; outline-offset: 2px; cursor: text !important; }",
    "html.se-design a, html.se-design button, html.se-design summary, html.se-design label { cursor: default; }",
    "html.se-design iframe[data-se-src] { background: repeating-linear-gradient(45deg, #e9ecef 0 10px, #f8f9fa 10px 20px); }",
    "html.se-design body { min-height: 100vh; }",
  ].join("\n");

  function addAgentStyle() {
    if (mode === "run") return;
    var s = document.getElementById("se-agent-style");
    if (s) s.remove();
    s = document.createElement("style");
    s.id = "se-agent-style";
    s.textContent = AGENT_CSS;
    (document.head || document.documentElement).appendChild(s);
    document.documentElement.classList.add("se-design");
  }

  function stripActive(root) {
    var scripts = root.querySelectorAll("script, base, meta[http-equiv]");
    for (var i = 0; i < scripts.length; i += 1) scripts[i].remove();
    var all = root.querySelectorAll("*");
    for (var j = 0; j < all.length; j += 1) {
      var attrs = all[j].attributes;
      for (var k = attrs.length - 1; k >= 0; k -= 1) {
        var name = attrs[k].name;
        if (/^on/i.test(name) || (/^(href|src|action|formaction|xlink:href)$/i.test(name) && /^\s*javascript:/i.test(attrs[k].value))) all[j].removeAttribute(name);
      }
    }
  }

  function renderDesign(d) {
    var html = replaceTokens(d.html, d.files, []);
    var parsed = new DOMParser().parseFromString(html, "text/html");
    stripActive(parsed);
    var newHeadKey = parsed.head ? parsed.head.innerHTML : "";
    var sx = window.scrollX;
    var sy = window.scrollY;
    var classes = document.documentElement.className;
    if (newHeadKey !== headKey) {
      headKey = newHeadKey;
      document.replaceChild(document.importNode(parsed.documentElement, true), document.documentElement);
      addAgentStyle();
    } else {
      var oldBody = document.body;
      var newBody = document.importNode(parsed.body, true);
      if (oldBody) document.documentElement.replaceChild(newBody, oldBody);
      else document.documentElement.appendChild(newBody);
      var srcAttrs = parsed.documentElement.attributes;
      var dst = document.documentElement;
      for (var i = dst.attributes.length - 1; i >= 0; i -= 1) if (dst.attributes[i].name !== "class") dst.removeAttribute(dst.attributes[i].name);
      for (var j = 0; j < srcAttrs.length; j += 1) if (srcAttrs[j].name !== "class") dst.setAttribute(srcAttrs[j].name, srcAttrs[j].value);
    }
    document.documentElement.className = classes;
    var userClass = parsed.documentElement.getAttribute("class");
    if (userClass) userClass.split(/\s+/).forEach(function (c) { if (c) document.documentElement.classList.add(c); });
    document.documentElement.classList.add("se-design");
    if (d.keepScroll !== false) window.scrollTo(sx, sy);
    editing = null;
    afterRender(d.seq);
  }

  function renderRun(d) {
    var html = replaceTokens(d.html, d.files, []);
    patchConsole();
    document.open();
    armRunListeners();
    document.write(html);
    document.close();
    if (document.readyState === "complete") afterRender(d.seq);
    else window.addEventListener("load", function () { afterRender(d.seq); }, { once: true });
  }

  function afterRender(seq) {
    var title = document.title || "";
    var send2 = function () {
      send({ type: "rendered", title: str(title, 300), seq: seq, width: num(document.documentElement.scrollWidth), height: num(document.documentElement.scrollHeight) });
      reportRects();
    };
    if (document.fonts && document.fonts.ready && mode !== "run") document.fonts.ready.then(send2, send2);
    else send2();
  }

  // --- rectangles -------------------------------------------------------------------------------

  function byId(id) { return document.querySelector('[data-se-id="' + id + '"]'); }

  function px(v) { return Math.max(0, num(parseFloat(v) || 0)); }

  function rectOf(el) {
    var r = el.getBoundingClientRect();
    return { x: num(r.left), y: num(r.top), w: num(Math.max(0, r.width)), h: num(Math.max(0, r.height)) };
  }

  function describeRect(el, detailed) {
    var r = rectOf(el);
    var out = { id: el.getAttribute("data-se-id"), x: r.x, y: r.y, w: r.w, h: r.h, tag: str(el.localName, 40) };
    if (detailed) {
      var cs = getComputedStyle(el);
      out.margin = [px(cs.marginTop), px(cs.marginRight), px(cs.marginBottom), px(cs.marginLeft)];
      out.padding = [px(cs.paddingTop), px(cs.paddingRight), px(cs.paddingBottom), px(cs.paddingLeft)];
      out.border = [px(cs.borderTopWidth), px(cs.borderRightWidth), px(cs.borderBottomWidth), px(cs.borderLeftWidth)];
      out.position = str(cs.position, 12);
      out.display = str(cs.display, 24);
      var parent = el.parentElement;
      if (parent && (cs.position === "absolute" || cs.position === "fixed")) {
        // The containing block of an absolutely positioned child is the parent's padding box.
        var pr = parent.getBoundingClientRect();
        out.parentRect = { x: num(pr.left + parent.clientLeft), y: num(pr.top + parent.clientTop), w: num(parent.clientWidth), h: num(parent.clientHeight) };
        var sibs = [];
        for (var c = parent.firstElementChild; c && sibs.length < 60; c = c.nextElementSibling) if (c !== el && c.hasAttribute("data-se-id")) sibs.push(rectOf(c));
        out.siblings = sibs;
      }
    }
    return out;
  }

  function reportRects(reqId) {
    if (mode === "run") return;
    var rects = [];
    for (var i = 0; i < tracked.length && rects.length < 200; i += 1) {
      var el = byId(tracked[i]);
      if (el) rects.push(describeRect(el, selected.indexOf(tracked[i]) >= 0 || tracked[i] === hoverId));
    }
    var msg = { type: "rects", rects: rects, viewport: { x: num(window.scrollX), y: num(window.scrollY), w: num(window.innerWidth), h: num(window.innerHeight) } };
    if (typeof reqId === "number") msg.reqId = reqId;
    send(msg);
  }

  function queueRects() {
    if (frameQueued) return;
    frameQueued = true;
    requestAnimationFrame(function () { frameQueued = false; reportRects(); });
  }

  // --- content rules (sent by the editor from js/core/rules.js) -----------------------------

  function canContain(parentTag, childTag) {
    if (!rules) return true;
    var p = String(parentTag).toLowerCase();
    var c = String(childTag).toLowerCase();
    if (rules.void.indexOf(p) >= 0 || rules.noChildren.indexOf(p) >= 0) return false;
    if (c === "html" || c === "head" || c === "body") return false;
    if (rules.onlyChildren[p] && rules.onlyChildren[p].indexOf(c) < 0) return false;
    if (rules.onlyParents[c] && rules.onlyParents[c].indexOf(p) < 0) return false;
    if (rules.phrasingOnly.indexOf(p) >= 0 && rules.phrasing.indexOf(c) < 0) return false;
    if (rules.noSelfNest.indexOf(c) >= 0 && p === c) return false;
    if ((p === "a" || p === "button") && ["a", "button", "input", "select", "textarea"].indexOf(c) >= 0) return false;
    return true;
  }

  function idEl(el) {
    while (el && el.nodeType === 1 && !el.hasAttribute("data-se-id")) el = el.parentElement;
    return el && el.nodeType === 1 ? el : null;
  }

  function horizontalFlow(parent) {
    if (!parent) return false;
    var cs = getComputedStyle(parent);
    if ((cs.display === "flex" || cs.display === "inline-flex") && cs.flexDirection.indexOf("row") === 0) return true;
    if ((cs.display === "grid" || cs.display === "inline-grid") && cs.gridTemplateColumns && cs.gridTemplateColumns.split(" ").length > 1) return true;
    return false;
  }

  function lineFor(el, position, horizontal) {
    var r = el.getBoundingClientRect();
    if (position === "inside") return { x: num(r.left), y: num(r.top), w: num(r.width), h: num(r.height) };
    if (horizontal) return { x: num(position === "before" ? r.left - 2 : r.right - 2), y: num(r.top), w: 4, h: num(r.height) };
    return { x: num(r.left), y: num(position === "before" ? r.top - 2 : r.bottom - 2), w: num(r.width), h: 4 };
  }

  /** Where would an element with tag dragTag land at (x, y)? */
  function dropTarget(x, y, dragTag, exclude) {
    var ex = exclude.map(byId).filter(Boolean);
    var blocked = function (el) { for (var i = 0; i < ex.length; i += 1) if (ex[i] === el || ex[i].contains(el)) return true; return false; };
    var el = idEl(document.elementFromPoint(Math.max(0, x), Math.max(0, y)));
    if (!el) el = document.body && document.body.hasAttribute("data-se-id") ? document.body : null;
    while (el && (blocked(el) || el.hasAttribute("data-se-locked"))) el = idEl(el.parentElement);
    if (!el) return null;
    // Walk up until a valid placement exists.
    for (var guard = 0; el && guard < 60; guard += 1) {
      var isBody = el === document.body;
      var r = el.getBoundingClientRect();
      var horizontal = horizontalFlow(el.parentElement);
      var rel = horizontal ? (x - r.left) / Math.max(1, r.width) : (y - r.top) / Math.max(1, r.height);
      var kids = [];
      for (var c = el.firstElementChild; c; c = c.nextElementSibling) if (c.hasAttribute("data-se-id") && !blocked(c)) kids.push(c);
      var accepts = canContain(el.localName, dragTag);
      if (accepts && (isBody || kids.length === 0 || (rel > 0.2 && rel < 0.8))) {
        if (!kids.length) return { targetId: el.getAttribute("data-se-id"), position: "inside", line: lineFor(el, "inside", false) };
        // Insert next to the child nearest the pointer.
        var innerH = horizontalFlow(el);
        var best = null;
        var bestD = Infinity;
        for (var k = 0; k < kids.length; k += 1) {
          var kr = kids[k].getBoundingClientRect();
          var cx = Math.max(kr.left, Math.min(x, kr.right));
          var cy = Math.max(kr.top, Math.min(y, kr.bottom));
          var dd = (cx - x) * (cx - x) + (cy - y) * (cy - y);
          if (dd < bestD) { bestD = dd; best = kids[k]; }
        }
        var br = best.getBoundingClientRect();
        var after = innerH ? x > br.left + br.width / 2 : y > br.top + br.height / 2;
        var pos = after ? "after" : "before";
        return { targetId: best.getAttribute("data-se-id"), position: pos, line: lineFor(best, pos, innerH) };
      }
      var parent = idEl(el.parentElement);
      if (!isBody && parent && canContain(parent.localName, dragTag)) {
        var position = rel < 0.5 ? "before" : "after";
        return { targetId: el.getAttribute("data-se-id"), position: position, line: lineFor(el, position, horizontal) };
      }
      if (isBody) return null;
      el = parent;
    }
    return null;
  }

  function autoScroll(y) {
    var edge = 40;
    if (y < edge) window.scrollBy(0, -Math.ceil((edge - y) / 2));
    else if (y > window.innerHeight - edge) window.scrollBy(0, Math.ceil((y - window.innerHeight + edge) / 2));
  }

  // --- design-mode pointer and keyboard handling ------------------------------------------------

  function mods(e) { return { shift: Boolean(e.shiftKey), ctrl: Boolean(e.ctrlKey), meta: Boolean(e.metaKey), alt: Boolean(e.altKey) }; }

  function selectable(el) {
    el = idEl(el);
    while (el && el.hasAttribute("data-se-locked")) el = idEl(el.parentElement);
    return el;
  }

  function onPointerDown(e) {
    if (mode !== "design") return;
    if (editing && editing.el.contains(e.target)) return;
    var el = selectable(e.target);
    if (!el) return;
    if (e.pointerType === "touch") {
      if (pinch) return;
      press = { id: el.getAttribute("data-se-id"), x: e.clientX, y: e.clientY, pointerId: e.pointerId, timer: setTimeout(function () {
        if (!press) return;
        press.fired = true;
        send({ type: "contextmenu", id: press.id, x: num(press.x), y: num(press.y), mod: mods(e) });
      }, 550) };
      return;
    }
    if (e.button !== 0) return;
    var id = el.getAttribute("data-se-id");
    if (selected.indexOf(id) >= 0 && el !== document.body) {
      drag = { id: id, tag: el.localName, x: e.clientX, y: e.clientY, active: false, pointerId: e.pointerId };
    }
  }

  function onPointerMove(e) {
    if (mode !== "design") return;
    if (press && e.pointerId === press.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) { clearTimeout(press.timer); press = null; }
    if (drag && e.pointerId === drag.pointerId) {
      if (!drag.active && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) {
        drag.active = true;
        try { document.documentElement.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        send({ type: "dragstart", id: drag.id, x: num(e.clientX), y: num(e.clientY) });
      }
      if (drag.active) {
        autoScroll(e.clientY);
        var t = dropTarget(e.clientX, e.clientY, drag.tag, [drag.id]);
        drag.target = t;
        send({ type: "dragmove", targetId: t ? t.targetId : null, position: t ? t.position : null, line: t ? t.line : null });
        e.preventDefault();
      }
      return;
    }
    if (e.pointerType === "mouse") {
      var el = selectable(e.target);
      var id = el ? el.getAttribute("data-se-id") : null;
      if (id !== hoverId) { hoverId = id; send({ type: "hover", id: id }); }
    }
  }

  function onPointerUp(e) {
    if (mode !== "design") return;
    if (press && e.pointerId === press.pointerId) { clearTimeout(press.timer); if (press.fired) { press.suppressClick = true; setTimeout(function () { press = null; }, 400); } else press = null; }
    if (drag && e.pointerId === drag.pointerId) {
      var d = drag;
      drag = null;
      if (d.active) {
        d.justDropped = true;
        suppressNextClick = true;
        send({ type: "dragend", id: d.id, targetId: d.target ? d.target.targetId : null, position: d.target ? d.target.position : null });
      }
    }
  }

  var suppressNextClick = false;

  function onClick(e) {
    if (mode !== "design") return;
    if (editing && editing.el.contains(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    if (suppressNextClick) { suppressNextClick = false; return; }
    if (press && press.suppressClick) return;
    var el = selectable(e.target);
    if (el) send({ type: "select", id: el.getAttribute("data-se-id"), mod: mods(e) });
  }

  function onDblClick(e) {
    if (mode !== "design" || (editing && editing.el.contains(e.target))) return;
    e.preventDefault();
    var el = selectable(e.target);
    if (el) send({ type: "dblclick", id: el.getAttribute("data-se-id") });
  }

  function onContextMenu(e) {
    if (mode !== "design") return;
    if (editing && editing.el.contains(e.target)) return;
    e.preventDefault();
    if (press && press.fired) return;
    var el = selectable(e.target);
    if (el) send({ type: "contextmenu", id: el.getAttribute("data-se-id"), x: num(e.clientX), y: num(e.clientY), mod: mods(e) });
  }

  var touches = {};
  function onTouchPointer(e) {
    if (e.pointerType !== "touch" || mode === "run") return;
    if (e.type === "pointerdown") touches[e.pointerId] = { x: e.clientX, y: e.clientY };
    else if (e.type === "pointermove" && touches[e.pointerId]) touches[e.pointerId] = { x: e.clientX, y: e.clientY };
    else if (e.type === "pointerup" || e.type === "pointercancel") delete touches[e.pointerId];
    var ids = Object.keys(touches);
    if (ids.length === 2) {
      var a = touches[ids[0]];
      var b = touches[ids[1]];
      var dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (press) { clearTimeout(press.timer); press = null; }
      if (!pinch) pinch = { start: dist, last: 1 };
      else {
        var scale = dist / Math.max(1, pinch.start);
        if (Math.abs(scale - pinch.last) > 0.04) { pinch.last = scale; send({ type: "pinch", scale: Math.min(10, Math.max(0.1, scale)) }); }
      }
    } else if (ids.length < 2) {
      pinch = null;
    }
  }

  var FORWARD_KEYS = ["Delete", "Backspace", "Escape", "Enter", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "?", "F10", "ContextMenu", "Tab"];

  function onKeyDown(e) {
    if (mode !== "design") return;
    if (editing) {
      if (e.key === "Escape") { e.preventDefault(); cancelEdit(); }
      else if (e.key === "Enter" && !e.shiftKey && editing.singleLine) { e.preventDefault(); commitEdit(); }
      else if ((e.ctrlKey || e.metaKey) && (e.key === "b" || e.key === "i") && !editing.rich) { e.preventDefault(); formatEdit(e.key === "b" ? "bold" : "italic"); }
      return;
    }
    if (drag && e.key === "Escape") {
      drag = null;
      send({ type: "dragmove", targetId: null, position: null, line: null });
      return;
    }
    var withMod = e.ctrlKey || e.metaKey;
    if (withMod || FORWARD_KEYS.indexOf(e.key) >= 0) {
      if (e.key !== "Tab") e.preventDefault();
      send({ type: "key", key: str(e.key, 24), code: str(e.code || "", 32), mod: mods(e) });
    }
  }

  // --- inline text editing -------------------------------------------------------------------------

  function startEdit(id, rich) {
    if (editing) commitEdit();
    var el = byId(id);
    if (!el) return;
    var hasMarkup = el.firstElementChild !== null;
    editing = { el: el, id: id, original: el.innerHTML, rich: rich || hasMarkup, singleLine: el.localName !== "pre" };
    el.setAttribute("contenteditable", editing.rich ? "true" : "plaintext-only");
    el.setAttribute("spellcheck", "true");
    el.focus();
    var range = document.createRange();
    range.selectNodeContents(el);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    el.addEventListener("blur", onEditBlur);
    queueRects();
  }

  function onEditBlur() {
    setTimeout(function () { if (editing && document.activeElement !== editing.el) commitEdit(); }, 120);
  }

  function endEdit() {
    var e = editing;
    editing = null;
    if (!e) return null;
    e.el.removeEventListener("blur", onEditBlur);
    e.el.removeAttribute("contenteditable");
    e.el.removeAttribute("spellcheck");
    return e;
  }

  function commitEdit() {
    var e = endEdit();
    if (!e) return;
    var text = e.el.innerText.replace(/ /g, " ").replace(/\n$/, "");
    var msg = { type: "textcommit", id: e.id, text: str(text, 20000), rich: e.rich };
    if (e.rich) msg.html = str(e.el.innerHTML, 50000);
    send(msg);
  }

  function cancelEdit() {
    var e = endEdit();
    if (!e) return;
    e.el.innerHTML = e.original;
    send({ type: "textcancel", id: e.id });
  }

  function formatEdit(cmd, href) {
    if (!editing) return;
    var sel = window.getSelection();
    var range = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
    if (!editing.rich) { editing.rich = true; editing.el.setAttribute("contenteditable", "true"); }
    editing.el.focus();
    if (range && editing.el.contains(range.commonAncestorContainer)) { sel.removeAllRanges(); sel.addRange(range); }
    if (cmd === "link") document.execCommand("createLink", false, href || "#");
    else if (cmd === "unlink") document.execCommand("unlink");
    else document.execCommand(cmd);
  }

  // --- run mode: console, errors, navigation ---------------------------------------------------------

  function fmt(v, depth) {
    try {
      if (typeof v === "string") return depth ? JSON.stringify(v.length > 200 ? v.slice(0, 200) + "…" : v) : v;
      if (v === undefined) return "undefined";
      if (v === null) return "null";
      var t = typeof v;
      if (t === "number" || t === "boolean" || t === "bigint") return String(v);
      if (t === "symbol") return v.toString();
      if (t === "function") return "ƒ " + (v.name || "anonymous") + "()";
      if (v instanceof Error) return v.name + ": " + v.message;
      if (typeof Element !== "undefined" && v instanceof Element) {
        return "<" + v.localName + (v.id ? "#" + v.id : "") + (typeof v.className === "string" && v.className ? "." + v.className.trim().split(/\s+/).join(".") : "") + ">";
      }
      if (depth > 2) return Array.isArray(v) ? "[…]" : "{…}";
      if (Array.isArray(v)) return "[" + v.slice(0, 20).map(function (x) { return fmt(x, depth + 1); }).join(", ") + (v.length > 20 ? ", …" : "") + "]";
      var keys = Object.keys(v).slice(0, 20);
      return "{" + keys.map(function (k) { return k + ": " + fmt(v[k], depth + 1); }).join(", ") + (Object.keys(v).length > 20 ? ", …" : "") + "}";
    } catch (e) {
      return "[unprintable value]";
    }
  }

  function mapFile(url) {
    if (!url) return "";
    var u = String(url);
    if (pathByBlob[u]) return pathByBlob[u];
    if (u === docUrl || u.split("#")[0] === docUrl.split("#")[0]) return pagePath;
    if (/^https:\/\//.test(u)) return str(u, 200);
    return "";
  }

  function callerFrame() {
    var stack = String(new Error().stack || "").split("\n");
    for (var i = 1; i < stack.length; i += 1) {
      var m = /((?:blob:|https?:)[^\s)]+):(\d+):(\d+)\)?\s*$/.exec(stack[i]);
      if (!m) continue;
      if (/\/js\/preview-agent\.js$/.test(m[1])) continue;
      return { file: mapFile(m[1]), line: Number(m[2]), column: Number(m[3]) };
    }
    return null;
  }

  function patchConsole() {
    ["log", "info", "warn", "error", "debug"].forEach(function (level) {
      if (!origConsole[level]) origConsole[level] = console[level];
      console[level] = function () {
        var parts = [];
        for (var i = 0; i < arguments.length; i += 1) parts.push(fmt(arguments[i], 0));
        var msg = { type: "console", level: level, text: str(parts.join(" "), MAX_TEXT) };
        var where = callerFrame();
        if (where && where.file) { msg.file = str(where.file, 200); msg.line = where.line; msg.column = where.column; }
        send(msg);
      };
    });
  }

  function onError(e) {
    var msg = { type: "console", level: "error", uncaught: true, text: str(e.message || "Uncaught error", MAX_TEXT) };
    var file = mapFile(e.filename);
    if (file) { msg.file = str(file, 200); msg.line = Number(e.lineno) || 0; msg.column = Number(e.colno) || 0; }
    send(msg);
  }

  function onRejection(e) {
    var r = e.reason;
    send({ type: "console", level: "error", uncaught: true, text: str("Uncaught (in promise) " + fmt(r, 0), MAX_TEXT) });
  }

  function onViolation(e) {
    send({ type: "console", level: "warn", text: str("Blocked by the preview's security policy (" + e.effectiveDirective + "): " + (e.blockedURI || "inline code"), MAX_TEXT) });
  }

  function onRunClick(e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a || e.defaultPrevented) return;
    var page = a.getAttribute("data-se-page");
    var href = a.getAttribute("href") || "";
    if (href.charAt(0) === "#") return;
    e.preventDefault();
    if (page) send({ type: "navigate", page: str(page, 180) });
    else send({ type: "console", level: "info", text: str("Link not followed in the preview: " + href, MAX_TEXT) });
  }

  function onSubmit(e) {
    e.preventDefault();
    send({ type: "console", level: "info", text: "Form submission is turned off in the preview." });
  }

  function armRunListeners() {
    window.addEventListener("message", onMessage);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    document.addEventListener("securitypolicyviolation", onViolation);
    document.addEventListener("click", onRunClick);
    document.addEventListener("submit", onSubmit, true);
  }

  function evaluate(d) {
    var ok = true;
    var text;
    try {
      var result = (0, eval)(d.expr); // eslint-disable-line no-eval
      text = fmt(result, 1);
    } catch (err) {
      ok = false;
      text = err && err.name ? err.name + ": " + err.message : String(err);
    }
    send({ type: "evalResult", reqId: d.reqId, ok: ok, text: str(text, MAX_TEXT) });
  }

  // --- contrast sampling -----------------------------------------------------------------------------

  function effectiveBackground(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      var cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== "none") return null;
      var bg = cs.backgroundColor;
      var m = /rgba?\(([^)]+)\)/.exec(bg);
      if (!m) continue;
      var parts = m[1].split(/[\s,/]+/).filter(Boolean);
      var alpha = parts.length > 3 ? parseFloat(parts[3]) : 1;
      if (alpha >= 1) return bg;
      if (alpha > 0) return null; // translucent layers: not computable reliably
    }
    return "rgb(255, 255, 255)";
  }

  function sampleContrast(reqId) {
    var samples = [];
    var all = document.body ? document.body.querySelectorAll("[data-se-id]") : [];
    for (var i = 0; i < all.length && samples.length < 500; i += 1) {
      var el = all[i];
      var own = false;
      for (var c = el.firstChild; c; c = c.nextSibling) if (c.nodeType === 3 && /\S/.test(c.data)) { own = true; break; }
      if (!own) continue;
      var cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) continue;
      var r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      samples.push({ id: el.getAttribute("data-se-id"), color: str(cs.color, 60), background: (function (b) { return b ? str(b, 60) : null; })(effectiveBackground(el)), fontSize: num(parseFloat(cs.fontSize) || 16), bold: Number(cs.fontWeight) >= 700 });
    }
    send({ type: "contrast", reqId: reqId, samples: samples });
  }

  // --- messages from the editor ----------------------------------------------------------------------

  function onMessage(e) {
    if (e.source !== parentWin) return;
    var d = e.data;
    if (!validIncoming(d)) return;
    try {
      handle(d);
    } catch (err) {
      send({ type: "console", level: "error", text: str("Preview agent: " + (err && err.message ? err.message : err), MAX_TEXT) });
    }
  }

  var CSS_PROP = /^(left|top|width|height|transform|z-index)$/;

  function handle(d) {
    switch (d.type) {
      case "init":
        token = d.token;
        mode = d.mode;
        if (d.rules && isObj(d.rules)) rules = d.rules;
        if (mode !== "run") armDesign();
        break;
      case "render":
        pagePath = d.page;
        missingReported = {};
        renderSeq = d.seq;
        if (mode === "run") renderRun(d); else renderDesign(d);
        break;
      case "track":
        tracked = d.ids.slice(0, 200);
        selected = d.selected.slice(0, 200);
        reportRects();
        break;
      case "hitTest": {
        autoScroll(d.y);
        var t = dropTarget(d.x, d.y, d.dragTag, d.exclude);
        send({ type: "hit", reqId: d.reqId, id: null, targetId: t ? t.targetId : null, position: t ? t.position : null, line: t ? t.line : null });
        break;
      }
      case "view": {
        var cl = document.documentElement.classList;
        cl.toggle("se-outline", d.outline);
        cl.toggle("se-xray", d.xray);
        cl.toggle("se-spacing", d.spacing);
        break;
      }
      case "edit": startEdit(d.id, d.rich); break;
      case "format": formatEdit(d.cmd, d.href); break;
      case "commitEdit": commitEdit(); break;
      case "cancelEdit": cancelEdit(); break;
      case "scrollTo": {
        var el = byId(d.id);
        if (el) {
          var r = el.getBoundingClientRect();
          if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ block: "center", behavior: "instant" });
          queueRects();
        }
        break;
      }
      case "eval": if (mode === "run") evaluate(d); break;
      case "contrast": sampleContrast(d.reqId); break;
      case "replay": {
        var node = byId(d.id);
        if (!node) break;
        document.documentElement.classList.add("se-replay");
        var a = node.getAttribute("data-anim");
        node.removeAttribute("data-anim");
        void node.offsetWidth;
        if (a) node.setAttribute("data-anim", a);
        setTimeout(function () { document.documentElement.classList.remove("se-replay"); }, 4000);
        break;
      }
      case "tempStyle": {
        var target = byId(d.id);
        if (!target) break;
        Object.keys(d.props).slice(0, 8).forEach(function (k) {
          var v = d.props[k];
          if (CSS_PROP.test(k) && typeof v === "string" && /^-?[\d.]+(px|%)?$|^auto$|^$/.test(v)) target.style.setProperty(k, v);
        });
        queueRects();
        break;
      }
      default:
    }
  }

  function armDesign() {
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("pointermove", onPointerMove, true);
    window.addEventListener("pointerup", onPointerUp, true);
    window.addEventListener("pointercancel", onPointerUp, true);
    ["pointerdown", "pointermove", "pointerup", "pointercancel"].forEach(function (t) { window.addEventListener(t, onTouchPointer, true); });
    window.addEventListener("click", onClick, true);
    window.addEventListener("dblclick", onDblClick, true);
    window.addEventListener("contextmenu", onContextMenu, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("submit", function (e) { e.preventDefault(); }, true);
    window.addEventListener("scroll", queueRects, true);
    window.addEventListener("resize", queueRects);
    window.addEventListener("dragstart", function (e) { e.preventDefault(); }, true);
    if (mode === "thumb") document.documentElement.classList.add("se-thumb");
  }

  window.addEventListener("message", onMessage);
  post({ type: "ready" }, "*");
})();
