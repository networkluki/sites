// A pretend server for the rollout script: a folder instead of /etc, /run and /root, and stand-ins for nft, iptables,
// unshare, mount and systemd. The shell, flock, cksum, awk, cp and mv are the real ones, and so are the processes that
// a login is recognised by. The same script was run with the real tools as well; the page says how much.
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cksum, tryScript } from "../rollout.js";

// Tables are files with the text of the table. A network of its own is a folder of its own.
const TOOLS = {
  nft: `
[ "$1" != -s ] || shift
load() { # $1: a file; the tables are in $W
  [ "$1" != "$SERVER/etc/nftables.conf" ] || [ ! -e "$NET/bind" ] || set -- "$(cat "$NET/bind")"
  [ $((depth = depth + 1)) -lt 16 ] || { echo "Error: include nested too deeply" >&2; return 1; }
  in=
  while IFS= read -r line || [ -n "$line" ]; do
    if [ -n "$in" ]; then
      printf '%s\\n' "$line" >> "$W/$in"
      [ "$line" != "}" ] || in=
      case $line in *syntax*|*'xt match'*) echo "Error: syntax error" >&2; return 1;; *nosuch*) echo "Error: Interface does not exist" >&2; return 1;; esac
      continue
    fi
    case $line in
      ''|'#'*) ;;
      'flush ruleset') for f in "$W"/*; do [ ! -e "$f" ] || rm -f "$f"; done;;
      'delete table '*) [ -e "$W/\${line#delete table }" ] || { echo "Error: No such file or directory" >&2; return 1; }; rm -f "$W/\${line#delete table }";;
      'table '*' {') in=\${line#table }; in=\${in% ?};;
      'table '*) [ -e "$W/\${line#table }" ] || : > "$W/\${line#table }";;
      'include '*) f=\${line#*\\"}; f=\${f%\\"*}; for f in $f; do if [ -e "$f" ]; then (load "$f") || return 1; elif [ "\${f%\\*.nft}" = "$f" ]; then echo "Error: File not found: $f" >&2; return 1; fi; done;;
      *) echo "Error: $line" >&2; return 1;;
    esac
  done < "$1"
}
show() { echo "table $1 {"; [ ! -s "$NET/t/$1" ] || grep -vx '}' "$NET/t/$1"; echo "}"; }
case $1 in
  -f)
    W=$(mktemp -d "$SERVER/work.XXXXXX"); cp "$NET"/t/* "$W"/ 2> /dev/null; depth=0
    if [ "$2" = - ]; then cat > "$W.in"; set -- -f "$W.in"; fi
    load "$2" || exit 1
    T=$(cd "$NET/t" && pwd -P); rm -rf "$T"; mv "$W" "$T";;
  add) : > "$NET/t/$3 $4";;
  list)
    case $2 in
      tables) for f in "$NET"/t/*; do [ ! -e "$f" ] || echo "table \${f##*/}"; done;;
      table) [ -e "$NET/t/$3 $4" ] && show "$3 $4";;
      ruleset) for f in "$NET"/t/*; do [ ! -e "$f" ] || show "\${f##*/}"; done;;
    esac;;
esac`,
  // iptables sees only its own tables: those with a line that nft cannot read back.
  "iptables-nft-save": `grep -q "xt match" "$NET/t/ip $2" 2> /dev/null || { echo "# Table $2 is incompatible"; exit 0; }; echo "*$2"; grep -v '^}' "$NET/t/ip $2"; echo COMMIT`,
  "iptables-nft-restore": `sed '/^[*]/d; s/^COMMIT$/}/' > "$NET/t/ip filter"`,
  unshare: `
new=$(mktemp -d "$SERVER/net.XXXXXX"); mkdir "$new/t"; own=
while :; do case $1 in -n) own=1; shift;; -m) shift;; *) break;; esac; done
[ -n "$own" ] || { rmdir "$new/t"; ln -s "$NET/t" "$new/t"; }
NET=$new exec "$@"`,
  mount: `case $1 in --bind) echo "$2" > "$NET/bind";; esac`,
  ip: ":",
  readlink: "echo net:[1]",
  sync: ":",
  id: "echo 0",
  systemctl: `
[ "$1" != -q ] || { shift; exec > /dev/null; }
case "$*" in
  "show -p ExecStart --value nftables.service") echo "{ path=/usr/sbin/nft ; argv[]=/usr/sbin/nft -f $SERVER/etc/nftables.conf ; }";;
  "is-active nft-try-back.timer") [ -e "$SERVER/timer" ];;
  "stop nft-try-back.timer") rm -f "$SERVER/timer";;
  "start nft-try-back.service") [ -e "$SERVER/timer" ] && sh "$SERVER/timer";;
  "is-enabled nftables.service") [ -e "$SERVER/enabled" ];;
  "enable nftables.service") : > "$SERVER/enabled";;
  "disable nftables.service") rm -f "$SERVER/enabled";;
  *) exit 1;;
esac`,
  "systemd-run": `
[ ! -e "$SERVER/notimer" ] || { echo "Failed to start" >&2; exit 1; }
[ ! -e "$SERVER/timer" ] || { echo "Unit was already loaded" >&2; exit 1; }
now=1; while :; do case $1 in --on-active=*) now=; shift;; --*) shift;; *) break;; esac; done
if [ -n "$now" ]; then exec "$@"; fi
echo "exec $*" > "$SERVER/timer"`,
};
export const missing = () => process.platform !== "linux" || spawnSync("sh", ["-c", "for c in flock cksum awk cmp mktemp; do command -v $c || exit 1; done; cp --version"]).status !== 0;

