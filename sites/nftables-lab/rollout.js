// The safe rollout: one script for the server, and the few commands that run it. Pure.
//
// The script is a state machine. Its states are files in /run/nft-try, so a restart clears them all, and each step
// moves one of them with a rename, which either succeeds or fails:
//
//   nothing  --try-->  waiting  (the timer runs, the old rules apply)  --the same try-->  waiting + loaded
//   waiting  --the timer, or back-->  undoing  -->  undone     (the old rules again)
//   waiting + loaded  --keep, in a new login-->  saving  -->  kept     (the new rules, also at the next start)
//   kept     --back-->  undoing  -->  undone
//
// try changes nothing until three things are proved: that the next start can load the file, that the old rules can be
// put back exactly, and that the timer runs. What is loaded and what is saved are the same bytes, a copy that try makes.
// What runs is always just what the next start gives. So tables that other programs have made go, and try stops to say
// which they are; the word anyway means that the reader accepts it.
import { PROBE_DEFAULTS } from "./exposure.js?v=7b76a23bcf";

const SCRIPT = `# nft-try.sh
# @about@
[ "$(tail -n +4 "$0" | cksum)" = "@SUM@" ] || { echo "@broken@"; exit 1; }
export PATH=/usr/sbin:/usr/bin:/sbin:/bin LC_ALL=C
umask 077
D=/run/nft-try
CONF=/etc/nftables.conf
TEXT=/root/new.nft
UNIT=nft-try-back
WAIT=\${NFT_TRY_WAIT:-180}
say() { printf '%s\\n' "$*"; }
no() { say "@no@ $*"; exit 1; }
lock() { exec 9> /run/nft-try.lock; flock -n 9 || no "@busy@"; }

# @cDump@
dump() {
  nft list tables | sort | while read -r word fam name; do
    nft -s list table "$fam" "$name" 2> /dev/null || echo "error $$"
    ipt=$(iptables_of "$fam" "$name") || continue
    $ipt -t "$name" 2>&1 | sed 's/^# [GC].*//; s/ \\[[0-9]*:[0-9]*\\]$//'
  done | awk '/^# Warning/ || NF == 0 { next }
    { sub(/[[:space:]]*# count [0-9]+$/, "") }
    /^[[:space:]](set|map) / { loose = 0 }
    /^[[:space:]]+flags .*(dynamic|timeout)/ { loose = 1 }
    loose && /^[[:space:]]+elements = / { skip = 1 }
    skip == 0
    / }$/ { skip = 0 }'
}
# @cFading@
fading() {
  awk '{ line = $0; gsub(/"[^"]*"/, "\\"\\""); sub(/^[[:space:]]+/, "", line) }
    /^table / { table = $2 " " $3 }
    /^[[:space:]](set|map) / { name = $1 " " $2 }
    /^[[:space:]]+elements = / { inside = 1 }
    inside && / expires / && ! seen[table, name]++ { print table ": " name }
    / }$/ { inside = 0 }
    /^[[:space:]][[:space:]]+(.* )?(meta (hour|day|time)|quota) / { print table ": " line }'
}
# @cOthers@
strange() {
  awk '/^table / { name = $0; if (FILENAME == ARGV[1]) list[++n] = name }
    { text[FILENAME, name] = text[FILENAME, name] $0 "\\n" }
    END { for (i = 1; i <= n; i++) {
      old = text[ARGV[1], list[i]]
      if (old != text[ARGV[2], list[i]] && old != text[ARGV[3], list[i]]) print list[i]
    } }' "$1" "$2" "$3" | sed 's/ {$//'
}
iptables_of() {
  case "$2" in filter|nat|mangle|raw|security) ;; *) return 1;; esac
  case "$1" in ip) c=iptables-nft-save;; ip6) c=ip6tables-nft-save;; *) return 1;; esac
  command -v $c
}

# @cStart@
like_start() {
  mount --bind "$1" $CONF && cd / || exit 1
  for d in /root /home /tmp /run /sys/fs/cgroup; do
    [ ! -d $d ] || mount -t tmpfs none $d || exit 1
  done
}

# @cBack@
way_back() {
  { echo 'flush ruleset'; nft -s list ruleset 2> /dev/null; } > $D/back/nft
  ipset save > $D/back/ipset 2> /dev/null
  modprobe dummy numdummies=0 2> /dev/null
  unshare -n sh $D/run.sh --proof && return
  { echo 'flush ruleset'
    nft list tables | while read -r word fam name; do
      ipt=$(iptables_of "$fam" "$name") && $ipt -t "$name" 2>/dev/null | grep -q "^\\*$name\\$" &&
        $ipt -t "$name" >> $D/back/$fam || nft -s list table "$fam" "$name" 2> /dev/null
    done; } > $D/back/nft
  unshare -n sh $D/run.sh --proof
}
restore() {
  nft -f $D/back/nft || return 1
  [ ! -e $D/back/ip ] || iptables-nft-restore < $D/back/ip || return 1
  [ ! -e $D/back/ip6 ] || ip6tables-nft-restore < $D/back/ip6
}

doubles() {
  for i in /sys/class/net/*/ifindex; do
    n=\${i%/ifindex} n=\${n##*/}
    [ "$n" = lo ] || ip link add name "$n" index "$(cat "$i")" type dummy
  done 2> /dev/null
}

try() {
  number='' anyway=''
  for a; do
    if [ "$a" = anyway ]; then anyway=1
    elif [ -n "$a" ] && [ -z "$(printf %s "$a" | tr -d 0-9)" ]; then number=$a
    else no "@usage@"
    fi
  done
  for c in nft ip unshare flock systemd-run awk; do
    command -v $c > /dev/null || no "@tool@ $c"
  done
  lock
  [ ! -e $D/waiting ] || no "@waiting@"
  [ ! -e $D/saving ] || no "@saving@"
  [ ! -e $D/undoing ] || no "@undoing@"
  [ "$(readlink /proc/self/ns/net)" = "$(readlink /proc/1/ns/net)" ] || no "@space@"
  case "$(systemctl show -p ExecStart --value nftables.service)" in *"/nft -f $CONF ;"*) ;; *) no "@service@";; esac
  [ -f $CONF ] && [ ! -L $CONF ] || no "@service@"
  [ -s $TEXT ] || no "@noText@"
  nft list tables > /dev/null && unshare -n -m true || no "@space@"
  [ ! -e $D/kept ] || say "@forgets@"
  rm -rf /run/nft-try
  mkdir -p $D/back && cp "$0" $D/run.sh && cp $TEXT $D/text && cp -p $CONF $D/conf || no "@files@"
  if [ -n "$number" ]; then
    [ "$(awk '{ gsub(/[ \\t\\r\\v\\f]+/, " "); sub(/^ /, ""); sub(/ $/, "") } $0 != ""' $D/text |
      cksum | cut -d ' ' -f 1)" = "$number" ] || no "@otherText@"
  fi
  # @cNext@
  how="@whole@"
  if unshare -n -m sh $D/run.sh --whole; then cp $D/text $D/next
  elif tail -c "$(wc -c < $D/text)" $D/conf | cmp -s - $D/text; then how="@there@"; cp $D/conf $D/next
  else how="@added@ $(($(wc -l < $D/conf) + 2))"; { cat $D/conf; echo; cat $D/text; } > $D/next
  fi || no "@files@"
  if ! unshare -n -m sh $D/run.sh --start > $D/rules 2> $D/errors 3> $D/fading; then
    cat $D/errors
    say "$how"
    ! grep -q 'Interface does not exist' $D/errors || say "@byName@"
    no "@refused@"
  fi
  dump > $D/old
  way_back 2> $D/errors || { cat $D/errors; no "@noWay@"; }
  unshare -n -m sh $D/run.sh --was > $D/was 2> /dev/null
  strange $D/old $D/rules $D/was > $D/gone
  dump | cmp -s - $D/old || no "@moving@"
  if [ -z "$anyway" ] && [ -s $D/gone -o -s $D/fading ]; then
    [ ! -s $D/gone ] || { say "@goes@"; sed 's/^/  /' $D/gone; }
    [ ! -s $D/fading ] || { say "@fades@"; sed 's/^/  /' $D/fading; }
    no "@anyway@"
  fi

  # @cArm@
  systemctl stop $UNIT.timer 2> /dev/null
  : > $D/waiting
  date -d "+$WAIT seconds" +%H:%M:%S > $D/until
  systemd-run --quiet --collect --unit=$UNIT --on-active="$WAIT" --timer-property=AccuracySec=1s \\
    --property=Restart=on-failure --property=RestartSec=5 /bin/sh $D/run.sh --back &&
    systemctl -q is-active $UNIT.timer || { rm -f $D/waiting; no "@noTimer@"; }
  if ! unshare -m sh $D/run.sh --load; then
    rm -f $D/waiting
    systemctl stop $UNIT.timer
    no "@notLoaded@"
  fi
  [ -e $D/waiting ] || { restore; no "@tooSlow@"; }
  dump | cmp -s - $D/rules || { exec 9>&-; back > /dev/null; no "@otherwise@"; }
  ip neigh flush all > /dev/null 2>&1
  cut -d ' ' -f 22 /proc/self/stat > $D/loaded
  say "@loaded@ $(cat $D/until)" "@loadedMore@"
  say "$how"
  sed 's/^/@gone@ /' $D/gone
  others
  ! systemctl -q is-active fail2ban 2> /dev/null || say "@pause@"
}
others() {
  for u in ufw firewalld netfilter-persistent docker fail2ban; do
    ! systemctl -q is-enabled $u 2> /dev/null || say "@others@ $u"
  done
  [ -z "$(cat /proc/net/ip_tables_names /proc/net/ip6_tables_names 2> /dev/null)" ] || say "@legacy@"
}

# @cLogin@
login() {
  p=$$ child=$$ first= young=
  while [ "$p" -gt 1 ]; do
    s=$(cat /proc/$p/stat) || no "@notNew@"
    c=\${s#*(}
    set -- \${s##*) }
    case $c in sshd*|dropbear*)
      if [ $((\${20} - $(cat $D/loaded))) -gt 100 ]; then
        [ -n "$young" ] || first=$child
        young=1
      else
        [ -n "$young" ] || no "@notNew@"
        case "$(tr '\\0' ' ' < /proc/$p/cmdline)" in *@*|*'[priv]'*) no "@notNew@";; esac
      fi;;
    esac
    child=$p p=$2
  done
  [ -n "$young" ] || no "@notSsh@"
  set -- $(tr '\\0' '\\n' < /proc/$first/environ | sed -n 's/^SSH_CONNECTION=//p')
  [ $# -eq 4 ] || no "@notSsh@"
  [ "$1" != "$3" ] || no "@itself@"
}

# @cStarts@
starts() {
  systemctl -q is-enabled nftables.service && return
  : > $D/enabled
  systemctl -q enable nftables.service || no "@notEnabled@"
}
keep() {
  lock
  if [ -e $D/kept ]; then starts; say "@kept@"; return; fi
  [ -e $D/loaded ] && { [ -e $D/waiting ] || [ -e $D/saving ]; } || no "@notWaiting@"
  login
  cmp -s $CONF $D/conf || { [ -e $D/saving ] && cmp -s $CONF $D/next; } || no "@confChanged@"
  dump | cmp -s - $D/rules || no "@rulesChanged@"
  unshare -n -m sh $D/run.sh --start 2>&1 3> /dev/null | cmp -s - $D/rules || no "@startChanged@"
  # @cSave@
  cp -p $CONF $CONF.nft-try && cat $D/next > $CONF.nft-try && sync && cmp -s $CONF.nft-try $D/next &&
    cp -p --backup=numbered $D/conf /root/nftables.conf-old || { rm -f $CONF.nft-try; no "@notWritten@"; }
  [ -e $D/saving ] || mv $D/waiting $D/saving 2> /dev/null || { rm -f $CONF.nft-try; no "@late@"; }
  if ! mv -f $CONF.nft-try $CONF; then
    rm -f $CONF.nft-try
    exec 9>&-
    back
    no "@notWritten@"
  fi
  sync
  mv $D/saving $D/kept
  systemctl stop $UNIT.timer 2> /dev/null
  starts
  say "@kept@"
  [ -z "$(cmp $TEXT $D/text 2>&1)" ] || say "@textChanged@"
  nft list ruleset | fading > $D/fading
  [ ! -s $D/fading ] || { say "@fades@"; sed 's/^/  /' $D/fading; }
  others
}

# @cUndo@
back() {
  # @cLost@
  rm -f $D/lost
  [ -e $D/undoing ] || { dump > $D/now && strange $D/now $D/rules $D/old > $D/lost; } 2> /dev/null
  if [ -e $D/kept ] || [ -e $D/saving ]; then
    cmp -s $CONF $D/next || cmp -s $CONF $D/conf || no "@confChanged@"
    mv $D/kept $D/undoing 2> /dev/null || mv $D/saving $D/undoing
  fi
  [ -e $D/waiting ] || [ -e $D/undoing ] || no "@nothing@"
  systemctl start $UNIT.service 2> /dev/null ||
    systemd-run --quiet --collect --unit=$UNIT --property=Restart=on-failure --property=RestartSec=5 /bin/sh $D/run.sh --back
  n=0
  until [ -e $D/undone ]; do
    n=$((n + 1))
    [ $n -lt 60 ] || { cat $D/errors; no "@undoing@"; }
    sleep 1
  done
  say "@undone@"
  [ ! -s $D/lost ] || sed 's/^/@lost@ /' $D/lost
}
back_now() {
  mv $D/waiting $D/undoing 2> /dev/null
  [ -e $D/undoing ] || exit 0
  until restore 2> $D/errors; do sleep 5; done
  if cmp -s $CONF $D/next && ! cmp -s $CONF $D/conf; then
    until cp -p $D/conf $CONF.nft-try && sync && mv -f $CONF.nft-try $CONF; do sleep 5; done 2> $D/errors
  fi
  [ ! -e $D/enabled ] || systemctl -q disable nftables.service
  exec 9> /run/nft-try.lock
  flock 9
  dump | cmp -s - $D/old || until restore 2> $D/errors; do sleep 5; done
  mv $D/undoing $D/undone
  systemctl stop $UNIT.timer
}

[ "$(id -u)" = 0 ] || no "@root@"
case \${1:-} in
  try) shift; try "$@";;
  keep) keep;;
  back) back;;
  '')
    if [ -e $D/undoing ]; then no "@undoing@"
    elif [ -e $D/saving ]; then no "@saving@"
    elif [ -e $D/kept ]; then systemctl -q is-enabled nftables.service || no "@notEnabled@"; say "@kept@"
    elif [ -e $D/undone ]; then say "@undone@"
    elif [ ! -e $D/waiting ]; then say "@idle@"
    elif [ -e $D/loaded ]; then say "@loaded@ $(cat $D/until)" "@loadedMore@"
    else say "@halfway@ $(cat $D/until)"
    fi;;
  --back) back_now;;
  --proof)
    doubles
    [ ! -s $D/back/ipset ] || ipset restore < $D/back/ipset
    restore && dump | cmp -s - $D/old;;
  --load) like_start $D/next; printf 'flush ruleset\\ninclude "%s"\\n' $CONF | nft -f -;;
  --start) like_start $D/next; nft -f $CONF && dump && nft list ruleset | fading >&3;;
  --was) doubles; like_start $D/conf; nft -f $CONF && dump;;
  --whole)
    like_start $D/text
    nft add table inet nft-try-probe || exit 1
    for f in ip ip6 arp bridge netdev; do nft add table $f nft-try-probe 2> /dev/null; done
    nft -f $CONF 2> /dev/null && [ -z "$(nft list tables | grep nft-try-probe)" ];;
  *) no "@usage@";;
esac
`;
/** The checksum that the command cksum prints, for the bytes of a text. */
export function cksum(text) {
  const bytes = new TextEncoder().encode(text);
  let crc = 0;
  const add = (byte) => {
    crc ^= byte << 24;
    for (let i = 0; i < 8; i++) crc = crc & 0x80000000 ? (crc << 1) ^ 0x04c11db7 : crc << 1;
  };
  for (const byte of bytes) add(byte);
  for (let n = bytes.length; n > 0; n = Math.floor(n / 256)) add(n & 255);
  return { sum: ~crc >>> 0, size: bytes.length };
}
/**
 * The number that try compares /root/new.nft with: of its lines, without the empty ones. How much space there is
 * between the words does not matter, since an editor may change that.
 */
