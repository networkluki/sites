/* networkluki terminal — commands (part 1: basics, files, text) */
(function () {
  'use strict';
  var NL = window.NL, C = NL.config, S = NL.state, fs = NL.fs, u = NL.util, s = NL.s, a = NL.a, cmd = NL.cmd;

  /* ---------- shared helpers ---------- */
  var H = NL.h = {};

  /* split args into short flags (-la), long flags (--x), windows flags (/s) and the rest */
  H.split = function (args, winFlags) {
    var o = { short: '', long: {}, win: {}, rest: [] };
    args.forEach(function (x) {
      if (/^--[A-Za-z]/.test(x)) o.long[x.slice(2).split('=')[0]] = x.indexOf('=') > -1 ? x.split('=').slice(1).join('=') : true;
      else if (/^-[A-Za-z0-9]+$/.test(x) && !/^-\d+$/.test(x)) o.short += x.slice(1);
      else if (winFlags && /^\/[A-Za-z?](:.*)?$/.test(x)) { var k = x.slice(1).toLowerCase(); o.win[k.split(':')[0]] = k.indexOf(':') > -1 ? x.slice(3) : true; }
      else o.rest.push(x);
    });
    return o;
  };
  /* remove "-name value" (case-insensitive) from args and return value */
  H.take = function (args, names) {
    for (var i = 0; i < args.length; i++) {
      if (names.indexOf(args[i].toLowerCase()) !== -1 && i + 1 < args.length) { var v = args[i + 1]; args.splice(i, 2); return v; }
    }
    return null;
  };
  /* remove a PowerShell switch like -Recurse */
  H.sw = function (args, names) {
    for (var i = 0; i < args.length; i++) if (names.indexOf(args[i].toLowerCase()) !== -1) { args.splice(i, 1); return true; }
    return false;
  };
  H.nodeCls = function (n) { return n.type === 'dir' ? 'dir' : (n.perm.indexOf('x') !== -1 ? 'exe' : ''); };
  H.base = function (parts) { return parts.length ? parts[parts.length - 1] : '/'; };
  H.lines = function (text) { var t = String(text).replace(/\n$/, ''); return t === '' ? [] : t.split('\n'); };
  H.boot = 0;

  var OSN = { linux: 'Linux / Unix', win: 'Windows CMD', ps: 'PowerShell', all: 'Works in every shell (networkluki)' };

  NL.man = function (d, x) {
    function hd(t) { x.out(s(t, 'hd')); }
    hd('NAME'); x.out('    ' + d.name + ' — ' + d.desc);
    hd('PLATFORM'); x.out('    ' + OSN[d.os]);
    hd('USAGE'); x.out('    ' + (d.usage || d.name));
    if (d.alias.length) { hd('ALIASES'); x.out('    ' + d.alias.join(', ')); }
    if (d.ex && d.ex.length) { hd('EXAMPLES'); d.ex.forEach(function (e) { x.out([s('    $ ', 'dim'), s(e, 'acc')]); }); }
    if (d.see) {
      hd('SAME TASK IN OTHER SHELLS');
      var p = [];
      if (d.see.linux) p.push('Linux: ' + d.see.linux);
      if (d.see.cmd) p.push('CMD: ' + d.see.cmd);
      if (d.see.ps) p.push('PowerShell: ' + d.see.ps);
      x.out('    ' + p.join('   ·   '));
    }
    if (d.note) { hd('NOTE'); x.out('    ' + d.note); }
    x.out('');
  };

  /* ===================================================================
     GETTING STARTED
     =================================================================== */
  var CATS = ['Getting started', 'Files & folders', 'Text & search', 'System', 'Processes & services', 'Network', 'Security', 'Packages', 'Shell', 'Fun'];
  NL.CATS = CATS;

  cmd({
    name: 'help', alias: ['commands'], ci: true, os: 'all', cat: 'Getting started',
    desc: 'list every command, or show help for one', usage: 'help [command | linux | windows | powershell]',
    ex: ['help', 'help grep', 'help windows'],
    run: function (args, x) {
      var q = (args[0] || '').toLowerCase();
      var filt = { linux: 'linux', unix: 'linux', windows: 'win', cmd: 'win', win: 'win', powershell: 'ps', ps: 'ps', pwsh: 'ps' }[q];
      if (q && !filt) {
        var d = NL.find(args[0]);
        if (!d) { x.err('help: no help topics match \'' + args[0] + "'. Try: help"); return; }
        NL.man(d, x);
        return;
      }
      x.out([s('●', 'os-linux'), ' Linux/Unix   ', s('●', 'os-win'), ' Windows CMD   ', s('●', 'os-ps'), ' PowerShell   ', s('●', 'os-all'), ' every shell']);
      x.out('');
      CATS.forEach(function (cat) {
        var list = NL.defs.filter(function (d) { return d.cat === cat && !d.hidden && (!filt || d.os === filt || (filt !== 'win' && filt !== 'ps' && d.os === 'all')); });
        if (!list.length) return;
        x.out(s(cat, 'hd'));
        var segs = [s('  ')];
        list.forEach(function (d, i) { segs.push(s(d.name, 'os-' + d.os)); if (i < list.length - 1) segs.push(s('  ')); });
        x.out(segs);
      });
      x.out('');
      x.out([s('man <command>', 'acc'), s(' explains a command and shows its twin in the other shells. ', 'dim'), s('Tab', 'acc'), s(' completes, ', 'dim'), s('↑ ↓', 'acc'), s(' browse history, ', 'dim'), s('Ctrl+C', 'acc'), s(' stops a running command.', 'dim')]);
    }
  });

  cmd({
    name: 'man', alias: ['info', 'Get-Help'], ci: true, os: 'all', cat: 'Getting started', ownHelp: true,
    desc: 'show the manual page for a command', usage: 'man <command>', ex: ['man ls', 'man grep', 'Get-Help Get-ChildItem'],
    see: { linux: 'man', cmd: 'help <cmd> / <cmd> /?', ps: 'Get-Help' },
    run: function (args, x) {
      var name = args.filter(function (t) { return t.charAt(0) !== '-'; })[0];
      if (!name) { x.out('What manual page do you want?'); x.out([s('For example, try ', 'dim'), s('man man', 'acc'), s(' or ', 'dim'), s('help', 'acc')]); return; }
      var d = NL.find(name);
      if (!d) { x.err('No manual entry for ' + name); return; }
      NL.man(d, x);
    }
  });

  cmd({
    name: 'about', alias: ['whois-luki'], os: 'all', cat: 'Getting started', desc: 'who is behind this terminal', usage: 'about',
    run: function (args, x) {
      x.out(s(C.name, 'hd'));
      x.out('Self-taught developer focused on Linux, backend systems,');
      x.out('automation and defensive security. Based in Sweden.');
      x.out('');
      x.out(['Web:  ', a('https://' + C.site, 'https://' + C.site), '   ', a('https://' + C.altSite, 'https://' + C.altSite)]);
    }
  });

  cmd({
    name: 'contact', alias: ['sites', 'website', 'links'], os: 'all', cat: 'Getting started', desc: 'links to the websites', usage: 'contact',
    run: function (args, x) {
      x.out([s('Main site      ', 'dim'), a(C.site, 'https://' + C.site)]);
      x.out([s('Personal site  ', 'dim'), a(C.altSite, 'https://' + C.altSite)]);
      x.out([s('Tip: ', 'dim'), s('open ' + C.site, 'acc'), s(' opens it in a new tab.', 'dim')]);
    }
  });

  cmd({
    name: 'open', alias: ['xdg-open', 'start', 'Start-Process'], ci: true, os: 'all', cat: 'Getting started',
    desc: 'open a website in a new browser tab', usage: 'open <url>', ex: ['open ' + C.site, 'start https://' + C.altSite],
    see: { linux: 'xdg-open', cmd: 'start', ps: 'Start-Process' },
    run: function (args, x) {
      var t = args.filter(function (v) { return !/^(-filepath|"")$/i.test(v); })[0];
      if (!t) { x.err(x.name + ': missing URL'); return; }
      var url = /^https?:\/\//i.test(t) ? t : 'https://' + t;
      var ok;
      try { ok = new URL(url); } catch (e) { ok = null; }
      if (!ok || !/^https?:$/.test(ok.protocol) || !/\./.test(ok.hostname)) { x.err(x.name + ': not a web address: ' + t); return; }
      window.open(ok.href, '_blank', 'noopener');
      x.out(['Opening ', a(ok.href, ok.href), ' ...']);
    }
  });

  cmd({
    name: 'welcome', alias: ['banner', 'motd'], os: 'all', cat: 'Getting started', desc: 'show the welcome banner again', usage: 'welcome',
    run: function () { return NL.welcome(true); }
  });

  /* ===================================================================
     FILES & FOLDERS
     =================================================================== */
  function longLine(name, node, parts, human, sizeW) {
    var size = fs.size(node), owner = fs.owner(parts);
    var links = node.type === 'dir' ? 2 + Object.keys(node.children).filter(function (k) { return node.children[k].type === 'dir'; }).length : 1;
    return [s(node.perm + ' ' + u.lpad(links, 2) + ' ' + u.pad(owner, 5) + ' ' + u.pad(owner, 5) + ' ' + u.lpad(human ? u.human(size) : size, sizeW) + ' ' + u.lsDate(node.mtime) + ' '), s(name, H.nodeCls(node))];
  }

  function lsDir(x, r, o, label) {
    var long = /l/.test(o.short), all = /a/.test(o.short), almost = /A/.test(o.short), human = /h/.test(o.short);
    var names = fs.list(r.node, all || almost);
    var entries = names.map(function (n) { return { name: n, node: r.node.children[n], parts: r.parts.concat(n) }; });
    if (all) {
      var parent = fs.walkTo(r.parts.slice(0, -1)) || r;
      entries.unshift({ name: '..', node: parent.node, parts: parent.parts }, { name: '.', node: r.node, parts: r.parts });
      entries.sort(function (p, q) { return p.name === '.' ? -1 : q.name === '.' ? 1 : 0; });
    }
    if (/t/.test(o.short)) entries.sort(function (p, q) { return q.node.mtime - p.node.mtime; });
    if (/S/.test(o.short)) entries.sort(function (p, q) { return fs.size(q.node) - fs.size(p.node); });
    if (/r/.test(o.short)) entries.reverse();
    if (label) x.out(label + ':');
    if (long) {
      var blocks = entries.reduce(function (t, e) { return t + Math.ceil(fs.size(e.node) / 4096) * 4; }, 0);
      var w = Math.max.apply(null, [1].concat(entries.map(function (e) { var z = fs.size(e.node); return String(human ? u.human(z) : z).length; })));
      x.out('total ' + blocks);
      entries.forEach(function (e) { x.out(longLine(e.name, e.node, e.parts, human, w)); });
    } else if (/1/.test(o.short) || x.piped) entries.forEach(function (e) { x.out(s(e.name, H.nodeCls(e.node))); });
    else NL.columns(entries.map(function (e) { return { t: e.name, c: H.nodeCls(e.node) }; })).forEach(function (l) { x.out(l); });
    if (/R/.test(o.short)) {
      entries.forEach(function (e) {
        if (e.node.type === 'dir' && e.name !== '.' && e.name !== '..') {
          x.out('');
          lsDir(x, { node: e.node, parts: e.parts }, o, (label || '.') + '/' + e.name);
        }
      });
    }
  }

  function psChildItem(args, x) {
    args = args.slice();
    var recurse = H.sw(args, ['-recurse', '-r']), force = H.sw(args, ['-force']), nameOnly = H.sw(args, ['-name']);
    var onlyFiles = H.sw(args, ['-file']), onlyDirs = H.sw(args, ['-directory']);
    var path = H.take(args, ['-path', '-literalpath']) || args.filter(function (v) { return v.charAt(0) !== '-'; })[0] || '.';
    if (/^env:\\?$/i.test(path)) {
      x.out('');
      x.out(u.pad('Name', 24) + 'Value');
      x.out(u.pad('----', 24) + '-----');
      Object.keys(S.env).sort().forEach(function (k) { x.out(u.pad(k, 24) + S.env[k]); });
      x.out('');
      return;
    }
    var r = fs.get(path);
    if (!r) { x.err("Get-ChildItem: Cannot find path '" + fs.display(fs.parse(path), true) + "' because it does not exist."); return; }
    if (r.node.type === 'file') { r = { node: { type: 'dir', children: (function () { var c = Object.create(null); c[H.base(r.parts)] = r.node; return c; }()) }, parts: r.parts.slice(0, -1) }; }
    (function show(dr) {
      var names = fs.list(dr.node, force);
      var dirs = names.filter(function (n) { return dr.node.children[n].type === 'dir'; });
      var files = names.filter(function (n) { return dr.node.children[n].type !== 'dir'; });
      var shown = (onlyFiles ? [] : dirs).concat(onlyDirs ? [] : files);
      if (nameOnly) shown.forEach(function (n) { x.out(s(n, H.nodeCls(dr.node.children[n]))); });
      else if (shown.length) {
        x.out('');
        x.out('    Directory: ' + fs.display(dr.parts, true));
        x.out('');
        x.out('Mode                 LastWriteTime         Length Name');
        x.out('----                 -------------         ------ ----');
        shown.forEach(function (n) {
          var nd = dr.node.children[n], isD = nd.type === 'dir';
          var mode = isD ? 'd----' : (n.charAt(0) === '.' ? '-a-h-' : '-a---');
          x.out([s(u.pad(mode, 15) + u.isoDate(nd.mtime) + u.lpad(u.hm(nd.mtime), 9) + u.lpad(isD ? '' : fs.size(nd), 15) + ' '), s(n, H.nodeCls(nd))]);
        });
        x.out('');
      }
      if (recurse) dirs.forEach(function (d) { show({ node: dr.node.children[d], parts: dr.parts.concat(d) }); });
    }(r));
  }
  H.psChildItem = psChildItem;

  cmd({
    name: 'ls', os: 'linux', cat: 'Files & folders', desc: 'list directory contents',
    usage: 'ls [-l] [-a] [-h] [-R] [-t] [-S] [-r] [path...]', ex: ['ls', 'ls -la', 'ls -lh /var/log', 'ls -R notes'],
    see: { cmd: 'dir', ps: 'Get-ChildItem' },
    note: 'In PowerShell, ls is an alias for Get-ChildItem — try it after typing powershell.',
    run: function (args, x) {
      if (x.mode === 'ps') return psChildItem(args, x);
      var o = H.split(args, false), targets = o.rest.length ? o.rest : ['.'];
      var files = [], dirs = [];
      targets.forEach(function (t) {
        var r = fs.get(t);
        if (!r) { x.err("ls: cannot access '" + t + "': No such file or directory"); S.status = 2; }
        else if (r.node.type === 'dir' && !/d/.test(o.short)) dirs.push({ t: t, r: r });
        else files.push({ t: t, r: r });
      });
      if (files.length) {
        if (/l/.test(o.short)) {
          var w = Math.max.apply(null, files.map(function (f) { return String(fs.size(f.r.node)).length; }));
          files.forEach(function (f) { x.out(longLine(f.t, f.r.node, f.r.parts, /h/.test(o.short), w)); });
        } else NL.columns(files.map(function (f) { return { t: f.t, c: H.nodeCls(f.r.node) }; })).forEach(function (l) { x.out(l); });
      }
      dirs.forEach(function (d, i) {
        if (files.length || i) x.out('');
        lsDir(x, d.r, o, targets.length > 1 ? d.t : null);
      });
    }
  });

  cmd({
    name: 'dir', ci: true, os: 'win', cat: 'Files & folders', desc: 'list files and folders (Windows)',
    usage: 'dir [path] [/b] [/w] [/a]', ex: ['dir', 'dir /b', 'dir C:\\Users\\' + C.user + '\\notes'],
    see: { linux: 'ls -la', ps: 'Get-ChildItem' },
    run: function (args, x) {
      if (x.mode === 'ps') return psChildItem(args, x);
      var o = H.split(args, true), target = o.rest.join(' ') || '.';
      var r = fs.get(target);
      if (!r) { x.out(' Volume in drive C has no label.'); x.out(''); x.err('File Not Found'); return; }
      var parts = r.parts, node = r.node, names;
      if (node.type === 'file') { names = [H.base(parts)]; parts = parts.slice(0, -1); node = fs.walkTo(parts).node; }
      else names = fs.list(node, true);
      if (o.win.b) { names.forEach(function (n) { x.out(s(n, H.nodeCls(node.children[n]))); }); return; }
      x.out(' Volume in drive C has no label.');
      x.out(' Volume Serial Number is 4E1A-9C2F');
      x.out('');
      x.out(' Directory of ' + fs.display(parts, true));
      x.out('');
      var nf = 0, nd = 0, bytes = 0;
      if (o.win.w) {
        var items = [{ t: '[.]', c: 'dir' }, { t: '[..]', c: 'dir' }];
        names.forEach(function (n) {
          var c = node.children[n];
          if (c.type === 'dir') { nd++; items.push({ t: '[' + n + ']', c: 'dir' }); } else { nf++; bytes += fs.size(c); items.push({ t: n }); }
        });
        NL.columns(items).forEach(function (l) { x.out(l); });
        nd += 2;
      } else {
        var row = function (n, c) {
          var isD = c.type === 'dir';
          x.out([s(u.isoDate(c.mtime) + '  ' + u.hm(c.mtime) + '    ' + (isD ? u.pad('<DIR>', 14) : u.lpad(u.commas(fs.size(c)), 14)) + ' '), s(n, isD ? 'dir' : '')]);
        };
        if (parts.length) { row('.', node); row('..', fs.walkTo(parts.slice(0, -1)).node); nd += 2; }
        names.forEach(function (n) {
          var c = node.children[n];
          if (c.type === 'dir') nd++; else { nf++; bytes += fs.size(c); }
          row(n, c);
        });
      }
      x.out(u.lpad(nf, 16) + ' File(s)' + u.lpad(u.commas(bytes), 15) + ' bytes');
      x.out(u.lpad(nd, 16) + ' Dir(s)' + u.lpad(u.commas(348123456512), 16) + ' bytes free');
    }
  });

  cmd({
    name: 'Get-ChildItem', alias: ['gci'], ci: true, os: 'ps', cat: 'Files & folders', desc: 'list items in a folder (PowerShell)',
    usage: 'Get-ChildItem [-Path] <path> [-Recurse] [-Force] [-Name] [-File] [-Directory]',
    ex: ['Get-ChildItem', 'gci -Recurse -File', 'Get-ChildItem Env:'], see: { linux: 'ls -la', cmd: 'dir' },
    run: psChildItem
  });

  function cdTo(args, x) {
    var rest = args.filter(function (v) { return !/^\/d$/i.test(v); });
    var t = x.mode === 'cmd' ? rest.join(' ') : rest[0];
    var lp = H.take(rest.slice(), ['-path']);
    if (lp) t = lp;
    if (!t) {
      if (x.mode === 'cmd') { x.out(fs.display(S.cwd)); return; }
      NL.setCwd(fs.HOME.slice());
      return;
    }
    if (t === '-') {
      if (!S.oldcwd) { x.err('bash: cd: OLDPWD not set'); return; }
      NL.setCwd(S.oldcwd);
      x.out(x.win ? fs.display(S.cwd) : fs.abs(S.cwd));
      return;
    }
    var r = fs.get(t);
    if (!r) {
      if (x.mode === 'cmd') x.err('The system cannot find the path specified.');
      else if (x.mode === 'ps') x.err("Set-Location: Cannot find path '" + fs.display(fs.parse(t), true) + "' because it does not exist.");
      else x.err('bash: cd: ' + t + ': No such file or directory');
      return;
    }
    if (r.node.type !== 'dir') {
      if (x.mode === 'bash') x.err('bash: cd: ' + t + ': Not a directory'); else x.err('The directory name is invalid.');
      return;
    }
    NL.setCwd(r.parts);
  }

  cmd({
    name: 'cd', alias: ['chdir', 'Set-Location', 'sl'], ci: true, os: 'all', cat: 'Files & folders',
    desc: 'change the current folder', usage: 'cd [path | .. | ~ | -]',
    ex: ['cd notes', 'cd ..', 'cd ~', 'cd -', 'cd /var/log'], see: { linux: 'cd', cmd: 'cd', ps: 'Set-Location' },
    note: 'cd with no folder: Linux and PowerShell go home, CMD prints where you are.',
    run: cdTo
  });
  cmd({ name: 'cd..', ci: true, os: 'win', cat: 'Files & folders', hidden: true, desc: 'go up one folder (classic CMD shortcut)', usage: 'cd..', run: function (args, x) { return cdTo(['..'], x); } });
  cmd({ name: 'cd\\', ci: true, os: 'win', cat: 'Files & folders', hidden: true, desc: 'go to the root of the drive', usage: 'cd\\', run: function (args, x) { return cdTo(['\\'], x); } });

  cmd({
    name: 'pwd', alias: ['Get-Location', 'gl'], ci: true, os: 'all', cat: 'Files & folders',
    desc: 'print the current folder', usage: 'pwd', see: { linux: 'pwd', cmd: 'cd', ps: 'Get-Location' },
    run: function (args, x) {
      if (x.mode === 'ps' || /^(get-location|gl)$/i.test(x.name)) {
        x.out(''); x.out('Path'); x.out('----'); x.out(fs.display(S.cwd, true)); x.out('');
        return;
      }
      x.out(x.mode === 'cmd' ? fs.display(S.cwd) : fs.abs(S.cwd));
    }
  });

  function makeDir(path, x, parents, style) {
    var parts = fs.parse(path), node = NL.root, cur = [];
    for (var i = 0; i < parts.length; i++) {
      var name = parts[i], key = name in node.children ? name : (x.win ? (function () {
        var l = name.toLowerCase();
        for (var k in node.children) if (k.toLowerCase() === l) return k;
        return null;
      }()) : null);
      var last = i === parts.length - 1;
      if (key && node.children[key]) {
        var nx = node.children[key];
        if (nx.type !== 'dir') { x.err(style === 'cmd' ? 'A subdirectory or file ' + path + ' already exists.' : "mkdir: cannot create directory '" + path + "': Not a directory"); return; }
        if (last && !parents) { x.err(style === 'cmd' ? 'A subdirectory or file ' + path + ' already exists.' : "mkdir: cannot create directory '" + path + "': File exists"); return; }
        cur.push(key); node = nx; continue;
      }
      if (!last && !parents) { x.err("mkdir: cannot create directory '" + path + "': No such file or directory"); return; }
      if (!fs.canWrite(cur.concat(name))) { x.err(style === 'cmd' ? 'Access is denied.' : "mkdir: cannot create directory '" + path + "': Permission denied"); return; }
      if (name.length > 255) { x.err('mkdir: name too long'); return; }
      node.children[name] = NL.D();
      cur.push(name); node = node.children[name];
    }
    return cur;
  }

  cmd({
    name: 'mkdir', alias: ['md'], ci: true, os: 'all', cat: 'Files & folders', desc: 'create folders',
    usage: 'mkdir [-p] <folder>...', ex: ['mkdir projects/demo', 'mkdir -p a/b/c', 'md test'],
    see: { linux: 'mkdir -p', cmd: 'md', ps: 'New-Item -ItemType Directory' },
    run: function (args, x) {
      var o = H.split(args, x.win);
      if (!o.rest.length) { x.err(x.mode === 'cmd' ? 'The syntax of the command is incorrect.' : 'mkdir: missing operand'); return; }
      o.rest.forEach(function (p) { makeDir(p, x, /p/.test(o.short) || x.win, x.mode === 'cmd' ? 'cmd' : 'unix'); });
    }
  });

  cmd({
    name: 'New-Item', alias: ['ni'], ci: true, os: 'ps', cat: 'Files & folders', desc: 'create a file or folder (PowerShell)',
    usage: 'New-Item [-Path] <path> [-ItemType File|Directory] [-Value text]',
    ex: ['New-Item notes.txt', 'New-Item -ItemType Directory demo', 'ni todo.txt -Value "buy coffee"'], see: { linux: 'touch / mkdir', cmd: 'type nul > file / md' },
    run: function (args, x) {
      args = args.slice();
      var type = (H.take(args, ['-itemtype', '-type']) || 'file').toLowerCase();
      var value = H.take(args, ['-value']) || '';
      H.sw(args, ['-force']);
      var path = H.take(args, ['-path', '-name']) || args[0];
      if (!path) { x.err('New-Item: missing -Path'); return; }
      if (type.indexOf('dir') === 0) {
        var p = makeDir(path, x, true, 'ps');
        if (p) x.out('Created directory ' + fs.display(p, true));
        return;
      }
      var par = fs.parent(path);
      if (!par) { x.err("New-Item: Could not find a part of the path '" + path + "'."); return; }
      if (par.dir.children[par.name]) { x.err("New-Item: The file '" + fs.display(par.parts, true) + "' already exists."); return; }
      var e = fs.write(path, value ? value + '\n' : '');
      if (e) { x.err('New-Item: ' + e); return; }
      x.out('Created file ' + fs.display(par.parts, true));
    }
  });

  cmd({
    name: 'touch', os: 'linux', cat: 'Files & folders', desc: 'create an empty file or update its timestamp',
    usage: 'touch <file>...', ex: ['touch notes.txt', 'touch a.txt b.txt'], see: { cmd: 'type nul > file', ps: 'New-Item file' },
    run: function (args, x) {
      var o = H.split(args, false);
      if (!o.rest.length) { x.err('touch: missing file operand'); return; }
      o.rest.forEach(function (p) {
        var par = fs.parent(p);
        if (!par) { x.err("touch: cannot touch '" + p + "': No such file or directory"); return; }
        var ex = par.dir.children[par.name];
        if (ex) { ex.mtime = Date.now(); return; }
        if (!fs.canWrite(par.parts)) { x.err("touch: cannot touch '" + p + "': Permission denied"); return; }
        par.dir.children[par.name] = NL.F('');
      });
    }
  });

  function removePath(p, x, recursive, force, style) {
    var par = fs.parent(p);
    var node = par && par.dir.children[par.name];
    var msg = function (m) {
      if (style === 'cmd') return m;
      if (style === 'ps') return 'Remove-Item: ' + m;
      return "rm: cannot remove '" + p + "': " + m;
    };
    if (!node) {
      if (force) return;
      x.err(style === 'cmd' ? 'Could Not Find ' + fs.display(fs.parse(p), true) : style === 'ps' ? "Remove-Item: Cannot find path '" + fs.display(fs.parse(p), true) + "' because it does not exist." : msg('No such file or directory'));
      return;
    }
    if (node.type === 'dir' && !recursive) {
      x.err(style === 'cmd' ? 'Use rd /s ' + p + ' to delete a folder.' : style === 'ps' ? 'Remove-Item: The item at ' + fs.display(par.parts, true) + ' has children and the Recurse parameter was not specified.' : msg('Is a directory'));
      return;
    }
    if (fs.contains(par.parts, S.cwd)) { x.err(msg('Device or resource busy (you are inside it — cd out first)')); return; }
    if (!fs.canWrite(par.dirParts)) { x.err(style === 'cmd' ? 'Access is denied.' : msg('Permission denied')); return; }
    delete par.dir.children[par.name];
  }

  function preserveRoot(args, x) {
    var o = H.split(args, false);
    if (o.rest.some(function (t) { return t === '/' || t === '/*' || /^[a-z]:\\?\*?$/i.test(t); }) && /r/i.test(o.short)) {
      if (!o.long['no-preserve-root']) {
        x.err("rm: it is dangerous to operate recursively on '/'");
        x.err('rm: use --no-preserve-root to override this failsafe');
      } else {
        x.err('rm: nice try. This sandbox protects itself — and real systems have backups, right?');
      }
      return true;
    }
    return false;
  }

  function psRemove(args, x) {
    args = args.slice();
    var rec = H.sw(args, ['-recurse', '-r']), force = H.sw(args, ['-force']);
    var p = H.take(args, ['-path', '-literalpath']);
    var list = p ? [p] : args.filter(function (v) { return v.charAt(0) !== '-'; });
    if (!list.length) { x.err('Remove-Item: missing -Path'); return; }
    list.forEach(function (t) { removePath(t, x, rec, force, 'ps'); });
  }

  cmd({
    name: 'rm', os: 'linux', cat: 'Files & folders', desc: 'remove files or folders',
    usage: 'rm [-r] [-f] <path>...', ex: ['rm notes.txt', 'rm -r old-folder', 'rm -rf /   (try it — it is safe here)'],
    see: { cmd: 'del / rd /s', ps: 'Remove-Item' }, note: 'Linux has no recycle bin. rm is forever — double-check before pressing Enter.',
    run: function (args, x) {
      if (x.mode === 'ps') return psRemove(args, x);
      if (preserveRoot(args, x)) return;
      var o = H.split(args, false);
      if (!o.rest.length) { x.err('rm: missing operand'); return; }
      o.rest.forEach(function (p) { removePath(p, x, /r/i.test(o.short), /f/.test(o.short), 'unix'); });
    }
  });

  cmd({
    name: 'del', alias: ['erase'], ci: true, os: 'win', cat: 'Files & folders', desc: 'delete files (Windows)',
    usage: 'del <file>... [/q] [/f]', ex: ['del notes.txt', 'del *.log'], see: { linux: 'rm', ps: 'Remove-Item' },
    run: function (args, x) {
      var o = H.split(args, true);
      if (!o.rest.length) { x.err('The syntax of the command is incorrect.'); return; }
      o.rest.forEach(function (p) { removePath(p, x, false, false, 'cmd'); });
    }
  });

  cmd({
    name: 'Remove-Item', alias: ['ri'], ci: true, os: 'ps', cat: 'Files & folders', desc: 'delete files or folders (PowerShell)',
    usage: 'Remove-Item [-Path] <path> [-Recurse] [-Force]', ex: ['Remove-Item notes.txt', 'Remove-Item demo -Recurse'], see: { linux: 'rm -r', cmd: 'del / rd /s' },
    run: psRemove
  });

  cmd({
    name: 'rmdir', alias: ['rd'], ci: true, os: 'all', cat: 'Files & folders', desc: 'remove folders',
    usage: 'rmdir <folder>   ·   rd /s /q <folder>', ex: ['rmdir empty-folder', 'rd /s /q old'], see: { linux: 'rmdir / rm -r', cmd: 'rd /s', ps: 'Remove-Item -Recurse' },
    run: function (args, x) {
      var o = H.split(args, true), rec = !!o.win.s;
      if (!o.rest.length) { x.err(x.mode === 'cmd' ? 'The syntax of the command is incorrect.' : 'rmdir: missing operand'); return; }
      o.rest.forEach(function (p) {
        var r = fs.get(p);
        if (!r) { x.err(x.mode === 'cmd' ? 'The system cannot find the file specified.' : "rmdir: failed to remove '" + p + "': No such file or directory"); return; }
        if (r.node.type !== 'dir') { x.err(x.mode === 'cmd' ? 'The directory name is invalid.' : "rmdir: failed to remove '" + p + "': Not a directory"); return; }
        if (!rec && Object.keys(r.node.children).length) { x.err(x.mode === 'cmd' ? 'The directory is not empty.' : "rmdir: failed to remove '" + p + "': Directory not empty"); return; }
        removePath(p, x, true, false, x.mode === 'cmd' ? 'cmd' : 'unix');
      });
    }
  });

  function copyMove(args, x, move, style) {
    var o = H.split(args, style === 'cmd');
    var rec = /r/i.test(o.short) || style !== 'unix' || move;
    var label = style === 'unix' ? (move ? 'mv' : 'cp') : style === 'ps' ? (move ? 'Move-Item' : 'Copy-Item') : (move ? 'move' : 'copy');
    if (o.rest.length < 2) { x.err(style === 'cmd' ? 'The syntax of the command is incorrect.' : label + ': missing destination file operand after \'' + (o.rest[0] || '') + "'"); return; }
    var dest = o.rest.pop(), dr = fs.get(dest), destIsDir = dr && dr.node.type === 'dir';
    if (o.rest.length > 1 && !destIsDir) { x.err(label + ": target '" + dest + "' is not a directory"); return; }
    var count = 0;
    o.rest.forEach(function (src) {
      var sr = fs.get(src);
      if (!sr) { x.err(style === 'cmd' ? 'The system cannot find the file specified.' : label + ": cannot stat '" + src + "': No such file or directory"); return; }
      if (!sr.parts.length) { x.err(label + ': cannot ' + (move ? 'move' : 'copy') + ' the root folder'); return; }
      if (sr.node.type === 'dir' && !rec) { x.err(label + ": -r not specified; omitting directory '" + src + "'"); return; }
      var target = destIsDir ? fs.abs(dr.parts.concat(H.base(sr.parts))) : dest;
      var par = fs.parent(target);
      if (!par) { x.err(label + ": cannot create '" + dest + "': No such file or directory"); return; }
      if (sr.node.type === 'dir' && fs.contains(sr.parts, par.parts)) { x.err(label + ": cannot " + (move ? 'move' : 'copy') + " a directory, '" + src + "', into itself"); return; }
      if (move && fs.contains(sr.parts, S.cwd)) { x.err(label + ": cannot move '" + src + "': you are inside it (cd out first)"); return; }
      if (!fs.canWrite(par.parts) || (move && !fs.canWrite(sr.parts.slice(0, -1).concat('x')))) { x.err(style === 'cmd' ? 'Access is denied.' : label + ": cannot create '" + dest + "': Permission denied"); return; }
      var existing = par.dir.children[par.name];
      if (existing && existing.type === 'dir' && sr.node.type !== 'dir') { x.err(label + ": cannot overwrite directory '" + dest + "' with non-directory"); return; }
      par.dir.children[par.name] = move ? sr.node : fs.clone(sr.node);
      if (move) {
        var sp = fs.walkTo(sr.parts.slice(0, -1));
        if (sp && !(sp.node === par.dir && H.base(sr.parts) === par.name)) delete sp.node.children[H.base(sr.parts)];
      }
      count++;
    });
    if (style === 'cmd' && count) x.out(u.lpad(count, 9) + ' file(s) ' + (move ? 'moved' : 'copied') + '.');
  }

  cmd({
    name: 'cp', os: 'linux', cat: 'Files & folders', desc: 'copy files and folders', usage: 'cp [-r] <source>... <destination>',
    ex: ['cp about.txt about-backup.txt', 'cp -r notes /tmp/'], see: { cmd: 'copy / xcopy', ps: 'Copy-Item' },
    run: function (args, x) { copyMove(args, x, false, x.mode === 'ps' ? 'ps' : 'unix'); }
  });
  cmd({
    name: 'mv', os: 'linux', cat: 'Files & folders', desc: 'move or rename files and folders', usage: 'mv <source>... <destination>',
    ex: ['mv notes.txt old-notes.txt', 'mv draft.txt projects/'], see: { cmd: 'move / ren', ps: 'Move-Item / Rename-Item' },
    run: function (args, x) { copyMove(args, x, true, x.mode === 'ps' ? 'ps' : 'unix'); }
  });
  cmd({
    name: 'copy', alias: ['xcopy', 'robocopy'], ci: true, os: 'win', cat: 'Files & folders', desc: 'copy files (Windows)', usage: 'copy <source> <destination>',
    ex: ['copy about.txt backup.txt'], see: { linux: 'cp', ps: 'Copy-Item' },
    run: function (args, x) { copyMove(args, x, false, 'cmd'); }
  });
  cmd({
    name: 'move', ci: true, os: 'win', cat: 'Files & folders', desc: 'move files (Windows)', usage: 'move <source> <destination>',
    ex: ['move notes.txt projects'], see: { linux: 'mv', ps: 'Move-Item' },
    run: function (args, x) { copyMove(args, x, true, 'cmd'); }
  });
  cmd({
    name: 'ren', alias: ['rename', 'Rename-Item', 'rni'], ci: true, os: 'win', cat: 'Files & folders', desc: 'rename a file or folder',
    usage: 'ren <old> <newname>', ex: ['ren notes.txt ideas.txt', 'Rename-Item ideas.txt notes.txt'], see: { linux: 'mv', ps: 'Rename-Item' },
    run: function (args, x) {
      args = args.slice();
      var p = H.take(args, ['-path']) || args.shift(), n = H.take(args, ['-newname']) || args.shift();
      if (!p || !n) { x.err('The syntax of the command is incorrect.'); return; }
      if (/[\/\\]/.test(n)) { x.err('The syntax of the command is incorrect. (new name must not contain a path)'); return; }
      var r = fs.get(p);
      if (!r) { x.err('The system cannot find the file specified.'); return; }
      var dir = fs.abs(r.parts.slice(0, -1));
      if (fs.get(dir + '/' + n)) { x.err('A duplicate file name exists, or the file cannot be found.'); return; }
      copyMove([p, dir + '/' + n], x, true, 'ps');
    }
  });
  cmd({ name: 'Copy-Item', alias: ['cpi'], ci: true, os: 'ps', cat: 'Files & folders', desc: 'copy items (PowerShell)', usage: 'Copy-Item <source> <destination> [-Recurse]', ex: ['Copy-Item about.txt backup.txt', 'Copy-Item notes /tmp -Recurse'], see: { linux: 'cp -r', cmd: 'copy' },
    run: function (args, x) { args = args.slice(); H.sw(args, ['-recurse', '-force']); var p = H.take(args, ['-path']), d = H.take(args, ['-destination']); copyMove([p || args[0], d || args[p ? 0 : 1]].filter(Boolean), x, false, 'ps'); } });
  cmd({ name: 'Move-Item', alias: ['mi'], ci: true, os: 'ps', cat: 'Files & folders', desc: 'move items (PowerShell)', usage: 'Move-Item <source> <destination>', ex: ['Move-Item draft.txt projects'], see: { linux: 'mv', cmd: 'move' },
    run: function (args, x) { args = args.slice(); H.sw(args, ['-force']); var p = H.take(args, ['-path']), d = H.take(args, ['-destination']); copyMove([p || args[0], d || args[p ? 0 : 1]].filter(Boolean), x, true, 'ps'); } });

  function treeUnix(x, node, prefix, opts, counts) {
    var names = fs.list(node, opts.all).filter(function (n) { return !opts.dirs || node.children[n].type === 'dir'; });
    names.forEach(function (n, i) {
      var c = node.children[n], last = i === names.length - 1;
      x.out([s(prefix + (last ? '└── ' : '├── ')), s(n, H.nodeCls(c))]);
      if (c.type === 'dir') { counts.d++; treeUnix(x, c, prefix + (last ? '    ' : '│   '), opts, counts); } else counts.f++;
    });
  }
  function treeWin(x, node, prefix, files) {
    var names = fs.list(node, true);
    var dirs = names.filter(function (n) { return node.children[n].type === 'dir'; });
    if (files) {
      var fl = names.filter(function (n) { return node.children[n].type !== 'dir'; });
      fl.forEach(function (n) { x.out(prefix + (dirs.length ? '│   ' : '    ') + n); });
      if (fl.length) x.out(prefix + (dirs.length ? '│' : ''));
    }
    dirs.forEach(function (n, i) {
      var last = i === dirs.length - 1;
      x.out([s(prefix + (last ? '└───' : '├───')), s(n, 'dir')]);
      treeWin(x, node.children[n], prefix + (last ? '    ' : '│   '), files);
    });
  }
  cmd({
    name: 'tree', ci: true, os: 'all', cat: 'Files & folders', desc: 'show folders as a tree',
    usage: 'tree [path] [-a] [-d]   ·   tree [path] /f', ex: ['tree', 'tree notes', 'tree /f'], see: { linux: 'tree', cmd: 'tree /f', ps: 'tree /f' },
    run: function (args, x) {
      var o = H.split(args, true), r = fs.get(o.rest[0] || '.');
      if (!r || r.node.type !== 'dir') { x.err(x.win ? 'Invalid path - ' + (o.rest[0] || '') : (o.rest[0] || '.') + ' [error opening dir]'); return; }
      if (x.win) {
        x.out('Folder PATH listing');
        x.out('Volume serial number is 4E1A-9C2F');
        x.out(fs.display(r.parts, true).toUpperCase());
        treeWin(x, r.node, '', !!o.win.f);
        return;
      }
      var counts = { d: 0, f: 0 };
      x.out(s(o.rest[0] || '.', 'dir'));
      treeUnix(x, r.node, '', { all: /a/.test(o.short), dirs: /d/.test(o.short) }, counts);
      x.out('');
      x.out(counts.d + ' director' + (counts.d === 1 ? 'y' : 'ies') + (/d/.test(o.short) ? '' : ', ' + counts.f + ' file' + (counts.f === 1 ? '' : 's')));
    }
  });

  function walk(node, parts, fn) {
    fn(node, parts);
    if (node.type === 'dir') Object.keys(node.children).sort().forEach(function (k) { walk(node.children[k], parts.concat(k), fn); });
  }
  H.walk = walk;

  function winFind(args, x) {
    var o = H.split(args, true);
    var needle = o.rest.shift();
    if (!needle) { x.err('FIND: Parameter format not correct'); return; }
    var ci = !!o.win.i, num = !!o.win.n, cnt = !!o.win.c, inv = !!o.win.v;
    var test = function (l) { var hit = ci ? l.toLowerCase().indexOf(needle.toLowerCase()) !== -1 : l.indexOf(needle) !== -1; return inv ? !hit : hit; };
    var sources = o.rest.length ? o.rest.map(function (f) { return { name: f, lines: x.input([f], 'FIND') }; }) : [{ name: null, lines: x.input([]) }];
    var any = false;
    sources.forEach(function (src) {
      var hits = [];
      src.lines.forEach(function (l, i) { if (test(l)) hits.push((num ? '[' + (i + 1) + ']' : '') + l); });
      if (hits.length) any = true;
      if (src.name !== null) { x.out(''); x.out('---------- ' + src.name.toUpperCase() + (cnt ? ': ' + hits.length : '')); }
      else if (cnt) x.out(String(hits.length));
      if (!cnt) hits.forEach(function (h) { x.out(h); });
    });
    if (!any) S.status = 1;
  }

  cmd({
    name: 'find', ci: true, os: 'all', cat: 'Files & folders', desc: 'find files by name (Linux) — or search text in files (Windows FIND)',
    usage: 'find [path] [-name pattern] [-iname pattern] [-type f|d] [-maxdepth n]   ·   CMD: find "text" file',
    ex: ['find . -name "*.txt"', 'find / -type d -name log', 'find -iname readme*'], see: { cmd: 'dir /s /b *.txt', ps: 'Get-ChildItem -Recurse -Filter *.txt' },
    note: 'In cmd/PowerShell mode, find behaves like the Windows FIND command and searches text instead.',
    run: function (args, x) {
      if (x.win) return winFind(args, x);
      args = args.slice();
      var name = H.take(args, ['-name']), iname = H.take(args, ['-iname']), type = H.take(args, ['-type']), maxd = H.take(args, ['-maxdepth']);
      var paths = args.filter(function (v) { return v.charAt(0) !== '-'; });
      if (!paths.length) paths = ['.'];
      var pat = name || iname;
      var re = pat ? new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', iname ? 'i' : '') : null;
      paths.forEach(function (p) {
        var r = fs.get(p);
        if (!r) { x.err("find: '" + p + "': No such file or directory"); return; }
        walk(r.node, [], function (n, rel) {
          if (maxd !== null && rel.length > parseInt(maxd, 10)) return;
          if (type === 'f' && n.type !== 'file') return;
          if (type === 'd' && n.type !== 'dir') return;
          if (re && !re.test(rel.length ? rel[rel.length - 1] : H.base(r.parts))) return;
          var shown = rel.length ? (p === '/' ? '' : p.replace(/\/$/, '')) + '/' + rel.join('/') : p;
          x.out(s(shown, H.nodeCls(n)));
        });
      });
    }
  });

  cmd({
    name: 'file', os: 'linux', cat: 'Files & folders', desc: 'guess what kind of file something is', usage: 'file <path>...',
    ex: ['file README.md', 'file scripts/backup.sh', 'file /usr/bin/ls'],
    run: function (args, x) {
      if (!args.length) { x.err('Usage: file <path>...'); return; }
      args.forEach(function (p) {
        var r = fs.get(p), t;
        if (!r) t = "cannot open `" + p + "' (No such file or directory)";
        else if (r.node.type === 'dir') t = 'directory';
        else if (r.node.content === '') t = 'empty';
        else if (r.node.content.indexOf('\u007fELF') === 0) t = 'ELF 64-bit LSB pie executable, x86-64, dynamically linked, stripped';
        else if (/^#!.*\b(bash|sh)\b/.test(r.node.content)) t = 'Bourne-Again shell script, ASCII text executable';
        else if (/[^\x00-\x7f]/.test(r.node.content)) t = 'UTF-8 Unicode text';
        else t = 'ASCII text';
        x.out(p + ': ' + t);
      });
    }
  });

  cmd({
    name: 'stat', os: 'linux', cat: 'Files & folders', desc: 'show detailed file information', usage: 'stat <path>', ex: ['stat README.md'],
    see: { ps: 'Get-Item file | Format-List' },
    run: function (args, x) {
      if (!args.length) { x.err('stat: missing operand'); return; }
      args.forEach(function (p) {
        var r = fs.get(p);
        if (!r) { x.err("stat: cannot statx '" + p + "': No such file or directory"); return; }
        var n = r.node, size = fs.size(n), oct = n.perm.slice(1).match(/.../g).map(function (g) { return (g[0] !== '-' ? 4 : 0) + (g[1] !== '-' ? 2 : 0) + (g[2] !== '-' ? 1 : 0); }).join('');
        var own = fs.owner(r.parts), id = own === 'root' ? 0 : 1000, d = new Date(n.mtime);
        var stamp = u.isoDate(n.mtime) + ' ' + u.hms(n.mtime) + '.000000000 ' + (d.getTimezoneOffset() <= 0 ? '+' : '-') + u.lpad(Math.abs(d.getTimezoneOffset() / 60) * 100, 4, '0');
        x.out('  File: ' + p);
        x.out('  Size: ' + u.pad(size, 10) + 'Blocks: ' + u.pad(Math.ceil(size / 512), 10) + 'IO Block: 4096   ' + (n.type === 'dir' ? 'directory' : 'regular file'));
        x.out('Device: 259,2   Inode: ' + u.pad(100000 + u.hash(fs.abs(r.parts)) % 900000, 10) + 'Links: 1');
        x.out('Access: (0' + oct + '/' + n.perm + ')  Uid: (' + u.lpad(id, 5) + '/' + u.lpad(own, 8) + ')   Gid: (' + u.lpad(id, 5) + '/' + u.lpad(own, 8) + ')');
        x.out('Modify: ' + stamp);
      });
    }
  });

  function chmodPerm(perm, mode) {
    var bits = perm.slice(1).split('');
    if (/^[0-7]{3,4}$/.test(mode)) {
      return perm.charAt(0) + mode.slice(-3).split('').map(function (d) { d = +d; return (d & 4 ? 'r' : '-') + (d & 2 ? 'w' : '-') + (d & 1 ? 'x' : '-'); }).join('');
    }
    var ok = true;
    mode.split(',').forEach(function (cl) {
      var m = /^([ugoa]*)([+\-=])([rwx]*)$/.exec(cl);
      if (!m) { ok = false; return; }
      var who = m[1] || 'a';
      if (who.indexOf('a') !== -1) who = 'ugo';
      who.split('').forEach(function (w) {
        var off = { u: 0, g: 3, o: 6 }[w];
        ['r', 'w', 'x'].forEach(function (pch, i) {
          var has = m[3].indexOf(pch) !== -1;
          if (m[2] === '+' && has) bits[off + i] = pch;
          if (m[2] === '-' && has) bits[off + i] = '-';
          if (m[2] === '=') bits[off + i] = has ? pch : '-';
        });
      });
    });
    return ok ? perm.charAt(0) + bits.join('') : null;
  }
  cmd({
    name: 'chmod', os: 'linux', cat: 'Files & folders', desc: 'change file permissions (read / write / execute)',
    usage: 'chmod [-R] <mode> <path>...', ex: ['chmod +x scripts/backup.sh', 'chmod 644 notes.txt', 'chmod u=rwx,go=rx script.sh'],
    see: { cmd: 'icacls', ps: 'Set-Acl' }, note: 'Numbers: 4 = read, 2 = write, 1 = execute. 755 = owner rwx, group r-x, others r-x.',
    run: function (args, x) {
      var o = H.split(args.filter(function (v) { return !/^[+-][rwx]+$/.test(v); }), false);
      var sym = args.filter(function (v) { return /^[+-][rwx]+$/.test(v); });
      var mode = sym[0] || o.rest.shift();
      if (!mode || !o.rest.length) { x.err("chmod: missing operand"); return; }
      o.rest.forEach(function (p) {
        var r = fs.get(p);
        if (!r) { x.err("chmod: cannot access '" + p + "': No such file or directory"); return; }
        if (!fs.canWrite(r.parts)) { x.err("chmod: changing permissions of '" + p + "': Operation not permitted"); return; }
        var apply = function (n) {
          var np = chmodPerm(n.perm, mode);
          if (np === null) throw new Error("invalid mode: '" + mode + "'");
          n.perm = np;
        };
        if (/R/.test(o.short)) walk(r.node, [], apply); else apply(r.node);
      });
    }
  });

  cmd({
    name: 'chown', os: 'linux', cat: 'Files & folders', desc: 'change file owner', usage: 'chown <user>[:group] <path>', ex: ['sudo chown ' + C.user + ' notes.txt'],
    see: { cmd: 'takeown', ps: 'Set-Acl' },
    run: function (args, x) {
      if (args.length < 2) { x.err('chown: missing operand'); return; }
      var p = args[args.length - 1];
      if (!fs.get(p)) { x.err("chown: cannot access '" + p + "': No such file or directory"); return; }
      if (!S.root) x.err("chown: changing ownership of '" + p + "': Operation not permitted");
    }
  });

  cmd({
    name: 'du', os: 'linux', cat: 'Files & folders', desc: 'show how much space folders use', usage: 'du [-s] [-h] [path]', ex: ['du -sh ~', 'du -h notes'],
    see: { ps: '(Get-ChildItem -Recurse | Measure-Object Length -Sum).Sum' },
    run: function (args, x) {
      var o = H.split(args, false), p = o.rest[0] || '.', r = fs.get(p);
      if (!r) { x.err("du: cannot access '" + p + "': No such file or directory"); return; }
      var fmt = function (b) { return /h/.test(o.short) ? u.human(b) : String(Math.ceil(b / 1024)); };
      if (/s/.test(o.short) || r.node.type === 'file') { x.out(u.pad(fmt(fs.total(r.node)), 8) + p); return; }
      var rows = [];
      (function rec(n, rel) {
        Object.keys(n.children).sort().forEach(function (k) { if (n.children[k].type === 'dir') rec(n.children[k], rel.concat(k)); });
        rows.push(u.pad(fmt(fs.total(n)), 8) + (rel.length ? p.replace(/\/$/, '') + '/' + rel.join('/') : p));
      }(r.node, []));
      rows.forEach(function (l) { x.out(l); });
    }
  });

  cmd({
    name: 'attrib', ci: true, os: 'win', cat: 'Files & folders', desc: 'show file attributes (Windows)', usage: 'attrib [path]', ex: ['attrib'],
    see: { linux: 'ls -l / lsattr', ps: 'Get-ItemProperty' },
    run: function (args, x) {
      var r = fs.get(args[0] || '.');
      if (!r) { x.err('File not found - ' + args[0]); return; }
      var items = r.node.type === 'dir' ? fs.list(r.node, true).filter(function (n) { return r.node.children[n].type === 'file'; }).map(function (n) { return r.parts.concat(n); }) : [r.parts];
      items.forEach(function (pp) { x.out(u.pad('A' + (H.base(pp).charAt(0) === '.' ? '    H' : ''), 19) + fs.display(pp, true)); });
    }
  });

  cmd({
    name: 'nano', alias: ['vim', 'vi', 'emacs', 'notepad', 'code', 'edit', 'pico'], ci: true, os: 'all', cat: 'Files & folders',
    desc: 'text editors (not available in the browser — use echo instead)', usage: 'nano <file>',
    ex: ['echo "my note" > note.txt', 'echo "another line" >> note.txt', 'cat note.txt'],
    run: function (args, x) {
      if (/^vim?$/.test(x.name)) x.out(s('Good news: you can never get stuck in vim here. (The real way out is :q!)', 'dim'));
      x.out(x.name + ": full-screen editors don't run in this browser terminal.");
      x.out(['Write files with redirection instead:  ', s('echo "text" > ' + (args[0] || 'file.txt'), 'acc'), '  (', s('>>', 'acc'), ' appends)']);
    }
  });

  /* ===================================================================
     TEXT & SEARCH
     =================================================================== */
  function catRun(args, x) {
    var o = H.split(args, false), files = o.rest;
    if (!files.length && !x.stdin) {
      x.err(x.name + ": reading from the keyboard isn't supported here — give it a file, e.g. " + x.name + ' README.md');
      return;
    }
    var lines = x.input(files, x.name), n = /n/.test(o.short);
    lines.forEach(function (l, i) { x.out(n ? u.lpad(i + 1, 6) + '  ' + l : l); });
  }
  cmd({
    name: 'cat', alias: ['Get-Content', 'gc', 'more', 'less'], ci: true, os: 'linux', cat: 'Text & search', desc: 'print files',
    usage: 'cat [-n] <file>...', ex: ['cat README.md', 'cat -n scripts/backup.sh', 'cat notes/equivalents.txt'],
    see: { cmd: 'type', ps: 'Get-Content' }, run: catRun
  });

  cmd({
    name: 'type', ci: true, os: 'all', cat: 'Text & search', desc: 'CMD/PowerShell: print a file · bash: tell what kind of command a name is',
    usage: 'type <file>   ·   (bash) type <command>', ex: ['type README.md', 'type ls', 'type ll'], see: { linux: 'cat / type', ps: 'Get-Content' },
    run: function (args, x) {
      if (x.win) {
        if (!args.length) { x.err('The syntax of the command is incorrect.'); return; }
        var lines = [];
        args.forEach(function (f) {
          var r = fs.get(f);
          if (!r || r.node.type !== 'file') { x.err('The system cannot find the file specified.'); return; }
          lines.push.apply(lines, H.lines(r.node.content));
        });
        lines.forEach(function (l) { x.out(l); });
        return;
      }
      args.forEach(function (n) {
        if (S.aliases[n]) x.out(n + " is aliased to `" + S.aliases[n] + "'");
        else if (/^(cd|echo|export|alias|unalias|history|type|source|set|unset|exit|pwd|printf)$/.test(n)) x.out(n + ' is a shell builtin');
        else if (NL.find(n)) x.out(n + ' is /usr/bin/' + n);
        else x.err('bash: type: ' + n + ': not found');
      });
    }
  });

  function numArg(args, def) {
    var n = def, rest = [];
    for (var i = 0; i < args.length; i++) {
      var v = args[i];
      if ((v === '-n' || v.toLowerCase() === '-totalcount' || v.toLowerCase() === '-tail' || v.toLowerCase() === '-first' || v.toLowerCase() === '-last') && args[i + 1]) { n = parseInt(args[++i], 10); continue; }
      var m = /^-n?(\d+)$/.exec(v) || /^--lines=(\d+)$/.exec(v);
      if (m) { n = parseInt(m[1], 10); continue; }
      rest.push(v);
    }
    return { n: isNaN(n) ? def : n, rest: rest };
  }
  cmd({
    name: 'head', os: 'linux', cat: 'Text & search', desc: 'show the first lines', usage: 'head [-n N] [file]...', ex: ['head -n 5 README.md', 'ls /usr/bin | head -3'],
    see: { ps: 'Get-Content file -TotalCount N' },
    run: function (args, x) { var o = numArg(args, 10); x.input(o.rest).slice(0, o.n).forEach(function (l) { x.out(l); }); }
  });
  cmd({
    name: 'tail', os: 'linux', cat: 'Text & search', desc: 'show the last lines', usage: 'tail [-n N] [file]...', ex: ['tail -n 3 /var/log/auth.log', 'tail /var/log/syslog'],
    see: { ps: 'Get-Content file -Tail N' },
    run: function (args, x) { var o = numArg(args, 10); var l = x.input(o.rest); l.slice(Math.max(0, l.length - o.n)).forEach(function (v) { x.out(v); }); }
  });

  cmd({
    name: 'wc', os: 'linux', cat: 'Text & search', desc: 'count lines, words and bytes', usage: 'wc [-l] [-w] [-c] [file]...',
    ex: ['wc README.md', 'wc -l /var/log/auth.log', 'grep Failed /var/log/auth.log | wc -l'], see: { ps: 'Measure-Object -Line -Word -Character' },
    run: function (args, x) {
      var o = H.split(args, false), sel = o.short.replace(/[^lwc]/g, '') || 'lwc';
      var rows = [], tot = [0, 0, 0];
      var count = function (lines, name) {
        var text = lines.length ? lines.join('\n') + '\n' : '';
        var c = [lines.length, text.split(/\s+/).filter(Boolean).length, u.bytes(text)];
        tot = tot.map(function (t, i) { return t + c[i]; });
        rows.push({ c: c, name: name });
      };
      if (o.rest.length) o.rest.forEach(function (f) { count(x.input([f]), f); });
      else count(x.input([]), '');
      if (rows.length > 1) rows.push({ c: tot, name: 'total' });
      var w = Math.max.apply(null, rows.map(function (r) { return Math.max.apply(null, r.c.map(function (v) { return String(v).length; })); }));
      if (sel.length === 1 && !o.rest.length) w = 0;
      rows.forEach(function (r) {
        var parts = [];
        if (sel.indexOf('l') !== -1) parts.push(u.lpad(r.c[0], w));
        if (sel.indexOf('w') !== -1) parts.push(u.lpad(r.c[1], w));
        if (sel.indexOf('c') !== -1) parts.push(u.lpad(r.c[2], w));
        x.out(parts.join(' ') + (r.name ? ' ' + r.name : ''));
      });
    }
  });

  function highlight(line, re) {
    var segs = [], last = 0, m;
    re.lastIndex = 0;
    while ((m = re.exec(line)) !== null) {
      if (m[0] === '') { re.lastIndex++; continue; }
      if (m.index > last) segs.push(s(line.slice(last, m.index)));
      segs.push(s(m[0], 'match'));
      last = m.index + m[0].length;
    }
    if (last < line.length) segs.push(s(line.slice(last)));
    return segs;
  }
  function mkRe(pat, flags, literal) {
    if (!literal) { try { return new RegExp(pat, flags); } catch (e) { /* fall back to literal */ } }
    return new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
  }
  H.highlight = highlight; H.mkRe = mkRe;

  cmd({
    name: 'grep', alias: ['egrep'], os: 'linux', cat: 'Text & search', desc: 'search text for a pattern (regex)',
    usage: 'grep [-i] [-n] [-v] [-c] [-o] [-l] [-r] [-F] PATTERN [file...]',
    ex: ['grep -in linux notes/linux-cheatsheet.txt', 'grep Failed /var/log/auth.log', 'grep -c Ban /var/log/auth.log', 'grep -r cheatsheet ~', 'ls /usr/bin | grep ^s'],
    see: { cmd: 'findstr', ps: 'Select-String' },
    run: function (args, x) {
      var o = H.split(args, false), pat = o.rest.shift();
      if (pat === undefined) { x.err('Usage: grep [OPTION]... PATTERNS [FILE]...'); S.status = 2; return; }
      var re = mkRe(pat, /i/.test(o.short) ? 'gi' : 'g', /F/.test(o.short)), inv = /v/.test(o.short), num = /n/.test(o.short), cnt = /c/.test(o.short), lonly = /l/.test(o.short);
      var sources = [];
      if (/r/i.test(o.short)) {
        (o.rest.length ? o.rest : ['.']).forEach(function (p) {
          var r = fs.get(p);
          if (!r) { x.err('grep: ' + p + ': No such file or directory'); return; }
          walk(r.node, [], function (n, rel) { if (n.type === 'file') sources.push({ name: (p === '.' ? '' : p.replace(/\/$/, '') + '/') + rel.join('/') || p, lines: H.lines(n.content) }); });
        });
      } else if (o.rest.length) o.rest.forEach(function (f) { var r = fs.get(f); if (r && r.node.type === 'dir') { x.err('grep: ' + f + ': Is a directory'); return; } sources.push({ name: f, lines: x.input([f], 'grep') }); });
      else sources.push({ name: null, lines: x.input([]) });
      var multi = sources.length > 1 || /r/i.test(o.short), found = 0;
      sources.forEach(function (src) {
        var c = 0;
        src.lines.forEach(function (l, i) {
          re.lastIndex = 0;
          var hit = re.test(l);
          if (hit === inv) return;
          c++; found++;
          if (cnt || lonly) return;
          if (/o/.test(o.short) && !inv) {
            var m2, pre = (multi && src.name ? src.name + ':' : '') + (num ? (i + 1) + ':' : '');
            re.lastIndex = 0;
            while ((m2 = re.exec(l)) !== null) { if (m2[0] === '') { re.lastIndex++; continue; } x.out([s(pre, 'p-path'), s(m2[0], 'match')]); }
            return;
          }
          var segs = [];
          if (multi && src.name) segs.push(s(src.name, 'p-path'), s(':', 'dim'));
          if (num) segs.push(s(String(i + 1), 'ok'), s(':', 'dim'));
          x.out(segs.concat(inv ? [s(l)] : highlight(l, re)));
        });
        if (cnt) x.out((multi && src.name ? src.name + ':' : '') + c);
        if (lonly && c) x.out(s(src.name || '(standard input)', 'p-path'));
      });
      if (!found) S.status = 1;
    }
  });

  cmd({
    name: 'findstr', ci: true, os: 'win', cat: 'Text & search', desc: 'search for text in files (Windows)',
    usage: 'findstr [/i] [/n] [/v] [/c:"exact text"] words [file...]', ex: ['findstr /i linux notes\\linux-cheatsheet.txt', 'findstr /n Ban C:\\var\\log\\auth.log', 'tasklist | findstr node'],
    see: { linux: 'grep', ps: 'Select-String' },
    run: function (args, x) {
      var o = H.split(args, true);
      var words = typeof o.win.c === 'string' ? [o.win.c] : (o.rest.shift() || '').split(/\s+/).filter(Boolean);
      if (!words.length) { x.err('FINDSTR: Bad command line'); return; }
      var re = o.win.r ? mkRe(words.join('|'), o.win.i ? 'gi' : 'g') : new RegExp(words.map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|'), o.win.i ? 'gi' : 'g');
      var sources = o.rest.length ? o.rest.map(function (f) { return { name: f, lines: x.input([f], 'FINDSTR') }; }) : [{ name: null, lines: x.input([]) }];
      var any = false;
      sources.forEach(function (src) {
        src.lines.forEach(function (l, i) {
          re.lastIndex = 0;
          var hit = re.test(l);
          if (hit === !!o.win.v) return;
          any = true;
          var segs = [];
          if (sources.length > 1) segs.push(s(src.name + ':', 'p-path'));
          if (o.win.n) segs.push(s((i + 1) + ':', 'ok'));
          x.out(segs.concat(o.win.v ? [s(l)] : highlight(l, re)));
        });
      });
      if (!any) S.status = 1;
    }
  });

  cmd({
    name: 'Select-String', alias: ['sls'], ci: true, os: 'ps', cat: 'Text & search', desc: 'search text with regex (PowerShell)',
    usage: 'Select-String [-Pattern] <regex> [[-Path] <file>] [-CaseSensitive] [-NotMatch] [-SimpleMatch]',
    ex: ['Select-String -Pattern Failed -Path /var/log/auth.log', 'Get-Process | Select-String node', 'sls cheatsheet README.md'],
    see: { linux: 'grep', cmd: 'findstr' },
    run: function (args, x) {
      args = args.slice();
      var cs = H.sw(args, ['-casesensitive']), nm = H.sw(args, ['-notmatch']), sm = H.sw(args, ['-simplematch']);
      var pat = H.take(args, ['-pattern']), path = H.take(args, ['-path']);
      if (pat === null) pat = args.shift();
      if (path === null) path = args.shift();
      if (!pat) { x.err('Select-String: missing -Pattern'); return; }
      var re = mkRe(pat, cs ? 'g' : 'gi', sm);
      var lines = path ? x.input([path], 'Select-String') : x.input([]);
      var name = path ? H.base(fs.parse(path)) : null, any = false;
      lines.forEach(function (l, i) {
        re.lastIndex = 0;
        if (re.test(l) === nm) return;
        any = true;
        x.out((name ? [s(name + ':' + (i + 1) + ':', 'p-path')] : []).concat(nm ? [s(l)] : highlight(l, re)));
      });
      if (!any) S.status = 1;
    }
  });

  cmd({
    name: 'sort', ci: true, os: 'all', cat: 'Text & search', desc: 'sort lines', usage: 'sort [-r] [-n] [-u] [-f] [file]   ·   sort /r',
    ex: ['sort skills.txt', 'ls /usr/bin | sort -r | head'], see: { linux: 'sort', cmd: 'sort', ps: 'Sort-Object' },
    run: function (args, x) {
      var o = H.split(args, true), lines = x.input(o.rest), num = /n/.test(o.short), f = /f/.test(o.short) || x.win;
      lines.sort(function (p, q) {
        if (num) return (parseFloat(p) || 0) - (parseFloat(q) || 0);
        return f ? p.toLowerCase().localeCompare(q.toLowerCase()) : (p < q ? -1 : p > q ? 1 : 0);
      });
      if (/r/.test(o.short) || o.win.r) lines.reverse();
      if (/u/.test(o.short)) lines = lines.filter(function (l, i) { return i === 0 || l !== lines[i - 1]; });
      lines.forEach(function (l) { x.out(l); });
    }
  });
  cmd({
    name: 'uniq', os: 'linux', cat: 'Text & search', desc: 'remove repeated neighbouring lines', usage: 'uniq [-c] [-d] [file]',
    ex: ["grep -o 'from [0-9.]*' /var/log/auth.log | sort | uniq -c"], see: { ps: 'Get-Unique / Sort-Object -Unique' },
    run: function (args, x) {
      var o = H.split(args, false), lines = x.input(o.rest), groups = [];
      lines.forEach(function (l) { var g = groups[groups.length - 1]; if (g && g.l === l) g.n++; else groups.push({ l: l, n: 1 }); });
      groups.forEach(function (g) {
        if (/d/.test(o.short) && g.n < 2) return;
        x.out(/c/.test(o.short) ? u.lpad(g.n, 7) + ' ' + g.l : g.l);
      });
    }
  });
  cmd({ name: 'rev', os: 'linux', cat: 'Text & search', desc: 'reverse each line', usage: 'rev [file]', ex: ['echo networkluki | rev'],
    run: function (args, x) { x.input(args).forEach(function (l) { x.out(Array.from(l).reverse().join('')); }); } });
  cmd({ name: 'tac', os: 'linux', cat: 'Text & search', desc: 'print lines in reverse order', usage: 'tac [file]', ex: ['tac /var/log/syslog'],
    run: function (args, x) { x.input(args).reverse().forEach(function (l) { x.out(l); }); } });

  cmd({
    name: 'echo', alias: ['Write-Output', 'Write-Host', 'write', 'echo.'], ci: true, os: 'all', cat: 'Text & search', desc: 'print text (and write files with > or >>)',
    usage: 'echo [text]...', ex: ['echo Hello world', 'echo "first line" > note.txt', 'echo "second" >> note.txt', 'echo $HOME', 'echo %USERNAME%'],
    see: { linux: 'echo / printf', cmd: 'echo', ps: 'Write-Output' },
    run: function (args, x) {
      if (x.name.toLowerCase() === 'echo.') { x.out(''); return; }
      if (!args.length && x.mode === 'cmd' && x.name.toLowerCase() === 'echo') { x.out('ECHO is on.'); return; }
      var nl = true, list = args.slice();
      if (list[0] === '-n') { list.shift(); nl = false; }
      if (list[0] === '-e') list.shift();
      var text = list.join(' ').replace(/\\n/g, '\n').replace(/\\t/g, '\t');
      x.out(text);
      if (!nl) { /* nothing extra to do in a line-based terminal */ }
    }
  });

  cmd({
    name: 'printf', os: 'linux', cat: 'Text & search', desc: 'print formatted text', usage: 'printf FORMAT [arguments]...',
    ex: ['printf "%s is %d years old\\n" Tux 33', 'printf "%-10s|\\n" left'],
    run: function (args, x) {
      if (!args.length) { x.err('printf: usage: printf format [arguments]'); return; }
      var fmt = args[0], vals = args.slice(1), out = '', vi = 0;
      do {
        out += fmt.replace(/%(-?)(\d*)([sdf%])|\\n|\\t/g, function (m, left, width, t) {
          if (m === '\\n') return '\n';
          if (m === '\\t') return '\t';
          if (t === '%') return '%';
          var v = vals[vi++];
          v = t === 'd' ? String(parseInt(v, 10) || 0) : t === 'f' ? (parseFloat(v) || 0).toFixed(6) : (v === undefined ? '' : v);
          var w = parseInt(width, 10) || 0;
          return left ? u.pad(v, w) : u.lpad(v, w);
        });
      } while (vi < vals.length && /%[sdf]/.test(fmt));
      out.replace(/\n$/, '').split('\n').forEach(function (l) { x.out(l); });
    }
  });

  function b64enc(text) { var b = new TextEncoder().encode(text), bin = ''; b.forEach(function (c) { bin += String.fromCharCode(c); }); return btoa(bin); }
  function b64dec(text) { var bin = atob(text.replace(/\s+/g, '')), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); return new TextDecoder().decode(arr); }
  cmd({
    name: 'base64', os: 'linux', cat: 'Text & search', desc: 'encode or decode Base64 (encoding — not encryption!)', usage: 'base64 [-d] [file]',
    ex: ['echo hello | base64', 'echo aGVsbG8K | base64 -d'], see: { cmd: 'certutil -encode', ps: '[Convert]::ToBase64String(...)' },
    note: 'Base64 only changes how data looks. Anyone can decode it — never use it to "hide" passwords.',
    run: function (args, x) {
      var o = H.split(args, false), dec = /d/.test(o.short) || o.long.decode;
      var text;
      if (o.rest.length) { var r = fs.get(o.rest[0]); if (!r || r.node.type !== 'file') { x.err('base64: ' + o.rest[0] + ': No such file or directory'); return; } text = r.node.content; }
      else if (x.stdin) text = x.stdin.length ? x.stdin.join('\n') + '\n' : '';
      else { x.err('base64: give me input, e.g.  echo hello | base64'); return; }
      try {
        if (dec) H.lines(b64dec(text)).forEach(function (l) { x.out(l); });
        else { var e = b64enc(text); for (var i = 0; i < e.length; i += 76) x.out(e.slice(i, i + 76)); }
      } catch (err) { x.err('base64: invalid input'); }
    }
  });

  /* safe calculator: no eval */
  function evalMath(src) {
    var str = src.replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/'), i = 0;
    var fns = { sqrt: Math.sqrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, sin: Math.sin, cos: Math.cos, tan: Math.tan, log: Math.log10, ln: Math.log };
    function atom() {
      if (str[i] === '(') { i++; var v = add(); if (str[i] !== ')') throw new Error('missing )'); i++; return v; }
      if (str[i] === '-') { i++; return -pow(); }
      if (str[i] === '+') { i++; return pow(); }
      var f = /^([a-z]+)/.exec(str.slice(i));
      if (f) {
        i += f[1].length;
        if (f[1] === 'pi') return Math.PI;
        if (f[1] === 'e') return Math.E;
        if (!fns[f[1]] || str[i] !== '(') throw new Error('unknown name: ' + f[1]);
        return fns[f[1]](atom());
      }
      var m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(str.slice(i));
      if (!m) throw new Error('syntax error' + (i < str.length ? ' near "' + str.slice(i) + '"' : ''));
      i += m[0].length;
      return parseFloat(m[0]);
    }
    function pow() {
      var b = atom();
      if (str.slice(i, i + 2) === '**') { i += 2; return Math.pow(b, pow()); }
      if (str[i] === '^') { i++; return Math.pow(b, pow()); }
      return b;
    }
    function mul() {
      var v = pow();
      while ((str[i] === '*' && str[i + 1] !== '*') || str[i] === '/' || str[i] === '%') {
        var op = str[i++], r = pow();
        v = op === '*' ? v * r : op === '/' ? v / r : v % r;
      }
      return v;
    }
    function add() {
      var v = mul();
      while (str[i] === '+' || str[i] === '-') { var op = str[i++], r = mul(); v = op === '+' ? v + r : v - r; }
      return v;
    }
    if (!str) throw new Error('nothing to calculate');
    var v = add();
    if (i < str.length) throw new Error('syntax error near "' + str.slice(i) + '"');
    return v;
  }
  function fmtNum(v) { if (!isFinite(v)) return v > 0 ? 'Infinity' : v < 0 ? '-Infinity' : 'NaN'; return Number.isInteger(v) ? String(v) : String(parseFloat(v.toPrecision(12))); }
  H.evalMath = evalMath; H.fmtNum = fmtNum;

  cmd({
    name: 'calc', alias: ['='], os: 'all', cat: 'Text & search', desc: 'calculator: + - * / % ^ ( ) sqrt() pi', usage: 'calc <expression>',
    ex: ['calc 2^10', 'calc (1500*12)/52', 'calc sqrt(2)*pi'], see: { linux: 'bc / expr', ps: '[math]::Sqrt(2)' },
    run: function (args, x) {
      var src = args.join(' ') || (x.stdin || []).join(' ');
      try { x.out(fmtNum(evalMath(src))); } catch (e) { x.err('calc: ' + e.message); }
    }
  });
  cmd({
    name: 'bc', os: 'linux', cat: 'Text & search', desc: 'calculator that reads from a pipe', usage: 'echo "EXPR" | bc [-l]', ex: ['echo "2^16" | bc', 'echo "10/3" | bc -l'],
    see: { ps: 'Invoke-Expression "10/3"' },
    run: function (args, x) {
      var o = H.split(args, false), lines = x.stdin || (o.rest.length ? [o.rest.join(' ')] : []);
      if (!lines.length) { x.err('bc: pipe an expression into me, e.g.  echo "2+2" | bc'); return; }
      lines.forEach(function (l) {
        if (!l.trim()) return;
        try { var v = evalMath(l); x.out(/l/.test(o.short) ? v.toFixed(20).replace(/0+$/, '').replace(/\.$/, '') : fmtNum(Math.trunc(v))); }
        catch (e) { x.err('(standard_in) 1: ' + e.message); }
      });
    }
  });
  cmd({
    name: 'expr', os: 'linux', cat: 'Text & search', desc: 'evaluate integer arithmetic', usage: "expr NUM OP NUM", ex: ['expr 7 + 5', "expr 6 '*' 7", 'expr 17 % 5'],
    note: 'An unquoted * is expanded to file names by the shell (globbing), so quote it: expr 6 \'*\' 7',
    run: function (args, x) {
      try { x.out(fmtNum(Math.trunc(evalMath(args.join(' '))))); } catch (e) { x.err('expr: syntax error'); S.status = 2; }
    }
  });

  cmd({
    name: 'seq', os: 'linux', cat: 'Text & search', desc: 'print a sequence of numbers', usage: 'seq [first [step]] last', ex: ['seq 5', 'seq 2 2 10', 'seq 100 | tail -3'],
    run: function (args, x) {
      var n = args.map(Number);
      var first = n.length > 1 ? n[0] : 1, step = n.length > 2 ? n[1] : 1, last = n[n.length - 1];
      if (!args.length || n.some(isNaN) || step === 0) { x.err('seq: invalid argument'); return; }
      var c = 0;
      for (var v = first; step > 0 ? v <= last : v >= last; v += step) { x.out(fmtNum(v)); if (++c >= 10000) break; }
    }
  });

  cmd({
    name: 'Set-Content', alias: ['Add-Content', 'ac', 'Out-File'], ci: true, os: 'ps', cat: 'Text & search', desc: 'write (or append) text to a file (PowerShell)',
    usage: 'Set-Content -Path <file> -Value <text>   ·   Add-Content ... appends', ex: ['Set-Content todo.txt -Value "learn PowerShell"', 'Add-Content todo.txt "practise every day"'],
    see: { linux: 'echo text > file / >>', cmd: 'echo text > file' },
    run: function (args, x) {
      args = args.slice();
      var path = H.take(args, ['-path', '-filepath']) || args.shift();
      var val = H.take(args, ['-value', '-inputobject']);
      if (val === null) val = args.length ? args.join(' ') : (x.stdin || []).join('\n');
      if (!path) { x.err(x.name + ': missing -Path'); return; }
      var e = fs.write(path, val + '\n', /^(add-content|ac)$/i.test(x.name));
      if (e) x.err(x.name + ': ' + e);
    }
  });

  cmd({
    name: 'history', os: 'all', cat: 'Shell', desc: 'show (or clear) the commands you have typed', usage: 'history [-c] [N]', ex: ['history', 'history 5', '!!   (run the last command again)', '!3   (run command number 3)'],
    see: { cmd: 'doskey /history', ps: 'Get-History' }, alias: ['Get-History', 'ghy', 'doskey'], ci: true,
    run: function (args, x) {
      if (args[0] === '-c' || args[0] === 'Clear-History') { S.history = []; NL.store.set('history', []); return; }
      var h = S.history, n = parseInt(args.filter(function (v) { return /^\d+$/.test(v); })[0], 10) || h.length;
      h.slice(-n).forEach(function (l, i) { x.out([s(u.lpad(h.length - Math.min(n, h.length) + i + 1, 5) + '  ', 'dim'), s(l)]); });
    }
  });
}());
