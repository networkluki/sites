/* networkluki terminal — files in the virtual file system */
(function () {
  'use strict';
  var NL = window.NL, C = NL.config;

  function today(h, m, s) {
    var d = new Date(), u = NL.util;
    return u.MON[d.getMonth()] + ' ' + u.lpad(d.getDate(), 2) + ' ' + u.two(h) + ':' + u.two(m) + ':' + u.two(s);
  }

  NL.buildFS = function () {
    var D = NL.D, F = NL.F;

    var readme = [
      '# Welcome to the ' + C.host + ' terminal',
      '',
      'This is a simulated shell that runs entirely in your browser.',
      'Nothing you type here can touch your real computer, so experiment freely.',
      '',
      'Good first commands:',
      '  help                 list every command (Linux, Unix, Windows CMD, PowerShell)',
      '  man ls               learn what a command does + its Windows/PowerShell twin',
      '  ls -la               list files, including hidden ones',
      '  cat notes/equivalents.txt   Linux vs CMD vs PowerShell, side by side',
      '  neofetch             system info, the fun way',
      '  cmd | powershell | bash      switch shell style',
      '',
      'Mini lesson: make a script executable and run it',
      '  cd scripts',
      '  ./backup.sh          -> Permission denied',
      '  chmod +x backup.sh',
      '  ./backup.sh          -> it runs!',
      '',
      'Pipes and redirection work too:',
      '  grep Failed /var/log/auth.log | wc -l',
      '  echo "hello" > hello.txt && cat hello.txt',
      ''
    ].join('\n');

    var about = [
      C.name,
      '='.repeat(C.name.length),
      'Self-taught developer focused on Linux, backend systems,',
      'automation and defensive security. Based in Sweden.',
      '',
      'Websites: https://' + C.site + '  ·  https://' + C.altSite,
      ''
    ].join('\n');

    var skills = [
      'Linux & Unix administration',
      'Backend systems',
      'Automation & scripting (bash, PowerShell)',
      'Networking',
      'Infrastructure',
      'Defensive security & hardening',
      ''
    ].join('\n');

    var linux = [
      'LINUX / UNIX CHEATSHEET',
      '=======================',
      '',
      'Navigation',
      '  pwd                     print working directory',
      '  ls -la                  list all files with details',
      '  cd /path                change directory  (cd .. = up, cd ~ = home, cd - = back)',
      '  tree                    show folders as a tree',
      '',
      'Files',
      '  mkdir -p a/b            create nested folders',
      '  touch file              create an empty file / update its time',
      '  cp -r src dst           copy (-r for folders)',
      '  mv old new              move or rename',
      '  rm -r dir               delete (careful: there is no recycle bin)',
      '  chmod +x script.sh      make a file executable',
      '',
      'Reading & searching',
      '  cat file / less file    show a file',
      '  head -n 5 / tail -n 5   first / last lines',
      '  grep -in "text" file    search (ignore case, show line numbers)',
      '  find . -name "*.txt"    find files by name',
      '  wc -l file              count lines',
      '',
      'Pipes & redirection',
      '  cmd1 | cmd2             send output of cmd1 into cmd2',
      '  cmd > file              write output to a file (overwrite)',
      '  cmd >> file             append to a file',
      '  cmd1 && cmd2            run cmd2 only if cmd1 succeeded',
      '',
      'System & processes',
      '  uname -a, uptime, free -h, df -h, lscpu',
      '  ps aux, top, kill PID, systemctl status nginx, journalctl -n 20',
      '',
      'Network',
      '  ip a, ping -c 4 host, traceroute host, dig host, ss -tulpn, curl -I https://site',
      '',
      'Security',
      '  sudo cmd                run as administrator (root)',
      '  ufw status, fail2ban-client status sshd, sha256sum file, openssl rand -hex 16',
      ''
    ].join('\n');

    var windows = [
      'WINDOWS CMD CHEATSHEET',
      '======================',
      '(Windows commands are case-insensitive: DIR = dir)',
      '',
      'Navigation',
      '  cd                      show current folder',
      '  cd folder / cd ..       change folder / go up',
      '  dir                     list files      dir /b = names only',
      '  tree /f                 folders and files as a tree',
      '',
      'Files',
      '  md name                 make a folder',
      '  copy a b / move a b     copy / move',
      '  ren old new             rename',
      '  del file                delete a file',
      '  rd /s folder            delete a folder and its contents',
      '  type file               show a file',
      '  findstr /i "text" file  search in files',
      '',
      'System',
      '  ver, systeminfo, hostname, whoami, set, tasklist, taskkill /PID 1234',
      '  sfc /scannow            check system files',
      '  chkdsk                  check the disk',
      '',
      'Network',
      '  ipconfig /all           network adapters',
      '  ping host, tracert host, nslookup host, netstat -an, getmac, arp -a',
      ''
    ].join('\n');

    var ps = [
      'POWERSHELL CHEATSHEET',
      '=====================',
      '(Cmdlets are Verb-Noun and case-insensitive. Many have short aliases.)',
      '',
      '  Get-Help <cmd>                    help        (alias: help, man)',
      '  Get-Command                       list commands (alias: gcm)',
      '  Get-Location                      pwd         (alias: gl, pwd)',
      '  Set-Location path                 cd          (alias: sl, cd)',
      '  Get-ChildItem                     ls / dir    (alias: gci, ls, dir)',
      '  Get-Content file                  cat / type  (alias: gc, cat)',
      '  New-Item -ItemType Directory x    mkdir',
      '  Copy-Item / Move-Item / Remove-Item / Rename-Item',
      '  Select-String -Pattern x file     grep / findstr (alias: sls)',
      '  Get-Process / Stop-Process -Id n  ps / kill   (alias: gps, kill)',
      '  Get-Service                       services    (alias: gsv)',
      '  Test-Connection host              ping',
      '  Resolve-DnsName host              nslookup',
      '  Get-NetIPAddress                  ipconfig',
      '  Get-FileHash file                 sha256sum',
      '  Get-ExecutionPolicy / Set-ExecutionPolicy RemoteSigned -Scope CurrentUser',
      '',
      'Pipes pass objects, not just text:',
      '  Get-Process | Select-String node',
      ''
    ].join('\n');

    var eq = [
      'SAME TASK, THREE SHELLS',
      '=======================',
      '',
      'Task                    Linux / Unix        Windows CMD        PowerShell',
      '----------------------  ------------------  -----------------  ----------------------',
      'Where am I?             pwd                 cd                 Get-Location',
      'List files              ls -la              dir                Get-ChildItem',
      'Change folder           cd dir              cd dir             Set-Location dir',
      'Show a file             cat file            type file          Get-Content file',
      'New folder              mkdir dir           md dir             New-Item -ItemType Directory dir',
      'Copy                    cp a b              copy a b           Copy-Item a b',
      'Move / rename           mv a b              move a b / ren     Move-Item a b',
      'Delete file             rm file             del file           Remove-Item file',
      'Delete folder           rm -r dir           rd /s dir          Remove-Item -Recurse dir',
      'Search text             grep x file         findstr x file     Select-String x file',
      'Clear screen            clear               cls                Clear-Host',
      'Processes               ps aux              tasklist           Get-Process',
      'Kill a process          kill PID            taskkill /PID n    Stop-Process -Id n',
      'Network config          ip a                ipconfig           Get-NetIPAddress',
      'Ping                    ping -c 4 host      ping host          Test-Connection host',
      'DNS lookup              dig host            nslookup host      Resolve-DnsName host',
      'Trace route             traceroute host     tracert host       Test-NetConnection -TraceRoute',
      'Open ports              ss -tulpn           netstat -an        Get-NetTCPConnection',
      'Environment             env                 set                Get-ChildItem Env:',
      'File hash               sha256sum file      certutil -hashfile Get-FileHash file',
      'System info             uname -a            systeminfo         Get-ComputerInfo',
      ''
    ].join('\n');

    var backup = [
      '#!/usr/bin/env bash',
      '# backup.sh - tiny demo script. Run it with: ./backup.sh',
      '# (first make it executable: chmod +x backup.sh)',
      'echo "Starting backup of $HOME/projects ..."',
      'mkdir -p /tmp/backup',
      'cp -r ~/projects /tmp/backup/',
      'echo "Done. Backup contents:"',
      'tree /tmp/backup',
      ''
    ].join('\n');

    var hello = [
      '# hello.ps1 - PowerShell demo. Run with: .\\hello.ps1',
      'Write-Output "Hello from PowerShell, $env:USERNAME!"',
      'Get-Date',
      ''
    ].join('\n');

    var bat = [
      '@echo off',
      'REM hello.bat - Windows batch demo. Run with: hello.bat',
      'echo Hello from a batch file, %USERNAME%!',
      'ver',
      ''
    ].join('\n');

    var projects = [
      'PROJECTS',
      '========',
      C.site + '      this website',
      C.altSite + '     personal site',
      ''
    ].join('\n');

    var bashrc = [
      '# ~/.bashrc',
      "alias ll='ls -l'",
      "alias la='ls -a'",
      "alias ..='cd ..'",
      'export EDITOR=nano',
      ''
    ].join('\n');

    var auth = [
      today(3, 12, 44) + ' ' + C.host + ' sshd[2211]: Failed password for invalid user admin from 203.0.113.45 port 51122 ssh2',
      today(3, 12, 47) + ' ' + C.host + ' sshd[2211]: Failed password for invalid user admin from 203.0.113.45 port 51122 ssh2',
      today(3, 13, 2) + ' ' + C.host + ' sshd[2219]: Failed password for root from 203.0.113.45 port 51190 ssh2',
      today(4, 40, 11) + ' ' + C.host + ' sshd[2302]: Invalid user test from 198.51.100.23 port 40022',
      today(4, 40, 13) + ' ' + C.host + ' sshd[2302]: Failed password for invalid user test from 198.51.100.23 port 40022 ssh2',
      today(4, 41, 0) + ' ' + C.host + ' fail2ban.actions[812]: NOTICE [sshd] Ban 203.0.113.45',
      today(5, 2, 9) + ' ' + C.host + ' sshd[2410]: Failed password for invalid user oracle from 198.51.100.77 port 33310 ssh2',
      today(5, 2, 12) + ' ' + C.host + ' fail2ban.actions[812]: NOTICE [sshd] Ban 198.51.100.77',
      today(8, 1, 2) + ' ' + C.host + ' sshd[2890]: Accepted publickey for ' + C.user + ' from 192.168.1.20 port 50412 ssh2: ED25519',
      today(8, 1, 2) + ' ' + C.host + ' sshd[2890]: pam_unix(sshd:session): session opened for user ' + C.user,
      today(8, 5, 31) + ' ' + C.host + ' sudo:     ' + C.user + ' : TTY=pts/0 ; PWD=/home/' + C.user + ' ; USER=root ; COMMAND=/usr/bin/apt update',
      ''
    ].join('\n');

    var syslog = [
      today(7, 59, 58) + ' ' + C.host + ' systemd[1]: Started nginx.service - A high performance web server.',
      today(7, 59, 58) + ' ' + C.host + ' systemd[1]: Started ssh.service - OpenBSD Secure Shell server.',
      today(7, 59, 59) + ' ' + C.host + ' kernel: [UFW BLOCK] IN=eth0 SRC=198.51.100.23 DST=192.168.1.42 PROTO=TCP DPT=23',
      today(8, 0, 0) + ' ' + C.host + ' CRON[1022]: (' + C.user + ') CMD (/home/' + C.user + '/scripts/backup.sh)',
      today(8, 0, 3) + ' ' + C.host + ' systemd[1]: Started fail2ban.service - Fail2Ban Service.',
      ''
    ].join('\n');

    return D({
      bin: D(),
      etc: D({
        hostname: F(C.host + '\n', '-rw-r--r--', 120),
        'os-release': F('NAME="' + C.host + ' Linux"\nPRETTY_NAME="' + C.host + ' Linux (simulated)"\nID=' + C.host + '\nVERSION_ID="1.0"\nHOME_URL="https://' + C.site + '"\n', '-rw-r--r--', 120),
        motd: F('Welcome to ' + C.host + '. Be kind, patch often, read the logs.\n', '-rw-r--r--', 30),
        hosts: F('127.0.0.1   localhost\n127.0.1.1   ' + C.host + '\n::1         localhost ip6-localhost\n', '-rw-r--r--', 120),
        passwd: F('root:x:0:0:root:/root:/bin/bash\n' + C.user + ':x:1000:1000:' + C.name + ':/home/' + C.user + ':/bin/bash\n', '-rw-r--r--', 120)
      }, 120),
      home: D({
        [C.user]: D({
          '.bashrc': F(bashrc, '-rw-r--r--', 40),
          'README.md': F(readme, '-rw-r--r--', 1),
          'about.txt': F(about, '-rw-r--r--', 3),
          'skills.txt': F(skills, '-rw-r--r--', 3),
          notes: D({
            'linux-cheatsheet.txt': F(linux, '-rw-r--r--', 5),
            'windows-cheatsheet.txt': F(windows, '-rw-r--r--', 5),
            'powershell-cheatsheet.txt': F(ps, '-rw-r--r--', 5),
            'equivalents.txt': F(eq, '-rw-r--r--', 4)
          }, 4),
          projects: D({ 'README.txt': F(projects, '-rw-r--r--', 2) }, 2),
          scripts: D({
            'backup.sh': F(backup, '-rw-r--r--', 6),
            'hello.ps1': F(hello, '-rw-r--r--', 6),
            'hello.bat': F(bat, '-rw-r--r--', 6)
          }, 6)
        }, 1)
      }, 120),
      tmp: D(),
      usr: D({ bin: D(), local: D({ bin: D() }) }, 120),
      var: D({ log: D({ 'auth.log': F(auth, '-rw-r-----'), syslog: F(syslog, '-rw-r-----') }) }, 120),
      Windows: D({ System32: D() }, 120)
    });
  };
}());
