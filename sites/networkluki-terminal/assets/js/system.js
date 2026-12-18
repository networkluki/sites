/* networkluki terminal — commands (part 2: system, processes, shell, fun) */
(function () {
  'use strict';
  var NL = window.NL, C = NL.config, S = NL.state, fs = NL.fs, u = NL.util, s = NL.s, a = NL.a, cmd = NL.cmd, H = NL.h;

  var BOOT = Date.now() - (3 * 3600 + 12 * 60 + 7) * 1000;
  H.BOOT = BOOT;

  /* key / tap handler for interactive commands (top, matrix, sl) */
  H.keyWait = null;
  document.addEventListener('keydown', function (e) { if (S.busy && H.keyWait) H.keyWait(e); });
  document.addEventListener('pointerdown', function (e) { if (S.busy && H.keyWait) H.keyWait(e); });
  H.untilKey = function (test) {
    return new Promise(function (res) {
      H.keyWait = function (e) { if (!test || test(e)) { H.keyWait = null; res(); } };
    });
  };

  S.procs = [
    { pid: 1, ppid: 0, user: 'root', cpu: 0.0, mem: 0.1, vsz: 168812, rss: 12928, tty: '?', stat: 'Ss', cmd: '/sbin/init', name: 'systemd', win: 'System' },
    { pid: 412, ppid: 1, user: 'root', cpu: 0.0, mem: 0.1, vsz: 15436, rss: 9152, tty: '?', stat: 'Ss', cmd: 'sshd: /usr/sbin/sshd -D [listener]', name: 'sshd', win: 'sshd.exe' },
    { pid: 640, ppid: 1, user: 'root', cpu: 0.0, mem: 0.1, vsz: 55228, rss: 1636, tty: '?', stat: 'Ss', cmd: 'nginx: master process /usr/sbin/nginx', name: 'nginx', win: 'nginx.exe' },
    { pid: 641, ppid: 640, user: 'www-data', cpu: 0.1, mem: 0.1, vsz: 55900, rss: 5632, tty: '?', stat: 'S', cmd: 'nginx: worker process', name: 'nginx', win: 'nginx.exe' },
    { pid: 812, ppid: 1, user: 'root', cpu: 0.1, mem: 0.2, vsz: 256416, rss: 28160, tty: '?', stat: 'Ssl', cmd: '/usr/bin/python3 /usr/bin/fail2ban-server -xf start', name: 'fail2ban-server', win: 'python.exe' },
    { pid: 930, ppid: 1, user: 'root', cpu: 0.0, mem: 0.0, vsz: 7192, rss: 2688, tty: '?', stat: 'Ss', cmd: '/usr/sbin/cron -f', name: 'cron', win: 'svchost.exe' },
    { pid: 1500, ppid: 1, user: C.user, cpu: 1.2, mem: 0.6, vsz: 1104332, rss: 98304, tty: '?', stat: 'Ssl', cmd: 'node /home/' + C.user + '/projects/api/server.js', name: 'node', win: 'node.exe' },
    { pid: 2890, ppid: 412, user: C.user, cpu: 0.0, mem: 0.0, vsz: 17364, rss: 7936, tty: '?', stat: 'S', cmd: 'sshd: ' + C.user + '@pts/0', name: 'sshd', win: 'sshd.exe' },
    { pid: 2901, ppid: 2890, user: C.user, cpu: 0.0, mem: 0.0, vsz: 8732, rss: 5248, tty: 'pts/0', stat: 'Ss', cmd: '-bash', name: 'bash', win: 'cmd.exe' }
  ];
  var nextPid = 3100;

  var SERVICES = {
    nginx: { desc: 'A high performance web server and a reverse proxy server', pid: 640, mem: '6.1M', win: 'nginx' },
    ssh: { desc: 'OpenBSD Secure Shell server', pid: 412, mem: '5.2M', win: 'sshd' },
    cron: { desc: 'Regular background program processing daemon', pid: 930, mem: '1.1M', win: 'Schedule' },
    fail2ban: { desc: 'Fail2Ban Service', pid: 812, mem: '27.4M', win: null },
    ufw: { desc: 'Uncomplicated firewall', oneshot: true, win: 'mpssvc' },
    docker: { desc: 'Docker Application Container Engine', stopped: true, win: null }
  };
  Object.keys(SERVICES).forEach(function (k) { SERVICES[k].active = !SERVICES[k].stopped; });
  H.SERVICES = SERVICES;

  function upString() {
    var m = Math.floor((Date.now() - BOOT) / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
    return (d ? d + ' day' + (d > 1 ? 's' : '') + ', ' : '') + u.lpad(h, 2) + ':' + u.two(mm);
  }
  function load() { return [0.08 + Math.random() * 0.1, 0.03 + Math.random() * 0.05, 0.01 + Math.random() * 0.02].map(function (v) { return v.toFixed(2); }).join(', '); }
  function me() { return S.root ? 'root' : C.user; }
  function browser() {
    var ua = navigator.userAgent;
    var b = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'a web browser';
    var p = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
    return b + (p ? ' on ' + p : '');
  }
  H.browser = browser;

  /* ===================================================================
     SYSTEM
     =================================================================== */
  cmd({
    name: 'whoami', ci: true, os: 'all', cat: 'System', desc: 'print the current user name', usage: 'whoami',
    ex: ['whoami', 'sudo whoami'], see: { linux: 'whoami / id', cmd: 'whoami', ps: '$env:USERNAME' },
    run: function (args, x) { x.out(x.win ? C.host + '\\' + me() : me()); }
  });
  cmd({
    name: 'hostname', ci: true, os: 'all', cat: 'System', desc: 'print the computer name', usage: 'hostname [-I]', ex: ['hostname', 'hostname -I'],
    see: { linux: 'hostname', cmd: 'hostname', ps: '$env:COMPUTERNAME' },
    run: function (args, x) { x.out(args[0] === '-I' ? '192.168.1.42' : (x.win ? C.host.toUpperCase() : C.host)); }
  });
  cmd({
    name: 'uname', os: 'linux', cat: 'System', desc: 'print system information', usage: 'uname [-a] [-s] [-r] [-m] [-n]', ex: ['uname -a', 'uname -r'],
    see: { cmd: 'ver', ps: '$PSVersionTable.OS' },
    run: function (args, x) {
      var o = H.split(args, false).short, r = [];
      var all = /a/.test(o);
      if (all || /s/.test(o) || !o) r.push('Linux');
      if (all || /n/.test(o)) r.push(C.host);
      if (all || /r/.test(o)) r.push('6.8.0-nl');
      if (all || /v/.test(o)) r.push('#1 SMP PREEMPT_DYNAMIC');
      if (all || /m/.test(o)) r.push('x86_64');
      if (all || /o/.test(o)) r.push('GNU/Linux');
      x.out(r.join(' '));
    }
  });
  cmd({
    name: 'id', os: 'linux', cat: 'System', desc: 'show user and group ids', usage: 'id', ex: ['id', 'sudo id'], see: { cmd: 'whoami /groups', ps: 'whoami /groups' },
    run: function (args, x) {
      if (S.root) { x.out('uid=0(root) gid=0(root) groups=0(root)'); return; }
      x.out('uid=1000(' + C.user + ') gid=1000(' + C.user + ') groups=1000(' + C.user + '),4(adm),27(sudo),100(users)');
    }
  });
  cmd({ name: 'groups', os: 'linux', cat: 'System', desc: 'show the groups you belong to', usage: 'groups', ex: ['groups'],
    run: function (args, x) { x.out(S.root ? 'root' : C.user + ' adm sudo users'); } });
  cmd({
    name: 'who', alias: ['w', 'users'], os: 'linux', cat: 'System', desc: 'show who is logged in', usage: 'who', ex: ['who', 'w'],
    see: { cmd: 'query user', ps: 'quser' },
    run: function (args, x) {
      if (x.name === 'users') { x.out(C.user); return; }
      if (x.name === 'w') {
        x.out(' ' + u.hms(Date.now()) + ' up ' + upString() + ',  1 user,  load average: ' + load());
        x.out('USER     TTY      FROM             LOGIN@   IDLE   JCPU   PCPU WHAT');
        x.out(u.pad(C.user, 9) + 'pts/0    192.168.1.20     ' + u.hm(S.started) + '    0.00s  0.04s  0.00s w');
        return;
      }
      x.out(u.pad(C.user, 9) + 'pts/0        ' + u.isoDate(S.started) + ' ' + u.hm(S.started) + ' (192.168.1.20)');
    }
  });

  cmd({
    name: 'date', ci: true, os: 'all', cat: 'System', desc: 'show the current date and time', usage: 'date [+FORMAT]   ·   date /t', ex: ['date', 'date +%Y-%m-%d', 'date /t'],
    see: { linux: 'date', cmd: 'date /t', ps: 'Get-Date' },
    run: function (args, x) {
      var d = new Date();
      if (x.win) {
        var dt = u.DAY[d.getDay()] + ' ' + u.isoDate(d);
        if (/^\/t$/i.test(args[0] || '')) x.out(dt); else x.out('The current date is: ' + dt);
        return;
      }
      if (args[0] && args[0].charAt(0) === '+') {
        var map = { Y: d.getFullYear(), m: u.two(d.getMonth() + 1), d: u.two(d.getDate()), H: u.two(d.getHours()), M: u.two(d.getMinutes()), S: u.two(d.getSeconds()), a: u.DAY[d.getDay()], b: u.MON[d.getMonth()], s: Math.floor(d / 1000), j: u.lpad(Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5), 3, '0'), F: u.isoDate(d), T: u.hms(d) };
        x.out(args.join(' ').slice(1).replace(/%([A-Za-z%])/g, function (m, k) { return k === '%' ? '%' : map[k] !== undefined ? map[k] : m; }));
        return;
      }
      var tz = '';
      try { tz = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(d).filter(function (p) { return p.type === 'timeZoneName'; })[0].value; } catch (e) { tz = ''; }
      x.out(u.DAY[d.getDay()] + ' ' + u.MON[d.getMonth()] + ' ' + u.lpad(d.getDate(), 2) + ' ' + u.hms(d) + ' ' + tz + ' ' + d.getFullYear());
    }
  });
  cmd({
    name: 'Get-Date', ci: true, os: 'ps', cat: 'System', desc: 'show the current date and time (PowerShell)', usage: 'Get-Date [-Format "yyyy-MM-dd HH:mm"]',
    ex: ['Get-Date', 'Get-Date -Format "yyyy-MM-dd HH:mm:ss"'], see: { linux: 'date', cmd: 'date /t & time /t' },
    run: function (args, x) {
      args = args.slice();
      var f = H.take(args, ['-format']), d = new Date();
      if (f) {
        x.out(f.replace(/yyyy|MM|dd|HH|mm|ss|ddd/g, function (k) {
          return { yyyy: d.getFullYear(), MM: u.two(d.getMonth() + 1), dd: u.two(d.getDate()), HH: u.two(d.getHours()), mm: u.two(d.getMinutes()), ss: u.two(d.getSeconds()), ddd: u.DAY[d.getDay()] }[k];
        }));
        return;
      }
      x.out(''); x.out(d.toLocaleString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' })); x.out('');
    }
  });
  cmd({
    name: 'time', ci: true, os: 'all', cat: 'System', desc: 'CMD: show the time · bash: measure how long a command takes', usage: 'time /t   ·   (bash) time <command>',
    ex: ['time /t', 'time sleep 1', 'time find / -name "*.txt"'], see: { linux: 'time cmd', ps: 'Measure-Command { cmd }' },
    run: async function (args, x) {
      if (x.win || !args.length) {
        var d = new Date();
        if (/^\/t$/i.test(args[0] || '')) x.out(u.hm(d)); else x.out('The current time is: ' + u.hms(d) + '.' + u.two(Math.floor(d.getMilliseconds() / 10)));
        return;
      }
      var t0 = performance.now();
      await NL.exec(args, x.stdin, null);
      var sec = (performance.now() - t0) / 1000;
      x.out('');
      x.out('real\t0m' + sec.toFixed(3) + 's');
      x.out('user\t0m' + (sec * 0.02).toFixed(3) + 's');
      x.out('sys\t0m' + (sec * 0.01).toFixed(3) + 's');
    }
  });
  cmd({
    name: 'cal', alias: ['ncal'], os: 'linux', cat: 'System', desc: 'show a calendar', usage: 'cal [month] [year]', ex: ['cal', 'cal 2 2027'],
    run: function (args, x) {
      var now = new Date(), m = args.length ? parseInt(args[0], 10) - 1 : now.getMonth(), y = args[1] ? parseInt(args[1], 10) : now.getFullYear();
      if (args.length === 1 && args[0].length === 4) { y = parseInt(args[0], 10); m = now.getMonth(); }
      if (isNaN(m) || m < 0 || m > 11 || isNaN(y)) { x.err('cal: invalid month or year'); return; }
      var names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      var title = names[m] + ' ' + y;
      x.out(u.pad(u.lpad(title, Math.floor((20 + title.length) / 2)), 20));
      x.out('Su Mo Tu We Th Fr Sa');
      var first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate(), row = [], cell;
      for (var i = 0; i < first; i++) row.push(s('   '));
      for (var d = 1; d <= days; d++) {
        var today = d === now.getDate() && m === now.getMonth() && y === now.getFullYear();
        cell = u.lpad(d, 2);
        row.push(today ? s(cell, 'inv') : s(cell));
        if ((first + d) % 7 === 0 || d === days) { x.out(row); row = []; } else row.push(s(' '));
      }
    }
  });
  cmd({
    name: 'uptime', os: 'linux', cat: 'System', desc: 'how long the system has been running', usage: 'uptime [-p]', ex: ['uptime', 'uptime -p'],
    see: { cmd: 'systeminfo | find "Boot Time"', ps: '(Get-Date) - (gcim Win32_OperatingSystem).LastBootUpTime' },
    run: function (args, x) {
      if (args[0] === '-p') { x.out('up ' + u.duration(Date.now() - BOOT)); return; }
      x.out(' ' + u.hms(Date.now()) + ' up ' + upString() + ',  1 user,  load average: ' + load());
    }
  });
  cmd({
    name: 'free', os: 'linux', cat: 'System', desc: 'show memory usage', usage: 'free [-h]', ex: ['free -h'], see: { cmd: 'systeminfo', ps: 'Get-CimInstance Win32_OperatingSystem' },
    run: function (args, x) {
      if (/h/.test(H.split(args).short)) {
        x.out('               total        used        free      shared  buff/cache   available');
        x.out('Mem:            15Gi       2.9Gi        10Gi       312Mi       1.7Gi        12Gi');
        x.out('Swap:          2.0Gi          0B       2.0Gi');
      } else {
        x.out('               total        used        free      shared  buff/cache   available');
        x.out('Mem:        16271560     3052936    11473440      319488     1745184    12870876');
        x.out('Swap:        2097148           0     2097148');
      }
    }
  });
  cmd({
    name: 'df', os: 'linux', cat: 'System', desc: 'show disk space', usage: 'df [-h]', ex: ['df -h'], see: { cmd: 'wmic logicaldisk get size,freespace', ps: 'Get-PSDrive C' },
    run: function (args, x) {
      var h = /h/.test(H.split(args).short);
      x.out(h ? 'Filesystem      Size  Used Avail Use% Mounted on' : 'Filesystem     1K-blocks      Used Available Use% Mounted on');
      [['tmpfs', '1.6G', '2.1M', '1.6G', '1%', '/run', 1627156, 2148, 1625008],
       ['/dev/nvme0n1p2', '468G', '131G', '314G', '30%', '/', 490617784, 137363080, 328262268],
       ['tmpfs', '7.8G', '0', '7.8G', '0%', '/dev/shm', 8135780, 0, 8135780],
       ['/dev/nvme0n1p1', '1.1G', '6.1M', '1.1G', '1%', '/boot/efi', 1098632, 6216, 1092416]].forEach(function (r) {
        if (h) x.out(u.pad(r[0], 15) + u.lpad(r[1], 5) + u.lpad(r[2], 6) + u.lpad(r[3], 6) + u.lpad(r[4], 5) + ' ' + r[5]);
        else x.out(u.pad(r[0], 15) + u.lpad(r[6], 10) + u.lpad(r[7], 10) + u.lpad(r[8], 10) + u.lpad(r[4], 5) + ' ' + r[5]);
      });
    }
  });
  cmd({
    name: 'lsblk', os: 'linux', cat: 'System', desc: 'list disks and partitions', usage: 'lsblk', ex: ['lsblk'], see: { cmd: 'diskpart → list disk', ps: 'Get-Disk; Get-Partition' },
    run: function (args, x) {
      ['NAME        MAJ:MIN RM   SIZE RO TYPE MOUNTPOINTS', 'nvme0n1     259:0    0 476.9G  0 disk',
       '├─nvme0n1p1 259:1    0   1.1G  0 part /boot/efi', '└─nvme0n1p2 259:2    0 475.8G  0 part /'].forEach(function (l) { x.out(l); });
    }
  });
  cmd({
    name: 'lscpu', os: 'linux', cat: 'System', desc: 'show CPU information', usage: 'lscpu', ex: ['lscpu'], see: { cmd: 'wmic cpu get name', ps: 'Get-CimInstance Win32_Processor' },
    run: function (args, x) {
      var n = navigator.hardwareConcurrency || 4;
      [['Architecture:', 'x86_64'], ['CPU op-mode(s):', '32-bit, 64-bit'], ['Byte Order:', 'Little Endian'], ['CPU(s):', n + '   (real number reported by your browser)'],
       ['Model name:', 'hidden — browsers do not reveal the CPU model'], ['Thread(s) per core:', '2'], ['Virtualization:', 'VT-x']].forEach(function (r) { x.out(u.pad(r[0], 22) + r[1]); });
    }
  });
  cmd({ name: 'nproc', os: 'linux', cat: 'System', desc: 'number of CPU threads (real value from your browser)', usage: 'nproc', ex: ['nproc'], see: { cmd: 'echo %NUMBER_OF_PROCESSORS%', ps: '[Environment]::ProcessorCount' },
    run: function (args, x) { x.out(String(navigator.hardwareConcurrency || 4)); } });

  cmd({
    name: 'ver', alias: ['winver'], ci: true, os: 'win', cat: 'System', desc: 'show the Windows version', usage: 'ver', ex: ['ver'], see: { linux: 'uname -a', ps: '$PSVersionTable' },
    run: function (args, x) { x.out(''); x.out('Microsoft Windows [Version 10.0.26100.2605] (simulated)'); }
  });
  cmd({
    name: 'systeminfo', ci: true, os: 'win', cat: 'System', desc: 'show detailed system information (Windows)', usage: 'systeminfo', ex: ['systeminfo', 'systeminfo | findstr /i memory'],
    see: { linux: 'uname -a; lscpu; free -h', ps: 'Get-ComputerInfo' },
    run: function (args, x) {
      var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      var mem = navigator.deviceMemory ? navigator.deviceMemory * 1024 : 16384;
      [['Host Name', C.host.toUpperCase()], ['OS Name', 'Microsoft Windows 11 Pro (simulated)'], ['OS Version', '10.0.26100 N/A Build 26100'],
       ['System Boot Time', u.isoDate(BOOT) + ', ' + u.hms(BOOT)], ['System Type', 'x64-based PC'],
       ['Processor(s)', (navigator.hardwareConcurrency || 4) + ' logical processor(s) (from your browser)'], ['Time Zone', tz + ' (from your browser)'],
       ['Total Physical Memory', u.commas(mem) + ' MB'], ['Network Card(s)', '1 NIC(s) Installed. [01]: Ethernet  IP address(es): 192.168.1.42'],
       ['Hyper-V Requirements', 'A hypervisor has been detected.']].forEach(function (r) { x.out(u.pad(r[0] + ':', 27) + r[1]); });
    }
  });
  cmd({
    name: 'Get-ComputerInfo', alias: ['gin'], ci: true, os: 'ps', cat: 'System', desc: 'show system information (PowerShell)', usage: 'Get-ComputerInfo', ex: ['Get-ComputerInfo'],
    see: { linux: 'hostnamectl; uname -a', cmd: 'systeminfo' },
    run: function (args, x) {
      x.out('');
      [['WindowsProductName', 'Windows 11 Pro (simulated)'], ['WindowsVersion', '2009'], ['OsArchitecture', '64-bit'], ['CsName', C.host.toUpperCase()],
       ['CsNumberOfLogicalProcessors', navigator.hardwareConcurrency || 4], ['OsLocalDateTime', new Date().toLocaleString('en-US')], ['OsLastBootUpTime', new Date(BOOT).toLocaleString('en-US')],
       ['TimeZone', Intl.DateTimeFormat().resolvedOptions().timeZone]].forEach(function (r) { x.out(u.pad(r[0], 30) + ': ' + r[1]); });
      x.out('');
    }
  });
  cmd({
    name: '$PSVersionTable', ci: true, os: 'ps', cat: 'System', desc: 'show PowerShell version details', usage: '$PSVersionTable', ex: ['$PSVersionTable'],
    run: function (args, x) {
      x.out(''); x.out('Name                           Value'); x.out('----                           -----');
      [['PSVersion', '7.4.6'], ['PSEdition', 'Core'], ['GitCommitId', '7.4.6'], ['OS', 'Microsoft Windows 10.0.26100 (simulated)'], ['Platform', 'Win32NT'],
       ['PSCompatibleVersions', '{1.0, 2.0, 3.0, 4.0…}'], ['PSRemotingProtocolVersion', '2.3'], ['SerializationVersion', '1.1.0.1'], ['WSManStackVersion', '3.0']].forEach(function (r) { x.out(u.pad(r[0], 31) + r[1]); });
      x.out('');
    }
  });

  cmd({
    name: 'env', alias: ['printenv'], os: 'linux', cat: 'Shell', desc: 'show environment variables', usage: 'env   ·   printenv VAR', ex: ['env', 'printenv HOME', 'env | grep USER'],
    see: { cmd: 'set', ps: 'Get-ChildItem Env:' },
    run: function (args, x) {
      if (args[0] && x.name === 'printenv') { var v = NL.getEnv(args[0]); if (v === undefined) S.status = 1; else x.out(v); return; }
      Object.keys(S.env).filter(function (k) { return !/^\d+$/.test(k); }).sort().forEach(function (k) { x.out(k + '=' + S.env[k]); });
    }
  });
  function setVar(expr) {
    var i = expr.indexOf('=');
    if (i < 1) return false;
    var k = expr.slice(0, i), v = expr.slice(i + 1);
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) return false;
    S.env[k] = v;
    return true;
  }
  cmd({
    name: 'export', os: 'linux', cat: 'Shell', desc: 'set an environment variable', usage: 'export NAME=value', ex: ['export GREETING=hello', 'echo $GREETING'],
    see: { cmd: 'set NAME=value', ps: '$env:NAME = "value"' },
    run: function (args, x) {
      if (!args.length) { Object.keys(S.env).sort().forEach(function (k) { x.out('declare -x ' + k + '="' + S.env[k] + '"'); }); return; }
      args.forEach(function (e) { if (e.indexOf('=') === -1) return; if (!setVar(e)) x.err("bash: export: `" + e + "': not a valid identifier"); });
    }
  });
  cmd({
    name: 'set', ci: true, os: 'win', cat: 'Shell', desc: 'show or set environment variables (Windows)', usage: 'set   ·   set NAME=value', ex: ['set', 'set GREETING=hello', 'echo %GREETING%'],
    see: { linux: 'env / export', ps: '$env:NAME = "value"' },
    run: function (args, x) {
      var line = args.join(' ');
      if (line.indexOf('=') > 0) { if (!setVar(line)) x.err('The syntax of the command is incorrect.'); return; }
      Object.keys(S.env).sort(function (p, q) { return p.toLowerCase().localeCompare(q.toLowerCase()); }).filter(function (k) { return !line || k.toLowerCase().indexOf(line.toLowerCase()) === 0; })
        .forEach(function (k) { x.out(k + '=' + S.env[k]); });
    }
  });
  cmd({ name: 'unset', os: 'linux', cat: 'Shell', desc: 'remove an environment variable', usage: 'unset NAME', ex: ['unset GREETING'],
    run: function (args) { args.forEach(function (k) { delete S.env[k]; }); } });
  cmd({
    name: 'alias', os: 'linux', cat: 'Shell', desc: 'create command shortcuts', usage: "alias [name='command']", ex: ['alias', "alias gs='git status'", "alias c='clear'"],
    see: { cmd: 'doskey name=command', ps: 'Set-Alias' },
    run: function (args, x) {
      if (!args.length) { Object.keys(S.aliases).sort().forEach(function (k) { x.out('alias ' + k + "='" + S.aliases[k] + "'"); }); return; }
      var line = args.join(' '), i = line.indexOf('=');
      if (i < 1) { var v = S.aliases[line]; if (v) x.out('alias ' + line + "='" + v + "'"); else x.err('bash: alias: ' + line + ': not found'); return; }
      S.aliases[line.slice(0, i)] = line.slice(i + 1);
    }
  });
  cmd({ name: 'unalias', os: 'linux', cat: 'Shell', desc: 'remove a shortcut', usage: 'unalias name', ex: ['unalias ll'],
    run: function (args, x) { args.forEach(function (k) { if (S.aliases[k]) delete S.aliases[k]; else x.err('bash: unalias: ' + k + ': not found'); }); } });
  cmd({
    name: 'source', alias: ['.'], os: 'linux', cat: 'Shell', desc: 'run a script in the current shell', usage: 'source <file>', ex: ['source ~/.bashrc'],
    run: function (args, x) { if (!args[0]) { x.err('bash: source: filename argument required'); return; } return NL.runScript(args[0], args.slice(1), false); }
  });
  cmd({
    name: 'bash', alias: ['sh', 'zsh', 'wsl'], os: 'linux', cat: 'Shell', desc: 'switch to the Linux bash shell (or run a script)', usage: 'bash [script]', ex: ['bash', 'bash scripts/backup.sh'],
    run: function (args, x) {
      if (args[0] && args[0] !== '-l') return NL.runScript(args[0], args.slice(1), false);
      if (S.mode === 'bash') { x.dim('You are already in bash.'); return; }
      NL.setMode('bash');
      if (x.name === 'zsh') x.dim('zsh is not installed here — starting bash instead.');
    }
  });
  cmd({
    name: 'cmd', alias: ['cmd.exe'], ci: true, os: 'win', cat: 'Shell', desc: 'switch to Windows Command Prompt style', usage: 'cmd', ex: ['cmd', 'exit'],
    run: function (args, x) {
      NL.setMode('cmd');
      x.out('Microsoft Windows [Version 10.0.26100.2605] (simulated)');
      x.out('(c) Microsoft Corporation. All rights reserved.');
      x.dim('Type exit to go back to bash. All commands still work — Windows ones are case-insensitive.');
    }
  });
  cmd({
    name: 'powershell', alias: ['pwsh', 'powershell.exe'], ci: true, os: 'ps', cat: 'Shell', desc: 'switch to PowerShell style', usage: 'powershell', ex: ['powershell', 'Get-ChildItem', 'exit'],
    run: function (args, x) {
      NL.setMode('ps');
      x.out('PowerShell 7.4.6 (simulated)');
      x.dim('Type exit to go back to bash. In PowerShell, ls / cat / rm / ps are aliases for cmdlets.');
    }
  });
  cmd({
    name: 'exit', alias: ['logout', 'quit'], ci: true, os: 'all', cat: 'Shell', desc: 'leave the current shell', usage: 'exit', ex: ['exit'],
    run: async function (args, x) {
      if (S.mode !== 'bash') { NL.setMode('bash'); return; }
      x.out('logout');
      await x.sleep(500);
      x.dim('Connection to ' + C.host + ' closed. Reconnecting... (close the tab to really leave)');
      await x.sleep(900);
      NL.clear();
      return NL.welcome(true);
    }
  });
  cmd({
    name: 'clear', alias: ['cls', 'Clear-Host', 'reset'], ci: true, os: 'all', cat: 'Shell', desc: 'clear the screen (shortcut: Ctrl+L)', usage: 'clear', ex: ['clear', 'cls'],
    see: { linux: 'clear', cmd: 'cls', ps: 'Clear-Host' },
    run: function () { NL.clear(); }
  });
  function whichRun(args, x) {
    var any = false;
    args.filter(function (v) { return v.charAt(0) !== '-'; }).forEach(function (n) {
      var d = NL.find(n);
      if (!d) return;
      any = true;
      if (x.name === 'whereis') x.out(n + ': /usr/bin/' + n + ' /usr/share/man/man1/' + n + '.1.gz');
      else if (x.name.toLowerCase() === 'where') x.out(d.os === 'linux' ? 'C:\\Program Files\\Git\\usr\\bin\\' + n + '.exe' : 'C:\\Windows\\System32\\' + n.toLowerCase() + '.exe');
      else x.out('/usr/bin/' + n);
    });
    if (!any) { S.status = 1; if (x.name.toLowerCase() === 'where') x.err('INFO: Could not find files for the given pattern(s).'); }
  }
  cmd({ name: 'which', alias: ['whereis', 'command'], os: 'linux', cat: 'Shell', desc: 'show where a command lives', usage: 'which <command>', ex: ['which ls', 'whereis grep'], see: { cmd: 'where', ps: 'Get-Command' }, run: whichRun });
  cmd({ name: 'where', ci: true, os: 'win', cat: 'Shell', desc: 'show where a command lives (Windows)', usage: 'where <command>', ex: ['where ping'], see: { linux: 'which', ps: 'Get-Command' }, run: whichRun });
  cmd({
    name: 'Get-Command', alias: ['gcm'], ci: true, os: 'ps', cat: 'Shell', desc: 'list or find commands (PowerShell)', usage: 'Get-Command [name]', ex: ['Get-Command', 'Get-Command Get-*', 'gcm ping'],
    see: { linux: 'which / compgen -c', cmd: 'where / help' },
    run: function (args, x) {
      var pat = args.filter(function (v) { return v.charAt(0) !== '-'; })[0];
      var re = pat ? new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i') : null;
      var list = NL.defs.filter(function (d) { return re ? re.test(d.name) || d.alias.some(function (al) { return re.test(al); }) : d.os === 'ps'; });
      if (!list.length) { x.err("Get-Command: The term '" + pat + "' is not recognized as a name of a cmdlet, function, script file, or executable program."); return; }
      x.out(''); x.out('CommandType     Name                          Version    Source'); x.out('-----------     ----                          -------    ------');
      list.forEach(function (d) {
        var isC = d.os === 'ps';
        x.out(u.pad(isC ? 'Cmdlet' : 'Application', 16) + u.pad(isC ? d.name : d.name + '.exe', 30) + u.pad(isC ? '7.0.0.0' : '10.0.261…', 11) + (isC ? 'Microsoft.PowerShell' : 'C:\\Windows\\System32\\' + d.name + '.exe'));
      });
      x.out('');
    }
  });
  cmd({
    name: 'Get-ExecutionPolicy', alias: ['Set-ExecutionPolicy'], ci: true, os: 'ps', cat: 'Shell', desc: 'show or set whether PowerShell scripts may run', usage: 'Set-ExecutionPolicy RemoteSigned -Scope CurrentUser',
    ex: ['Get-ExecutionPolicy', 'Set-ExecutionPolicy RemoteSigned -Scope CurrentUser', '.\\scripts\\hello.ps1'],
    note: 'Restricted blocks all scripts. RemoteSigned lets your own scripts run but requires downloaded ones to be signed.',
    run: function (args, x) {
      if (/^get/i.test(x.name)) { x.out(S.execPolicy); return; }
      args = args.slice();
      H.take(args, ['-scope']); H.sw(args, ['-force']);
      var p = H.take(args, ['-executionpolicy']) || args[0];
      var ok = ['Restricted', 'AllSigned', 'RemoteSigned', 'Unrestricted', 'Bypass', 'Default', 'Undefined'];
      var match = ok.filter(function (v) { return p && v.toLowerCase() === p.toLowerCase(); })[0];
      if (!match) { x.err('Set-ExecutionPolicy: valid values are ' + ok.join(', ')); return; }
      S.execPolicy = match === 'Default' || match === 'Undefined' ? 'Restricted' : match;
      if (match === 'Unrestricted' || match === 'Bypass') x.out(s('Warning: ' + match + ' lets any script run. RemoteSigned is the safer everyday choice.', 'warn'));
    }
  });

  /* ===================================================================
     PROCESSES & SERVICES
     =================================================================== */
  function selfProc(name) { return { pid: ++nextPid, ppid: 2901, user: me(), cpu: 0.0, mem: 0.0, vsz: 10072, rss: 3456, tty: 'pts/0', stat: 'R+', cmd: name, name: name.split(' ')[0], win: name.split(' ')[0] + '.exe' }; }

  function getProcess(args, x) {
    args = args.slice();
    var nm = H.take(args, ['-name']) || args.filter(function (v) { return v.charAt(0) !== '-'; })[0];
    var list = S.procs.concat(selfProc('pwsh'));
    if (nm) list = list.filter(function (p) { return p.name.toLowerCase().indexOf(nm.toLowerCase().replace(/\*/g, '')) === 0; });
    if (!list.length) { x.err("Get-Process: Cannot find a process with the name \"" + nm + '". Verify the process name and call the cmdlet again.'); return; }
    x.out('');
    x.out(' NPM(K)    PM(M)      WS(M)     CPU(s)      Id  SI ProcessName');
    x.out(' ------    -----      -----     ------      --  -- -----------');
    list.forEach(function (p) {
      x.out(u.lpad(Math.round(p.rss / 900), 7) + u.lpad((p.vsz / 4096).toFixed(2), 9) + u.lpad((p.rss / 1024).toFixed(2), 11) + u.lpad((p.cpu * 3.1).toFixed(2), 11) + u.lpad(p.pid, 8) + u.lpad(p.user === 'root' ? 0 : 1, 4) + ' ' + p.name);
    });
    x.out('');
  }

  cmd({
    name: 'ps', os: 'linux', cat: 'Processes & services', desc: 'list running processes', usage: 'ps [aux | -ef]', ex: ['ps', 'ps aux', 'ps aux | grep nginx'],
    see: { cmd: 'tasklist', ps: 'Get-Process' },
    run: function (args, x) {
      if (x.mode === 'ps') return getProcess(args, x);
      var list = S.procs.concat(selfProc('ps ' + args.join(' ')));
      var flags = args.join('').replace(/-/g, '');
      if (!flags) {
        x.out('    PID TTY          TIME CMD');
        list.filter(function (p) { return p.tty === 'pts/0'; }).forEach(function (p) { x.out(u.lpad(p.pid, 7) + ' pts/0    00:00:00 ' + p.name); });
        return;
      }
      if (/f/.test(flags) && /e/.test(flags)) {
        x.out('UID          PID    PPID  C STIME TTY          TIME CMD');
        list.forEach(function (p) { x.out(u.pad(p.user, 8) + u.lpad(p.pid, 8) + u.lpad(p.ppid, 8) + '  0 ' + u.hm(BOOT) + ' ' + u.pad(p.tty, 8) + '     00:00:0' + Math.round(p.cpu) + ' ' + p.cmd); });
        return;
      }
      x.out('USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND');
      list.forEach(function (p) {
        x.out(u.pad(p.user, 8) + u.lpad(p.pid, 8) + u.lpad(p.cpu.toFixed(1), 5) + u.lpad(p.mem.toFixed(1), 5) + u.lpad(p.vsz, 7) + u.lpad(p.rss, 6) + ' ' + u.pad(p.tty, 8) + ' ' + u.pad(p.stat, 5) + u.hm(BOOT) + '   0:0' + Math.round(p.cpu) + ' ' + p.cmd);
      });
    }
  });
  cmd({ name: 'Get-Process', alias: ['gps'], ci: true, os: 'ps', cat: 'Processes & services', desc: 'list running processes (PowerShell)', usage: 'Get-Process [name]', ex: ['Get-Process', 'Get-Process node'], see: { linux: 'ps aux', cmd: 'tasklist' }, run: getProcess });

  cmd({
    name: 'top', alias: ['htop', 'btop'], os: 'linux', cat: 'Processes & services', desc: 'live view of processes (press q or tap to quit)', usage: 'top', ex: ['top'],
    see: { cmd: 'taskmgr / tasklist', ps: 'Get-Process | Sort-Object CPU -Descending' },
    run: async function (args, x) {
      var frame = function () {
        var list = S.procs.map(function (p) { var c = Math.max(0, p.cpu + (Math.random() - 0.5) * 1.5); return { p: p, c: c }; }).sort(function (q, r) { return r.c - q.c; });
        var idle = (97 + Math.random() * 2).toFixed(1);
        var lines = [
          'top - ' + u.hms(Date.now()) + ' up ' + upString() + ',  1 user,  load average: ' + load(),
          'Tasks: ' + u.lpad(list.length, 3) + ' total,   1 running, ' + u.lpad(list.length - 1, 3) + ' sleeping,   0 stopped,   0 zombie',
          '%Cpu(s): ' + (100 - idle - 0.4).toFixed(1) + ' us,  0.3 sy,  0.0 ni, ' + idle + ' id,  0.1 wa,  0.0 hi,  0.0 si,  0.0 st',
          'MiB Mem :  15890.2 total,  11204.6 free,   2981.4 used,   1704.2 buff/cache',
          'MiB Swap:   2048.0 total,   2048.0 free,      0.0 used.  12568.9 avail Mem',
          '',
          '    PID USER      PR  NI    VIRT    RES    SHR S  %CPU  %MEM     TIME+ COMMAND'
        ];
        list.forEach(function (o) {
          var p = o.p;
          lines.push(u.lpad(p.pid, 7) + ' ' + u.pad(p.user, 9) + ' 20   0 ' + u.lpad(p.vsz, 7) + u.lpad(p.rss, 7) + u.lpad(Math.round(p.rss * 0.6), 7) + ' S ' + u.lpad(o.c.toFixed(1), 5) + u.lpad(p.mem.toFixed(1), 6) + '   0:0' + Math.round(o.c) + '.12 ' + p.name);
        });
        return lines.join('\n');
      };
      if (x.piped) { x.out(frame()); return; }
      x.dim('(press q, Ctrl+C or tap the terminal to quit)');
      var live = x.live('block'), stop = false;
      var wait = H.untilKey(function (e) { return e.type === 'pointerdown' || e.key === 'q' || e.key === 'Q' || e.key === 'Escape'; }).then(function () { stop = true; });
      try {
        for (var i = 0; i < 120 && !stop; i++) {
          live.set(frame());
          for (var t = 0; t < 15 && !stop; t++) await x.sleep(100);
        }
      } finally { H.keyWait = null; }
      return wait && undefined;
    }
  });

  function killPid(pid, x, style) {
    var p = S.procs.filter(function (q) { return q.pid === pid; })[0];
    if (!p) { x.err(style === 'win' ? 'ERROR: The process "' + pid + '" not found.' : 'kill: (' + pid + ') - No such process'); return false; }
    if (pid === 1 || (p.user !== C.user && !S.root)) {
      x.err(style === 'win' ? 'ERROR: The process with PID ' + pid + ' could not be terminated.\nReason: Access is denied.' : 'kill: (' + pid + ') - Operation not permitted');
      return false;
    }
    S.procs = S.procs.filter(function (q) { return q.pid !== pid; });
    return true;
  }
  cmd({
    name: 'kill', alias: ['Stop-Process', 'spps'], ci: true, os: 'linux', cat: 'Processes & services', desc: 'stop a process by its PID',
    usage: 'kill [-9] <PID>   ·   kill -l   ·   Stop-Process -Id <PID>', ex: ['ps aux', 'kill 1500', 'sudo kill -9 641', 'Stop-Process -Name node'],
    see: { cmd: 'taskkill /PID n', ps: 'Stop-Process -Id n' },
    run: function (args, x) {
      args = args.slice();
      if (args[0] === '-l') { x.out(' 1) SIGHUP   2) SIGINT   3) SIGQUIT  9) SIGKILL 15) SIGTERM 18) SIGCONT 19) SIGSTOP'); return; }
      var name = H.take(args, ['-name', '-processname']), id = H.take(args, ['-id']);
      H.sw(args, ['-force']);
      if (name) {
        var hit = S.procs.filter(function (p) { return p.name.toLowerCase() === name.toLowerCase(); });
        if (!hit.length) { x.err('Stop-Process: Cannot find a process with the name "' + name + '".'); return; }
        hit.forEach(function (p) { killPid(p.pid, x, 'unix'); });
        return;
      }
      var pids = (id ? [id] : args.filter(function (v) { return /^\d+$/.test(v); })).map(Number);
      if (!pids.length) { x.err('kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]'); return; }
      pids.forEach(function (pid) { killPid(pid, x, 'unix'); });
    }
  });
  cmd({
    name: 'killall', alias: ['pkill'], os: 'linux', cat: 'Processes & services', desc: 'stop processes by name', usage: 'killall <name>', ex: ['killall node'],
    see: { cmd: 'taskkill /IM name.exe', ps: 'Stop-Process -Name name' },
    run: function (args, x) {
      var n = args.filter(function (v) { return v.charAt(0) !== '-'; })[0];
      if (!n) { x.err(x.name + ': no process name given'); return; }
      var hit = S.procs.filter(function (p) { return p.name === n; });
      if (!hit.length) { x.err(n + ': no process found'); return; }
      hit.forEach(function (p) { killPid(p.pid, x, 'unix'); });
    }
  });
  cmd({
    name: 'tasklist', ci: true, os: 'win', cat: 'Processes & services', desc: 'list running processes (Windows)', usage: 'tasklist', ex: ['tasklist', 'tasklist | findstr node'],
    see: { linux: 'ps aux', ps: 'Get-Process' },
    run: function (args, x) {
      x.out('');
      x.out('Image Name                     PID Session Name        Session#    Mem Usage');
      x.out('========================= ======== ================ =========== ============');
      var list = [{ win: 'System Idle Process', pid: 0, user: 'root', rss: 8 }].concat(S.procs, [selfProc('tasklist')]);
      list.forEach(function (p) {
        var svc = p.user === 'root' || p.user === 'www-data';
        var name = p.name === 'bash' ? (S.mode === 'ps' ? 'pwsh.exe' : 'cmd.exe') : p.win;
        x.out(u.pad(name, 25) + u.lpad(p.pid, 9) + ' ' + u.pad(svc ? 'Services' : 'Console', 16) + u.lpad(svc ? 0 : 1, 12) + u.lpad(u.commas(p.rss) + ' K', 13));
      });
    }
  });
  cmd({
    name: 'taskkill', ci: true, os: 'win', cat: 'Processes & services', desc: 'stop a process (Windows)', usage: 'taskkill /PID <n> [/F]   ·   taskkill /IM <name.exe> [/F]',
    ex: ['taskkill /PID 1500', 'taskkill /IM node.exe /F'], see: { linux: 'kill / killall', ps: 'Stop-Process' },
    run: function (args, x) {
      var pid = null, im = null;
      for (var i = 0; i < args.length; i++) {
        if (/^\/pid$/i.test(args[i])) pid = parseInt(args[++i], 10);
        else if (/^\/im$/i.test(args[i])) im = args[++i];
      }
      if (pid === null && !im) { x.err('ERROR: Invalid syntax. Neither /FI nor /PID nor /IM were specified.'); return; }
      if (pid !== null) { if (killPid(pid, x, 'win')) x.out('SUCCESS: The process with PID ' + pid + ' has been terminated.'); return; }
      var hit = S.procs.filter(function (p) { return p.win.toLowerCase() === im.toLowerCase(); });
      if (!hit.length) { x.err('ERROR: The process "' + im + '" not found.'); return; }
      hit.forEach(function (p) { if (killPid(p.pid, x, 'win')) x.out('SUCCESS: The process "' + im + '" with PID ' + p.pid + ' has been terminated.'); });
    }
  });

  function svcName(n) { n = (n || '').replace(/\.service$/, ''); if (n === 'sshd') n = 'ssh'; return SERVICES[n] ? n : null; }
  function svcStatus(n, x) {
    var sv = SERVICES[n], d = new Date(BOOT);
    var since = u.DAY[d.getDay()] + ' ' + u.isoDate(BOOT) + ' ' + u.hms(BOOT);
    x.out([s(sv.active ? '●' : '○', sv.active ? 'ok' : 'dim'), s(' ' + n + '.service - ' + sv.desc)]);
    x.out('     Loaded: loaded (/usr/lib/systemd/system/' + n + '.service; ' + (sv.stopped && !sv.active ? 'disabled' : 'enabled') + '; preset: enabled)');
    if (sv.active && sv.oneshot) x.out([s('     Active: '), s('active (exited)', 'ok'), s(' since ' + since + '; ' + upString().trim() + ' ago')]);
    else if (sv.active) x.out([s('     Active: '), s('active (running)', 'ok'), s(' since ' + since + '; ' + upString().trim() + ' ago')]);
    else x.out([s('     Active: '), s('inactive (dead)', 'dim')]);
    if (sv.active && sv.pid) {
      x.out('   Main PID: ' + sv.pid + ' (' + (n === 'fail2ban' ? 'fail2ban-server' : n === 'ssh' ? 'sshd' : n) + ')');
      x.out('      Tasks: ' + (n === 'nginx' ? 3 : 1) + ' (limit: 18982)');
      x.out('     Memory: ' + sv.mem);
    }
    x.out('');
    x.dim(u.MON[d.getMonth()] + ' ' + d.getDate() + ' ' + u.hms(BOOT) + ' ' + C.host + ' systemd[1]: ' + (sv.active ? 'Started' : 'Stopped') + ' ' + n + '.service - ' + sv.desc + '.');
  }
  H.svcStatus = svcStatus;
  cmd({
    name: 'systemctl', os: 'linux', cat: 'Processes & services', desc: 'manage services (start, stop, status)',
    usage: 'systemctl status|start|stop|restart|enable|disable <service>   ·   systemctl list-units --type=service',
    ex: ['systemctl status nginx', 'sudo systemctl stop nginx', 'sudo systemctl start nginx', 'systemctl list-units --type=service'],
    see: { cmd: 'sc query / net start', ps: 'Get-Service / Start-Service' },
    run: function (args, x) {
      var verb = args[0], n = svcName(args[1]);
      if (!verb || verb === 'list-units' || verb === 'list-unit-files') {
        x.out('  UNIT                 LOAD   ACTIVE   SUB     DESCRIPTION');
        Object.keys(SERVICES).forEach(function (k) {
          var sv = SERVICES[k];
          x.out('  ' + u.pad(k + '.service', 21) + u.pad('loaded', 7) + u.pad(sv.active ? 'active' : 'inactive', 9) + u.pad(sv.active ? (sv.oneshot ? 'exited' : 'running') : 'dead', 8) + sv.desc);
        });
        x.out(''); x.out(Object.keys(SERVICES).length + ' loaded units listed.');
        return;
      }
      if (!args[1]) { x.err('Too few arguments.'); return; }
      if (!n) { x.err('Unit ' + args[1].replace(/\.service$/, '') + '.service could not be found.'); S.status = 4; return; }
      if (verb === 'status' || verb === 'is-active') {
        if (verb === 'is-active') { x.out(SERVICES[n].active ? 'active' : 'inactive'); return; }
        svcStatus(n, x);
        return;
      }
      if (['start', 'stop', 'restart', 'reload', 'enable', 'disable'].indexOf(verb) === -1) { x.err('Unknown command verb ' + verb + '.'); return; }
      if (!S.root) {
        x.err('Failed to ' + verb + ' ' + n + '.service: Interactive authentication required.');
        x.err("See system logs and 'systemctl status " + n + ".service' for details.");
        x.dim('Tip: changing services needs admin rights — try: sudo systemctl ' + verb + ' ' + n);
        return;
      }
      if (verb === 'stop') SERVICES[n].active = false;
      if (verb === 'start' || verb === 'restart' || verb === 'reload') SERVICES[n].active = true;
      if (verb === 'enable') x.out('Created symlink /etc/systemd/system/multi-user.target.wants/' + n + '.service → /usr/lib/systemd/system/' + n + '.service.');
      if (verb === 'disable') x.out('Removed "/etc/systemd/system/multi-user.target.wants/' + n + '.service".');
    }
  });
  cmd({
    name: 'service', os: 'linux', cat: 'Processes & services', desc: 'older way to manage services', usage: 'service --status-all   ·   service <name> status',
    ex: ['service --status-all', 'service ssh status'], see: { cmd: 'net start', ps: 'Get-Service' },
    run: function (args, x) {
      if (args[0] === '--status-all' || !args.length) {
        Object.keys(SERVICES).forEach(function (k) { x.out([s(' [ '), s(SERVICES[k].active ? '+' : '-', SERVICES[k].active ? 'ok' : 'err'), s(' ]  ' + k)]); });
        return;
      }
      return NL.exec(['systemctl', args[1] || 'status', args[0]], null, null);
    }
  });
  cmd({
    name: 'Get-Service', alias: ['gsv'], ci: true, os: 'ps', cat: 'Processes & services', desc: 'list Windows services (PowerShell)', usage: 'Get-Service [name]', ex: ['Get-Service', 'Get-Service WinDefend'],
    see: { linux: 'systemctl list-units --type=service', cmd: 'sc query' },
    run: function (args, x) {
      var list = [['Running', 'WinDefend', 'Microsoft Defender Antivirus Service'], ['Running', 'mpssvc', 'Windows Defender Firewall'], ['Running', 'Dnscache', 'DNS Client'],
        ['Running', 'EventLog', 'Windows Event Log'], ['Running', 'sshd', 'OpenSSH SSH Server'], ['Stopped', 'Spooler', 'Print Spooler'], ['Running', 'W32Time', 'Windows Time'],
        ['Running', 'wuauserv', 'Windows Update'], ['Running', 'Schedule', 'Task Scheduler']];
      var n = args.filter(function (v) { return v.charAt(0) !== '-'; })[0];
      if (n) list = list.filter(function (r) { return r[1].toLowerCase() === n.toLowerCase(); });
      if (!list.length) { x.err("Get-Service: Cannot find any service with service name '" + n + "'."); return; }
      x.out(''); x.out('Status   Name               DisplayName'); x.out('------   ----               -----------');
      list.forEach(function (r) { x.out(u.pad(r[0], 9) + u.pad(r[1], 19) + r[2]); });
      x.out('');
    }
  });
  cmd({
    name: 'net', ci: true, os: 'win', cat: 'Processes & services', desc: 'Windows users and services', usage: 'net user   ·   net start   ·   net localgroup administrators',
    ex: ['net user', 'net start', 'net localgroup administrators'], see: { linux: 'cat /etc/passwd; systemctl', ps: 'Get-LocalUser; Get-Service' },
    run: function (args, x) {
      var sub = (args[0] || '').toLowerCase();
      if (sub === 'user' || sub === 'users') {
        x.out(''); x.out('User accounts for \\\\' + C.host.toUpperCase()); x.out('');
        x.out('-------------------------------------------------------------------------------');
        x.out(u.pad('Administrator', 25) + u.pad('DefaultAccount', 25) + 'Guest');
        x.out(u.pad(C.user, 25) + 'WDAGUtilityAccount');
        x.out('The command completed successfully.');
      } else if (sub === 'start') {
        x.out('These Windows services are started:'); x.out('');
        ['DNS Client', 'Microsoft Defender Antivirus Service', 'OpenSSH SSH Server', 'Task Scheduler', 'Windows Defender Firewall', 'Windows Event Log', 'Windows Time', 'Windows Update'].forEach(function (v) { x.out('   ' + v); });
        x.out(''); x.out('The command completed successfully.');
      } else if (sub === 'localgroup') {
        x.out('Alias name     administrators'); x.out('Comment        Administrators have complete and unrestricted access to the computer/domain'); x.out('');
        x.out('Members'); x.out(''); x.out('-------------------------------------------------------------------------------');
        x.out('Administrator'); x.out(C.user); x.out('The command completed successfully.');
      } else {
        x.out('The syntax of this command is:'); x.out(''); x.out('NET [ ACCOUNTS | COMPUTER | CONFIG | CONTINUE | FILE | GROUP | HELP |');
        x.out('      HELPMSG | LOCALGROUP | PAUSE | SESSION | SHARE | START |'); x.out('      STATISTICS | STOP | TIME | USE | USER | VIEW ]');
      }
    }
  });
  cmd({
    name: 'journalctl', os: 'linux', cat: 'Processes & services', desc: 'read system logs', usage: 'journalctl [-n N] [-u service] [-f]',
    ex: ['journalctl -n 5', 'journalctl -u ssh', 'journalctl -f'], see: { cmd: 'wevtutil qe System /c:10', ps: 'Get-WinEvent -LogName System -MaxEvents 10' },
    run: async function (args, x) {
      args = args.slice();
      var n = parseInt(H.take(args, ['-n', '--lines']) || '0', 10) || 0, unit = H.take(args, ['-u', '--unit']), follow = H.sw(args, ['-f', '--follow']);
      var lines = H.lines(fs.get('/var/log/syslog').node.content).concat(H.lines(fs.get('/var/log/auth.log').node.content));
      if (unit) { var un = unit.replace(/\.service$/, ''); if (un === 'ssh') un = 'sshd'; lines = lines.filter(function (l) { return l.indexOf(un) !== -1; }); }
      if (n) lines = lines.slice(-n);
      if (!lines.length) { x.out('-- No entries --'); return; }
      lines.forEach(function (l) { x.out(l); });
      if (follow && !x.piped) {
        x.dim('-- following new entries (Ctrl+C to stop) --');
        var ips = ['198.51.100.9', '203.0.113.88', '192.0.2.150'];
        for (var i = 0; i < 60; i++) {
          await x.sleep(2500 + Math.random() * 2500);
          var d = new Date();
          x.out(u.MON[d.getMonth()] + ' ' + u.lpad(d.getDate(), 2) + ' ' + u.hms(d) + ' ' + C.host + ' sshd[' + (3000 + i) + ']: Failed password for invalid user admin from ' + ips[i % 3] + ' port ' + (40000 + i * 17) + ' ssh2');
        }
      }
    }
  });
  cmd({
    name: 'crontab', os: 'linux', cat: 'Processes & services', desc: 'scheduled jobs', usage: 'crontab -l', ex: ['crontab -l'],
    see: { cmd: 'schtasks /query', ps: 'Get-ScheduledTask' },
    run: function (args, x) {
      if (args[0] !== '-l') { x.err('crontab: editing needs a text editor, which this terminal does not have. Try: crontab -l'); return; }
      x.out('# m  h  dom mon dow  command');
      x.out('  0  3  *   *   *    /home/' + C.user + '/scripts/backup.sh   # every night at 03:00');
      x.out('*/5  *  *   *   *    /usr/bin/curl -fsS https://' + C.site + '/health > /dev/null');
    }
  });
  cmd({
    name: 'schtasks', alias: ['Get-ScheduledTask'], ci: true, os: 'win', cat: 'Processes & services', desc: 'list scheduled tasks (Windows)', usage: 'schtasks /query', ex: ['schtasks /query'],
    see: { linux: 'crontab -l', ps: 'Get-ScheduledTask' },
    run: function (args, x) {
      x.out(''); x.out('Folder: \\'); x.out('TaskName                                 Next Run Time          Status'); x.out('======================================== ====================== ===============');
      var t = new Date(); t.setDate(t.getDate() + 1); t.setHours(3, 0, 0, 0);
      x.out(u.pad('Nightly backup', 41) + u.pad(u.isoDate(t) + ' 03:00:00', 23) + 'Ready');
      x.out(u.pad('Website health check', 41) + u.pad(u.isoDate(Date.now()) + ' ' + u.hm(Date.now() + 300000) + ':00', 23) + 'Ready');
    }
  });

  /* ===================================================================
     WINDOWS MAINTENANCE
     =================================================================== */
  async function progress(x, label, ms, done) {
    var live = x.live();
    for (var p = 0; p <= 100; p += 4) { live.set(label + ' ' + p + '% complete.'); await x.sleep(ms / 25); }
    live.done();
    if (done) x.out(done);
  }
  cmd({
    name: 'sfc', ci: true, os: 'win', cat: 'System', desc: 'check Windows system files', usage: 'sfc /scannow', ex: ['sfc /scannow'],
    see: { linux: 'debsums / rpm -Va', ps: 'Repair-WindowsImage' },
    run: async function (args, x) {
      if (!/^\/scannow$/i.test(args[0] || '')) { x.out('Microsoft (R) Windows Resource Checker Version 6.0'); x.out(''); x.out('SFC [/SCANNOW] [/VERIFYONLY] [/SCANFILE=<file>]'); return; }
      x.out(''); x.out('Beginning system scan.  This process will take some time.'); x.out('');
      x.out('Beginning verification phase of system scan.');
      await progress(x, 'Verification', 3000);
      x.out(''); x.out('Windows Resource Protection did not find any integrity violations.');
      x.dim('(simulated)');
    }
  });
  cmd({
    name: 'chkdsk', ci: true, os: 'win', cat: 'System', desc: 'check the disk for errors (Windows)', usage: 'chkdsk [C:]', ex: ['chkdsk'],
    see: { linux: 'fsck', ps: 'Repair-Volume -DriveLetter C -Scan' },
    run: async function (args, x) {
      x.out('The type of the file system is NTFS.'); x.out('');
      x.out('WARNING!  /F parameter not specified.'); x.out('Running CHKDSK in read-only mode.'); x.out('');
      x.out('Stage 1: Examining basic file system structure ...');
      await progress(x, 'Progress:', 1200);
      x.out('Stage 2: Examining file name linkage ...');
      await progress(x, 'Progress:', 1200);
      x.out('Stage 3: Examining security descriptors ...');
      await progress(x, 'Progress:', 800);
      x.out(''); x.out("Windows has scanned the file system and found no problems."); x.out('No further action is required.');
      x.dim('(simulated)');
    }
  });
  cmd({
    name: 'gpupdate', ci: true, os: 'win', cat: 'System', desc: 'refresh Group Policy (Windows)', usage: 'gpupdate [/force]', ex: ['gpupdate /force'],
    run: async function (args, x) {
      x.out('Updating policy...'); await x.sleep(1200); x.out('');
      x.out('Computer Policy update has completed successfully.'); x.out('User Policy update has completed successfully.'); x.out('');
    }
  });
  cmd({
    name: 'reboot', alias: ['shutdown', 'poweroff', 'halt', 'Restart-Computer', 'Stop-Computer'], ci: true, os: 'all', cat: 'System', desc: 'restart (or pretend to shut down) the terminal',
    usage: 'reboot   ·   shutdown /r   ·   Restart-Computer', ex: ['reboot', 'shutdown /r /t 0'], see: { linux: 'sudo reboot', cmd: 'shutdown /r /t 0', ps: 'Restart-Computer' },
    run: async function (args, x) {
      var n = x.name.toLowerCase(), restart = n === 'reboot' || n === 'restart-computer' || args.some(function (v) { return /^(\/r|-r)$/i.test(v); });
      if (!restart) {
        x.out('System is going down for power-off NOW!');
        await x.sleep(900);
        x.dim("...just kidding. A website can't turn off your computer. Try reboot for a fresh session.");
        return;
      }
      x.out('Rebooting ' + C.host + ' ...');
      var steps = ['Stopping nginx.service', 'Stopping ssh.service', 'Unmounting /home', 'Reached target Reboot', 'Booting kernel 6.8.0-nl', 'Starting networkluki terminal'];
      for (var i = 0; i < steps.length; i++) { await x.sleep(320); x.out([s('[  '), s('OK', 'ok'), s('  ] ' + steps[i])]); }
      await x.sleep(500);
      NL.clear();
      NL.setMode('bash');
      return NL.welcome(true);
    }
  });

  /* ===================================================================
     SHELL APPEARANCE
     =================================================================== */
  var THEMES = ['networkluki', 'matrix', 'amber', 'ubuntu', 'powershell', 'paper'];
  NL.applyTheme = function (t) {
    if (THEMES.indexOf(t) === -1) t = 'networkluki';
    document.documentElement.setAttribute('data-theme', t);
    S.theme = t;
  };
  cmd({
    name: 'theme', os: 'all', cat: 'Shell', desc: 'change the terminal colours', usage: 'theme [' + THEMES.join(' | ') + ']', ex: ['theme', 'theme matrix', 'theme amber'],
    run: function (args, x) {
      if (!args[0]) {
        THEMES.forEach(function (t) { x.out([s(t === S.theme ? '* ' : '  ', 'acc'), s(t, t === S.theme ? 'acc' : '')]); });
        x.dim('Usage: theme <name>');
        return;
      }
      var t = args[0].toLowerCase();
      if (THEMES.indexOf(t) === -1) { x.err('theme: unknown theme "' + args[0] + '". Choose: ' + THEMES.join(', ')); return; }
      NL.applyTheme(t);
      NL.store.set('theme', t);
      NL.el.window.style.removeProperty('--fg');
      NL.el.window.style.removeProperty('--bg');
      x.out('Theme set to ' + t + '.');
    }
  });
  var WINCOL = ['#0c0c0c', '#0037da', '#13a10e', '#3a96dd', '#c50f1f', '#881798', '#c19c00', '#cccccc', '#767676', '#3b78ff', '#16c60c', '#61d6d6', '#e74856', '#b4009e', '#f9f1a5', '#f2f2f2'];
  cmd({
    name: 'color', ci: true, os: 'win', cat: 'Shell', desc: 'set CMD background/text colour with two hex digits', usage: 'color [bg][fg]   e.g. color 0a',
    ex: ['color 0a', 'color 1f', 'color'], note: '0=black 1=blue 2=green 3=aqua 4=red 5=purple 6=yellow 7=white 8=gray 9=light blue A=light green B=light aqua C=light red D=light purple E=light yellow F=bright white',
    run: function (args, x) {
      var w = NL.el.window.style;
      if (!args[0]) { w.removeProperty('--fg'); w.removeProperty('--bg'); return; }
      if (!/^[0-9a-f]{2}$/i.test(args[0]) || args[0][0].toLowerCase() === args[0][1].toLowerCase()) { NL.man(x.def, x); S.status = 1; return; }
      w.setProperty('--bg', WINCOL[parseInt(args[0][0], 16)]);
      w.setProperty('--fg', WINCOL[parseInt(args[0][1], 16)]);
    }
  });
  cmd({
    name: 'title', ci: true, os: 'win', cat: 'Shell', desc: 'set the window title', usage: 'title <text>', ex: ['title My server', 'title'],
    run: function (args) {
      S.title = args.join(' ') || null;
      document.title = S.title ? S.title + ' — ' + C.host : 'Terminal — ' + C.site;
      NL.updateChrome();
    }
  });
  cmd({
    name: 'sleep', alias: ['Start-Sleep', 'timeout'], ci: true, os: 'all', cat: 'Shell', desc: 'wait N seconds (Ctrl+C stops it)', usage: 'sleep <seconds>', ex: ['sleep 3', 'sleep 2 && echo done', 'timeout /t 5'],
    see: { linux: 'sleep', cmd: 'timeout /t N', ps: 'Start-Sleep -Seconds N' },
    run: async function (args, x) {
      args = args.slice();
      var v = H.take(args, ['-seconds', '-s', '/t']) || args.filter(function (q) { return /^[\d.]+$/.test(q); })[0];
      var sec = Math.min(600, parseFloat(v));
      if (isNaN(sec)) { x.err(x.name + ': missing number of seconds'); return; }
      if (x.name.toLowerCase() === 'timeout') {
        var live = x.live();
        for (var i = Math.round(sec); i > 0; i--) { live.set('Waiting for ' + u.lpad(i, 2) + ' seconds, press CTRL+C to quit ...'); await x.sleep(1000); }
        live.set('Waiting for  0 seconds, press CTRL+C to quit ...');
        return;
      }
      await x.sleep(sec * 1000);
    }
  });
  cmd({
    name: 'yes', os: 'linux', cat: 'Shell', desc: 'repeat a word forever (Ctrl+C to stop)', usage: 'yes [text]', ex: ['yes', 'yes hello | head -3'],
    run: async function (args, x) {
      var t = args.length ? args.join(' ') : 'y';
      if (x.piped) { for (var k = 0; k < 1000; k++) x.out(t); return; }
      x.dim('(Ctrl+C to stop)');
      for (var i = 0; i < 2000; i++) { x.out(t); if (i % 3 === 0) await x.sleep(25); }
    }
  });

  /* ===================================================================
     FUN
     =================================================================== */
  var ART = [
    '            .        *       .   ',
    '       *       _.---._        .  ',
    '    .        .\'       \'.         ',
    '            /    .-.    \\    *   ',
    '  ---------|----(   )----|------- ',
    '      .     \\    \'-\'    /        ',
    '             \'.       .\'    .    ',
    '        *      \'-...-\'           ',
    '    .                     *      '
  ];
  cmd({
    name: 'neofetch', alias: ['screenfetch', 'fastfetch'], os: 'linux', cat: 'Fun', desc: 'system info with ASCII art', usage: 'neofetch', ex: ['neofetch'],
    run: function (args, x) {
      var mem = navigator.deviceMemory ? navigator.deviceMemory + ' GB (reported by your browser)' : 'not shared by your browser';
      var info = [
        [s(me(), 'p-user'), s('@'), s(C.host, 'p-user')],
        [s(u.pad('', (me() + '@' + C.host).length).replace(/ /g, '-'))],
        [s('OS', 'acc'), s(': ' + C.host + ' Linux (simulated) x86_64')],
        [s('Host', 'acc'), s(': ' + browser())],
        [s('Kernel', 'acc'), s(': 6.8.0-nl')],
        [s('Uptime', 'acc'), s(': ' + u.duration(Date.now() - BOOT))],
        [s('Shell', 'acc'), s(': ' + { bash: 'bash 5.2.21', cmd: 'cmd.exe', ps: 'pwsh 7.4.6' }[S.mode])],
        [s('Resolution', 'acc'), s(': ' + screen.width + 'x' + screen.height)],
        [s('Terminal', 'acc'), s(': ' + C.host + '-term')],
        [s('Theme', 'acc'), s(': ' + S.theme)],
        [s('CPU', 'acc'), s(': ' + (navigator.hardwareConcurrency || '?') + ' threads')],
        [s('Memory', 'acc'), s(': ' + mem)],
        [s('Website', 'acc'), s(': '), a(C.site, 'https://' + C.site)],
        [],
        [0, 1, 2, 3, 4, 5, 6, 7].map(function (i) { return s('   ', 'blk b' + i); })
      ];
      var narrow = NL.cols() < 70;
      var rows = Math.max(ART.length, info.length);
      for (var i = 0; i < rows; i++) {
        if (narrow) { if (i < ART.length) x.out(s(ART[i], 'art')); continue; }
        x.out([s(u.pad(ART[i] || '', 36), 'art')].concat(info[i] || []));
      }
      if (narrow) info.forEach(function (l) { x.out(l); });
    }
  });

  function bubble(text, width) {
    var words = text.split(/\s+/), lines = [], cur = '';
    words.forEach(function (w) { if ((cur + ' ' + w).trim().length > width) { if (cur) lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); });
    if (cur) lines.push(cur);
    var w = Math.max.apply(null, lines.map(function (l) { return l.length; }));
    var out = [' ' + u.pad('', w + 2).replace(/ /g, '_')];
    if (lines.length === 1) out.push('< ' + u.pad(lines[0], w) + ' >');
    else lines.forEach(function (l, i) { var e = i === 0 ? ['/', '\\'] : i === lines.length - 1 ? ['\\', '/'] : ['|', '|']; out.push(e[0] + ' ' + u.pad(l, w) + ' ' + e[1]); });
    out.push(' ' + u.pad('', w + 2).replace(/ /g, '-'));
    return out;
  }
  var FORTUNES = [
    'Back up before you need to — not after.',
    'Least privilege: give every user and process only what it needs.',
    'Read the logs. Then read them again.',
    'If it is not monitored, it is not in production.',
    'Automate the boring parts. Review the important ones.',
    'Strong passwords are long passwords. Let a password manager remember them.',
    'It is always DNS. Even when it is not, check DNS.',
    'Patch early, patch often.',
    'A script you understand beats a tool you copied.',
    'rm -rf is forever. Snapshots are your friends.',
    'Turn on MFA today. Future you says thanks.',
    'The cloud is just someone else\'s computer — so encrypt your data.',
    'Write the README while you still remember why.',
    'Every open port is a door. Close the ones you do not use.'
  ];
  cmd({
    name: 'cowsay', os: 'linux', cat: 'Fun', desc: 'a cow says your words', usage: 'cowsay <text>', ex: ['cowsay hello', 'fortune | cowsay'],
    run: function (args, x) {
      var t = args.join(' ') || (x.stdin || []).join(' ') || 'Moo! Try: cowsay hello';
      bubble(t, 38).concat(['        \\   ^__^', '         \\  (oo)\\_______', '            (__)\\       )\\/\\', '                ||----w |', '                ||     ||']).forEach(function (l) { x.out(l); });
    }
  });
  cmd({ name: 'fortune', os: 'linux', cat: 'Fun', desc: 'a random tip for sysadmins', usage: 'fortune', ex: ['fortune', 'fortune | cowsay'],
    run: function (args, x) { x.out(FORTUNES[Math.floor(Math.random() * FORTUNES.length)]); } });
  cmd({ name: 'xyzzy', os: 'all', cat: 'Fun', hidden: true, desc: 'a magic word', usage: 'xyzzy', run: function (args, x) { x.out('Nothing happens.'); } });

  cmd({
    name: 'matrix', alias: ['cmatrix'], os: 'all', cat: 'Fun', desc: 'digital rain (press any key or tap to stop)', usage: 'matrix', ex: ['matrix'],
    run: async function (args, x) {
      if (NL.reduced) { x.out('matrix: your system prefers reduced motion, so the rain stays in your imagination.'); return; }
      var cv = document.createElement('canvas'), ctx = cv.getContext('2d');
      cv.className = 'matrix';
      document.body.appendChild(cv);
      var dpr = Math.min(window.devicePixelRatio || 1, 2), W = cv.width = innerWidth * dpr, Hh = cv.height = innerHeight * dpr, fsz = 16 * dpr;
      var cols = Math.floor(W / fsz), drops = [], chars = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉ0123456789ABCDEF<>/\\{}';
      for (var i = 0; i < cols; i++) drops[i] = Math.random() * -50;
      var stop = false, raf;
      ctx.font = fsz + 'px "JetBrains Mono", monospace';
      (function draw() {
        ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(0, 0, W, Hh);
        for (var c = 0; c < cols; c++) {
          var y = drops[c] * fsz;
          ctx.fillStyle = Math.random() > 0.97 ? '#d1ffd6' : '#22c55e';
          ctx.fillText(chars[Math.floor(Math.random() * chars.length)], c * fsz, y);
          if (y > Hh && Math.random() > 0.975) drops[c] = 0;
          drops[c] += 0.6;
        }
        if (!stop) raf = requestAnimationFrame(draw);
      }());
      var done = H.untilKey();
      try {
        await Promise.race([done, new Promise(function (res, rej) { (function poll() { if (S.abort) return rej(NL.ABORT); if (stop) return res(); setTimeout(poll, 100); }()); })]);
      } finally {
        stop = true; H.keyWait = null; cancelAnimationFrame(raf); cv.remove();
      }
      x.out('Wake up, ' + C.user + '...');
    }
  });

  cmd({
    name: 'sl', os: 'linux', cat: 'Fun', desc: 'a steam locomotive drives by (you meant ls, right?)', usage: 'sl', ex: ['sl'], note: 'In PowerShell mode, sl is the alias for Set-Location instead.',
    run: async function (args, x) {
      if (x.mode === 'ps') return NL.exec(['Set-Location'].concat(args), x.stdin, x.sink);   /* in PowerShell, sl = Set-Location */
      var train = [
        '      (  ) (@@) ( )  (@)  ()    @@    O     @',
        '     (@@@)',
        '   ____',
        '   |  |_____  _____________',
        '  _|__|_____|_|    networkluki|',
        ' |  _____  ___  ___  _____ |',
        " '-(_)-(_)-(_)-(_)-(_)-(_)-'"
      ];
      if (NL.reduced || x.piped) { train.forEach(function (l) { x.out(l); }); return; }
      var cols = NL.cols(), wTrain = 46, live = x.live('block');
      for (var off = cols; off > -wTrain; off -= 2) {
        live.set(train.map(function (l) {
          var line = off >= 0 ? u.pad('', off) + l : l.slice(-off);
          return line.slice(0, cols);
        }).join('\n'));
        await x.sleep(35);
      }
      live.set('');
    }
  });

  /* ===================================================================
     WELCOME
     =================================================================== */
  var BIG = NL.BANNER_BIG, SMALL = NL.BANNER_SMALL;
  NL.welcome = async function (again) {
    var cols = NL.cols();
    var art = cols >= 64 ? BIG : cols >= 50 ? SMALL : null;
    if (art) art.forEach(function (l) { NL.print(l, 'banner'); });
    else NL.print(C.host, 'banner big');
    NL.print('');
    if (!again) {
      var last = NL.store.get('lastLogin', null);
      if (last) NL.print('Last login: ' + new Date(last).toString().slice(0, 24) + ' from 192.168.1.20', 'dim');
      NL.store.set('lastLogin', Date.now());
    }
    try {
      await NL.type([s('Welcome to the '), s(C.host, 'acc'), s(' terminal — a simulated shell running in your browser.')], again ? 4 : 10);
    } catch (e) { if (e !== NL.ABORT) throw e; }
    NL.print('Practise Linux, Unix, Windows CMD and PowerShell commands safely — nothing here touches your computer.', 'dim');
    NL.print('');
    NL.print([s('  help', 'acc'), s('          every command, grouped', 'dim')]);
    NL.print([s('  man <cmd>', 'acc'), s('     what a command does + its Windows/Linux twin', 'dim')]);
    NL.print([s('  cat README.md', 'acc'), s(' start here', 'dim')]);
    NL.print([s('  cmd', 'acc'), s(' / ', 'dim'), s('powershell', 'acc'), s(' / ', 'dim'), s('bash', 'acc'), s('   switch shell style', 'dim')]);
    NL.print('');
  };

  /* ---------- after boot: fill /usr/bin and C:\Windows\System32 ---------- */
  NL.afterBoot = function () {
    var bin = fs.get('/usr/bin').node, sys = fs.get('/Windows/System32').node;
    NL.defs.forEach(function (d) {
      if (d.os === 'linux' || d.os === 'all') [d.name].concat(d.alias).forEach(function (n) { if (/^[a-z][a-z0-9.+-]*$/.test(n) && n.length > 1) bin.children[n] = NL.F('\u007fELF (binary file — try: man ' + n + ')\n', '-rwxr-xr-x', 200); });
      if (d.os === 'win') [d.name].concat(d.alias).forEach(function (n) { if (/^[a-z][a-z0-9]*$/i.test(n)) sys.children[n.toLowerCase() + '.exe'] = NL.F('MZ (Windows executable)\n', '-rwxr-xr-x', 200); });
    });
  };
}());
