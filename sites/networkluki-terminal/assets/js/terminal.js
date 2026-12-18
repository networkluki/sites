/* networkluki terminal — engine
   Dependency-free, simulated shell. Nothing here touches the visitor's real computer.
   Output is always written with textContent (never innerHTML), so typed input cannot inject HTML. */
(function () {
  'use strict';

  /* ---------------------------------------------------------------
     Site settings — change these to rebrand the terminal
     --------------------------------------------------------------- */
  var CONFIG = {
    user: 'luki',
    host: 'networkluki',
    name: 'Luki Hackwell',
    site: 'networkluki.com',
    altSite: 'lukihackwell.com'
  };

  var NL = window.NL = {};
  NL.config = CONFIG;

  /* ---------- storage (best effort, never required) ---------- */
  NL.store = {
    get: function (k, d) {
      try { var v = localStorage.getItem('nlterm:' + k); return v === null ? d : JSON.parse(v); }
      catch (e) { return d; }
    },
    set: function (k, v) { try { localStorage.setItem('nlterm:' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  };

  /* ---------- helpers ---------- */
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var util = NL.util = {
    MON: MON, DAY: DAY,
    pad: function (v, n) { v = String(v); while (v.length < n) v += ' '; return v; },
    lpad: function (v, n, ch) { v = String(v); ch = ch || ' '; while (v.length < n) v = ch + v; return v; },
    two: function (n) { return (n < 10 ? '0' : '') + n; },
    bytes: function (s) { return new TextEncoder().encode(String(s)).length; },
    human: function (n) {
      var u = ['', 'K', 'M', 'G', 'T'], i = 0;
      while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
      return i ? (n < 10 ? n.toFixed(1) : Math.round(n)) + u[i] : String(n);
    },
    commas: function (n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); },
    lsDate: function (t) {
      var d = new Date(t);
      return MON[d.getMonth()] + ' ' + util.lpad(d.getDate(), 2) + ' ' + util.two(d.getHours()) + ':' + util.two(d.getMinutes());
    },
    isoDate: function (t) { var d = new Date(t); return d.getFullYear() + '-' + util.two(d.getMonth() + 1) + '-' + util.two(d.getDate()); },
    hm: function (t) { var d = new Date(t); return util.two(d.getHours()) + ':' + util.two(d.getMinutes()); },
    hms: function (t) { var d = new Date(t); return util.hm(t) + ':' + util.two(d.getSeconds()); },
    hash: function (s) {
      var h = 2166136261;
      for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
      return h >>> 0;
    },
    rnd: function (a, b) { return a + Math.random() * (b - a); },
    lev: function (a, b) {
      var m = [], i, j;
      for (i = 0; i <= b.length; i++) m[i] = [i];
      for (j = 0; j <= a.length; j++) m[0][j] = j;
      for (i = 1; i <= b.length; i++) for (j = 1; j <= a.length; j++) {
        m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (b[i - 1] === a[j - 1] ? 0 : 1));
        // two swapped letters ("grpe" -> "grep") count as one typo
        if (i > 1 && j > 1 && b[i - 1] === a[j - 2] && b[i - 2] === a[j - 1]) m[i][j] = Math.min(m[i][j], m[i - 2][j - 2] + 1);
      }
      return m[b.length][a.length];
    },
    duration: function (ms) {
      var s = Math.floor(ms / 1000), m = Math.floor(s / 60), h = Math.floor(m / 60);
      if (h) return h + ' hour' + (h > 1 ? 's' : '') + ', ' + (m % 60) + ' minutes';
      if (m) return m + ' minute' + (m > 1 ? 's' : '');
      return s + ' seconds';
    }
  };

  NL.s = function (t, c) { return { t: String(t), c: c }; };
  NL.a = function (t, href) { return { t: String(t), href: href }; };
  NL.reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- state ---------- */
  var HOME = ['home', CONFIG.user];
  var state = NL.state = {
    mode: 'bash',            // bash | cmd | ps
    cwd: HOME.slice(),
    oldcwd: null,
    status: 0,
    started: Date.now(),
    history: [],
    busy: false,
    abort: false,
    root: false,             // true while a command runs under sudo
    sudoAuthed: false,
    title: null,
    execPolicy: 'Restricted',
    depth: 0,
    env: Object.create(null),
    aliases: Object.create(null),
    procs: []
  };

  /* ---------- virtual file system ---------- */
  NL.D = function (children, ageDays) {
    var c = Object.create(null);
    if (children) Object.keys(children).forEach(function (k) { c[k] = children[k]; });
    return { type: 'dir', children: c, perm: 'drwxr-xr-x', mtime: Date.now() - (ageDays || 0) * 864e5 };
  };
  NL.F = function (content, perm, ageDays) {
    return { type: 'file', content: String(content), perm: perm || '-rw-r--r--', mtime: Date.now() - (ageDays || 0) * 864e5 };
  };

  function isWin() { return state.mode !== 'bash'; }

  function findCI(obj, name) {
    var l = name.toLowerCase();
    for (var k in obj) if (k.toLowerCase() === l) return k;
    return null;
  }

  var fs = NL.fs = {
    HOME: HOME,
    parse: function (p, base) {
      p = String(p == null ? '' : p);
      var drive = false;
      if (p === '~' || /^~[\/\\]/.test(p)) p = '/home/' + CONFIG.user + p.slice(1);
      p = p.replace(/\\/g, '/');
      if (/^[a-zA-Z]:/.test(p)) { drive = true; p = '/' + p.slice(2).replace(/^\/+/, ''); }
      var parts = p.charAt(0) === '/' ? [] : (base || state.cwd).slice();
      p.split('/').forEach(function (seg) {
        if (!seg || seg === '.') return;
        if (seg === '..') { parts.pop(); return; }
        parts.push(seg);
      });
      if ((drive || isWin()) && parts.length && parts[0].toLowerCase() === 'users') parts[0] = 'home';
      return parts;
    },
    walkTo: function (parts) {
      var node = NL.root, canon = [];
      for (var i = 0; i < parts.length; i++) {
        if (!node || node.type !== 'dir') return null;
        var name = parts[i], next = node.children[name];
        if (!next && isWin()) { var k = findCI(node.children, name); if (k) { name = k; next = node.children[k]; } }
        if (!next) return null;
        canon.push(name);
        node = next;
      }
      return { node: node, parts: canon };
    },
    get: function (p) { return fs.walkTo(fs.parse(p)); },
    parent: function (p) {
      var parts = fs.parse(p);
      if (!parts.length) return null;
      var name = parts[parts.length - 1], dir = fs.walkTo(parts.slice(0, -1));
      if (!dir || dir.node.type !== 'dir') return null;
      if (isWin()) { var k = findCI(dir.node.children, name); if (k) name = k; }
      return { dir: dir.node, dirParts: dir.parts, name: name, parts: dir.parts.concat(name) };
    },
    abs: function (parts) { return '/' + parts.join('/'); },
    display: function (parts, forceWin) {
      if (forceWin || isWin()) {
        var w = parts.slice();
        if (w[0] === 'home') w[0] = 'Users';
        return 'C:\\' + w.join('\\');
      }
      var abs = fs.abs(parts), home = '/home/' + CONFIG.user;
      if (abs === home) return '~';
      if (abs.indexOf(home + '/') === 0) return '~' + abs.slice(home.length);
      return abs;
    },
    owner: function (parts) {
      return (parts[0] === 'home' && parts[1] === CONFIG.user) || parts[0] === 'tmp' ? CONFIG.user : 'root';
    },
    canWrite: function (parts) { return state.root || fs.owner(parts) === CONFIG.user && !(parts.length === 1 && parts[0] === 'home'); },
    size: function (node) {
      if (node.type === 'file') return util.bytes(node.content);
      return 4096;
    },
    total: function (node) {
      if (node.type === 'file') return util.bytes(node.content);
      var t = 4096;
      for (var k in node.children) t += fs.total(node.children[k]);
      return t;
    },
    clone: function (node) {
      if (node.type === 'file') return NL.F(node.content, node.perm);
      var d = NL.D();
      d.perm = node.perm;
      for (var k in node.children) d.children[k] = fs.clone(node.children[k]);
      return d;
    },
    list: function (node, all) {
      return Object.keys(node.children).filter(function (n) { return all || n.charAt(0) !== '.'; })
        .sort(function (a, b) { return a.replace(/^\./, '').localeCompare(b.replace(/^\./, ''), 'en', { sensitivity: 'base' }); });
    },
    contains: function (outer, inner) {
      if (inner.length < outer.length) return false;
      for (var i = 0; i < outer.length; i++) if (outer[i] !== inner[i]) return false;
      return true;
    },
    write: function (p, text, append) {
      var par = fs.parent(p);
      if (!par) return 'No such file or directory';
      var existing = par.dir.children[par.name];
      if (existing && existing.type === 'dir') return 'Is a directory';
      if (!fs.canWrite(par.parts)) return 'Permission denied';
      if (existing && append) { existing.content += text; existing.mtime = Date.now(); }
      else if (existing) { existing.content = text; existing.mtime = Date.now(); }
      else par.dir.children[par.name] = NL.F(text);
      return null;
    }
  };

  /* ---------- command registry ---------- */
  var registry = Object.create(null);
  var defs = NL.defs = [];
  NL.cmd = function (def) {
    def.alias = def.alias || [];
    defs.push(def);
    [def.name].concat(def.alias).forEach(function (n) { registry[def.ci ? n.toLowerCase() : n] = def; });
  };
  NL.find = function (name) {
    if (!name) return null;
    if (registry[name]) return registry[name];
    var d = registry[name.toLowerCase()];
    return d && d.ci ? d : null;
  };
  NL.allNames = function () {
    var set = {};
    defs.forEach(function (d) { set[d.name] = 1; d.alias.forEach(function (a) { set[a] = 1; }); });
    Object.keys(state.aliases).forEach(function (a) { set[a] = 1; });
    return Object.keys(set).sort();
  };

  /* ---------- DOM + printing ---------- */
  var el = {};
  var MAX_LINES = 4000;

  function toSegs(x, cls) {
    if (x == null) return [{ t: '' }];
    if (Array.isArray(x)) return x.map(function (p) { return typeof p === 'string' ? { t: p } : p; });
    if (typeof x === 'object') return [x];
    return [{ t: String(x), c: cls }];
  }
  function segText(segs) { return segs.map(function (p) { return p.t; }).join(''); }

  function scrollDown() { el.screen.scrollTop = el.screen.scrollHeight; }
  NL.scrollDown = scrollDown;

  function render(segs, lineCls) {
    var div = document.createElement('div');
    div.className = 'line' + (lineCls ? ' ' + lineCls : '');
    segs.forEach(function (p) {
      if (!p.href && !p.c) { div.appendChild(document.createTextNode(p.t)); return; }
      var node;
      if (p.href) {
        node = document.createElement('a');
        node.href = p.href;
        node.target = '_blank';
        node.rel = 'noopener noreferrer';
      } else node = document.createElement('span');
      if (p.c) node.className = p.c;
      node.textContent = p.t;
      div.appendChild(node);
    });
    el.output.appendChild(div);
    while (el.output.childNodes.length > MAX_LINES) el.output.removeChild(el.output.firstChild);
    scrollDown();
    return div;
  }

  function print(x, cls, lineCls) {
    if (typeof x === 'string' && x.indexOf('\n') !== -1) {
      x.split('\n').forEach(function (l) { print(l, cls, lineCls); });
      return null;
    }
    return render(toSegs(x, cls), lineCls);
  }
  NL.print = print;
  NL.clear = function () { el.output.replaceChildren(); };

  NL.cols = function () {
    if (!el.measure) {
      el.measure = document.createElement('span');
      el.measure.className = 'measure';
      el.measure.textContent = 'MMMMMMMMMM';
      el.screen.appendChild(el.measure);
    }
    var cw = el.measure.getBoundingClientRect().width / 10 || 8.4;
    var w = el.output.clientWidth || el.screen.clientWidth;
    return Math.max(20, Math.floor(w / cw) - 1);
  };

  /* lay out words in columns like ls does */
  NL.columns = function (items) {
    if (!items.length) return [];
    var width = Math.max.apply(null, items.map(function (i) { return i.t.length; })) + 2;
    var per = Math.max(1, Math.floor(NL.cols() / width));
    var rows = Math.ceil(items.length / per), lines = [];
    for (var r = 0; r < rows; r++) {
      var line = [];
      for (var c = 0; c < per; c++) {
        var it = items[c * rows + r];
        if (!it) continue;
        var isLast = !items[(c + 1) * rows + r];
        line.push({ t: it.t, c: it.c });
        if (!isLast) line.push({ t: util.pad('', width - it.t.length) });
      }
      lines.push(line);
    }
    return lines;
  };

  /* ---------- prompt + title ---------- */
  function promptSegs() {
    var p = fs.display(state.cwd);
    if (state.mode === 'cmd') return [{ t: p + '>', c: 'p-win' }];
    if (state.mode === 'ps') return [{ t: 'PS ', c: 'p-ps' }, { t: p + '>', c: 'p-win' }];
    return [{ t: CONFIG.user + '@' + CONFIG.host, c: 'p-user' }, { t: ':', c: 'p-sep' }, { t: p, c: 'p-path' }, { t: '$', c: 'p-sep' }];
  }
  NL.promptSegs = promptSegs;

  function updateChrome() {
    var t;
    if (state.title) t = state.title;
    else if (state.mode === 'cmd') t = 'Command Prompt — ' + fs.display(state.cwd);
    else if (state.mode === 'ps') t = 'PowerShell — ' + fs.display(state.cwd);
    else t = CONFIG.user + '@' + CONFIG.host + ': ' + fs.display(state.cwd);
    el.title.textContent = t;
    el.badge.textContent = { bash: 'bash', cmd: 'cmd.exe', ps: 'pwsh' }[state.mode];
    document.documentElement.setAttribute('data-shell', state.mode);
  }
  NL.updateChrome = updateChrome;

  function renderPrompt() {
    el.prompt.replaceChildren();
    promptSegs().forEach(function (p) {
      var sp = document.createElement('span');
      sp.className = p.c || '';
      sp.textContent = p.t;
      el.prompt.appendChild(sp);
    });
    updateChrome();
  }
  NL.renderPrompt = renderPrompt;

  NL.setMode = function (m) {
    state.mode = m;
    NL.store.set('mode', m);
    renderPrompt();
  };
  NL.setCwd = function (parts) {
    state.oldcwd = state.cwd;
    state.cwd = parts;
    renderPrompt();
  };

  /* ---------- env ---------- */
  NL.getEnv = function (name, ci) {
    if (name === 'PWD') return fs.abs(state.cwd);
    if (name === 'OLDPWD') return state.oldcwd ? fs.abs(state.oldcwd) : '';
    if (name === 'RANDOM') return String(Math.floor(Math.random() * 32768));
    if (name in state.env) return state.env[name];
    if (ci) { var k = findCI(state.env, name); if (k) return state.env[k]; }
    return undefined;
  };

  function expandVars(line) {
    var out = '', inS = false, inD = false;
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (c === "'" && !inD) { inS = !inS; out += c; continue; }
      if (c === '"' && !inS) { inD = !inD; out += c; continue; }
      if (!inS && c === '$') {
        var m = /^\$(?:env:([A-Za-z_][A-Za-z0-9_]*)|\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*)|(\?))/.exec(line.slice(i));
        if (m) {
          var name = m[1] || m[2] || m[3] || m[4];
          var v = name === '?' ? String(state.status) : NL.getEnv(name, !!m[1]);
          if (v !== undefined) { out += v; i += m[0].length - 1; continue; }
        }
      }
      if (!inS && c === '%') {
        var m2 = /^%([A-Za-z_][A-Za-z0-9_]*)%/.exec(line.slice(i));
        if (m2) {
          var v2 = NL.getEnv(m2[1], true);
          if (v2 !== undefined) { out += v2; i += m2[0].length - 1; continue; }
        }
      }
      out += c;
    }
    return out;
  }

  /* ---------- tokenizer: quotes, |, >, >>, &&, ||, ; ---------- */
  function tokenize(line) {
    var toks = [], cur = '', had = false, quoted = false, quote = null;
    function flush() { if (had) toks.push({ v: cur, q: quoted }); cur = ''; had = false; quoted = false; }
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (quote) { if (c === quote) quote = null; else cur += c; continue; }
      if (c === '"' || c === "'") { quote = c; had = true; quoted = true; continue; }
      if (/\s/.test(c)) { flush(); continue; }
      if (c === '|') { flush(); if (line[i + 1] === '|') { toks.push({ op: '||' }); i++; } else toks.push({ op: '|' }); continue; }
      if (c === '>') { flush(); if (line[i + 1] === '>') { toks.push({ op: '>>' }); i++; } else toks.push({ op: '>' }); continue; }
      if (c === '&' && line[i + 1] === '&') { flush(); toks.push({ op: '&&' }); i++; continue; }
      if (c === ';') { flush(); toks.push({ op: ';' }); continue; }
      cur += c; had = true;
    }
    if (quote) return { error: 'unexpected EOF while looking for matching `' + quote + "'" };
    flush();
    return toks;
  }
  NL.tokenize = tokenize;

  function expandAlias(toks, seen) {
    seen = seen || {};
    if (!toks.length || toks[0].q || seen[toks[0].v]) return toks;
    var val = state.aliases[toks[0].v];
    if (!val) return toks;
    var t = tokenize(val);
    if (t.error) return toks;
    seen[toks[0].v] = 1;
    return expandAlias(t.concat(toks.slice(1)), seen);
  }

  function glob(toks) {
    var out = [];
    toks.forEach(function (t, i) {
      if (i === 0 || t.q || !/[*?]/.test(t.v) || /[\/\\]/.test(t.v)) { out.push(t.v); return; }
      var re = new RegExp('^' + t.v.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', isWin() ? 'i' : '');
      var cwd = fs.walkTo(state.cwd);
      var hits = cwd ? fs.list(cwd.node, t.v.charAt(0) === '.').filter(function (n) { return re.test(n); }) : [];
      if (hits.length) out.push.apply(out, hits); else out.push(t.v);
    });
    return out;
  }

  /* ---------- execution ---------- */
  var ABORT = NL.ABORT = { abort: true };

  function sleep(ms) {
    return new Promise(function (res, rej) {
      var end = Date.now() + ms;
      (function tick() {
        if (state.abort) return rej(ABORT);
        var left = end - Date.now();
        if (left <= 0) return res();
        setTimeout(tick, Math.min(50, left));
      }());
    });
  }
  NL.sleep = sleep;

  function makeCtx(sink, stdin, name, def) {
    var x = {
      name: name, def: def, stdin: stdin, state: state, cfg: CONFIG, util: util, fs: fs, s: NL.s, a: NL.a,
      mode: state.mode,
      win: state.mode !== 'bash',
      piped: !!sink,
      sink: sink,
      out: function (v, cls) {
        if (sink) {
          if (typeof v === 'string') v.split('\n').forEach(function (l) { sink.push(l); });
          else sink.push(segText(toSegs(v)));
          return;
        }
        print(v, cls);
      },
      err: function (msg) { state.status = 1; print(msg, 'err'); },
      dim: function (v) { if (!sink) print(v, 'dim'); },
      code: function (n) { state.status = n; },
      sleep: sleep,
      live: function (cls) {
        if (sink) { var last = null; return { set: function (t) { last = t; }, done: function () { if (last !== null) sink.push(last); } }; }
        var div = render([{ t: '' }], cls);
        return { set: function (t) { div.textContent = t; scrollDown(); }, done: function () {} };
      },
      /* text from files given as args, or from stdin */
      input: function (files, label) {
        if (!files.length) return stdin ? stdin.slice() : [];
        var lines = [];
        files.forEach(function (f) {
          var r = fs.get(f);
          if (!r) { x.err((label || name) + ': ' + f + ': No such file or directory'); return; }
          if (r.node.type === 'dir') { x.err((label || name) + ': ' + f + ': Is a directory'); return; }
          var c = r.node.content.replace(/\n$/, '');
          lines.push.apply(lines, c === '' ? [] : c.split('\n'));
        });
        return lines;
      }
    };
    return x;
  }

  function notFound(name) {
    state.status = 127;
    if (state.mode === 'cmd') print("'" + name + "' is not recognized as an internal or external command,\noperable program or batch file.", 'err');
    else if (state.mode === 'ps') print(name + " : The term '" + name + "' is not recognized as the name of a cmdlet, function, script file, or operable program.", 'err');
    else print(name + ': command not found', 'err');
    var best = null, bestD = 3, low = name.toLowerCase(), maxD = Math.max(1, Math.floor(low.length / 2));
    NL.allNames().forEach(function (n) {
      if (n.length < 2) return;            // never suggest "." for a short typo
      var d = util.lev(low, n.toLowerCase());
      if (d < bestD && d <= maxD) { bestD = d; best = n; }
    });
    if (best) print([{ t: 'Did you mean ', c: 'dim' }, { t: best, c: 'acc' }, { t: '?  Type ', c: 'dim' }, { t: 'help', c: 'acc' }, { t: ' to list every command.', c: 'dim' }]);
    else print([{ t: 'Type ', c: 'dim' }, { t: 'help', c: 'acc' }, { t: ' to list every command.', c: 'dim' }]);
  }

  async function runScript(path, args, needExec) {
    var r = fs.get(path), label = state.mode === 'bash' ? 'bash: ' : '';
    if (!r) { print(label + path + ': No such file or directory', 'err'); state.status = 127; return; }
    if (r.node.type === 'dir') { print(label + path + ': Is a directory', 'err'); state.status = 126; return; }
    var ext = (path.match(/\.([a-z0-9]+)$/i) || [])[1] || '';
    ext = ext.toLowerCase();
    if (ext === 'ps1' && state.execPolicy === 'Restricted') {
      print('File ' + fs.display(r.parts, true) + ' cannot be loaded because running scripts is disabled on this system.', 'err');
      print([{ t: 'Tip: ', c: 'dim' }, { t: 'Set-ExecutionPolicy RemoteSigned -Scope CurrentUser', c: 'acc' }]);
      state.status = 1;
      return;
    }
    if (needExec && ext !== 'bat' && ext !== 'cmd' && ext !== 'ps1' && r.node.perm.indexOf('x') === -1) {
      print(label + path + ': Permission denied', 'err');
      print([{ t: 'Tip: make it executable with ', c: 'dim' }, { t: 'chmod +x ' + r.parts[r.parts.length - 1], c: 'acc' }]);
      state.status = 126;
      return;
    }
    if (state.depth >= 3) { print('script: nesting too deep', 'err'); state.status = 1; return; }
    state.depth++;
    var saved = {};
    args.forEach(function (a, i) { saved[i + 1] = state.env[i + 1]; state.env[i + 1] = a; });
    try {
      var lines = r.node.content.split('\n');
      for (var i = 0; i < lines.length; i++) {
        var l = lines[i].trim();
        if (!l || l.charAt(0) === '#' || /^(rem\b|::|@?echo off$)/i.test(l)) continue;
        await runLine(l.replace(/^@/, ''));
      }
    } finally {
      state.depth--;
      args.forEach(function (a, i) { if (saved[i + 1] === undefined) delete state.env[i + 1]; else state.env[i + 1] = saved[i + 1]; });
    }
  }
  NL.runScript = runScript;

  async function exec(argv, stdin, sink) {
    var name = argv[0], args = argv.slice(1);
    var def = NL.find(name);
    if (!def) {
      if (/^(\.{1,2}[\/\\]|\/)/.test(name) || /[\/\\]/.test(name)) return runScript(name, args, true);
      if (/\.(bat|cmd|ps1)$/i.test(name) && fs.get(name)) return runScript(name, args, false);
      return notFound(name);
    }
    var x = makeCtx(sink, stdin, name, def);
    if (args.length === 1 && /^(--help|\/\?|-\?)$/.test(args[0]) && !def.ownHelp) {
      NL.man(def, x);
      state.status = 0;
      return;
    }
    state.status = 0;
    try { await def.run(args, x); }
    catch (e) {
      if (e === ABORT) throw e;
      x.err(name + ': ' + (e && e.message ? e.message : String(e)));
      if (window.console) console.error(e);
    }
  }
  NL.exec = exec;

  async function runPipeline(toks) {
    var stages = [[]];
    toks.forEach(function (t) { if (t.op === '|') stages.push([]); else stages[stages.length - 1].push(t); });
    var last = stages[stages.length - 1], redir = null;
    for (var i = 0; i < last.length; i++) {
      if (last[i].op === '>' || last[i].op === '>>') {
        var target = last[i + 1];
        if (!target || target.op) { print('syntax error near unexpected token `newline\'', 'err'); state.status = 2; return; }
        redir = { append: last[i].op === '>>', path: target.v };
        last.splice(i, 2);
        i--;
      }
    }
    var input = null;
    for (var si = 0; si < stages.length; si++) {
      var st = expandAlias(stages[si]);
      if (!st.length || st.some(function (t) { return t.op; })) { print("syntax error near unexpected token `|'", 'err'); state.status = 2; return; }
      var isLast = si === stages.length - 1;
      var sink = (!isLast || redir) ? [] : null;
      await exec(glob(st), input, sink);
      input = sink;
    }
    if (redir) {
      if (/^(\/dev\/null|nul|\$null)$/i.test(redir.path)) return;
      var text = input.length ? input.join('\n') + '\n' : '';
      var e = fs.write(redir.path, text, redir.append);
      if (e) { print((state.mode === 'bash' ? 'bash: ' : '') + redir.path + ': ' + e, 'err'); state.status = 1; }
    }
  }

  async function runLine(line) {
    if (!line || !line.trim()) return;
    var toks = tokenize(expandVars(line));
    if (toks.error) { print((state.mode === 'bash' ? 'bash: ' : '') + toks.error, 'err'); state.status = 2; return; }
    var stmts = [], cur = [], cond = null;
    toks.forEach(function (t) {
      if (t.op === ';' || t.op === '&&' || t.op === '||') { stmts.push({ cond: cond, toks: cur }); cur = []; cond = t.op; }
      else cur.push(t);
    });
    stmts.push({ cond: cond, toks: cur });
    for (var i = 0; i < stmts.length; i++) {
      var s = stmts[i];
      if (s.cond === '&&' && state.status !== 0) continue;
      if (s.cond === '||' && state.status === 0) continue;
      if (!s.toks.length) continue;
      await runPipeline(s.toks);
    }
  }
  NL.runLine = runLine;

  /* ---------- typing effect ---------- */
  NL.type = async function (segs, speed) {
    segs = toSegs(segs);
    if (NL.reduced) { render(segs); return; }
    var div = render([]);
    for (var i = 0; i < segs.length; i++) {
      var p = segs[i], node = p.href ? document.createElement('a') : document.createElement('span');
      if (p.href) { node.href = p.href; node.target = '_blank'; node.rel = 'noopener noreferrer'; }
      if (p.c) node.className = p.c;
      div.appendChild(node);
      for (var j = 1; j <= p.t.length; j += 2) {
        node.textContent = p.t.slice(0, j);
        scrollDown();
        await sleep(speed || 12);
      }
      node.textContent = p.t;
    }
  };

  /* ---------- input handling ---------- */
  var hIndex = null, draft = '';

  function echoCommand(line, extra) {
    render(promptSegs().concat([{ t: ' ' + line + (extra || ''), c: 'typed' }]), 'cmdline');
  }

  function expandHistory(line) {
    var h = state.history;
    if (line.trim() === '!!') return h.length ? h[h.length - 1] : null;
    var m = /^!(\d+)$/.exec(line.trim());
    if (m) { var n = parseInt(m[1], 10); return h[n - 1] !== undefined ? h[n - 1] : null; }
    return line;
  }

  function setBusy(b) {
    state.busy = b;
    el.inputline.hidden = b;
    if (!b) {
      renderPrompt();
      el.input.focus({ preventScroll: true });
      scrollDown();
    }
  }

  async function submit(line) {
    if (state.busy) return;
    el.input.value = '';
    hIndex = null; draft = '';
    echoCommand(line);
    var expanded = expandHistory(line);
    if (expanded === null) { print(line.trim() + ': event not found', 'err'); return; }
    if (expanded !== line) print(expanded, 'dim');
    if (expanded.trim() && expanded.charAt(0) !== ' ') {
      if (state.history[state.history.length - 1] !== expanded) state.history.push(expanded);
      if (state.history.length > 300) state.history.splice(0, state.history.length - 300);
      NL.store.set('history', state.history);
    }
    setBusy(true);
    state.abort = false;
    try { await runLine(expanded); }
    catch (e) {
      if (e === ABORT) { print('^C', 'dim'); state.status = 130; }
      else { print('terminal error: ' + (e && e.message ? e.message : e), 'err'); if (window.console) console.error(e); }
    }
    state.abort = false;
    state.root = false;
    setBusy(false);
  }
  NL.submit = submit;

  function commonPrefix(list) {
    if (!list.length) return '';
    var p = list[0];
    list.forEach(function (s) { while (s.toLowerCase().indexOf(p.toLowerCase()) !== 0) p = p.slice(0, -1); });
    return p;
  }

  function complete() {
    var v = el.input.value, pos = el.input.selectionStart, before = v.slice(0, pos), after = v.slice(pos);
    var word = /(\S*)$/.exec(before)[1], start = before.length - word.length;
    var head = before.slice(0, start);
    var isCmd = head.trim() === '' || /(\||&&|;)\s*$/.test(head) || /^\s*(sudo|man|help|which|type|where)\s+$/.test(head);
    var cands = [], display = [];
    if (isCmd && !/[\/\\]/.test(word)) {
      var low = word.toLowerCase();
      cands = NL.allNames().filter(function (n) { return n.toLowerCase().indexOf(low) === 0; });
      display = cands.map(function (n) { return { t: n }; });
    } else {
      var sep = isWin() ? '\\' : '/';
      var idx = Math.max(word.lastIndexOf('/'), word.lastIndexOf('\\'));
      var dirPart = idx >= 0 ? word.slice(0, idx + 1) : '', base = word.slice(idx + 1);
      var dir = fs.get(dirPart || '.');
      if (dir && dir.node.type === 'dir') {
        fs.list(dir.node, base.charAt(0) === '.').forEach(function (n) {
          var match = isWin() ? n.toLowerCase().indexOf(base.toLowerCase()) === 0 : n.indexOf(base) === 0;
          if (!match) return;
          var isDir = dir.node.children[n].type === 'dir';
          cands.push(dirPart + n + (isDir ? sep : ''));
          display.push({ t: n + (isDir ? sep : ''), c: isDir ? 'dir' : '' });
        });
      }
    }
    if (!cands.length) return;
    var replace;
    if (cands.length === 1) replace = cands[0] + (/[\/\\]$/.test(cands[0]) ? '' : ' ');
    else {
      var cp = commonPrefix(cands);
      if (cp.length > word.length) replace = cp;
      else {
        echoCommand(v);
        NL.columns(display).forEach(function (l) { render(l); });
        return;
      }
    }
    el.input.value = head + replace + after;
    var caret = (head + replace).length;
    el.input.setSelectionRange(caret, caret);
  }

  function onKey(e) {
    var k = e.key;
    if (k === 'Enter') { e.preventDefault(); submit(el.input.value); return; }
    if (k === 'Tab') { e.preventDefault(); complete(); return; }
    if (k === 'ArrowUp') {
      e.preventDefault();
      if (!state.history.length) return;
      if (hIndex === null) { draft = el.input.value; hIndex = state.history.length - 1; }
      else if (hIndex > 0) hIndex--;
      el.input.value = state.history[hIndex];
      return;
    }
    if (k === 'ArrowDown') {
      e.preventDefault();
      if (hIndex === null) return;
      hIndex++;
      if (hIndex >= state.history.length) { hIndex = null; el.input.value = draft; }
      else el.input.value = state.history[hIndex];
      return;
    }
    if (e.ctrlKey && !e.altKey && !e.metaKey) {
      var lk = k.toLowerCase();
      if (lk === 'l') { e.preventDefault(); NL.clear(); return; }
      if (lk === 'u') { e.preventDefault(); el.input.value = el.input.value.slice(el.input.selectionStart); el.input.setSelectionRange(0, 0); return; }
      if (lk === 'c' && el.input.selectionStart === el.input.selectionEnd) {
        e.preventDefault();
        echoCommand(el.input.value, '^C');
        el.input.value = '';
        hIndex = null;
      }
    }
  }

  /* ---------- boot ---------- */
  function boot() {
    el.screen = document.getElementById('screen');
    el.output = document.getElementById('output');
    el.input = document.getElementById('cmd');
    el.inputline = document.getElementById('inputline');
    el.prompt = document.getElementById('prompt');
    el.title = document.getElementById('title');
    el.badge = document.getElementById('shellBadge');
    el.window = document.getElementById('window');
    NL.el = el;

    var y = document.getElementById('year');
    if (y) y.textContent = new Date().getFullYear();

    var e = state.env, H = '/home/' + CONFIG.user;
    [['HOME', H], ['USER', CONFIG.user], ['LOGNAME', CONFIG.user], ['SHELL', '/bin/bash'], ['HOSTNAME', CONFIG.host],
     ['PATH', '/usr/local/bin:/usr/bin:/bin'], ['LANG', 'en_US.UTF-8'], ['TERM', 'xterm-256color'], ['EDITOR', 'nano'],
     ['USERNAME', CONFIG.user], ['USERPROFILE', 'C:\\Users\\' + CONFIG.user], ['COMPUTERNAME', CONFIG.host.toUpperCase()],
     ['SystemRoot', 'C:\\Windows'], ['WEBSITE', 'https://' + CONFIG.site]].forEach(function (p) { e[p[0]] = p[1]; });
    state.aliases.ll = 'ls -l';
    state.aliases.la = 'ls -a';
    state.aliases['..'] = 'cd ..';

    NL.root = NL.buildFS ? NL.buildFS() : NL.D();
    if (NL.afterBoot) NL.afterBoot();

    state.history = NL.store.get('history', []);
    var mode = NL.store.get('mode', 'bash');
    state.mode = /^(bash|cmd|ps)$/.test(mode) ? mode : 'bash';
    if (NL.applyTheme) NL.applyTheme(NL.store.get('theme', 'networkluki'));

    el.input.addEventListener('keydown', onKey);
    document.addEventListener('keydown', function (ev) {
      if (state.busy && ev.ctrlKey && (ev.key === 'c' || ev.key === 'C') && !String(window.getSelection())) {
        ev.preventDefault();
        state.abort = true;
      }
    });
    el.screen.addEventListener('mouseup', function () {
      if (!state.busy && !String(window.getSelection())) el.input.focus({ preventScroll: true });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-cmd]'), function (b) {
      b.addEventListener('click', function () {
        if (state.busy) return;
        submit(b.getAttribute('data-cmd'));
      });
    });

    renderPrompt();
    setBusy(true);
    Promise.resolve(NL.welcome ? NL.welcome() : null)
      .catch(function () {})
      .then(function () { state.abort = false; setBusy(false); });
  }

  document.addEventListener('DOMContentLoaded', boot);
}());
