// Reads the values of single flags the way Docker and Podman do. Pure. What cannot be read gives null, "unknown" or
// a finding of its own: a value that the page does not understand is never passed over.

// --- Numbers and addresses -------------------------------------------------------------------------------

/** 64m, 1.5g, 512 → bytes; null if the program would not understand it. */
export function readBytes(text) {
  const m = /^(\d+(?:\.\d+)?) ?([kmgtp])?(?:i?b)?$/i.exec(text);
  if (!m) return text === "-1" ? -1 : null;
  return Math.floor(Number(m[1]) * 1024 ** " kmgtp".indexOf((m[2] ?? " ").toLowerCase()));
}
const readRange = (text) => {
  const m = /^(\d{1,5})(?:-(\d{1,5}))?$/.exec(text);
  const [a, b] = m ? [Number(m[1]), Number(m[2] ?? m[1])] : [1, 0];
  return a <= b && b <= 65535 ? [a, b] : null;
};
/** An address in its shortest form, so that 0:0:0:0:0:0:0:0 is ::, and ::ffff:0.0.0.0 is 0.0.0.0. null: not an address. */
export function readAddress(text) {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(text)) return text.split(".").every((part) => Number(part) < 256 && String(Number(part)) === part) ? text : null;
  if (!/^[\da-fA-F:.]{2,45}$/.test(text) || !text.includes(":")) return null;
  let short;
  try {
    short = new URL(`http://[${text}]/`).hostname.slice(1, -1);
  } catch {
    return null;
  }
  const mapped = /^::ffff:([0-9a-f]+):([0-9a-f]+)$/.exec(short)?.slice(1).map((part) => parseInt(part, 16));
  return mapped ? mapped.flatMap((part) => [part >> 8, part & 255]).join(".") : short;
}
/** Who reaches a port on this address? "all", "machine" or "address". */
export const addressKind = (ip) => (["", "0.0.0.0", "::"].includes(ip) ? "all" : /^127\.|^::1$/.test(ip) ? "machine" : "address");
/** -p → { ip: "" | address, host: [from, to] | null, port: [from, to], proto } or null. */
export function readPublish(text, engine = "docker") {
  // Docker also takes published=8080,target=80,protocol=tcp and turns it into the short form.
  if (text.includes("=")) {
    if (engine !== "docker") return null;
    const map = { published: "", target: "", protocol: "tcp" };
    for (const part of text.split(",")) {
      const cut = part.indexOf("=");
      if (cut < 1) return null;
      // Other names are taken without a word and do nothing. That goes for an address too: the port is open to everybody.
      if (Object.hasOwn(map, part.slice(0, cut))) map[part.slice(0, cut)] = part.slice(cut + 1);
    }
    text = `${map.published}:${map.target}/${map.protocol}`;
  }
  const [ports, proto = "tcp", more] = text.split("/");
  const parts = ports.split(":");
  if (more !== undefined || !["tcp", "udp", "sctp"].includes(proto.toLowerCase())) return null;
  const port = parts.pop();
  const host = parts.pop() ?? "";
  const raw = parts.join(":");
  const ip = raw ? readAddress(raw.replace(/^\[([^[\]]*)\]$/, "$1")) : "";
  const [h, p] = [host ? readRange(host) : null, readRange(port)];
  if (ip === null || !p || p[0] === 0 || (host && !h)) return null;
  if (h && h[1] - h[0] !== p[1] - p[0] && p[1] !== p[0]) return null;
  return { ip, host: h, port: p, proto: proto.toLowerCase() };
}
/**
 * --user → "root", "number" (an ordinary one), "name" (the image decides which number it is) or "image" (not chosen).
 * Docker reads the number with Go's Atoi, so +0 and 00 are 0 too, and nothing before the colon also means 0.
 */
export function userKind(text) {
  if (text === "") return "image";
  const who = text.split(":")[0];
  if (who === "root" || /^[+-]?0*$/.test(who)) return "root";
  return /^\+?\d+$/.test(who) ? "number" : "name";
}