/** words: what the script says; conf: /etc/nftables.conf; running: the rules that run (the same, if not given). */
export function startServer(dir, words, conf, running = conf) {
  for (const d of ["etc/nftables.d", "root", "run", "bin", "main/t"]) mkdirSync(join(dir, d), { recursive: true });
  for (const [name, body] of Object.entries(TOOLS)) {
    writeFileSync(join(dir, "bin", name), `#!/bin/sh\n${body}\n`);
    chmodSync(join(dir, "bin", name), 0o755);
  }
  copyFileSync("/bin/sh", join(dir, "bin/sshd"));
  chmodSync(join(dir, "bin/sshd"), 0o755);
  const at = (path) => join(dir, path);
  const read = (path) => (existsSync(at(path)) ? readFileSync(at(path), "utf8") : null);
  const env = { PATH: `${at("bin")}:${process.env.PATH}`, SERVER: dir, NET: at("main") };
  const run = (script, more = {}) => spawnSync("sh", ["-c", script], { encoding: "utf8", env: { ...env, ...more }, cwd: dir });
  const rules = () => run("nft list ruleset").stdout;
  writeFileSync(at("etc/nftables.conf"), running);
  if (run(`nft -f ${at("etc/nftables.conf")}`).status !== 0) throw new Error("the rules at the start do not load");
  writeFileSync(at("etc/nftables.conf"), conf);
  // The script itself, with its folders moved and its checksum worked out again.
  const lines = tryScript(words).replace(/\/(run|etc|root)\//g, `${dir}/$1/`).replace("PATH=/usr/sbin", `PATH=${at("bin")}:/usr/sbin`).split("\n");
  const { sum, size } = cksum(lines.slice(3).join("\n"));
  lines[2] = lines[2].replace(/"\d+ \d+"/, `"${sum} ${size}"`);
  const script = lines.join("\n");
  const install = (text = script) => writeFileSync(at("root/nft-try.sh"), text);
  install();
  const plain = (out) => out.replaceAll(`${dir}/`, "/");
  const command = (word) => `sh ${at("root/nft-try.sh")} ${word}`;
  // The one that listens: older than every login.
  const listener = spawn(at("bin/sshd"), ["-c", `while read -r c; do "${at("bin/sshd")}" -c "$c; :"; done; :`], { env, cwd: dir, stdio: ["pipe", "ignore", "ignore"] });
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  /** Runs the script in a login that begins now. from: the address it comes from. */
  const login = async (word, from = "203.0.113.5") => {
    const out = at(`out${Math.random()}`);
    listener.stdin.write(`SSH_CONNECTION='${from} 50000 192.0.2.1 22' ${command(word)} > ${out}.part 2>&1; mv ${out}.part ${out}\n`);
    for (let i = 0; i < 600; i++) {
      if (existsSync(out)) return plain(readFileSync(out, "utf8"));
      await wait(50);
    }
    throw new Error("the login never ends");
  };
  return {
    at, read, rules, install, script, login, wait,
    write: (path, text) => writeFileSync(at(path), text),
    /** The script in a session that has been open all the time, or in the console. */
    say: (word = "") => plain(run(command(word)).stdout),
    timer: () => existsSync(at("timer")),
    /** The three minutes have passed. */
    fire: () => run('[ ! -e "$SERVER/timer" ] || { mv "$SERVER/timer" "$SERVER/fired"; sh "$SERVER/fired"; }'),
    /** What the next start loads: nothing is left in /run, and there are no rules. */
    restart: () => run(`rm -rf "$SERVER"/run/* "$SERVER/timer" "$NET"/t/*; [ ! -e "$SERVER/enabled" ] || nft -f ${at("etc/nftables.conf")}; nft list ruleset`).stdout,
    saved: () => readdirSync(at("root")).filter((f) => f.startsWith("nftables.conf-old")),
    leftover: () => readdirSync(at("etc")).filter((f) => f.includes("nft-try")),
    stop: () => listener.kill(),
  };
}
