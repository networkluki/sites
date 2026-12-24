// The walls around a process, and what it can still do with each of them on or off. Pure.
// answer() is checked against a real kernel for every one of the 1536 possible combinations, with the
// usual ways around tried too (tests/probes.json, recorded on Linux 6.8 with a program that is not published).

/** In the order in which the page builds the container. */
export const WALLS = Object.freeze(["mnt", "pid", "uts", "ipc", "net", "user", "cg", "caps", "seccomp", "nnp", "ro"]);
export const QUESTIONS = Object.freeze(["procs", "kill", "files", "write", "hostname", "mount", "ifaces", "sniff", "netconf", "ipc", "setuid", "fork", "settings", "disk", "clock", "module", "newns"]);

const make = (on) => Object.freeze(Object.fromEntries(WALLS.map((id) => [id, on(id)])));
export const NONE = make(() => false);
export const ALL = make(() => true);
/** What "docker run" gives without any flags (Docker 29.9.3, looked at from inside a container). */
export const DOCKER = make((id) => !["user", "cg", "nnp", "ro"].includes(id));

/** A read-only root needs a root of its own: without it the switch waits. */
export const works = (walls, id) => walls[id] && (id !== "ro" || walls.mnt);
export const setWall = (walls, id, on) => (WALLS.includes(id) ? Object.freeze({ ...walls, [id]: Boolean(on) }) : walls);
export const countOn = (walls) => WALLS.filter((id) => walls[id]).length;
/** The next wall to put up, or null when all are up. */
export const nextWall = (walls) => WALLS.find((id) => !walls[id]) ?? null;

export const encodeWalls = (walls) => WALLS.map((id) => (walls[id] ? "1" : "0")).join("");
export const decodeWalls = (text) => (typeof text === "string" && /^[01]{11}$/.test(text) ? make((id) => text[WALLS.indexOf(id)] === "1") : null);

/** The kernel lets it mount and join namespaces: it has all rights in its own walls, and no filter. */
const admin = (w) => !w.caps && !w.seccomp;
/**
 * A root process outside can be seen in /proc, and this one has all of root's rights without a user wall. Then that
 * process's /proc/<pid>/root leads past the files wall.
 */
const past = (w) => !(w.pid && w.mnt) && !w.user && !w.caps;
/** The same, and the filter lets it step into the other process's namespaces. */
const join = (w) => past(w) && !w.seccomp;
/**
 * Can the process do this, straight or in one of the usual ways around? "host": yes, and it reaches the machine
 * itself. "own": yes, but only inside its own walls. "no": the kernel refuses, or there is nothing there to reach.
 */