// --- Mounts ------------------------------------------------------------------------------------------------

/** Tidies a path: no double slashes, no "." or "..". */
export function tidyPath(path) {
  const parts = [];
  for (const part of path.split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return `${path.startsWith("/") ? "/" : ""}${parts.join("/")}` || ".";
}
/** Something that the shell puts there: a variable, a command or a pattern. */
const LIVE = /[$`*?[{]/;
/** Splits at colons, but not at those inside ${NAME:-default}, $(a command) or `a command`. */
export function splitColons(text) {
  const parts = [""];
  let depth = 0;
  let quoted = false;
  for (const c of text) {
    if (c === "`") quoted = !quoted;
    else if ("{(".includes(c)) depth += 1;
    else if ("})".includes(c)) depth -= 1;
    if (c === ":" && !quoted && depth <= 0) parts.push("");
    else parts[parts.length - 1] += c;
  }
  return parts;
}
/** The value with what ${NAME:-this} and ${NAME:+this} show put in, or null when nothing in it shows that. */
export function shownDefault(text) {
  const filled = text.replace(/\$\{[A-Za-z_]\w*:?[-+=]([^{}]*)\}/g, "$1");
  return filled === text ? null : filled;
}
const isPath = (text) => /^[/.~$`]/.test(text);
const VOLUME_NAME = /^[A-Za-z0-9][\w.-]*$/;
const VOLUME_WORDS = /^(|ro|rw|z|Z|O|U|(no)?copy|r?(shared|slave|private)|(un)?bindable|r?bind|(no)?(exec|dev|suid)|consistent|cached|delegated|idmap(=.*)?|(upperdir|workdir)=.+)$/;
/** Names of the same thing in --mount. The last one counts, whatever it is called. */
const SAME = { src: "source", dst: "target", dest: "target", destination: "target", readonly: "ro", chown: "u", "volume-subpath": "subpath", "image-subpath": "subpath" };
const MOUNT_KEYS = ["type", "source", "target", "ro", "rw", "bind-propagation", "bind-nonrecursive", "bind-recursive", "bind-create-src", "consistency", "relabel", "u", "idmap", "exec", "noexec", "dev", "nodev", "suid", "nosuid", "volume-nocopy", "volume-driver", "volume-opt", "volume-label", "subpath", "tmpfs-size", "tmpfs-mode", "tmpfs-options", "tmpcopyup", "notmpcopyup", "no-dereference", "noatime", "noswap"];
const yes = (value) => ["true", "1", "t", "T", "TRUE", "True"].includes(value ?? "");
/**
 * -v and --mount → { kind, from, to, ro, shared, relabel, chown }, or null when it cannot be read or holds a word that
 * is not known: then nothing may be said about it. kind: "bind" (from the machine), "volume", "anon" (a volume without
 * a name), "disk" (a volume that is a disk of the machine), "memory", "image" (files from another image) or "unknown"
 * (a kind or a driver that the page cannot judge).
 */
export function readVolume(text) {
  const parts = splitColons(text);
  if (parts.length > 3 || !parts[0]) return null;
  const plain = { ro: false, shared: false, relabel: false, chown: false };
  if (parts.length === 1) return parts[0].startsWith("/") ? { kind: "anon", from: "", to: parts[0], ...plain } : null;
  const [from, to, options = ""] = parts;
  if (!to.startsWith("/") && !LIVE.test(to)) return null;
  const list = options.split(",");
  if (!list.every((word) => VOLUME_WORDS.test(word)) || (!isPath(from) && !VOLUME_NAME.test(from) && !LIVE.test(from))) return null;
  return { kind: isPath(from) ? "bind" : "volume", from, to, ro: list.includes("ro") || list.includes("O"), shared: list.includes("shared") || list.includes("rshared"), relabel: list.includes("z") || list.includes("Z"), chown: list.includes("U") };
}
/** Splits at commas. A part in double quotes may hold commas of its own. null: the quotes do not add up. */
function splitFields(text) {
  const fields = [];
  for (let i = 0; i <= text.length; i += 1) {
    let field = "";
    if (text[i] === '"') {
      for (i += 1; text[i] !== '"' || text[i + 1] === '"'; i += 1) {
        if (i >= text.length) return null;
        if (text[i] === '"') i += 1;
        field += text[i];
      }
      if (i + 1 < text.length && text[i + 1] !== ",") return null;
      i += 1;
    } else {
      const end = text.indexOf(",", i) < 0 ? text.length : text.indexOf(",", i);
      field = text.slice(i, end);
      if (field.includes('"')) return null;
      i = end;
    }
    fields.push(field);
  }
  return fields;
}
/** loose: pass over words that are not known. What is left can only be a guess, and a mount that is not known to be read-only is not. */
export function readMount(text, loose = false) {
  const map = {};
  const options = {}; // of a volume that is made on the spot: it can be a folder or a disk of the machine
  const parts = splitFields(text);
  if (!parts) return null;
  for (const part of parts) {
    const cut = part.indexOf("=");
    const word = (cut < 0 ? part : part.slice(0, cut)).toLowerCase();
    const key = Object.hasOwn(SAME, word) ? SAME[word] : word;
    if (!MOUNT_KEYS.includes(key)) {
      if (loose) continue;
      return null;
    }
    map[key] = cut < 0 ? "true" : part.slice(cut + 1);
    if (key === "volume-opt") {
      const at = map[key].indexOf("=");
      options[at < 0 ? map[key] : map[key].slice(0, at)] = at < 0 ? "" : map[key].slice(at + 1);
    }
  }
  if (!map.target) return null;
  const type = (map.type ?? "volume").toLowerCase();
  let kind = { bind: "bind", glob: "bind", volume: "volume", tmpfs: "memory", ramfs: "memory", devpts: "memory", image: "image", artifact: "image" }[type] ?? "unknown";
  let from = map.source ?? "";
  if (kind === "volume") {
    if (!["", "local"].includes(map["volume-driver"] ?? "")) kind = "unknown";
    else if (Object.keys(options).length) {
      const device = options.device ?? "";
      if (options.type === "tmpfs") kind = "memory";
      else if (isPath(device) && !/dir=/.test(options.o ?? "")) [kind, from] = [["", "none", "bind"].includes(options.type ?? "") || !hostPlace(device).startsWith("device") ? "bind" : "disk", device];
      else kind = "unknown"; // a file system over the network, layers of folders and so on
    } else if (!from) kind = "anon";
  }
  // A pattern shows everything that fits: what stands before it says which folder the matches are in.
  if (type === "glob") from = from.replace(/[^/]*[*?[{].*$/s, "") || from;
  const ro = yes(map.ro) && map["bind-recursive"] !== "writable";
  return { kind, from, to: map.target, ro, shared: /shared$/.test(map["bind-propagation"] ?? ""), relabel: Boolean(map.relabel), chown: yes(map.u) };
}

// --- Places on the machine ---------------------------------------------------------------------------------

const SOCKET = /(^|\/)((docker|podman|containerd|crio|cri-dockerd|buildkitd|k3s|dockershim)\.sock(\.\w+)?|(docker|podman)\.sock\..*|libvirt-(sock|admin-sock)|virtqemud-sock|(lxd|incus)\/unix\.socket)$/;
/** Folders where the socket of a program that starts containers or virtual machines lies. */
const RUN_DIR = /^\/(var\/)?run(\/(user(\/\d+)?|(docker|containerd|podman|crio|cri-dockerd|k3s|buildkit|libvirt|lxd|incus|user\/\d+\/(podman|docker))(\/.*)?))?$/;
/** Other sockets, and folders where programs put theirs: the display, the keys that ssh keeps ready, tmux, databases. */
const SOCKETS = /(\.sock(et)?|\/S\.[\w.-]+|\/\.s\.PGSQL\.\d+)$|^\/(dev\/log|tmp(\/(\.(X11|ICE|font|XIM)-unix|ssh-[^/]+|tmux-\d+)(\/.*)?)?)$|\/\.ssh\/agent(\/.*)?$/;
/** Does the text name a socket, although a variable stands in it? "socket", "sockets" or null. */
export const namesSocket = (text) => (/(docker|podman|containerd|crio)[._-]?sock/i.test(text) ? "socket" : /\.sock(et)?\b|SSH_AUTH_SOCK|XDG_RUNTIME_DIR/.test(text) ? "sockets" : null);
/** Folders with everything in them, and folders where the machine relies on whatever lies in them. */
const SYSTEM = ["/home", "/var", "/var/lib", "/var/spool", "/var/log", "/opt", "/srv"];
const SYSTEM_IN = /^\/(etc|root|boot|efi|proc|sys|dev|usr|lib|lib32|lib64|libx32|bin|sbin|nix|gnu|var\/lib\/(docker|containers|containerd|crio|lxd|lxc|incus|libvirt|machines|portables|kubelet|rancher|etcd|systemd|dpkg|rpm|pacman|cloud|sudo|polkit-1)|var\/snap\/(docker|lxd|microk8s)|var\/spool\/(cron|at|anacron)|var\/cache\/(apt|dnf|pacman)|var\/log\/journal)(\/|$)/;
const SECRETS_AT_HOME = /^\/?\.(ssh|aws|azure|kube|docker|config|gnupg|local|password-store|netrc|git-credentials|bash_history|bashrc|profile|bash_profile|zshrc|npmrc|pypirc)(\/|$)/;
/** Files that everybody on the machine may read anyway, and that are often mounted one by one. */
const PUBLIC = /^\/(etc\/(localtime|timezone|hostname|hosts|resolv\.conf|os-release|passwd|group|nsswitch\.conf|protocols|services|ssl\/certs(\/.*)?|ca-certificates(\/.*)?|pki\/ca-trust(\/.*)?)|proc\/(cpuinfo|meminfo|stat|loadavg|uptime|version|diskstats|swaps|vmstat|filesystems)|usr\/(share|lib\/(os-release|locale|modules))(\/.*)?|lib\/modules(\/.*)?)$/;
/**
 * What kind of place on the machine is this? root, procs (the folder of the machine's processes), socket, bus, run
 * (sockets that start containers), sockets (other ones), terminals, shm (shared memory), system, device, public, data or unknown (a
 * variable, or a place that depends on where you stand).
 */
export function hostPlace(path, live = false) {
  const home = /^(~[\w.-]*|\$HOME|\$\{HOME\}|\/root|\/home\/[^/]+)(?=\/|$)/.exec(path)?.[1];
  if (home && !LIVE.test(path.slice(home.length))) {
    if (["~+", "~-"].includes(home)) return "unknown";
    if (!path.startsWith("/")) {
      const rest = tidyPath(path.slice(home.length) || "/");
      if (path.includes("..")) return "unknown";
      return SOCKET.test(rest) ? "socket" : rest === "/" || home === "~root" || SECRETS_AT_HOME.test(rest) ? "system" : SOCKETS.test(rest) ? "sockets" : "data";
    }
  }
  if (/^[~`$]/.test(path)) return "unknown";
  if (live && LIVE.test(path)) {
    // Only what stands before the variable is certain. If that is a dangerous folder, so is what is in it.
    const before = tidyPath(path.slice(0, path.search(LIVE)).replace(/[^/]*$/, "") || ".");
    if (before === "/dev" && !path.includes("..")) return "device";
    const place = before.startsWith("/") && !path.includes("..") ? hostPlace(before) : "root";
    return ["root", "data", "public"].includes(place) || SYSTEM.includes(before) || /^\/home\/[^/]+$/.test(before) ? "unknown" : place;
  }
  if (!path.startsWith("/")) return /(^|\/)\.\.(\/|$)/.test(path) || tidyPath(path) === "." ? "unknown" : SOCKET.test(path) ? "socket" : SOCKETS.test(path) ? "sockets" : "data";
  const tidy = tidyPath(path);
  if (tidy === "/") return "root";
  const behind = /^\/proc\/(?:1|self|thread-self)\/(?:root|cwd)(\/.*)?$/.exec(tidy);
  if (behind) return hostPlace(behind[1] ?? "/");
  if (/^\/proc(\/(\d+|self|thread-self)(\/.*)?)?$/.test(tidy)) return "procs";
  if (SOCKET.test(tidy)) return "socket";
  if (/^\/(var\/)?run\/(systemd|dbus)(\/|$)/.test(tidy)) return "bus";
  if (RUN_DIR.test(tidy)) return "run";
  if (/^\/(var\/)?run\//.test(tidy) || SOCKETS.test(tidy)) return "sockets";
  if (/^\/dev(\/pts(\/\d+)?)?$/.test(tidy)) return "terminals";
  if (/^\/dev\/shm(\/|$)/.test(tidy)) return "shm";
  if (PUBLIC.test(tidy)) return "public";
  if (/^\/dev\/(?!shm(\/|$)|mqueue(\/|$))/.test(tidy)) return "device";
  if (SYSTEM.includes(tidy) || SYSTEM_IN.test(tidy)) return "system";
  if (/^\/home\/[^/]+$/.test(tidy) || SECRETS_AT_HOME.test(tidy.replace(/^\/home\/[^/]+/, ""))) return "system";
  return "data";
}

