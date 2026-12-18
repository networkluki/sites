# networkluki terminal

An interactive, **simulated** terminal for [networkluki.com](https://networkluki.com) by Luki Hackwell.
Visitors can practise **Linux / Unix, Windows CMD and PowerShell** commands safely in the browser —
nothing typed here can touch their real computer.

## Features

- **168 commands / 282 names** including aliases: files, text search, system, processes, services,
  network, security, package managers and a few fun ones (`help` lists them all, colour-coded by platform)
- `man <command>` explains any command **and shows the same task in the other shells**
  (e.g. `man grep` → CMD: `findstr`, PowerShell: `Select-String`)
- Three shell styles: `bash` (default), `cmd` and `powershell` — prompt, paths and output formats change
- A virtual file system with cheatsheets, logs and demo scripts (`cat README.md` inside the terminal)
- Pipes `|`, redirection `>` `>>`, `&&`, `||`, `;`, variables (`$HOME`, `%USERNAME%`, `$env:USERNAME`),
  aliases, globbing (`*.txt`), history (`↑ ↓`, `!!`, `!3`), Tab completion, Ctrl+C, Ctrl+L
- Runnable scripts: `chmod +x backup.sh && ./backup.sh`, `hello.bat`, `.\hello.ps1` (after `Set-ExecutionPolicy`)
- Real values where it is safe: date, calendar, CPU threads, screen size, SHA-256 hashes,
  `openssl rand`, `uuidgen`, `pwgen` (secure random, generated locally)
- Themes: `theme networkluki | matrix | amber | ubuntu | powershell | paper`, plus CMD `color 0a`
- Responsive with quick-command buttons on phones; respects *reduced motion*

## Files

```
index.html
favicon.svg / favicon.ico / site.webmanifest
assets/css/style.css        the only stylesheet
assets/js/terminal.js       engine: parser, pipes, history, completion, file system
assets/js/files.js          files inside the virtual file system
assets/js/banner.js         ASCII banner
assets/js/commands.js       help/man, files & folders, text & search
assets/js/system.js         system, processes, services, shell, fun, welcome screen
assets/js/network.js        network, security, packages, sudo
assets/fonts/               JetBrains Mono (self-hosted, SIL OFL 1.1)
assets/img/bg.jpg           background (original, generated)
assets/icons/               app icons
```

## Rebrand

Edit `CONFIG` at the top of `assets/js/terminal.js`:

```js
var CONFIG = { user: 'luki', host: 'networkluki', name: 'Luki Hackwell',
               site: 'networkluki.com', altSite: 'lukihackwell.com' };
```

## Add a command

```js
NL.cmd({
  name: 'hello', os: 'linux', cat: 'Fun',            // os: linux | win | ps | all
  desc: 'say hello', usage: 'hello [name]', ex: ['hello world'],
  run: function (args, x) { x.out('Hello, ' + (args[0] || 'world') + '!'); }
});
```

## Security & privacy

- **No jQuery, no trackers, no external requests** — fonts and images are self-hosted
- Strict Content-Security-Policy (`script-src 'self'`, `connect-src 'none'`, no inline scripts or styles)
- All output is written with `textContent`, so typed input can never inject HTML
- Network commands are clearly marked as simulated and only use documentation IP ranges
  (RFC 5737 / RFC 3849); `nmap` only "scans" localhost

Tip: on the web server also send the CSP as an HTTP header and add `frame-ancestors 'none'`,
which cannot be set from a `<meta>` tag.

## On nqu97.github.io

Published as `sites/networkluki-terminal/`. Added for this site:

- `../_kit/nav.js`: the round "all sites" button (bottom left; on phones docked at the start of the quick-command row), and offline support.
- A visually hidden `<h1>` for screen readers.
- "Did you mean …?" no longer suggests `.` for short typos, and two swapped letters count as one typo (`grpe` → `grep`).
