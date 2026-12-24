// The commands that put up the walls by hand, as root on a test machine. Pure.
// Every combination in tests/hand-runs.json was run exactly like this on Linux 6.8 with util-linux
// 2.39.3, iproute2 6.1.0 and nftables 1.0.9, and the views in walls.js were compared with the result.
// tests/hand-fails.json holds what was left on the machine when unshare failed and all of it was pasted in one go: nothing.
import { works } from "./walls.js?v=c8717b70ed";

/** The rights Docker leaves to a container, in the names of setpriv(1). */
export const KEPT_CAPS = Object.freeze(["chown", "dac_override", "fowner", "fsetid", "kill", "setgid", "setuid", "setpcap", "net_bind_service", "net_raw", "sys_chroot", "mknod", "audit_write", "setfcap"]);
const CG = "/sys/fs/cgroup/demo";
const working = (walls) => Object.fromEntries(Object.keys(walls).map((id) => [id, works(walls, id)]));

/**
 * The parts of the script for these walls, each a list of { wall, cmd, why }: wall is null for lines that are always
 * there, why names the explanation in text-*.js. seccomp has no line: see its text. The parts in CHAINED are joined
 * with &&, so that nothing runs after a line that failed, also when all of it is pasted at once.
 */
export function script(walls) {
  const w = working(walls);
  const line = (wall, cmd, why) => ({ wall, cmd, why });
  const when = (on, ...list) => (on ? list : []);
  const flags = [...when(w.mnt, "--mount"), ...when(w.uts, "--uts"), ...when(w.ipc, "--ipc"), ...when(w.net, "--net"), ...when(w.cg, "--cgroup"), ...when(w.user, "--map-auto", "--setuid=0", "--setgid=0"), ...when(w.pid, "--pid", "--fork")];
  const last = [...when(w.nnp, "--no-new-privs"), ...when(w.caps, "--inh-caps=-all", `--bounding-set=-all,${KEPT_CAPS.map((c) => `+${c}`).join(",")}`)];
  // unshare makes all the namespaces or starts no shell at all, so one difference is enough. Without namespaces there is
  // only the number of the shell to compare. Two names, so that a note from an earlier try is never compared with the other kind.
  const spaces = ["mnt", "uts", "ipc", "net", "cg", "user", "pid"].some((id) => w[id]);
  const [name, here] = spaces ? ["DEMO_OUT", '"$(readlink /proc/self/ns/*)"'] : ["DEMO_SHELL", "$$"];
  return {
    before: [
      line("guard", `export ${name}=`, "forget"), line(null, "cd /srv/demo", "cdDemo"),
      ...when(w.cg, line("cg", `mkdir ${CG}`, "cgMake"), line("cg", "DEMO_BACK=$(sed -n 's/^0:://p' /proc/self/cgroup)", "cgBack"), line("cg", `echo 64M > ${CG}/memory.max`, "cgMemory"), line("cg", `echo "50000 100000" > ${CG}/cpu.max`, "cgCpu"), line("cg", `echo 100 > ${CG}/pids.max`, "cgPids"), line("cg", `echo $$ > ${CG}/cgroup.procs`, "cgJoin")),
      ...when(w.user && w.mnt, line("user", "chown -R 100000:100000 /srv/demo/rootfs", "chown")),
      line("guard", `export ${name}=${here}`, spaces ? "noteWalls" : "noteShell"),
    ],
    start: [line("unshare", flags.length ? `unshare ${flags.join(" ")} sh` : "sh", flags.length ? "unshare" : "shell")],
    inside: [
      line("guard", `[ "$${name}" ] && [ "$${name}" != ${here} ]`, spaces ? "guard" : "guardShell"),
      ...when(w.mnt,
        line("mnt", "cd /srv/demo", "cdAgain"), line("mnt", "mount --bind -o nodev rootfs rootfs", "bind"),
        line("mnt", "touch rootfs/dev/null", "touchNull"), line("mnt", "mount --bind /dev/null rootfs/dev/null", "devNull"), line("mnt", "cd rootfs", "cdRoot"),
        line("mnt", w.user && !w.pid ? "mount --rbind /proc proc" : "mount -t proc proc proc", w.user && !w.pid ? "procBind" : "proc"),
        line("mnt", "mount --bind -o ro proc/sys proc/sys", "procSys"), line("mnt", "mount --bind /dev/null proc/sysrq-trigger", "sysrq"),
        ...when(w.cg, line("cg", "mount -t cgroup2 -o ro cgroup sys/fs/cgroup", "cgMount")),
        line("mnt", "pivot_root . old", "pivot"), line("mnt", "cd /", "cdSlash"), line("mnt", "umount -l /old", "umountOld")),
      ...when(w.uts, line("uts", "hostname box", "hostname")),
      ...when(w.net, line("net", "ip link set lo up", "lo")),
      ...when(w.ro, line("ro", "mount -o remount,bind,ro,nodev /", "readonly")),
      line(w.caps ? "caps" : w.nnp ? "nnp" : null, last.length ? `exec setpriv ${last.join(" ")} web` : "exec web", last.length ? "setpriv" : "exec"),
    ],
    network: when(w.net,
      line("net", "PID=$(pgrep -xn web)", "pidOf"),
      line("guard", '[ "$(readlink /proc/$PID/ns/net)" != "$(readlink /proc/self/ns/net)" ]', "guardNet"),
      line("net", "ip link add br-demo type bridge", "bridge"), line("net", "DEMO_NET=made", "madeBridge"), line("net", "ip addr add 10.99.0.1/24 dev br-demo", "bridgeAddress"), line("net", "ip link set br-demo up", "bridgeUp"),
      line("net", "ip link add veth-demo type veth peer name eth0 netns $PID", "veth"), line("net", "ip link set veth-demo master br-demo up", "vethUp"),
      line("net", "nsenter -t $PID -n ip addr add 10.99.0.2/24 dev eth0", "inAddress"), line("net", "nsenter -t $PID -n ip link set eth0 up", "inUp"), line("net", "nsenter -t $PID -n ip route add default via 10.99.0.1", "inRoute"),
      line("net", "nft create table ip demo", "nftTable"), line("net", "DEMO_NFT=made", "madeTable"), line("net", "nft 'add chain ip demo post { type nat hook postrouting priority srcnat; }'", "nftChain"),
      line("net", "nft 'add rule ip demo post ip saddr 10.99.0.0/24 oifname != \"br-demo\" masquerade'", "nftRule"),
      line("net", ': "${DEMO_FORWARD:=$(sysctl -n net.ipv4.ip_forward)}"', "oldForward"), line("net", ': "${DEMO_REDIRECTS:=$(sysctl -n net.ipv4.conf.all.accept_redirects)}"', "oldRedirects"), line("net", "sysctl -w net.ipv4.ip_forward=1", "forwarding")),
    networkBack: when(w.net,
      line("net", '[ "$DEMO_FORWARD" = 0 ] && sysctl -w net.ipv4.ip_forward=0 && sysctl -w "net.ipv4.conf.all.accept_redirects=$DEMO_REDIRECTS"; DEMO_FORWARD= DEMO_REDIRECTS=', "backForward"),
      line("net", '[ "$DEMO_NFT" ] && nft delete table ip demo && DEMO_NFT=', "delTable"), line("net", '[ "$DEMO_NET" ] && ip link del br-demo && DEMO_NET=', "delBridge")),
    cleanup: when(w.cg, line("cg", '[ "$DEMO_BACK" ] && echo $$ > "/sys/fs/cgroup$DEMO_BACK/cgroup.procs"', "cgLeave"), line("cg", `[ "$DEMO_BACK" ] && rmdir ${CG} && DEMO_BACK=`, "cgRemove")),
  };
}
/**
 * Run these first: the names and the network of the script must be free, because the way back removes whatever has
 * them, and what the script needs must be there. They only look.
 */