// --- Devices ------------------------------------------------------------------------------------------------

const PLAIN_DEVICE = /^\/dev\/(null|zero|full|u?random|tty|ptmx|fuse|net\/tun|kvm|dri(\/[\w-]+)?|snd(\/[\w-]+)?|video\d+|tty(USB|ACM|AMA|S)\d+|nvidia[\w-]*)$/;
const MEMORY = /^\/dev\/(mem|kmem|port)$/;
const DISK = /^\/dev(|\/(sd[a-z]+\d*|hd[a-z]+\d*|x?vd[a-z]+\d*|nvme.*|ng\d.*|mmcblk.*|nbd\d.*|rbd.*|zd\d.*|zvol\/.*|bcache.*|sg\d+|bsg(\/.*)?|mapper(\/.*)?|dm-\d+|md\d+.*|md(\/.*)?|loop\d.*|disk(\/.*)?|block(\/.*)?|root|drbd.*|st\d+|mtd.*|pmem.*|ublk.*|dasd.*|cciss(\/.*)?|z?ram\d+|fd\d+|sr\d+|scd\d+|cdrom|raw(\/.*)?))$/;
/** "plain" (on a short list of harmless ones), "disk", "memory" or "unknown": most names say nothing about what is behind them. */
export function deviceKind(path) {
  const tidy = tidyPath(path);
  return PLAIN_DEVICE.test(tidy) ? "plain" : MEMORY.test(tidy) ? "memory" : DISK.test(tidy) ? "disk" : "unknown";
}
/**
 * --device-cgroup-rule → { disk, memory, use } or null. disk: covers block devices, or the ones that send commands to
 * disks. use: lets the program read or write, not only make the device file.
 */