export function answer(walls, question) {
  const w = walls;
  const touch = (own) => (own && !join(w) ? "own" : w.user ? "no" : "host");
  switch (question) {
    case "procs": return w.pid && w.mnt ? "own" : "host"; // ps reads /proc: it takes both walls
    case "kill": return !w.user && !(w.pid && w.mnt) ? "host" : "no"; // by number, or through the machine's cgroup files
    case "files": return !w.user && (!w.mnt || past(w)) ? "host" : "no";
    case "write": return !w.user && (!w.mnt || past(w)) ? "host" : w.mnt && (!w.ro || admin(w)) ? "own" : "no"; // who may mount can take "read-only" away
    case "hostname": return admin(w) ? touch(w.uts) : "no";
    case "mount": return admin(w) ? touch(w.mnt) : "no";
    case "ifaces": return w.net && !join(w) ? "no" : "host";
    case "sniff": return touch(w.net); // CAP_NET_RAW is among the rights that Docker keeps
    case "netconf": return w.caps ? "no" : touch(w.net);
    case "ipc": return w.user || (w.ipc && !join(w)) ? "no" : "host";
    case "setuid": return w.nnp ? "no" : !w.user ? "host" : w.mnt ? "own" : "no";
    case "fork": return w.cg && (w.user || (w.mnt && !past(w) && !admin(w))) ? "own" : "host"; // or it lifts its own limit
    case "settings": return !w.user && (!w.mnt || past(w) || !w.seccomp) ? "host" : "no"; // without a filter, walls of its own give it a new /proc
    case "disk": return !w.user && (!w.mnt || past(w) || admin(w)) ? "host" : "no";
    case "clock": case "module": return w.user || !admin(w) ? "no" : "host";
    case "newns": return w.seccomp ? "no" : "own";
    default: throw new RangeError("unknown question");
  }
}
export const answers = (walls) => Object.fromEntries(QUESTIONS.map((q) => [q, answer(walls, q)]));
/** The questions where the machine itself is reached. */
export const reached = (walls) => QUESTIONS.filter((q) => answer(walls, q) === "host");
/** Each of these alone is enough to become root on the machine. Then a "no" elsewhere only means "not straight away". */
export const ENOUGH = Object.freeze(["write", "settings", "disk", "module"]);
/** The wall that is meant to stop each question. If it is up and the machine is reached all the same, there is a way around it. */
const MEANT = { kill: "pid", files: "mnt", write: "mnt", hostname: "uts", mount: "mnt", ifaces: "net", sniff: "net", netconf: "net", ipc: "ipc", fork: "cg", settings: "mnt", disk: "mnt" };
export const detour = (walls, question) => Boolean(walls[MEANT[question]]) && answer(walls, question) === "host";
export const takeover = (walls) => ENOUGH.some((q) => answer(walls, q) === "host");
/**
 * Without the wall for processes /proc shows the machine's, and the kernel lets a program into the files of a process
 * with the same user number and no more rights than its own. Root becomes any number that it wants. So the files of
 * ordinary users can be reached, whatever the questions say. A user wall stops it: the numbers are others there.
 */
export const reachesUsers = (walls) => !walls.pid && !walls.user;

// --- What commands print, on the machine and inside -----------------------------------------------------

export const VIEWS = Object.freeze(["ps", "name", "net", "files", "user", "limits", "rights", "ipc"]);
export const PID = Object.freeze({ init: 1, sshd: 412, db: 588, web: 2071 });
export const LIMITS = Object.freeze({ memory: "67108864", cpu: "50000 100000", pids: "100" });
const CAPS_ALL = "000001ffffffffff";
export const CAPS_DOCKER = "00000000a80425fb";
const HOST_ROOT = "bin  boot  dev  etc  home  root  srv  test  usr  var";
const BOX_ROOT = "bin  dev  etc  lib  lib64  old  proc  sys  tmp  usr";

const cmd = (text) => ({ text: `# ${text}`, kind: "cmd" });
const out = (text, kind = "out") => ({ text, kind });
const row = (pid, user, name, kind) => out(`${String(pid).padStart(5)} ${user.padEnd(8)} ${name}`, kind);
const status = (w) => [`CapEff: ${w.caps ? CAPS_DOCKER : CAPS_ALL}`, `NoNewPrivs: ${w.nnp ? 1 : 0}`, `Seccomp: ${w.seccomp ? 2 : 0}`].map((line) => out(line));

