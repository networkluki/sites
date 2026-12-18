/* networkluki terminal — commands (part 3: network, security, packages)
   All network output is simulated with documentation-only IP ranges (RFC 5737 / RFC 3849). */
(function () {
  'use strict';
  var NL = window.NL, C = NL.config, S = NL.state, fs = NL.fs, u = NL.util, s = NL.s, a = NL.a, cmd = NL.cmd, H = NL.h;

  var NOTE = '(simulated — a web page cannot send real network packets)';

  function resolve(h) {
    h = String(h || '').replace(/^[a-z]+:\/\//i, '').replace(/[\/:?#].*$/, '').replace(/^[^@]*@/, '').toLowerCase();
    if (!h) return null;
    if (h === 'localhost' || h === '127.0.0.1') return { host: 'localhost', ip: '127.0.0.1', local: true };
    if (h === C.host) return { host: h, ip: '192.168.1.42', local: true };
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return { host: h, ip: h, lan: /^(192\.168|10\.)/.test(h) };
    if (h === C.site || h === 'www.' + C.site) return { host: h, ip: '203.0.113.10', ip6: '2001:db8::10' };
    if (h === C.altSite || h === 'www.' + C.altSite) return { host: h, ip: '203.0.113.11', ip6: '2001:db8::11' };
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(h)) return null;
    var n = u.hash(h);
    return { host: h, ip: '198.51.100.' + (1 + n % 254), ip6: '2001:db8::' + (n % 65535).toString(16) };
  }
  H.resolve = resolve;
  function rtt(r) { return r.local ? u.rnd(0.03, 0.08) : r.lan ? u.rnd(0.4, 1.8) : u.rnd(9, 24); }
  function dotted(label) { label += ' '; while (label.length < 36) label += label.length % 2 ? ' ' : '.'; return label; }
  function firstArg(args) { return args.filter(function (v) { return !/^[-\/]/.test(v); })[0]; }

  /* ===================================================================
     NETWORK
     =================================================================== */
  cmd({
    name: 'ifconfig', os: 'linux', cat: 'Network', desc: 'show network interfaces (classic tool)', usage: 'ifconfig', ex: ['ifconfig'], see: { linux: 'ip a', cmd: 'ipconfig', ps: 'Get-NetIPAddress' },
    run: function (args, x) {
      ['eth0: flags=4163<UP,BROADCAST,RUNNING,MULTICAST>  mtu 1500',
       '        inet 192.168.1.42  netmask 255.255.255.0  broadcast 192.168.1.255',
       '        inet6 fe80::42:acff:fe11:2  prefixlen 64  scopeid 0x20<link>',
       '        ether 02:42:ac:11:00:02  txqueuelen 1000  (Ethernet)',
       '        RX packets 184213  bytes 221043512 (221.0 MB)',
       '        TX packets 92311  bytes 12093312 (12.0 MB)', '',
       'lo: flags=73<UP,LOOPBACK,RUNNING>  mtu 65536',
       '        inet 127.0.0.1  netmask 255.0.0.0',
       '        inet6 ::1  prefixlen 128  scopeid 0x10<host>',
       '        loop  txqueuelen 1000  (Local Loopback)'].forEach(function (l) { x.out(l); });
    }
  });
  cmd({
    name: 'ip', os: 'linux', cat: 'Network', desc: 'show addresses, routes and links', usage: 'ip a | ip r | ip link | ip neigh', ex: ['ip a', 'ip r', 'ip -br a'],
    see: { cmd: 'ipconfig / route print', ps: 'Get-NetIPAddress / Get-NetRoute' },
    run: function (args, x) {
      var br = args.indexOf('-br') !== -1, sub = (args.filter(function (v) { return v.charAt(0) !== '-'; })[0] || 'a').toLowerCase();
      if (/^(a|addr|address)$/.test(sub)) {
        if (br) { x.out('lo               UNKNOWN        127.0.0.1/8 ::1/128'); x.out('eth0             UP             192.168.1.42/24 fe80::42:acff:fe11:2/64'); return; }
        ['1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000',
         '    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00',
         '    inet 127.0.0.1/8 scope host lo',
         '    inet6 ::1/128 scope host',
         '2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc mq state UP group default qlen 1000',
         '    link/ether 02:42:ac:11:00:02 brd ff:ff:ff:ff:ff:ff',
         '    inet 192.168.1.42/24 brd 192.168.1.255 scope global dynamic eth0',
         '    inet6 fe80::42:acff:fe11:2/64 scope link'].forEach(function (l) { x.out(l); });
      } else if (/^(r|route)$/.test(sub)) {
        x.out('default via 192.168.1.1 dev eth0 proto dhcp metric 100');
        x.out('192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.42 metric 100');
      } else if (/^(l|link)$/.test(sub)) {
        x.out('1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 state UNKNOWN mode DEFAULT');
        x.out('2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP mode DEFAULT');
      } else if (/^(n|neigh|neighbour)$/.test(sub)) {
        x.out('192.168.1.1 dev eth0 lladdr 02:00:5e:10:00:01 REACHABLE');
        x.out('192.168.1.20 dev eth0 lladdr 02:00:5e:10:00:14 STALE');
      } else x.err('Object "' + sub + '" is unknown, try "ip help".');
    }
  });
  cmd({
    name: 'ipconfig', ci: true, os: 'win', cat: 'Network', desc: 'show network configuration (Windows)', usage: 'ipconfig [/all] [/flushdns] [/release] [/renew]',
    ex: ['ipconfig', 'ipconfig /all', 'ipconfig /flushdns'], see: { linux: 'ip a', ps: 'Get-NetIPAddress' },
    run: async function (args, x) {
      var f = (args[0] || '').toLowerCase();
      x.out(''); x.out('Windows IP Configuration'); x.out('');
      if (f === '/flushdns') { x.out('Successfully flushed the DNS Resolver Cache.'); return; }
      if (f === '/release' || f === '/renew') { await x.sleep(900); x.dim(NOTE); }
      if (f === '/all') {
        [['Host Name', C.host.toUpperCase()], ['Primary Dns Suffix', ''], ['Node Type', 'Hybrid'], ['IP Routing Enabled', 'No']].forEach(function (r) { x.out('   ' + dotted(r[0]) + ': ' + r[1]); });
      }
      x.out(''); x.out('Ethernet adapter Ethernet:'); x.out('');
      var rows = [['Connection-specific DNS Suffix', 'home']];
      if (f === '/all') rows.push(['Description', 'Intel(R) Ethernet Connection'], ['Physical Address', '02-42-AC-11-00-02'], ['DHCP Enabled', 'Yes']);
      rows.push(['Link-local IPv6 Address', 'fe80::42:acff:fe11:2%12'], ['IPv4 Address', '192.168.1.42' + (f === '/all' ? '(Preferred)' : '')], ['Subnet Mask', '255.255.255.0'], ['Default Gateway', '192.168.1.1']);
      if (f === '/all') rows.push(['DHCP Server', '192.168.1.1'], ['DNS Servers', '192.168.1.1']);
      rows.forEach(function (r) { x.out('   ' + dotted(r[0]) + ': ' + r[1]); });
    }
  });
  cmd({
    name: 'Get-NetIPAddress', alias: ['Get-NetIPConfiguration'], ci: true, os: 'ps', cat: 'Network', desc: 'show IP addresses (PowerShell)', usage: 'Get-NetIPAddress', ex: ['Get-NetIPAddress'],
    see: { linux: 'ip a', cmd: 'ipconfig' },
    run: function (args, x) {
      [['IPAddress', '192.168.1.42'], ['InterfaceAlias', 'Ethernet'], ['AddressFamily', 'IPv4'], ['PrefixLength', '24'], ['PrefixOrigin', 'Dhcp'], ['AddressState', 'Preferred']].forEach(function (r, i) {
        if (i === 0) x.out('');
        x.out(u.pad(r[0], 18) + ': ' + r[1]);
      });
      x.out('');
      [['IPAddress', '127.0.0.1'], ['InterfaceAlias', 'Loopback Pseudo-Interface 1'], ['AddressFamily', 'IPv4'], ['PrefixLength', '8']].forEach(function (r) { x.out(u.pad(r[0], 18) + ': ' + r[1]); });
      x.out('');
    }
  });
  cmd({
    name: 'getmac', ci: true, os: 'win', cat: 'Network', desc: 'show MAC addresses (Windows)', usage: 'getmac', ex: ['getmac'], see: { linux: 'ip link', ps: 'Get-NetAdapter' },
    run: function (args, x) {
      x.out(''); x.out('Physical Address    Transport Name'); x.out('=================== ==========================================================');
      x.out('02-42-AC-11-00-02   \\Device\\Tcpip_{4E1A9C2F-7B3D-4F21-9A10-6C2D8E5B1A01}');
    }
  });
  cmd({
    name: 'arp', ci: true, os: 'all', cat: 'Network', desc: 'show devices seen on the local network', usage: 'arp -a', ex: ['arp -a'], see: { linux: 'ip neigh', cmd: 'arp -a', ps: 'Get-NetNeighbor' },
    run: function (args, x) {
      if (x.win) {
        x.out(''); x.out('Interface: 192.168.1.42 --- 0xc'); x.out('  Internet Address      Physical Address      Type');
        x.out('  192.168.1.1           02-00-5e-10-00-01     dynamic'); x.out('  192.168.1.20          02-00-5e-10-00-14     dynamic'); x.out('  192.168.1.255         ff-ff-ff-ff-ff-ff     static');
        return;
      }
      x.out('_gateway (192.168.1.1) at 02:00:5e:10:00:01 [ether] on eth0');
      x.out('laptop.home (192.168.1.20) at 02:00:5e:10:00:14 [ether] on eth0');
    }
  });
  cmd({
    name: 'route', ci: true, os: 'all', cat: 'Network', desc: 'show the routing table', usage: 'route -n   ·   route print', ex: ['route -n', 'route print'], see: { linux: 'ip r', cmd: 'route print', ps: 'Get-NetRoute' },
    run: function (args, x) {
      if (x.win) {
        x.out('==========================================================================='); x.out('IPv4 Route Table'); x.out('===========================================================================');
        x.out('Active Routes:'); x.out('Network Destination        Netmask          Gateway       Interface  Metric');
        x.out('          0.0.0.0          0.0.0.0      192.168.1.1     192.168.1.42     25');
        x.out('        127.0.0.0        255.0.0.0         On-link         127.0.0.1    331');
        x.out('      192.168.1.0    255.255.255.0         On-link      192.168.1.42    281');
        return;
      }
      x.out('Kernel IP routing table'); x.out('Destination     Gateway         Genmask         Flags Metric Ref    Use Iface');
      x.out('0.0.0.0         192.168.1.1     0.0.0.0         UG    100    0        0 eth0');
      x.out('192.168.1.0     0.0.0.0         255.255.255.0   U     100    0        0 eth0');
    }
  });

  cmd({
    name: 'ping', ci: true, os: 'all', cat: 'Network', desc: 'test if a host answers (and how fast)', usage: 'ping [-c N] host   ·   ping [-n N] host (Windows)',
    ex: ['ping ' + C.site, 'ping -c 2 localhost', 'ping -n 3 192.168.1.1'], see: { linux: 'ping -c 4 host', cmd: 'ping host', ps: 'Test-Connection host' },
    note: 'Real Linux ping keeps going until you press Ctrl+C; here it stops after 4 unless you set -c.',
    run: async function (args, x) {
      args = args.slice();
      var n = parseInt(H.take(args, ['-c', '-n', '-count']) || '4', 10);
      n = Math.max(1, Math.min(isNaN(n) ? 4 : n, 30));
      var host = firstArg(args);
      if (!host) { x.err(x.win ? 'Usage: ping [-n count] target_name' : 'ping: usage error: Destination address required'); return; }
      var r = resolve(host);
      if (!r) { x.err(x.win ? 'Ping request could not find host ' + host + '. Please check the name and try again.' : 'ping: ' + host + ': Name or service not known'); S.status = 2; return; }
      var times = [], ttl = r.local ? 64 : r.lan ? 64 : 54;
      if (x.win) { x.out(''); x.out('Pinging ' + host + (host !== r.ip ? ' [' + r.ip + ']' : '') + ' with 32 bytes of data:'); }
      else x.out('PING ' + host + ' (' + r.ip + ') 56(84) bytes of data.');
      for (var i = 1; i <= n; i++) {
        if (i > 1) await x.sleep(1000); else await x.sleep(150);
        var t = rtt(r);
        times.push(t);
        if (x.win) x.out('Reply from ' + r.ip + ': bytes=32 time' + (t < 1 ? '<1' : '=' + Math.round(t)) + 'ms TTL=' + (ttl === 64 ? 128 : 118));
        else x.out('64 bytes from ' + (r.ip === host ? r.ip : host + ' (' + r.ip + ')') + ': icmp_seq=' + i + ' ttl=' + ttl + ' time=' + t.toFixed(t < 1 ? 3 : 1) + ' ms');
      }
      var min = Math.min.apply(null, times), max = Math.max.apply(null, times), avg = times.reduce(function (p, q) { return p + q; }, 0) / times.length;
      x.out('');
      if (x.win) {
        x.out('Ping statistics for ' + r.ip + ':'); x.out('    Packets: Sent = ' + n + ', Received = ' + n + ', Lost = 0 (0% loss),');
        x.out('Approximate round trip times in milli-seconds:'); x.out('    Minimum = ' + Math.round(min) + 'ms, Maximum = ' + Math.round(max) + 'ms, Average = ' + Math.round(avg) + 'ms');
      } else {
        x.out('--- ' + host + ' ping statistics ---');
        x.out(n + ' packets transmitted, ' + n + ' received, 0% packet loss, time ' + ((n - 1) * 1001) + 'ms');
        x.out('rtt min/avg/max/mdev = ' + [min, avg, max, (max - min) / 2].map(function (v) { return v.toFixed(3); }).join('/') + ' ms');
      }
      x.dim(NOTE);
    }
  });
  cmd({
    name: 'Test-Connection', alias: ['Test-NetConnection', 'tnc'], ci: true, os: 'ps', cat: 'Network', desc: 'ping a host (PowerShell)', usage: 'Test-Connection <host> [-Count N]',
    ex: ['Test-Connection ' + C.site, 'Test-Connection localhost -Count 2'], see: { linux: 'ping', cmd: 'ping' },
    run: async function (args, x) {
      args = args.slice();
      var n = parseInt(H.take(args, ['-count', '-c']) || '4', 10) || 4;
      var host = H.take(args, ['-targetname', '-computername']) || firstArg(args);
      if (!host) { x.err('Test-Connection: missing -TargetName'); return; }
      var r = resolve(host);
      if (!r) { x.err('Test-Connection: Testing connection to computer \'' + host + '\' failed: No such host is known.'); return; }
      x.out(''); x.out('   Destination: ' + host); x.out('');
      x.out('Ping Source           Address                   Latency BufferSize Status'); x.out('                                                   (ms)        (B)');
      x.out('---- ------           -------                   ------- ---------- ------');
      for (var i = 1; i <= Math.min(n, 30); i++) {
        await x.sleep(i > 1 ? 1000 : 150);
        x.out(u.lpad(i, 4) + ' ' + u.pad(C.host.toUpperCase(), 16) + ' ' + u.pad(r.ip, 25) + u.lpad(Math.round(rtt(r)), 8) + u.lpad(32, 11) + ' Success');
      }
      x.out('');
      x.dim(NOTE);
    }
  });

  function hops(r) {
    if (r.local) return [[r.host, r.ip]];
    if (r.lan) return [[r.ip, r.ip]];
    return [['_gateway', '192.168.1.1'], ['10.24.0.1', '10.24.0.1'], ['100.64.12.1', '100.64.12.1'], null, ['192.0.2.17', '192.0.2.17'], ['192.0.2.45', '192.0.2.45'], [r.host, r.ip]];
  }
  cmd({
    name: 'traceroute', alias: ['tracert', 'tracepath'], ci: true, os: 'all', cat: 'Network', desc: 'show every router on the way to a host', usage: 'traceroute host   ·   tracert host',
    ex: ['traceroute ' + C.site, 'tracert ' + C.altSite], see: { linux: 'traceroute / mtr', cmd: 'tracert', ps: 'Test-NetConnection host -TraceRoute' },
    run: async function (args, x) {
      var host = firstArg(args);
      if (!host) { x.err('Usage: ' + x.name + ' host'); return; }
      var r = resolve(host), win = x.name.toLowerCase() === 'tracert' || (x.win && x.name.toLowerCase() !== 'traceroute');
      if (!r) { x.err(win ? 'Unable to resolve target system name ' + host + '.' : host + ': Name or service not known'); return; }
      var list = hops(r), base = r.local ? 0.05 : 0.5;
      if (win) { x.out(''); x.out('Tracing route to ' + host + ' [' + r.ip + ']'); x.out('over a maximum of 30 hops:'); x.out(''); }
      else x.out('traceroute to ' + host + ' (' + r.ip + '), 30 hops max, 60 byte packets');
      for (var i = 0; i < list.length; i++) {
        await x.sleep(450);
        var h = list[i], t = base + i * 2.4;
        if (!h) { x.out(win ? u.lpad(i + 1, 3) + '     *        *        *     Request timed out.' : u.lpad(i + 1, 2) + '  * * *'); continue; }
        var ts = [0, 1, 2].map(function () { return t + Math.random() * 1.5; });
        if (win) x.out(u.lpad(i + 1, 3) + ts.map(function (v) { return u.lpad(v < 1 ? '<1' : Math.round(v), 6) + ' ms'; }).join('') + '  ' + (h[0] !== h[1] && h[0] !== '_gateway' ? h[0] + ' [' + h[1] + ']' : h[1]));
        else x.out(u.lpad(i + 1, 2) + '  ' + h[0] + ' (' + h[1] + ')  ' + ts.map(function (v) { return v.toFixed(3) + ' ms'; }).join('  '));
      }
      if (win) { x.out(''); x.out('Trace complete.'); }
      x.dim(NOTE);
    }
  });

  cmd({
    name: 'nslookup', ci: true, os: 'all', cat: 'Network', desc: 'look up the IP address of a domain', usage: 'nslookup <domain>', ex: ['nslookup ' + C.site, 'nslookup ' + C.altSite],
    see: { linux: 'dig / host', cmd: 'nslookup', ps: 'Resolve-DnsName' },
    run: async function (args, x) {
      var host = firstArg(args);
      if (!host) { x.err('nslookup: interactive mode is not supported here — try: nslookup ' + C.site); return; }
      await x.sleep(200);
      var r = resolve(host);
      if (x.win) { x.out('Server:  router.home'); x.out('Address:  192.168.1.1'); x.out(''); }
      else { x.out('Server:\t\t192.168.1.1'); x.out('Address:\t192.168.1.1#53'); x.out(''); }
      if (!r) { x.err(x.win ? '*** router.home can\'t find ' + host + ': Non-existent domain' : "** server can't find " + host + ': NXDOMAIN'); return; }
      x.out('Non-authoritative answer:');
      if (x.win) { x.out('Name:    ' + r.host); x.out('Addresses:  ' + (r.ip6 ? r.ip6 + '\n          ' : '') + r.ip); }
      else { x.out('Name:\t' + r.host); x.out('Address: ' + r.ip); if (r.ip6) { x.out('Name:\t' + r.host); x.out('Address: ' + r.ip6); } }
      x.out('');
      x.dim(NOTE);
    }
  });
  cmd({
    name: 'dig', os: 'linux', cat: 'Network', desc: 'detailed DNS lookup', usage: 'dig <domain> [A|AAAA] [+short]', ex: ['dig ' + C.site, 'dig ' + C.site + ' +short', 'dig ' + C.site + ' AAAA'],
    see: { cmd: 'nslookup', ps: 'Resolve-DnsName' },
    run: async function (args, x) {
      var host = args.filter(function (v) { return !/^\+/.test(v) && !/^(a|aaaa|mx|txt|ns)$/i.test(v); })[0];
      var type = (args.filter(function (v) { return /^(a|aaaa|mx|txt|ns)$/i.test(v); })[0] || 'A').toUpperCase();
      if (!host) { x.err('dig: give me a domain, e.g. dig ' + C.site); return; }
      var r = resolve(host);
      await x.sleep(150);
      var ans = r ? (type === 'A' ? r.ip : type === 'AAAA' ? r.ip6 : null) : null;
      if (args.indexOf('+short') !== -1) { if (ans) x.out(ans); return; }
      x.out('; <<>> DiG 9.18.28 <<>> ' + host + (type !== 'A' ? ' ' + type : ''));
      x.out(';; global options: +cmd');
      x.out(';; ->>HEADER<<- opcode: QUERY, status: ' + (r ? 'NOERROR' : 'NXDOMAIN') + ', id: ' + (u.hash(host) % 65535));
      x.out(';; flags: qr rd ra; QUERY: 1, ANSWER: ' + (ans ? 1 : 0) + ', AUTHORITY: 0, ADDITIONAL: 1');
      x.out(''); x.out(';; QUESTION SECTION:'); x.out(';' + host + '.\t\t\tIN\t' + type); x.out('');
      if (ans) { x.out(';; ANSWER SECTION:'); x.out(host + '.\t\t300\tIN\t' + type + '\t' + ans); x.out(''); }
      else if (r) x.dim(';; no simulated ' + type + ' records for this name (A and AAAA are available)');
      x.out(';; Query time: ' + Math.round(u.rnd(8, 30)) + ' msec');
      x.out(';; SERVER: 192.168.1.1#53(192.168.1.1) (UDP)');
      x.out(';; WHEN: ' + new Date().toString().slice(0, 24));
      x.dim(NOTE);
    }
  });
  cmd({
    name: 'host', os: 'linux', cat: 'Network', desc: 'simple DNS lookup', usage: 'host <domain>', ex: ['host ' + C.site], see: { cmd: 'nslookup', ps: 'Resolve-DnsName' },
    run: function (args, x) {
      var h = firstArg(args), r = resolve(h);
      if (!h) { x.err('Usage: host <domain>'); return; }
      if (!r) { x.err('Host ' + h + ' not found: 3(NXDOMAIN)'); return; }
      x.out(r.host + ' has address ' + r.ip);
      if (r.ip6) x.out(r.host + ' has IPv6 address ' + r.ip6);
    }
  });
  cmd({
    name: 'Resolve-DnsName', ci: true, os: 'ps', cat: 'Network', desc: 'DNS lookup (PowerShell)', usage: 'Resolve-DnsName <domain> [-Type A|AAAA]', ex: ['Resolve-DnsName ' + C.site],
    see: { linux: 'dig', cmd: 'nslookup' },
    run: function (args, x) {
      args = args.slice();
      var type = (H.take(args, ['-type']) || 'A').toUpperCase(), h = H.take(args, ['-name']) || firstArg(args), r = resolve(h);
      if (!r) { x.err('Resolve-DnsName: ' + h + ' : DNS name does not exist'); return; }
      x.out(''); x.out('Name                                           Type   TTL   Section    IPAddress'); x.out('----                                           ----   ---   -------    ---------');
      if (type !== 'AAAA') x.out(u.pad(r.host, 47) + u.pad('A', 7) + u.pad('300', 6) + u.pad('Answer', 11) + r.ip);
      if (type !== 'A' && r.ip6) x.out(u.pad(r.host, 47) + u.pad('AAAA', 7) + u.pad('300', 6) + u.pad('Answer', 11) + r.ip6);
      x.out('');
    }
  });
  cmd({
    name: 'whois', os: 'linux', cat: 'Network', desc: 'domain registration lookup', usage: 'whois <domain>', ex: ['whois ' + C.site],
    run: function (args, x) {
      var d = firstArg(args) || C.site;
      x.out('whois needs a raw network connection, which a web page cannot open.');
      x.out(['Look it up on the official ICANN service instead: ', a('lookup.icann.org', 'https://lookup.icann.org/en/lookup?name=' + encodeURIComponent(d))]);
    }
  });

  var LISTEN = [['tcp', '0.0.0.0:22', 'sshd', 412], ['tcp', '0.0.0.0:80', 'nginx', 640], ['tcp', '0.0.0.0:443', 'nginx', 640], ['tcp', '127.0.0.1:3000', 'node', 1500], ['udp', '0.0.0.0:68', 'dhclient', 377]];
  cmd({
    name: 'netstat', ci: true, os: 'all', cat: 'Network', desc: 'show open ports and connections', usage: 'netstat -tulpn (Linux)   ·   netstat -an (Windows)',
    ex: ['netstat -tulpn', 'netstat -an'], see: { linux: 'ss -tulpn', cmd: 'netstat -ano', ps: 'Get-NetTCPConnection' },
    run: function (args, x) {
      if (x.win) {
        x.out(''); x.out('Active Connections'); x.out(''); x.out('  Proto  Local Address          Foreign Address        State' + (args.join('').indexOf('o') !== -1 ? '           PID' : ''));
        var o = args.join('').indexOf('o') !== -1;
        LISTEN.filter(function (l) { return l[0] === 'tcp'; }).forEach(function (l) { x.out('  TCP    ' + u.pad(l[1], 23) + u.pad('0.0.0.0:0', 23) + u.pad('LISTENING', 16) + (o ? l[3] : '')); });
        x.out('  TCP    ' + u.pad('192.168.1.42:22', 23) + u.pad('192.168.1.20:50412', 23) + u.pad('ESTABLISHED', 16) + (o ? '2890' : ''));
        x.out('  UDP    ' + u.pad('0.0.0.0:68', 23) + '*:*');
        return;
      }
      x.out('Active Internet connections (only servers)');
      x.out('Proto Recv-Q Send-Q Local Address           Foreign Address         State       PID/Program name');
      LISTEN.forEach(function (l) {
        var own = S.root || l[2] === 'node';
        x.out(u.pad(l[0], 6) + u.lpad(0, 6) + u.lpad(0, 7) + ' ' + u.pad(l[1], 24) + u.pad(l[0] === 'tcp' ? '0.0.0.0:*' : '0.0.0.0:*', 24) + u.pad(l[0] === 'tcp' ? 'LISTEN' : '', 12) + (own ? l[3] + '/' + l[2] : '-'));
      });
      if (!S.root) x.dim('(Not all processes could be identified — run with sudo to see them all.)');
    }
  });
  cmd({
    name: 'ss', os: 'linux', cat: 'Network', desc: 'show sockets (modern netstat)', usage: 'ss -tulpn', ex: ['ss -tulpn', 'sudo ss -tulpn'], see: { cmd: 'netstat -ano', ps: 'Get-NetTCPConnection' },
    run: function (args, x) {
      x.out('Netid State  Recv-Q Send-Q   Local Address:Port    Peer Address:Port Process');
      LISTEN.forEach(function (l) {
        var own = S.root || l[2] === 'node', parts = l[1].split(':');
        x.out(u.pad(l[0], 6) + u.pad(l[0] === 'tcp' ? 'LISTEN' : 'UNCONN', 7) + u.pad('0', 7) + u.pad(l[0] === 'tcp' ? '511' : '0', 6) + u.lpad(parts[0] + ':' + parts[1], 18) + u.lpad('0.0.0.0:*', 21) + ' ' + (own ? 'users:(("' + l[2] + '",pid=' + l[3] + ',fd=6))' : ''));
      });
    }
  });
  cmd({
    name: 'Get-NetTCPConnection', ci: true, os: 'ps', cat: 'Network', desc: 'show TCP connections (PowerShell)', usage: 'Get-NetTCPConnection [-State Listen]', ex: ['Get-NetTCPConnection -State Listen'],
    see: { linux: 'ss -tulpn', cmd: 'netstat -ano' },
    run: function (args, x) {
      x.out(''); x.out('LocalAddress  LocalPort RemoteAddress  RemotePort State       OwningProcess'); x.out('------------  --------- -------------  ---------- -----       -------------');
      LISTEN.filter(function (l) { return l[0] === 'tcp'; }).forEach(function (l) { var p = l[1].split(':'); x.out(u.pad(p[0], 14) + u.lpad(p[1], 9) + ' ' + u.pad('0.0.0.0', 15) + u.lpad('0', 10) + ' ' + u.pad('Listen', 12) + l[3]); });
      x.out('');
    }
  });

  function fakeHtml(host) {
    return ['<!DOCTYPE html>', '<html lang="en">', '<head>', '  <meta charset="utf-8">', '  <title>' + host + '</title>', '</head>', '<body>', '  <h1>' + host + '</h1>', '  <p>Simulated page from the networkluki terminal.</p>', '</body>', '</html>'];
  }
  function headers(r) {
    return ['HTTP/2 200', 'server: nginx', 'date: ' + new Date().toUTCString(), 'content-type: text/html; charset=utf-8',
      'strict-transport-security: max-age=63072000; includeSubDomains; preload', "content-security-policy: default-src 'self'",
      'x-content-type-options: nosniff', 'x-frame-options: DENY', 'referrer-policy: strict-origin-when-cross-origin'];
  }
  cmd({
    name: 'curl', alias: ['Invoke-WebRequest', 'iwr', 'Invoke-RestMethod', 'irm'], ci: true, os: 'linux', cat: 'Network', desc: 'fetch a URL (simulated)', usage: 'curl [-I] <url>',
    ex: ['curl -I https://' + C.site, 'curl https://' + C.altSite], see: { cmd: 'curl.exe', ps: 'Invoke-WebRequest' },
    note: 'curl -I shows only the response headers — a quick way to check a site\'s security headers (HSTS, CSP, ...).',
    run: async function (args, x) {
      var url = args.filter(function (v) { return v.charAt(0) !== '-'; })[0];
      if (!url) { x.err("curl: try 'curl --help' or 'curl --manual' for more information"); S.status = 2; return; }
      var r = resolve(url);
      if (!r) { x.err('curl: (6) Could not resolve host: ' + url); S.status = 6; return; }
      await x.sleep(300);
      if (/^(invoke-webrequest|iwr)$/i.test(x.name)) {
        x.out(''); x.out('StatusCode        : 200'); x.out('StatusDescription : OK'); x.out('Content           : <!DOCTYPE html>...');
        x.out('Headers           : {[Server, nginx], [Content-Type, text/html; charset=utf-8], [Strict-Transport-Security, max-age=63072000]}'); x.out('');
      } else if (args.some(function (v) { return /^-[a-zA-Z]*I/.test(v) || v === '--head'; })) headers(r).forEach(function (l) { x.out(l); });
      else fakeHtml(r.host).forEach(function (l) { x.out(l); });
      x.dim('(simulated — this terminal does not make network requests)');
    }
  });
  cmd({
    name: 'wget', os: 'linux', cat: 'Network', desc: 'download a file (simulated — saves a demo file)', usage: 'wget <url>', ex: ['wget https://' + C.site + '/index.html'],
    see: { cmd: 'curl.exe -O url', ps: 'Invoke-WebRequest url -OutFile file' },
    run: async function (args, x) {
      var url = args.filter(function (v) { return v.charAt(0) !== '-'; })[0];
      if (!url) { x.err('wget: missing URL'); return; }
      var r = resolve(url);
      if (!r) { x.err('wget: unable to resolve host address ‘' + url + '’'); return; }
      var name = (url.replace(/^[a-z]+:\/\//i, '').split('?')[0].split('/').slice(1).filter(Boolean).pop()) || 'index.html';
      var body = fakeHtml(r.host).join('\n') + '\n', size = u.bytes(body);
      x.out('--' + u.isoDate(Date.now()) + ' ' + u.hms(Date.now()) + '--  ' + url);
      x.out('Resolving ' + r.host + ' (' + r.host + ')... ' + r.ip);
      x.out('Connecting to ' + r.host + ' (' + r.host + ')|' + r.ip + '|:443... connected.');
      x.out('HTTP request sent, awaiting response... 200 OK');
      x.out('Length: ' + size + ' [text/html]');
      x.out('Saving to: ‘' + name + '’'); x.out('');
      var live = x.live();
      for (var p = 0; p <= 100; p += 10) {
        var bar = u.pad(u.pad('', Math.round(p / 100 * 30), '=').replace(/ /g, '=') + (p < 100 ? '>' : ''), 31);
        live.set(u.pad(name, 18) + u.lpad(p, 4) + '%[' + bar + '] ' + u.lpad(Math.round(size * p / 100), 5) + '  --.-KB/s');
        await x.sleep(90);
      }
      live.done();
      x.out('');
      var e = fs.write(name, body);
      if (e) { x.err(name + ': ' + e); return; }
      x.out(u.isoDate(Date.now()) + ' ' + u.hms(Date.now()) + ' (1.2 MB/s) - ‘' + name + '’ saved [' + size + '/' + size + ']');
      x.dim('(simulated download — a demo file was created in this sandbox)');
    }
  });
  cmd({
    name: 'ssh', alias: ['scp', 'sftp', 'telnet', 'ftp', 'nc'], ci: true, os: 'all', cat: 'Network', desc: 'remote login (not possible from a web page)', usage: 'ssh user@host',
    ex: ['ssh ' + C.user + '@' + C.site], see: { linux: 'ssh', cmd: 'ssh (OpenSSH is built into Windows 10/11)', ps: 'ssh / Enter-PSSession' },
    run: async function (args, x) {
      var t = firstArg(args) || '';
      var host = t.split('@').pop().split(':')[0];
      if (!host) { x.err('usage: ' + x.name + ' [user@]hostname'); return; }
      if (x.name === 'telnet' || x.name === 'ftp') x.dim('Security tip: ' + x.name + ' sends passwords in plain text. Use ssh / sftp instead.');
      await x.sleep(600);
      x.err(x.name + ': connect to host ' + host + ' port ' + (x.name === 'telnet' ? 23 : x.name === 'ftp' ? 21 : 22) + ': Network is unreachable');
      x.dim(NOTE);
    }
  });

  /* ===================================================================
     SECURITY
     =================================================================== */
  cmd({
    name: 'sudo', os: 'linux', cat: 'Security', desc: 'run a command as administrator (root)', usage: 'sudo <command>   ·   sudo -l', ownHelp: true,
    ex: ['sudo whoami', 'sudo apt update', 'sudo systemctl stop nginx', 'sudo ufw status'], see: { cmd: '"Run as administrator"', ps: 'Start-Process pwsh -Verb RunAs' },
    note: 'Only use sudo when you have to — least privilege keeps mistakes small.',
    run: async function (args, x) {
      if (!args.length) { x.out('usage: sudo -h | -K | -k | -V'); x.out('usage: sudo [-l] command'); return; }
      if (args[0] === '-l') { x.out('User ' + C.user + ' may run the following commands on ' + C.host + ':'); x.out('    (ALL : ALL) ALL'); return; }
      if (args[0] === '-k' || args[0] === '-K') { S.sudoAuthed = false; return; }
      if (args[0] === '-i' || args[0] === '-s' || args[0] === 'su') { x.out('A root shell is not available here — prefix each command with sudo instead.'); return; }
      if (args[0] === '--help' || args[0] === '-h') { NL.man(x.def, x); return; }
      if (!S.sudoAuthed) {
        x.out('[sudo] password for ' + C.user + ': ');
        await x.sleep(700);
        x.dim('(password accepted — this is a demo, no real password is asked)');
        S.sudoAuthed = true;
      }
      var was = S.root;
      S.root = true;
      try { await NL.exec(args, x.stdin, x.sink); } finally { S.root = was; }
    }
  });
  cmd({
    name: 'su', os: 'linux', cat: 'Security', desc: 'switch user', usage: 'su [user]', ex: ['su'],
    run: async function (args, x) { x.out('Password: '); await x.sleep(800); x.err('su: Authentication failure'); x.dim('Tip: on most systems you use sudo <command> instead of logging in as root.'); }
  });
  cmd({
    name: 'passwd', os: 'linux', cat: 'Security', desc: 'change your password', usage: 'passwd', ex: ['passwd'], see: { cmd: 'net user ' + C.user + ' *', ps: 'Set-LocalUser -Password' },
    run: function (args, x) {
      x.out('Changing password for ' + C.user + '.');
      x.err('passwd: password changes are disabled in this sandbox.');
      x.out(s('Tip: use a password manager, long unique passphrases and MFA everywhere.', 'ok'));
    }
  });

  function rndBytes(n) { var b = new Uint8Array(n); crypto.getRandomValues(b); return b; }
  cmd({
    name: 'openssl', os: 'linux', cat: 'Security', desc: 'crypto toolkit — random keys/tokens (real randomness)', usage: 'openssl rand -hex N   ·   openssl rand -base64 N   ·   openssl version',
    ex: ['openssl rand -hex 16', 'openssl rand -base64 32'], see: { ps: '[Convert]::ToBase64String((1..32 | % { Get-Random -Max 256 }))' },
    run: function (args, x) {
      if (args[0] === 'version') { x.out('OpenSSL 3.0.13 30 Jan 2024 (simulated)'); return; }
      if (args[0] === 'rand' && args.length >= 3) {
        var n = Math.min(1024, parseInt(args[2], 10));
        if (!(n > 0)) { x.err('openssl: invalid number of bytes'); return; }
        var b = rndBytes(n);
        if (args[1] === '-hex') x.out(Array.from(b).map(function (v) { return (v < 16 ? '0' : '') + v.toString(16); }).join(''));
        else if (args[1] === '-base64') { var bin = ''; b.forEach(function (v) { bin += String.fromCharCode(v); }); x.out(btoa(bin)); }
        else x.err('openssl rand: use -hex or -base64');
        return;
      }
      x.out('Supported here: openssl rand -hex N | openssl rand -base64 N | openssl version');
    }
  });
  cmd({
    name: 'uuidgen', alias: ['New-Guid'], ci: true, os: 'all', cat: 'Security', desc: 'generate a random UUID', usage: 'uuidgen', ex: ['uuidgen', 'New-Guid'], see: { linux: 'uuidgen', ps: 'New-Guid' },
    run: function (args, x) {
      var id = crypto.randomUUID ? crypto.randomUUID() : (function () {
        var b = rndBytes(16); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
        var h = Array.from(b).map(function (v) { return (v < 16 ? '0' : '') + v.toString(16); }).join('');
        return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
      }());
      if (/guid/i.test(x.name)) { x.out(''); x.out('Guid'); x.out('----'); x.out(id); x.out(''); } else x.out(id);
    }
  });
  cmd({
    name: 'pwgen', alias: ['genpass'], os: 'linux', cat: 'Security', desc: 'generate strong random passwords (made in your browser, never sent anywhere)',
    usage: 'pwgen [length] [count]', ex: ['pwgen', 'pwgen 32 3'],
    run: function (args, x) {
      var len = Math.min(128, Math.max(8, parseInt(args[0], 10) || 20)), count = Math.min(20, Math.max(1, parseInt(args[1], 10) || 5));
      var set = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_=+?';
      for (var c = 0; c < count; c++) {
        var out = '';
        while (out.length < len) { var v = rndBytes(1)[0]; if (v < 256 - (256 % set.length)) out += set[v % set.length]; }
        x.out(out);
      }
    }
  });

  async function digest(text, alg) {
    if (!(window.crypto && crypto.subtle)) throw new Error('hashing needs a secure page (https or localhost)');
    var buf = await crypto.subtle.digest(alg, new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map(function (v) { return (v < 16 ? '0' : '') + v.toString(16); }).join('');
  }
  function hashCmd(alg) {
    return async function (args, x) {
      if (x.name === 'md5sum') { x.err('md5sum: MD5 is broken for security use — try sha256sum instead.'); return; }
      var files = args.filter(function (v) { return v.charAt(0) !== '-'; });
      if (!files.length) {
        if (!x.stdin) { x.err(x.name + ': give me a file, e.g. ' + x.name + ' README.md'); return; }
        x.out((await digest(x.stdin.length ? x.stdin.join('\n') + '\n' : '', alg)) + '  -');
        return;
      }
      for (var i = 0; i < files.length; i++) {
        var r = fs.get(files[i]);
        if (!r || r.node.type !== 'file') { x.err(x.name + ': ' + files[i] + ': No such file or directory'); continue; }
        x.out((await digest(r.node.content, alg)) + '  ' + files[i]);
      }
    };
  }
  cmd({ name: 'sha256sum', alias: ['md5sum'], os: 'linux', cat: 'Security', desc: 'SHA-256 checksum of a file (real hash)', usage: 'sha256sum <file>', ex: ['sha256sum README.md', 'echo hello | sha256sum'], see: { cmd: 'certutil -hashfile file SHA256', ps: 'Get-FileHash file' }, run: hashCmd('SHA-256') });
  cmd({ name: 'sha1sum', os: 'linux', cat: 'Security', desc: 'SHA-1 checksum (legacy — prefer SHA-256)', usage: 'sha1sum <file>', ex: ['sha1sum README.md'], run: hashCmd('SHA-1') });
  cmd({ name: 'sha512sum', os: 'linux', cat: 'Security', desc: 'SHA-512 checksum of a file (real hash)', usage: 'sha512sum <file>', ex: ['sha512sum README.md'], run: hashCmd('SHA-512') });
  cmd({
    name: 'Get-FileHash', ci: true, os: 'ps', cat: 'Security', desc: 'file checksum (PowerShell)', usage: 'Get-FileHash <file> [-Algorithm SHA256|SHA1|SHA512]', ex: ['Get-FileHash README.md'],
    see: { linux: 'sha256sum', cmd: 'certutil -hashfile' },
    run: async function (args, x) {
      args = args.slice();
      var alg = (H.take(args, ['-algorithm']) || 'SHA256').toUpperCase(), p = H.take(args, ['-path']) || args[0];
      var map = { SHA256: 'SHA-256', SHA1: 'SHA-1', SHA512: 'SHA-512', SHA384: 'SHA-384' };
      if (!map[alg]) { x.err('Get-FileHash: algorithm must be SHA1, SHA256, SHA384 or SHA512'); return; }
      var r = p && fs.get(p);
      if (!r || r.node.type !== 'file') { x.err("Get-FileHash: Cannot find path '" + p + "' because it does not exist."); return; }
      var h = (await digest(r.node.content, map[alg])).toUpperCase();
      x.out(''); x.out('Algorithm       Hash                                                                   Path'); x.out('---------       ----                                                                   ----');
      x.out(u.pad(alg, 16) + u.pad(h, 71) + fs.display(r.parts, true)); x.out('');
    }
  });
  cmd({
    name: 'certutil', ci: true, os: 'win', cat: 'Security', desc: 'Windows certificate tool — also hashes files', usage: 'certutil -hashfile <file> [SHA256]', ex: ['certutil -hashfile README.md SHA256'],
    see: { linux: 'sha256sum', ps: 'Get-FileHash' },
    run: async function (args, x) {
      if (!/^[-\/]hashfile$/i.test(args[0] || '')) { x.out('Supported here: certutil -hashfile <file> [SHA1|SHA256|SHA512]'); return; }
      var alg = (args[2] || 'SHA1').toUpperCase(), map = { SHA256: 'SHA-256', SHA1: 'SHA-1', SHA512: 'SHA-512' };
      var r = fs.get(args[1] || '');
      if (!r || r.node.type !== 'file') { x.err('CertUtil: -hashfile command FAILED: 0x80070002 (WIN32: 2 ERROR_FILE_NOT_FOUND)'); return; }
      if (!map[alg]) { x.err('CertUtil: Unknown hash algorithm ' + alg); return; }
      x.out(alg + ' hash of ' + args[1] + ':');
      x.out(await digest(r.node.content, map[alg]));
      x.out('CertUtil: -hashfile command completed successfully.');
    }
  });

  var UFW = [['22/tcp', 'LIMIT'], ['80/tcp', 'ALLOW'], ['443/tcp', 'ALLOW']];
  cmd({
    name: 'ufw', os: 'linux', cat: 'Security', desc: 'firewall (Uncomplicated FireWall)', usage: 'sudo ufw status [verbose]   ·   sudo ufw allow|deny <port>',
    ex: ['sudo ufw status', 'sudo ufw deny 3000', 'sudo ufw allow 8080/tcp'], see: { cmd: 'netsh advfirewall', ps: 'Get-NetFirewallRule / New-NetFirewallRule' },
    run: function (args, x) {
      if (!S.root) { x.err('ERROR: You need to be root to run this script'); x.dim('Tip: sudo ufw status'); return; }
      var sub = args[0];
      if (sub === 'allow' || sub === 'deny' || sub === 'limit' || sub === 'reject') {
        var port = args[1];
        if (!port || !/^\d{1,5}(\/(tcp|udp))?$/.test(port)) { x.err('ERROR: Wrong number of arguments or invalid port'); return; }
        if (port.indexOf('/') === -1) port += '/tcp';
        UFW = UFW.filter(function (r) { return r[0] !== port; });
        UFW.push([port, sub.toUpperCase()]);
        x.out('Rule added'); x.out('Rule added (v6)');
        return;
      }
      x.out('Status: active');
      if (args[1] === 'verbose') { x.out('Logging: on (low)'); x.out('Default: deny (incoming), allow (outgoing), disabled (routed)'); }
      x.out(''); x.out('To                         Action      From'); x.out('--                         ------      ----');
      UFW.forEach(function (r) { x.out(u.pad(r[0], 27) + u.pad(r[1], 12) + 'Anywhere'); });
    }
  });
  cmd({
    name: 'iptables', os: 'linux', cat: 'Security', desc: 'low-level Linux firewall rules', usage: 'sudo iptables -L', ex: ['sudo iptables -L'], see: { cmd: 'netsh advfirewall firewall show rule name=all', ps: 'Get-NetFirewallRule' },
    run: function (args, x) {
      if (!S.root) { x.err('iptables v1.8.10 (nf_tables): Could not fetch rule set generation id: Permission denied (you must be root)'); return; }
      ['Chain INPUT (policy DROP)', 'target     prot opt source               destination', 'ufw-before-input  all  --  anywhere             anywhere', 'ufw-user-input    all  --  anywhere             anywhere', '',
       'Chain FORWARD (policy DROP)', 'target     prot opt source               destination', '', 'Chain OUTPUT (policy ACCEPT)', 'target     prot opt source               destination'].forEach(function (l) { x.out(l); });
    }
  });
  cmd({
    name: 'fail2ban-client', os: 'linux', cat: 'Security', desc: 'see which attackers are blocked', usage: 'sudo fail2ban-client status [sshd]', ex: ['sudo fail2ban-client status sshd'],
    run: function (args, x) {
      if (!S.root) { x.err('ERROR  Permission denied to socket: /var/run/fail2ban/fail2ban.sock, (you must be root)'); return; }
      if (args[0] !== 'status') { x.out('Usage: fail2ban-client status [jail]'); return; }
      if (!args[1]) { x.out('Status'); x.out('|- Number of jail:\t1'); x.out('`- Jail list:\tsshd'); return; }
      var log = fs.get('/var/log/auth.log'), lines = log ? H.lines(log.node.content) : [];
      var failed = lines.filter(function (l) { return /Failed password/.test(l); }).length;
      var banned = lines.filter(function (l) { return /\] Ban /.test(l); }).map(function (l) { return l.split(' Ban ')[1]; });
      ['Status for the jail: ' + args[1], '|- Filter', '|  |- Currently failed:\t1', '|  |- Total failed:\t' + failed, '|  `- File list:\t/var/log/auth.log', '`- Actions',
       '   |- Currently banned:\t' + banned.length, '   |- Total banned:\t' + banned.length, '   `- Banned IP list:\t' + banned.join(' ')].forEach(function (l) { x.out(l); });
    }
  });
  cmd({
    name: 'nmap', os: 'linux', cat: 'Security', desc: 'port scanner — this demo only scans your own machine', usage: 'nmap localhost', ex: ['nmap localhost', 'nmap -sV 127.0.0.1'],
    see: { ps: 'Test-NetConnection host -Port 443' }, note: 'Only scan systems you own or have written permission to test.',
    run: async function (args, x) {
      var t = firstArg(args) || '';
      var r = resolve(t);
      if (!t) { x.err('nmap: no target given. Try: nmap localhost'); return; }
      if (!r || !r.local) { x.err('nmap: this demo only scans your own machine (localhost).'); x.dim('Rule of thumb: never scan systems you do not own or have written permission to test.'); return; }
      var d = new Date(), sv = args.indexOf('-sV') !== -1;
      x.out('Starting Nmap 7.94 ( https://nmap.org ) at ' + u.isoDate(d) + ' ' + u.hm(d));
      await x.sleep(900);
      x.out('Nmap scan report for ' + r.host + ' (' + r.ip + ')');
      x.out('Host is up (0.000052s latency).');
      x.out('Not shown: 996 closed tcp ports (reset)');
      x.out('PORT     STATE SERVICE' + (sv ? ' VERSION' : ''));
      [['22/tcp', 'ssh', 'OpenSSH 9.6p1'], ['80/tcp', 'http', 'nginx 1.24.0'], ['443/tcp', 'https', 'nginx 1.24.0'], ['3000/tcp', 'ppp', 'Node.js Express framework']].forEach(function (p) {
        x.out(u.pad(p[0], 9) + 'open  ' + u.pad(p[1], 8) + (sv ? p[2] : ''));
      });
      x.out(''); x.out('Nmap done: 1 IP address (1 host up) scanned in 0.94 seconds');
      x.dim('(simulated)');
    }
  });
  cmd({
    name: 'Get-MpComputerStatus', ci: true, os: 'ps', cat: 'Security', desc: 'Microsoft Defender status (PowerShell)', usage: 'Get-MpComputerStatus', ex: ['Get-MpComputerStatus'],
    run: function (args, x) {
      x.out('');
      [['AMRunningMode', 'Normal'], ['AntivirusEnabled', 'True'], ['AntispywareEnabled', 'True'], ['BehaviorMonitorEnabled', 'True'], ['IoavProtectionEnabled', 'True'],
       ['RealTimeProtectionEnabled', 'True'], ['TamperProtectionSource', 'Signatures'], ['AntivirusSignatureLastUpdated', new Date(Date.now() - 36e5 * 5).toLocaleString('en-US')],
       ['QuickScanAge', '0'], ['FullScanAge', '6']].forEach(function (r) { x.out(u.pad(r[0], 32) + ': ' + r[1]); });
      x.out('');
      x.dim('(simulated)');
    }
  });
  cmd({
    name: 'last', alias: ['lastb'], os: 'linux', cat: 'Security', desc: 'recent logins (lastb = failed logins)', usage: 'last   ·   sudo lastb', ex: ['last', 'sudo lastb'],
    run: function (args, x) {
      if (x.name === 'lastb') {
        if (!S.root) { x.err('lastb: cannot open /var/log/btmp: Permission denied'); return; }
        H.lines(fs.get('/var/log/auth.log').node.content).filter(function (l) { return /Failed password/.test(l); }).forEach(function (l) {
          var m = /for (invalid user )?(\S+) from (\S+)/.exec(l);
          if (m) x.out(u.pad(m[2], 9) + 'ssh:notty    ' + u.pad(m[3], 17) + l.slice(0, 15));
        });
        return;
      }
      x.out(u.pad(C.user, 9) + 'pts/0        192.168.1.20     ' + new Date(S.started).toString().slice(0, 16) + '  still logged in');
      x.out('reboot   system boot  6.8.0-nl         ' + new Date(H.BOOT).toString().slice(0, 16) + '  still running');
      x.out(''); x.out('wtmp begins ' + new Date(H.BOOT).toString().slice(0, 24));
    }
  });

  /* ===================================================================
     PACKAGES
     =================================================================== */
  S.pkgs = { cowsay: 1, curl: 1, nginx: 1, openssh: 1, git: 1 };
  function pkgSize(n) { return 40 + u.hash(n) % 900; }
  async function bar(x, label, ms) {
    var live = x.live();
    for (var p = 0; p <= 100; p += 10) { live.set(label + ' [' + u.pad(u.pad('', p / 5, '#').replace(/ /g, '#'), 20) + '] ' + p + '%'); await x.sleep(ms / 10); }
    live.done();
  }
  cmd({
    name: 'apt', alias: ['apt-get'], os: 'linux', cat: 'Packages', desc: 'install software on Debian / Ubuntu (simulated)', usage: 'sudo apt update | upgrade | install <pkg> | remove <pkg>   ·   apt search <pkg> | apt list --installed',
    ex: ['sudo apt update', 'sudo apt install htop', 'apt list --installed', 'sudo apt remove htop'], see: { cmd: 'winget install', ps: 'winget / Install-Module' },
    run: async function (args, x) {
      var sub = args[0], pk = args.slice(1).filter(function (v) { return v.charAt(0) !== '-'; });
      if (!sub) { x.out('apt 2.7.14 (amd64)'); x.out('Usage: apt [options] command'); x.out('Most used commands: list, search, show, install, remove, update, upgrade'); return; }
      if (sub === 'list') { Object.keys(S.pkgs).sort().forEach(function (p) { x.out(p + '/stable,now 1.0 amd64 [installed]'); }); return; }
      if (sub === 'search') { var q = pk[0] || ''; x.out('Sorting... Done'); x.out('Full Text Search... Done'); x.out(q + '/stable 1.0 amd64'); x.out('  ' + q + ' — simulated package description'); return; }
      var needRoot = ['update', 'upgrade', 'install', 'remove', 'purge', 'full-upgrade', 'autoremove'].indexOf(sub) !== -1;
      if (needRoot && !S.root) {
        if (sub === 'update') x.err('E: Could not open lock file /var/lib/apt/lists/lock - open (13: Permission denied)');
        else { x.err('E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)'); x.err('E: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?'); }
        x.dim('Tip: installing software needs admin rights — try: sudo ' + x.name + ' ' + args.join(' '));
        S.status = 100;
        return;
      }
      if (sub === 'update') {
        x.out('Hit:1 https://mirror.example stable InRelease'); await x.sleep(400);
        x.out('Get:2 https://mirror.example stable-security InRelease [128 kB]'); await x.sleep(500);
        x.out('Fetched 128 kB in 1s (182 kB/s)'); x.out('Reading package lists... Done'); x.out('Building dependency tree... Done'); x.out('All packages are up to date.');
        x.dim('(simulated)'); return;
      }
      if (sub === 'upgrade' || sub === 'full-upgrade') { x.out('Reading package lists... Done'); await x.sleep(400); x.out('Calculating upgrade... Done'); x.out('0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.'); return; }
      if (!pk.length) { x.err('E: No packages given'); return; }
      x.out('Reading package lists... Done'); await x.sleep(250); x.out('Building dependency tree... Done');
      for (var i = 0; i < pk.length; i++) {
        var n = pk[i];
        if (!/^[a-z0-9][a-z0-9.+-]*$/.test(n)) { x.err('E: Unable to locate package ' + n); continue; }
        if (sub === 'install') {
          if (S.pkgs[n]) { x.out(n + ' is already the newest version (1.0).'); continue; }
          x.out('The following NEW packages will be installed:'); x.out('  ' + n);
          x.out('0 upgraded, 1 newly installed, 0 to remove and 0 not upgraded.');
          x.out('Get:1 https://mirror.example stable/main amd64 ' + n + ' amd64 1.0 [' + pkgSize(n) + ' kB]');
          await bar(x, 'Unpacking ' + n, 1200);
          x.out('Setting up ' + n + ' (1.0) ...');
          S.pkgs[n] = 1;
        } else {
          if (!S.pkgs[n]) { x.out('Package \'' + n + '\' is not installed, so not removed'); continue; }
          x.out('The following packages will be REMOVED:'); x.out('  ' + n);
          await bar(x, 'Removing ' + n, 700);
          delete S.pkgs[n];
        }
      }
      x.dim('(simulated — nothing was installed on your computer)');
    }
  });
  function simpleInstaller(opts) {
    return async function (args, x) {
      var sub = (args[0] || '').toLowerCase(), pk = args.slice(1).filter(function (v) { return !/^[-\/]/.test(v); })[0];
      if (!sub) { x.out(opts.usage); return; }
      if (opts.root && !S.root) { x.err(opts.rootMsg); S.status = 1; return; }
      if (sub === 'list') { Object.keys(S.pkgs).sort().forEach(function (p) { x.out(u.pad(p, 24) + '1.0'); }); return; }
      if (sub === 'search' || sub === 'find') { x.out(u.pad('Name', 24) + 'Version'); x.out(u.pad(pk || '', 24) + '1.0'); return; }
      if (!/^(install|add|i|-s|-S|uninstall|remove|rm|-r|-R)$/i.test(sub) || !pk) { x.out(opts.usage); return; }
      var remove = /^(uninstall|remove|rm|-r|-R)$/i.test(sub) && sub !== '-S';
      for (var i = 0; i < opts.pre.length; i++) { x.out(opts.pre[i].replace(/PKG/g, pk)); await x.sleep(300); }
      await bar(x, (remove ? 'Removing ' : 'Downloading ') + pk, 1100);
      x.out((remove ? opts.removed : opts.done).replace(/PKG/g, pk));
      if (remove) delete S.pkgs[pk]; else S.pkgs[pk] = 1;
      x.dim('(simulated — nothing was installed on your computer)');
    };
  }
  cmd({ name: 'dnf', alias: ['yum'], os: 'linux', cat: 'Packages', desc: 'install software on Fedora / RHEL (simulated)', usage: 'sudo dnf install <pkg>', ex: ['sudo dnf install htop'], see: { linux: 'apt (Debian/Ubuntu)', cmd: 'winget install' },
    run: simpleInstaller({ usage: 'usage: dnf [options] COMMAND', root: true, rootMsg: 'Error: This command has to be run with superuser privileges (under the root user on most systems).', pre: ['Last metadata expiration check: 0:12:04 ago.', 'Dependencies resolved.'], done: 'Installed:\n  PKG-1.0.x86_64\n\nComplete!', removed: 'Removed:\n  PKG-1.0.x86_64\n\nComplete!' }) });
  cmd({ name: 'pacman', os: 'linux', cat: 'Packages', desc: 'install software on Arch Linux (simulated)', usage: 'sudo pacman -S <pkg>', ex: ['sudo pacman -S htop'],
    run: simpleInstaller({ usage: 'usage:  pacman <operation> [...]\n  pacman -S <pkg>   install\n  pacman -R <pkg>   remove', root: true, rootMsg: 'error: you cannot perform this operation unless you are root.', pre: ['resolving dependencies...', 'looking for conflicting packages...'], done: ':: Processing package changes...\n(1/1) installing PKG', removed: '(1/1) removing PKG' }) });
  cmd({ name: 'brew', os: 'linux', cat: 'Packages', desc: 'Homebrew package manager for macOS / Linux (simulated)', usage: 'brew install <pkg>', ex: ['brew install htop'],
    run: simpleInstaller({ usage: 'Example usage:\n  brew search TEXT\n  brew install FORMULA', pre: ['==> Fetching PKG', '==> Downloading https://ghcr.io/v2/homebrew/core/PKG'], done: '==> Pouring PKG--1.0.bottle.tar.gz\n==> Summary\n  /home/linuxbrew/.linuxbrew/Cellar/PKG/1.0', removed: 'Uninstalling /home/linuxbrew/.linuxbrew/Cellar/PKG/1.0...' }) });
  cmd({ name: 'winget', ci: true, os: 'win', cat: 'Packages', desc: 'Windows Package Manager (simulated)', usage: 'winget install <pkg>   ·   winget search <pkg>   ·   winget list', ex: ['winget search vscode', 'winget install Git.Git'], see: { linux: 'apt install', ps: 'winget / Install-Module' },
    run: simpleInstaller({ usage: 'Windows Package Manager v1.9 (simulated)\nusage: winget [<command>] [<options>]\n  install  search  list  upgrade  uninstall', pre: ['Found PKG [PKG] Version 1.0', 'This application is licensed to you by its owner.'], done: 'Successfully installed', removed: 'Successfully uninstalled' }) });
  cmd({ name: 'choco', ci: true, os: 'win', cat: 'Packages', desc: 'Chocolatey package manager (simulated, needs admin)', usage: 'choco install <pkg>', ex: ['sudo choco install git'],
    run: simpleInstaller({ usage: 'Chocolatey v2.3.0 (simulated)\nUsage: choco install <pkg> | choco list', root: true, rootMsg: 'Chocolatey detected you are not running from an elevated command shell (cmd/powershell).', pre: ['Installing the following packages:', 'PKG'], done: 'The install of PKG was successful.', removed: 'PKG has been successfully uninstalled.' }) });
  cmd({ name: 'pip', alias: ['pip3'], os: 'all', cat: 'Packages', desc: 'install Python packages (simulated)', usage: 'pip install <pkg>', ex: ['pip install requests'],
    run: simpleInstaller({ usage: 'Usage:\n  pip <command> [options]\n  install, uninstall, list', pre: ['Collecting PKG'], done: 'Successfully installed PKG-1.0', removed: 'Successfully uninstalled PKG-1.0' }) });
  cmd({ name: 'npm', os: 'all', cat: 'Packages', desc: 'install Node.js packages (simulated)', usage: 'npm install <pkg>', ex: ['npm install express'],
    run: simpleInstaller({ usage: 'npm <command>\n\nUsage:\n  npm install <pkg>\n  npm uninstall <pkg>\n  npm list', pre: [], done: '\nadded 1 package, and audited 2 packages in 1s\n\nfound 0 vulnerabilities', removed: '\nremoved 1 package in 1s' }) });
}());