export function readRule(text) {
  const m = /^\s*([abc])(?:\s+(\d+|\*):(\d+|\*)(?:\s+([rwm]{1,3}))?)?\s*$/.exec(text);
  if (!m || (m[1] !== "a" && !m[2])) return null;
  const [, type, major = "*", , access = "rwm"] = m;
  return { disk: type !== "c" || ["*", "21"].includes(major), memory: type !== "b" && ["*", "1"].includes(major), use: /[rw]/.test(access) };
}

// --- Namespaces and networks ----------------------------------------------------------------------------------

/** --network → the names: "host", "none", "bridge", "container:web", "ns:/a/path", or a network of your own. */
export const readNetwork = (text) => (/(^|,)name=/.test(text) ? /(?:^|,)name=([^,]*)/.exec(text)[1] : text.split(",")[0].split(":").slice(0, /^(container|ns):/.test(text) ? 2 : 1).join(":"));
/** The namespace of the machine itself, by its name or by the path of its first process. */
export const isMachine = (value) => value === "host" || /^ns:\/+proc\/+(1|self|thread-self)\/+ns\//.test(value ?? "");
const MODES = {
  pid: [/^(|host|container:.+)$/, /^(private|ns:.+)$/], ipc: [/^(|none|private|shareable|host|container:.+)$/, /^ns:.+$/], uts: [/^(|host)$/, /^(private|container:.+|ns:.+)$/],
  cgroupns: [/^(|host|private)$/, /^(container:.+|ns:.+)$/], userns: [/^(|host)$/, /^((auto|keep-id|nomap)(:.*)?|private|container:.+|ns:.+)$/],
};
export const NAMESPACE_FLAGS = Object.freeze(Object.keys(MODES));
/** Does this program know this value of --pid, --ipc and so on? The second pattern is for Podman alone. */
export const knownMode = (name, value, engine) => MODES[name][0].test(value) || (engine === "podman" && MODES[name][1].test(value));