export function checks(walls) {
  const w = working(walls);
  const line = (cmd, why) => ({ cmd, why });
  return [
    ...(w.mnt ? [line("ls -d /srv/demo/rootfs/old /srv/demo/rootfs/dev /srv/demo/rootfs/proc /srv/demo/rootfs/sys/fs/cgroup", "folders")] : []),
    ...(w.cg ? [line(`ls -d ${CG}`, "freeGroup"), line("cat /sys/fs/cgroup/cgroup.subtree_control", "controllers")] : []),
    ...(w.net ? [line("pgrep -x web", "freeName"), line("ip link show br-demo", "freeBridge"), line("nft list table ip demo", "freeTable"), line("ip route show 10.99.0.0/24", "freeRoute"), line("sysctl -ar 'ipv4.(ip_forward|conf.*[.](forwarding|accept_redirects))$'", "forwardNow")] : []),
    ...(w.user && w.mnt ? [line("stat -c '%u:%g' /srv/demo/rootfs", "oldOwner")] : []),
    ...(w.user ? [line("unshare --version", "version"), line("command -v newuidmap newgidmap", "mapTools"), line("grep . /etc/subuid /etc/subgid", "mapLines")] : []),
  ];
}
export const CHECK_WHYS = Object.freeze(["folders", "freeGroup", "controllers", "freeName", "freeBridge", "freeTable", "freeRoute", "forwardNow", "oldOwner", "version", "mapTools", "mapLines"]);
/** Every explanation that script() can point to. */
export const WHYS = Object.freeze(["forget", "cdDemo", "cgMake", "cgBack", "cgMemory", "cgCpu", "cgPids", "cgJoin", "chown", "noteWalls", "noteShell", "unshare", "shell", "guard", "guardShell", "cdAgain", "bind", "touchNull", "devNull", "cdRoot", "proc", "procBind", "procSys", "sysrq", "cgMount", "pivot", "cdSlash", "umountOld", "hostname", "lo", "readonly", "setpriv", "exec", "pidOf", "guardNet", "bridge", "madeBridge", "bridgeAddress", "bridgeUp", "veth", "vethUp", "inAddress", "inUp", "inRoute", "nftTable", "madeTable", "nftChain", "nftRule", "oldForward", "oldRedirects", "forwarding", "backForward", "delTable", "delBridge", "cgLeave", "cgRemove"]);
export const PARTS = Object.freeze(["before", "start", "inside", "network", "networkBack", "cleanup"]);
/** These stop at the first line that fails, and say so. The others are one line, or lines that each look for themselves. */
export const CHAINED = Object.freeze(["before", "inside", "network"]);
const STOP = '|| echo "STOPPED: a line failed, and nothing after it was run"';
/** The lines of a part as they are shown and copied. There is no text with all the parts: they belong in different shells. */
export const partLines = (part, lines) => (CHAINED.includes(part) ? lines.map((line, i) => `${line.cmd} ${i < lines.length - 1 ? "&&" : STOP}`) : lines.map((line) => line.cmd));
export const partText = (part, lines) => partLines(part, lines).join("\n");