/** What "touch /test" does when it is tried straight away. answer() also knows the ways around. */
const plainWrite = (w) => (w.mnt ? (w.ro ? "no" : "own") : w.user ? "no" : "host");
/** What a command prints for the process. kind: cmd, out, or "leak" for a line that shows the machine. */
export function insideView(w, view) {
  const other = w.user ? "nobody" : "root"; // ids that are not in the map are shown as nobody
  switch (view) {
    case "ps": return [cmd("ps -e -o pid,user,comm"), out("  PID USER     COMMAND"),
      ...(w.pid && w.mnt ? [row(1, "root", "web"), row(7, "root", "ps")] : [row(PID.init, other, "init", "leak"), row(PID.sshd, other, "sshd", "leak"), row(PID.db, other, "db", "leak"), row(PID.web, "root", "web"), row(PID.web + 9, "root", "ps")]),
      cmd("echo $$"), out(String(w.pid ? 1 : PID.web))];
    case "name": return [cmd("hostname"), out(w.uts ? "box" : "host", w.uts ? "out" : "leak")];
    case "net": return [cmd("ip -br addr"), ...(w.net ? [out("lo         UNKNOWN  127.0.0.1/8"), out("eth0@if6   UP       10.99.0.2/24")] : [out("lo         UNKNOWN  127.0.0.1/8", "leak"), out("eth0       UP       203.0.113.10/24", "leak")])];
    case "files": return [cmd("ls /"), out(w.mnt ? BOX_ROOT : HOST_ROOT, w.mnt ? "out" : "leak"), cmd("cat /srv/secret"),
      w.mnt ? out("cat: /srv/secret: No such file or directory") : w.user ? out("cat: /srv/secret: Permission denied") : out("only for root", "leak"),
      cmd("touch /test"), plainWrite(w) === "no" ? out(`touch: cannot touch '/test': ${w.mnt ? "Read-only file system" : "Permission denied"}`) : out("", w.mnt ? "out" : "leak")];
    case "user": return [cmd("id -u"), out("0"), cmd("cat /proc/self/uid_map"), w.user ? out("0 100000 65536") : out("0 0 4294967295", "leak")];
    case "limits": return [cmd("cat /proc/self/cgroup"), w.cg ? out("0::/") : out("0::/user.slice/user-0.slice/session-1.scope", "leak"),
      cmd("cat /sys/fs/cgroup/pids.max"), w.cg && w.mnt ? out(LIMITS.pids) : out("cat: /sys/fs/cgroup/pids.max: No such file or directory")];
    case "rights": return [cmd("grep -E 'CapEff|NoNewPrivs|Seccomp:' /proc/self/status"), ...status(w)];
    case "ipc": return [cmd("ipcs -m"), out("key        shmid  owner    perms  bytes"), ...(w.ipc ? [] : [out(`0x0000002a 0      ${other.padEnd(8)} 600    4096`, "leak")])];
    default: throw new RangeError("unknown view");
  }
}

/** What the administrator of the machine sees at the same time. */
export function hostView(w, view) {
  const who = w.user ? "100000" : "root";
  const box = "/srv/demo/rootfs";
  switch (view) {
    case "ps": return [cmd("ps -e -o pid,user,comm"), out("  PID USER     COMMAND"), row(PID.init, "root", "init"), row(PID.sshd, "root", "sshd"), row(PID.db, "root", "db"), row(PID.web, who, "web", "self")];
    case "name": return [cmd("hostname"), out("host")];
    case "net": return [cmd("ip -br addr"), out("lo         UNKNOWN  127.0.0.1/8"), out("eth0       UP       203.0.113.10/24"), ...(w.net ? [out("br-demo    UP       10.99.0.1/24", "self"), out("veth-demo@if2 UP", "self")] : [])];
    case "files": {
      const made = plainWrite(w);
      const path = w.mnt ? `${box}/test` : "/test";
      return [cmd(`ls ${box}`), out(BOX_ROOT, w.mnt ? "self" : "out"), cmd(`stat -c '%u %n' ${path}`), made === "no" ? out(`stat: cannot statx '${path}': No such file or directory`) : out(`${w.user ? 100000 : 0} ${path}`, "self")];
    }
    case "user": return [cmd("ps -o uid,comm -C web"), out("  UID COMMAND"), out(`${String(w.user ? 100000 : 0).padStart(5)} web`, "self")];
    case "limits": return [cmd("cd /sys/fs/cgroup/demo && cat memory.max cpu.max pids.max"), ...(w.cg ? [out(LIMITS.memory, "self"), out(LIMITS.cpu, "self"), out(LIMITS.pids, "self")] : [out("cd: /sys/fs/cgroup/demo: No such file or directory")])];
    case "rights": return [cmd(`grep -E 'CapEff|NoNewPrivs|Seccomp:' /proc/${PID.web}/status`), ...status(w).map((line) => ({ ...line, kind: "self" }))];
    case "ipc": return [cmd("ipcs -m"), out("key        shmid  owner    perms  bytes"), out("0x0000002a 0      root     600    4096")];
    default: throw new RangeError("unknown view");
  }
}
export const viewText = (lines) => lines.map((line) => line.text).join("\n");