export function textNumber(text) {
  const lines = text.split("\n").map((line) => line.replace(/[ \t\r\v\f]+/g, " ").replace(/^ | $/g, ""));
  return cksum(lines.filter((line) => line).map((line) => `${line}\n`).join("")).sum;
}

/** The script with its messages in one language. Its third line checks all that comes after it. */
export function tryScript(words) {
  const lines = SCRIPT.replace(/@([a-z]\w*)@/gi, (whole, key) => (Object.hasOwn(words, key) ? words[key] : whole)).split("\n");
  const { sum, size } = cksum(lines.slice(3).join("\n"));
  lines[2] = lines[2].replace("@SUM@", `${sum} ${size}`);
  return lines.join("\n");
}
export const SCRIPT_KEYS = Object.freeze([...new Set([...SCRIPT.matchAll(/@([a-z]\w*)@/g)].map((m) => m[1]))]);

const END = "NFT-TRY";
/** The steps: [{ id, where: "server" | "home", lines }]. */
export function rollout(text, settings, words) {
  const port = Number.isInteger(settings?.port) && settings.port > 0 && settings.port < 65536 ? settings.port : PROBE_DEFAULTS.port;
  const run = "sh /root/nft-try.sh";
  return [
    { id: "install", where: "server", lines: [`cat > /root/nft-try.sh <<'${END}'`, ...tryScript(words).trimEnd().split("\n"), END, run] },
    { id: "try", where: "server", lines: [`${run} try ${textNumber(text)}`] },
    { id: "login", where: "home", lines: [4, 6].map((v) => `ssh -${v} -o ControlPath=none -p ${port} admin@server.example`) },
    { id: "keep", where: "server", lines: [`${run} keep`] },
    { id: "back", where: "server", lines: [`${run} back`] },
  ];
}
