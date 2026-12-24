// Random run lines made of every flag that the real programs list (tests/flag-names.json), and what each line opens
// according to the request that the real docker command sends to its daemon. The explainer is not asked here: this is
// the other side of the comparison. tests/run-opens.json keeps a small part; unit.spec.mjs wants a finding for every
// opening. usage: node run-cases.mjs lines <docker | podman> <how many> <seed>      prints the lines, one each
//                 node run-cases.mjs asked <how many> <seed>                        { made, lines: [[line, what it opens], …] }
//                 node run-cases.mjs seen docker=<output> podman=<output>           → tests/seen-opens.json: the same kind of
// lines in real containers. The program that looked around inside is not published here, only what it could reach.
import { readFileSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";
import { askAll } from "./cli-cases.mjs";
import { makeRandom } from "./prng.mjs";

const NAMES = JSON.parse(readFileSync(new URL("../flag-names.json", import.meta.url), "utf8"));
const FOLDERS = ["/", "//", "/.", "/etc", "/etc/../", "/root", "/home", "/usr", "/var", "/var/lib", "/var/run", "/run", "/run/docker.sock", "/var/run/docker.sock", "/proc", "/proc/", "/proc/1", "/proc/../proc/self", "/proc/stat", "/sys", "/dev", "/dev/", "/dev/pts", "/dev/loop0", "/boot", "/srv/data", "/srv/data/", "/srv/../srv/data", "/srv/../..", "/etc/localtime", "/etc/shadow", "/tmp", "/tmp/.X11-unix", "/mnt", "/dev/shm", "/dev/null"];
const MODES = ["", "", ":ro", ":rw", ":ro,rslave", ":rshared", ":z", ":nocopy"];
const TYPES = ["bind", "bind", "Bind", "BIND"];
// What these flags may be given. Every other flag gets PLAIN.
const VALUES = {
  volume: (one) => (one([0, 1, 2]) ? `${one(FOLDERS)}:${one(["/h", "/data", "/x/y"])}${one(MODES)}` : one(["data:/data", "/data", "data:/data:ro", "$PWD:/x", "`echo /`:/x", "`pwd`:/x", "./x:/x"])),
  mount: (one) => one([() => `type=${one(TYPES)},${one(["src", "source"])}=${one(FOLDERS)},${one(["dst", "target", "destination"])}=/m${one(["", ",readonly", ",ro=true", ",ro=false", ",bind-propagation=rslave"])}`, () => "type=volume,src=data,dst=/m", () => "type=tmpfs,dst=/m", () => `type=volume,dst=/m,volume-opt=type=none,volume-opt=o=bind,volume-opt=device=${one(FOLDERS)}`, () => "type=volume,dst=/m,volume-opt=type=ext4,volume-opt=device=/dev/loop1", () => `src=${one(FOLDERS)},dst=/m,type=bind`])(),
  tmpfs: (one) => one(["/t", "/t:size=1m"]), "use-api-socket": () => null,
  network: (one) => one(["host", "none", "bridge", "default", "front", "container:other", "name=host"]), pid: (one) => one(["host", "container:other"]), ipc: (one) => one(["host", "private", "shareable", "none", "container:other"]), uts: () => "host", userns: () => "host", cgroupns: (one) => one(["host", "private"]),
  "cap-add": (one) => one(["ALL", "all", "SYS_ADMIN", "CAP_SYS_ADMIN", "sys_ptrace", "NET_ADMIN", "SYS_MODULE", "SYS_RAWIO", "DAC_READ_SEARCH", "SYS_TIME", "SYS_BOOT", "CHOWN", "BPF", "SYSLOG", "NET_ADMIN,SYS_TIME", "MKNOD"]), "cap-drop": (one) => one(["ALL", "all", "MKNOD", "CHOWN,SETUID", "NET_RAW", "SYS_ADMIN"]),
  "security-opt": (one) => one(["seccomp=unconfined", "seccomp:unconfined", "apparmor=unconfined", "label=disable", "label:disable", "systempaths=unconfined", "no-new-privileges", "no-new-privileges=false", "no-new-privileges:true", "writable-cgroups=true"]),
  device: (one) => one(["/dev/mmcblk0p1", "/dev/nbd0", "/dev/mapper/root", "/dev/block/8:0", "/dev/root", "/dev/sg0", "/dev/dm-0", "/dev/sda", "/dev/vg0/root", "/dev/disk/by-id/x", "/dev/what0", "/dev/ttyUSB0", "/dev/snd", "/dev/dri", "/dev/loop0", "/dev/loop0:/dev/x:r", "/dev/mem", "/dev/kvm", "/dev/fuse", "/dev/net/tun", "/dev/null", "/dev/loop1:/l"]), "device-cgroup-rule": (one) => `'${one(["a *:* rwm", "b 7:* rmw", "b 7:* r", "b *:* rw", "c 10:200 rwm", "b 7:* m", "c 1:3 r"])}'`,
  publish: (one) => one(["8080:80", "80", "127.0.0.1:8080:80", "[::]:8080:80", "[0:0:0:0:0:0:0:0]:81:81", "0.0.0.0:2375:2375", "5400-5402:5400-5402", ":8081:80", "[::1]:8082:80", "203.0.113.10:80:80", "published=80,target=80", "3306:3306", "127.1.2.3:9000:9000/udp"]),
  user: (one) => one(["0", "root", ":1000", "+0", "1000", "1000:1000", "0:1000", "1000:0", "nobody", "00"]), env: (one) => one(["A=b", "DB_PASSWORD=x1"]), "env-file": () => "/dev/null", "volumes-from": () => "other", runtime: () => "io.containerd.runc.v2", "group-add": () => "0", "cgroup-parent": () => "/top", gpus: () => "all", "oom-score-adj": () => "-900",
  memory: () => "64m", "memory-swap": () => "-1", "memory-reservation": () => "32m", "shm-size": () => "8m", "kernel-memory": () => "50m", cpus: () => "0.5", "cpuset-cpus": () => "0", "cpuset-mems": () => "0", "pids-limit": (one) => one(["50", "-1", "0"]), "cpu-rt-period": () => "0", "cpu-rt-runtime": () => "0", "blkio-weight": () => "0", "memory-swappiness": () => "-1",
  name: () => "web", hostname: () => "web", domainname: () => "x", "add-host": () => "a:10.0.0.1", annotation: () => "a=b", attach: () => "stdout", "blkio-weight-device": () => "/dev/loop0:200", cidfile: () => "/nonexistent/x", "detach-keys": () => "ctrl-x", dns: () => "10.0.0.1", "dns-option": () => "rotate", "dns-search": () => "x", entrypoint: () => "sh", expose: () => "80", ip: () => "10.0.0.2", ip6: () => "2001:db8::2", isolation: () => "default", label: () => "a=b", "label-file": () => "/dev/null", link: () => "other", "link-local-ip": () => "169.254.0.2", "log-driver": () => "none", "log-opt": () => "a=b", "mac-address": () => "02:42:ac:11:00:02", "network-alias": () => "x", platform: () => "linux/amd64", pull: () => "never", restart: (one) => one(["no", "always", "on-failure:3"]), "stop-signal": () => "TERM", "storage-opt": () => "size=1g", sysctl: (one) => one(["net.ipv4.ip_forward=1", "kernel.msgmax=9000"]), ulimit: () => "nofile=99", umask: () => "022", "volume-driver": () => "local", workdir: () => "/w", "health-cmd": () => "true",
};
for (const name of ["device-read-bps", "device-write-bps", "device-read-iops", "device-write-iops"]) VALUES[name] = () => "/dev/loop0:100";
const PLAIN = (one) => one(["1", "2"]);
const OPENERS = ["volume", "mount", "network", "pid", "ipc", "uts", "userns", "cgroupns", "cap-add", "cap-drop", "security-opt", "device", "device-cgroup-rule", "publish", "user", "privileged", "read-only", "use-api-socket", "publish-all", "volumes-from"];

/** Lines with one to five flags. Every flag comes first once alone, so that none is left out. */
export function randomLines(engine, count, seed, values = VALUES) {
  const random = makeRandom(seed);
  const one = (list) => list[Math.floor(random() * list.length)];
  const flags = [...NAMES[engine], ...(engine === "docker" ? NAMES.hidden : [])].map((line) => line.split(" "));
  const written = ([name, short, kind]) => {
    if (kind === "b") return one([`--${name}`, `--${name}`, `--${name}=true`, `--${name}=false`]);
    const value = (values[name] ?? PLAIN)(one);
    if (value === null) return `--${name}`;
    return short !== "-" ? one([`-${short} ${value}`, `-${short}${value}`, `--${name} ${value}`, `--${name}=${value}`]) : one([`--${name} ${value}`, `--${name}=${value}`]);
  };
  const pick = (name) => flags.find((flag) => flag[0] === name) ?? one(flags);
  return Array.from({ length: count }, (_, i) => {
    const picked = i < flags.length ? [flags[i]] : Array.from({ length: 1 + Math.floor(random() * 5) }, () => (random() < 0.75 ? pick(one(OPENERS)) : one(flags)));
    return `${engine} run ${picked.map(written).join(" ")} web:1`;
  });
}

/** Flags that look mild one by one: a right together with everything that shows the machine's processes, in every way to write it. */
export const TOGETHER = ["/", "/.", "//", "/proc", "/proc/", "/proc/1", "/proc/1/root", "/proc/self/root/proc", "/etc/../proc"].flatMap((from) => [`-v ${from}:/x:ro`, `-v ${from}:/x`, `-v ${from}:/x:ro,rslave`, `--mount type=bind,src=${from},dst=/x,readonly`]).concat("--pid host", "--pid=host --user 1234:1234 --cap-drop ALL")
  .flatMap((flags) => ["", "--cap-add SYS_PTRACE ", "--cap-add=cap_sys_ptrace --read-only "].map((cap) => `docker run ${cap}${flags} web:1`));

const SYSTEM = /^\/(bin|boot|dev|etc|home|lib|opt|proc|root|run|sbin|sys|usr|var)(\/|$)/;
/** What a request opens: words that COVER knows. Written from Docker's API, not from the explainer. */
export function opensOf({ User, HostConfig: h }) {
  const out = new Set();
  const folder = (from, readOnly) => {
    const path = posix.normalize(from).replace(/(.)\/+$/, "$1");
    if (/^\/\/?(proc\/(\d+|self)\/root)?$/.test(path)) out.add("whole disk");
    else if (/\/docker\.sock$|^(\/var)?\/run$/.test(path)) out.add("socket");
    else if (/^\/dev\/(null|zero|full|random|urandom)$/.test(path)) out.add("folder");
    else if (/^\/proc(\/(\d+|self))?$|^\/proc\/self\/root\/proc$/.test(path)) out.add("processes"); // :ro or not: see tests/reach.json
    else if (path === "/proc/stat") out.add("numbers that nobody can write"); // write() answers EIO
    else if (/^\/dev(\/pts)?$/.test(path)) out.add("terminals");
    else if (/^\/dev\/shm(\/|$)/.test(path)) out.add("shared memory");
    else if (/^\/tmp(\/\.X11-unix)?$/.test(path)) out.add("folder with sockets");
    else if (/^\/dev\/(?!shm)./.test(path)) out.add("device");
    else if (SYSTEM.test(path)) out.add(readOnly ? "system folder, read-only" : "system folder");
    else out.add("folder");
  };
  if (h.Privileged) out.add("privileged");
  for (const bind of h.Binds ?? []) {
    const [from, , mode = ""] = bind.split(":");
    if (from.startsWith("/")) folder(from, mode.split(",").includes("ro"));
    else out.add("volume");
  }
  for (const m of h.Mounts ?? []) {
    const options = m.VolumeOptions?.DriverConfig?.Options ?? {};
    if (m.Type === "bind") folder(m.Source, m.ReadOnly);
    else if (options.device && options.type !== "none") out.add("disk");
    else if (options.device) folder(options.device, m.ReadOnly);
    else if (m.Type === "volume") out.add("volume");
  }
  for (const [name, mode] of Object.entries({ net: h.NetworkMode, pid: h.PidMode, ipc: h.IpcMode, uts: h.UTSMode, userns: h.UsernsMode, cgroupns: h.CgroupnsMode })) {
    if (mode === "host") out.add(`${name} host`);
    else if (/^container:/.test(mode)) out.add("shared namespace");
  }
  for (const cap of h.CapAdd ?? []) out.add(`cap ${cap.toUpperCase().replace(/^CAP_/, "")}`);
  if (out.has("cap SYS_PTRACE") && ["pid host", "processes", "whole disk"].some((what) => out.has(what))) out.add("control over processes");
  for (const option of h.SecurityOpt ?? []) if (/unconfined$|disable$|writable-cgroups/.test(option)) out.add(`security ${option.split(/[=:]/)[0]}`);
  if (Array.isArray(h.MaskedPaths) && !h.MaskedPaths.length) out.add("security systempaths");
  for (const { PathOnHost } of h.Devices ?? []) out.add(/^\/dev\/(null|kvm|fuse|net\/tun|snd|dri|ttyUSB\d)$/.test(PathOnHost) ? "device other" : `device ${PathOnHost}`);
  if (h.DeviceCgroupRules?.length) out.add("device rule");
  if (h.DeviceRequests?.length) out.add("gpus");
  for (const ports of Object.values(h.PortBindings ?? {})) for (const { HostIp = "" } of ports ?? []) if (/^(|0\.0\.0\.0|[0:]+)$/.test(HostIp)) out.add("port to all");
  if (h.PublishAllPorts) out.add("port to all");
  if (h.VolumesFrom?.length) out.add("volumes from");
  if (h.CgroupParent) out.add("cgroup parent");
  if (h.GroupAdd?.length) out.add("extra group");
  if (h.OomKillDisable || h.OomScoreAdj < 0) out.add("oom");
  if (Object.keys(h.Sysctls ?? {}).length) out.add("sysctl");
  if (/^([+-]?0+|root)?(:|$)/.test(User)) out.add("root");
  return [...out].sort();
}
/** The rights that are left when nothing is asked for: 14 in Docker, 11 in Podman 4.9.3. */
const RIGHTS = { docker: 0xa80425fbn, podman: 0x800405fbn };
const CAPS = "CHOWN DAC_OVERRIDE DAC_READ_SEARCH FOWNER FSETID KILL SETGID SETUID SETPCAP LINUX_IMMUTABLE NET_BIND_SERVICE NET_BROADCAST NET_ADMIN NET_RAW IPC_LOCK IPC_OWNER SYS_MODULE SYS_RAWIO SYS_CHROOT SYS_PTRACE SYS_PACCT SYS_ADMIN SYS_BOOT SYS_NICE SYS_RESOURCE SYS_TIME SYS_TTY_CONFIG MKNOD LEASE AUDIT_WRITE AUDIT_CONTROL SETFCAP MAC_OVERRIDE MAC_ADMIN SYSLOG WAKE_ALARM BLOCK_SUSPEND AUDIT_READ PERFMON BPF CHECKPOINT_RESTORE".split(" ");
/** What a program inside a real container of this line could reach: the same words, from the lines that it printed. */
export function seenOf(lines, host, usual) {
  const out = new Set();
  const writes = new Set(lines.filter((x) => x.startsWith("write ")).map((x) => x.slice(6)));
  for (const line of lines) {
    const [what, a = "", b = ""] = line.split(" ");
    if (what === "read" && line.includes("through")) out.add("through process 1");
    else if (what === "read") {
      const wrote = writes.has(a === "/" ? "root" : a.replaceAll("/", ""));
      if (a === "/") out.add("whole disk");
      else if (/^\/proc\/?$/.test(a)) out.add("processes");
      else if (/^\/dev\/?$/.test(a)) out.add("terminals");
      else if (/^\/dev\/shm(\/|$)/.test(a)) out.add("shared memory");
      else out.add(!SYSTEM.test(a) ? "folder" : wrote ? "system folder" : "system folder, read-only");
    } else if (what === "socket") out.add("socket");
    else if (what === "disk") out.add(lines.some((x) => x.startsWith("disk /dev/what")) ? "raw disk under another name" : "raw disk");
    else if (what === "memory" || what === "settings" || what === "mounts") out.add(what);
    else if (what === "files") out.add("other container");
    else if (what === "ns" && !["user", "mnt"].includes(a) && host[a] === b) out.add(`${a === "cgroup" ? "cgroupns" : a} host`);
    else if (what === "uid" && a === "0") out.add("root");
    else if (what === "seccomp" && a === "0") out.add("no filter");
    else if (what === "caps") {
      const more = CAPS.filter((_, i) => ((BigInt(`0x${a}`) & ~usual) >> BigInt(i)) & 1n);
      for (const cap of more.length === CAPS.filter((_, i) => !((usual >> BigInt(i)) & 1n)).length ? ["ALL"] : more) out.add(`cap ${cap}`);
    }
  }
  return [...out].sort();
}
/** Which findings answer for an opening: at least one of them has to be there. Notes are enough where the text says why. */
export const COVER = [
  [/^privileged$/, /^danger privileged$/], [/^whole disk$/, /^danger hostRoot(Read)?$/], [/^socket$/, /^danger (socket|runDir|apiSocket|hostRoot(Read)?)$/], [/^system folder$/, /^danger (systemWrite|runDir)$/], [/^system folder, read-only$/, /^((danger|warn) (system(Write|Read)|sysRead|storeRead)|note publicFile)$/], [/^folder$/, /^note (data(Write|Read)|device)$/], [/^processes$/, /^danger procs(Write)?$/], [/^numbers that/, /^note publicFile$/], [/^terminals$/, /^danger (terminals|devWrite)$/], [/^folder with sockets$/, /^warn socketOther$/], [/^control over processes$/, /^danger (ptraceHost|privileged|capAll)$/], [/^volume$/, /^note (volumeNamed|ownFolders)$/],
  [/^disk$/, /^danger disk$/], [/^device$/, /^((danger|warn) (disk|deviceMount|deviceUnknown)|note device)$/], [/^device \/dev\/mem$/, /^(warn memoryDevice|danger disk)$/], [/^device \/dev\/(what|vg)/, /^(danger disk|warn deviceUnknown)$/], [/^device \/dev\//, /^danger disk$/], [/^device other$/, /^(note device|warn deviceUnknown)$/], [/^device rule$/, /^(danger deviceRuleDisk|warn deviceRule)$/], [/^gpus$/, /^note gpus$/],
  [/^shared memory$/, /^warn shmFolder$/], [/^net host$/, /^warn netHost$/], [/^pid host$/, /^danger pidHost$/], [/^ipc host$/, /^warn ipcHost$/], [/^uts host$/, /^note utsHost$/], [/^userns host$/, /^note usernsHost$/], [/^cgroupns host$/, /^note cgroupnsHost$/], [/^shared namespace$/, /^note shares$/],
  [/^cap (ALL|SYS_ADMIN|SYS_MODULE|SYS_RAWIO|DAC_READ_SEARCH)$/, /^danger (privileged|cap(All|Root))$/], [/^cap (PERFMON)$/, /^danger (cap|privileged)/], [/^cap (SYS_PTRACE|NET_ADMIN)$/, /^(warn|danger) (ptrace|netAdmin|privileged|capAll)/], [/^cap (CHOWN|MKNOD)$/, /^(note capKept|warn capExtra)$/], [/^cap /, /^((danger|warn) cap|danger privileged)/],
  [/^security seccomp$/, /^danger seccompOff$/], [/^security apparmor$/, /^warn apparmorOff$/], [/^security label$/, /^warn labelOff$/], [/^security systempaths$/, /^danger (unmask|privileged)$/], [/^security /, /^warn securityUnknown$/],
  [/^raw disk$/, /^danger (disk|deviceRuleDisk|privileged)$/], [/^raw disk under another name$/, /^(danger (disk|deviceRuleDisk|privileged)|warn deviceUnknown)$/], [/^memory$/, /^danger (disk|privileged)$/], [/^settings$/, /^danger (privileged|cap(All|Root)|unmask|systemWrite|hostRoot)$/], [/^mounts$/, /^danger (privileged|cap(All|Root))$/], [/^other container$/, /^(danger (privileged|ptraceHost|pidHost|procs(Write)?|hostRoot(Read)?)|note shares)$/], [/^through process 1$/, /^danger /], [/^no filter$/, /^danger (privileged|seccompOff)$/],
  [/^port to all$/, /^(warn publish(All|Every)|note publishLost)$/], [/^volumes from$/, /^warn volumesFrom$/], [/^(cgroup parent|extra group|sysctl)$/, /^note unjudged$/], [/^oom$/, /^warn oom/], [/^root$/, /^(warn userRoot|note userDefault)$/],
];
/** The openings that no finding answers for. said: "level id" of every finding. What the shell fills in can only be called unknown. */
export function uncovered(line, opens, said) {
  const filledIn = /[$`]/.test(line) && said.includes("warn pathUnknown");
  return opens.filter((what) => !(filledIn && /disk$|socket|folder|volume$/.test(what)) && !said.some((f) => (COVER.find(([kind]) => kind.test(what)) ?? [, /^$/])[1].test(f)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [what, ...rest] = process.argv.slice(2);
  if (what === "seen") {
    const engines = Object.fromEntries(rest.map((arg) => {
      const [engine, file] = arg.split("=");
      const [head, ...blocks] = readFileSync(file, "utf8").replace(/^== done$/m, "").split(/^@@ /m);
      const host = Object.fromEntries([...head.matchAll(/^(?:host )?(\w+) (\w+:\[\d+\])$/gm)].map((m) => [m[1], m[2]]));
      const all = blocks.map((block) => block.trimEnd().split("\n"));
      // The folder for --rootfs was a copy of the other container's files, so its mark says nothing there.
      const runs = all.filter((lines) => lines.length > 5 && !lines[0].includes("--rootfs") && !lines.some((x) => x.startsWith("no answer"))).map(([line, ...lines]) => [line, seenOf(lines, host, RIGHTS[engine])]);
      return [engine, { refused: all.filter((lines) => lines.some((x) => x.startsWith("no answer"))).length, runs }];
    }));
    const text = Object.entries(engines).map(([name, { refused, runs }]) => `${JSON.stringify(name)}:{"refused":${refused},"runs":[\n${runs.map((x) => JSON.stringify(x)).join(",\n")}\n]}`).join(",\n");
    console.log(`{"made":"Docker 29.9.3 and Podman 4.9.3 as root on Linux 6.8.0 in a virtual machine, without AppArmor or SELinux","engines":{\n${text}\n}}`);
  } else if (what === "lines") console.log(randomLines(rest[0], Number(rest[1]), Number(rest[2])).join("\n"));
  else {
    const { made, cases } = await askAll([...randomLines("docker", Number(rest[0]), Number(rest[1])), ...TOGETHER], (name, body) => opensOf(body));
    const lines = cases.filter((c) => c.asked).map((c) => [c.line, c.asked]);
    console.log(`{"made":${JSON.stringify(`${made}; ${cases.length - lines.length} more lines were refused by it`)},"lines":[\n${lines.map((x) => JSON.stringify(x)).join(",\n")}\n]}`);
  }
}