const NET_OPTIONS = /^(alias|ip6?|mac|interface_name|host_interface_name|mtu|cidr|enable_ipv6|outbound_addr6?|port_handler)=|^allow_host_loopback=false$/;
const PASTA_PLAIN = /^(-(4|6|a|n|M|g|i|I|D|S|m|d|q)|--(ipv[46]-only|config-net|address|netmask|mac-addr|gateway|interface|outbound|outbound-if[46]|ns-ifname|ns-mac-addr|dns|dns-forward|dns-host|search|mtu|map-guest-addr|no-[\w-]+|host-lo-to-ns-lo|quiet|debug))(=.*)?$/;
/**
 * What the words after the colon in Podman's --network open: a set of "loopback" (what listens on 127.0.0.1 on the
 * machine), "ports" (ports are opened without -p) and "unknown".
 */
export function networkOptions(text) {
  const found = new Set();
  const [mode, ...rest] = text.split(":");
  if (!rest.length || ["container", "ns"].includes(mode) || /(^|,)name=/.test(text)) return found;
  const words = rest.join(":").split(",");
  if (mode !== "pasta") {
    for (const word of words) if (word === "allow_host_loopback=true") found.add("loopback");
      else if (word && !NET_OPTIONS.test(word)) found.add("unknown");
    return found;
  }
  for (let i = 0; i < words.length; i += 1) {
    const forward = /^(?:-([tuTU])|--(tcp|udp)-(ports|ns))(?:=?(.+))?$/.exec(words[i]);
    if (forward) {
      const value = forward[4] ?? words[(i += 1)] ?? "";
      if (value !== "none") found.add(/[TU]/.test(forward[1] ?? "") || forward[3] === "ns" ? "loopback" : "ports");
    } else if (/^--map-(gw|host-loopback)(=|$)/.test(words[i])) found.add("loopback");
    else if (words[i].startsWith("-") && !PASTA_PLAIN.test(words[i])) found.add("unknown");
  }
  return found;
}

// --- Images -----------------------------------------------------------------------------------------------------

/** Signs that look like a dash or a space but are not: web pages and word processors put them there. */
export const ODD_DASH = /^-?[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/;
export const ODD_SPACE = /[\u00A0\u2000-\u200B\u202F\u2060\u3000\uFEFF]+/;
const PART = "[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*";
const NAME = new RegExp(`^(?:(?:[A-Za-z0-9][A-Za-z0-9.-]*|\\[[0-9a-fA-F:]+\\])(?::\\d+)?/)?${PART}(?:/${PART})*(?::\\w[\\w.-]{0,127})?(?:@[A-Za-z][\\w.+-]*:[0-9a-fA-F]{32,})?$`);
/** Would Docker take this as the name of an image? */
export const validImage = (text) => text.length <= 512 && NAME.test(text);
