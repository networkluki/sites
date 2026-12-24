// Reads a "docker run" or "podman run" line the way the program itself does. Pure, and it runs nothing.
// The line stays in memory: it is never stored, sent or put in an address, and values of variables are masked.
// tests/run-cli.json holds what the real docker command (29.9.3) asked its daemon for, for the same lines.
import { GLOBAL_BOOL, GLOBAL_SHORT, GLOBAL_VALUE, NEWER, findFlag, findShort } from "./flags.js?v=c8717b70ed";
import { NAMESPACE_FLAGS, ODD_DASH, ODD_SPACE, addressKind, deviceKind, hostPlace, isMachine, knownMode, namesSocket, networkOptions, readBytes, readMount, readNetwork, readPublish, readRule, readVolume, shownDefault, splitColons, tidyPath, userKind, validImage } from "./runvalues.js?v=c8717b70ed";

export const MAX_LINE = 4000;

/** Quoted or not, these become one word for each thing that is in them. */
const MANY = /^\$(@|\{(@|[^}]*\[@\]|![^}]*@\}))/;
/** {a,b} and {1..3} become one word for each part. */
const hasBraces = (text) => (text.match(/\{[^{}]*\}/g) ?? []).some((part) => /,|\.\./.test(part));
/**
 * Splits into words like a shell: quotes, backslashes and line breaks. Returns { words: [{ text, live, split }] } or
 * { error }. live: the shell would put something else there. split: it can become several words, or none.
 */
export function splitWords(source) {
  if (String(source ?? "").length > MAX_LINE) return { error: "long" }; // before anything reads the text
  const text = String(source ?? "").replace(/\r\n?/g, "\n").replace(/^\s*[$#%>]\s+(?=\S)/, "");
  if (!text.trim()) return { error: "empty" };
  const words = [];
  let word = null;
  const add = (part, live = false, split = "") => {
    word ??= { text: "", live: false, split: [], braces: false };
    word.text += part;
    word.live ||= live;
    if (split) word.split.push(split);
  };
  const close = () => {
    if (word) words.push({ text: word.text, live: word.live, split: word.braces && hasBraces(word.text) ? [...word.split, "{…}"] : word.split });
    word = null;
  };
  /** The length of $NAME, ${...}, $(...) at i; 0 if the dollar sign is just a dollar sign, -1 if it never ends. */
  const dollar = (i) => {
    const open = text[i + 1];
    if (open === "(" || open === "{") {
      const shut = open === "(" ? ")" : "}";
      let depth = 0;
      for (let j = i + 1; j < text.length; j += 1) {
        if (text[j] === open) depth += 1;
        if (text[j] === shut && (depth -= 1) === 0) return j - i + 1;
      }
      return -1;
    }
    return /^\$(\w+|[?!@*#$-])/.exec(text.slice(i, i + 200))?.[0].length ?? 0;
  };
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === "\\") {
      if (text[i + 1] === "\n") i += 1;
      else if (i + 1 < text.length) add(text[(i += 1)]);
      else return { error: "end" };
    } else if (c === "'") {
      const end = text.indexOf("'", i + 1);
      if (end < 0) return { error: "quote" };
      add(text.slice(i + 1, end));
      i = end;
    } else if (c === '"') {
      add("");
      for (i += 1; text[i] !== '"'; i += 1) {
        if (i >= text.length) return { error: "quote" };
        if (text[i] === "\\" && text[i + 1] === "\n") i += 1;
        else if (text[i] === "\\" && '"\\$`'.includes(text[i + 1] ?? " ")) add(text[(i += 1)]);
        else if (text[i] === "$" || text[i] === "`") {
          const size = text[i] === "$" ? dollar(i) : text.indexOf("`", i + 1) - i + 1;
          if (size < 0 || (text[i] === "`" && size < 2)) return { error: "quote" };
          const part = text.slice(i, i + Math.max(1, size));
          add(part, size > 0, MANY.test(part) ? part : "");
          i += Math.max(1, size) - 1;
        } else add(text[i]);
      }
    } else if (c === "$" && text[i + 1] === "'") {
      // $'...': bash takes the dollar sign away and reads \n and the like. What the signs become is not worked out here.
      let end = i + 2;
      while (end < text.length && text[end] !== "'") end += text[end] === "\\" ? 2 : 1;
      if (end >= text.length) return { error: "quote" };
      const inside = text.slice(i + 2, end);
      add(inside.includes("\\") ? `$${inside}` : inside, inside.includes("\\"));
      i = end;
    } else if (c === "$" && text[i + 1] === '"') add("");
    else if (c === "$" || c === "`") {
      const size = c === "$" ? dollar(i) : text.indexOf("`", i + 1) - i + 1;
      if (size < 0 || (c === "`" && size < 2)) return { error: "quote" };
      const part = text.slice(i, i + Math.max(1, size));
      add(part, size > 0, size > 0 ? part.replace(/^(\$\(|`).*(\)|`)$/s, "$1…$2").replace(/^(\$\{[\w!#]+)[^\w}].*\}$/s, "$1…}") : "");
      i += Math.max(1, size) - 1;
    } else if (c === " " || c === "\t") close();
    else if (c === "\n") {
      close();
      if (words.length && text.slice(i).trim()) return { error: "more" };
    } else if (c === "#" && !word) {
      while (i + 1 < text.length && text[i + 1] !== "\n") i += 1;
    } else if (";&|<>()".includes(c)) return { error: "more" };
    else {
      // An interactive bash puts in earlier words for !$ and !!.
      const past = c === "!" && !word && /[^\s=(]/.test(text[i + 1] ?? " ");
      add(c, "*?{[".includes(c) || past || (c === "~" && !word), "*?".includes(c) || past ? c : "");
      word.braces ||= c === "{";
    }
  }
  close();
  return words.length ? { words } : { error: "empty" };
}

const TRUE = ["1", "t", "T", "TRUE", "true", "True"];
const FALSE = ["0", "f", "F", "FALSE", "false", "False"];
export const readBool = (text) => (TRUE.includes(text) ? true : FALSE.includes(text) ? false : null);

/**
 * { error } or { engine, flags: [{ flag, value, live, raw }], image, command (words after the image), unknown: [text],
 * problems: [{ kind: "noValue" | "badBool" | "conflict" | "dash" | "badImage", name }], sure, certain, later, loose, remote }.
 * The value of a flag that is on or off is null when it comes from a variable: then nobody can tell. sure is false
 * after an unknown flag: from there on it is not possible to tell which word is a value and which is the image. The
 * first "certain" flags stand before it. later holds everything after it that could be a flag, so that a danger there
 * is never passed over. The same goes for what stands after a variable in the place of the image. loose: words before
 * the image that the shell may cut into several, or take away: that moves everything after them, and they can bring
 * flags of their own. remote: the line talks to another machine than the one it is typed on.
 */
export function parseLine(source) {
  const split = splitWords(source);
  if (split.error) return { error: split.error };
  const words = split.words;
  let i = 0;
  let remote = false;
  while (/^[A-Za-z_]\w*=/.test(words[i]?.text ?? "")) remote = /^(DOCKER_HOST|DOCKER_CONTEXT|CONTAINER_HOST|CONTAINER_CONNECTION)=/.test(words[i++].text) || remote;
  const first = i; // what stands before it is not cut into several words
  if (words[i]?.text === "sudo") {
    i += 1;
    while (words[i]?.text.startsWith("-")) i += /^-[ugCDhpRrTt]$/.test(words[i].text) ? 2 : 1;
    while (/^[A-Za-z_]\w*=/.test(words[i]?.text ?? "")) remote = /^(DOCKER_HOST|DOCKER_CONTEXT|CONTAINER_HOST|CONTAINER_CONNECTION)=/.test(words[i++].text) || remote;
  }
  const program = (words[i]?.text ?? "").split("/").at(-1);
  if (program !== "docker" && program !== "podman") return { error: "program" };
  i += 1;
  for (; words[i]?.text.startsWith("-"); i += 1) {
    const [, dashes, name, value] = /^(--?)([^=]*)(=.*)?$/s.exec(words[i].text) ?? [];
    remote ||= dashes === "--" ? ["host", "context", "url", "connection", "remote"].includes(name) : /^[Hcr]/.test(name);
    if (GLOBAL_BOOL.includes(name)) continue;
    if (dashes === "--" ? GLOBAL_VALUE.includes(name) : GLOBAL_SHORT.includes(name)) i += value === undefined ? 1 : 0;
    else if (dashes === "--" || !GLOBAL_SHORT.includes(name[0])) return { error: "global" };
  }
  if (words[i]?.text === "container") i += 1;
  if (words[i]?.text !== "run") return { error: "notRun" };
  i += 1;

  const start = i;
  const result = { engine: program, flags: [], image: null, command: [], unknown: [], problems: [], sure: true, certain: null, later: [], loose: [], remote };
  let guess = -1; // from this word on nothing is certain
  const unsure = () => {
    if (result.sure) [result.sure, result.certain, guess] = [false, result.flags.length, i];
  };
  const put = (flag, value, live) => {
    if (flag.type === "b") {
      const on = live ? null : readBool(value);
      if (on === null && !live) result.problems.push({ kind: "badBool", name: flag.name });
      else result.flags.push({ flag, value: on, live, raw: value });
    } else result.flags.push({ flag, value, live, raw: value });
  };
  const strange = (name) => result.unknown.includes(name) || result.unknown.push(name);
  const missing = (flag) => result.problems.push({ kind: "noValue", name: flag.name });
  for (; i < words.length; i += 1) {
    const { text, live } = words[i];
    if (text === "--") {
      i += 1;
      break;
    }
    if (!text.startsWith("-") || text === "-") break;
    if (text.startsWith("--")) {
      const cut = text.indexOf("=");
      const name = cut < 0 ? text.slice(2) : text.slice(2, cut);
      const flag = findFlag(name, program);
      if (!flag) {
        strange(`--${name}`);
        if (cut < 0 || ODD_SPACE.test(text)) unsure();
      } else if (cut >= 0) put(flag, text.slice(cut + 1), live);
      else if (flag.type === "b") put(flag, "true", false);
      else if (i + 1 < words.length) put(flag, words[(i += 1)].text, words[i].live);
      else missing(flag);
      continue;
    }
    for (let rest = text.slice(1); rest; ) {
      const flag = findShort(rest[0], program);
      if (!flag) {
        strange(`-${rest[0]}`);
        unsure();
        break;
      }
      if (rest.length > 2 && rest[1] === "=") put(flag, rest.slice(2), live);
      else if (flag.type === "b") {
        put(flag, "true", false);
        rest = rest.slice(1);
        continue;
      } else if (rest.length > 1) put(flag, rest.slice(1), live);
      else if (i + 1 < words.length) put(flag, words[(i += 1)].text, words[i].live);
      else missing(flag);
      break;
    }
  }
  if (i < words.length) {
    result.image = words[i].text;
    result.imageLive = words[i].live;
    result.command = words.slice(i + 1).map((word) => word.text);
    const rootfs = result.flags.findLast((entry) => entry.flag.name === "rootfs")?.value === true;
    const dash = ODD_DASH.test(result.image);
    if (dash || (!result.imageLive && !rootfs && program === "docker" && !validImage(result.image))) result.problems.push({ kind: dash ? "dash" : "badImage", name: result.image });
    if (guess < 0 && (dash || result.imageLive || ODD_SPACE.test(result.image))) guess = i;
  }
  const moved = words.findIndex((word, at) => at >= first && at < i && word.split.length);
  if (moved >= 0) result.loose = words.slice(moved, i).flatMap((word) => word.split);
  const from = moved < 0 || (guess >= 0 && guess < moved) ? guess : moved;
  if (from >= 0) {
    // A flag at the end of what the variable brings takes the next word as its value. That can be the name of the
    // image, and then flags right after it count too.
    const end = guess >= 0 || words[i + 1]?.text.startsWith("-") ? words.length : i + 1;
    const same = (entry) => `${entry.flag.name}\0${entry.value}`;
    const read = new Set(result.sure ? result.flags.map(same) : []);
    result.later = flagsIn(words.slice(Math.max(from, start), end), program).filter((entry) => !read.has(same(entry)));
  }
  // ${NAME:-this} shows what the value is when the variable is empty.
  for (const { flag, live, raw } of [...result.flags]) {
    const value = live && raw.length <= MAX_LINE ? shownDefault(raw) : null;
    if (value !== null) result.later.push({ flag, value: flag.type === "b" ? readBool(value) : value, live: /[$`*?[{]/.test(value), raw: value });
  }
  const restart = result.flags.findLast((entry) => entry.flag.name === "restart");
  if (result.flags.findLast((entry) => entry.flag.name === "rm")?.value === true && restart && !restart.live && !["", "no"].includes(restart.value)) result.problems.push({ kind: "conflict", name: "rm" });
  return result;
}

/** What a variable or a pattern shows of the words that it can become: ${X:+--privileged}, $(echo --privileged), {-v,--rm}. */
function wordsInside(text) {
  const [, before, list, after] = /^([^{}$`]*)\{([^{}$`]*)\}([^{}]*)$/.exec(text) ?? [];
  if (list?.includes(",")) return list.split(",").map((part) => `${before}${part}${after}`);
  const inside = text.replace(/\$\{[\w!#]*(\[[^\]]*\])?:?[-+=?]|\$?\(|[`()}"';|&]/g, " ").split(/\s+/).filter((part) => part && part !== text);
  return [...inside, ...(text.includes("{") ? text.split(/[{},\s]+/).filter((part) => part.startsWith("-") && part !== text) : [])];
}
/** Everything in these words that could be a flag, each word read by itself, also with an odd dash or an odd space. */
function flagsIn(words, program) {
  const cut = (text, live) => text.split(ODD_SPACE).filter(Boolean).map((part) => ({ text: part, live }));
  const list = words.flatMap((word) => [...cut(word.text, word.live), ...(word.live ? wordsInside(word.text).flatMap((part) => cut(part, /[$`*?]/.test(part))) : [])]);
  const found = [];
  const put = (flag, value, live) => found.push(flag.type === "b" ? { flag, value: live ? null : readBool(value), live, raw: value } : { flag, value, live, raw: value });
  list.forEach(({ text, live }, i) => {
    const [, dashes, name, value] = /^([-\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]+)([^=]+)(?:=(.*))?$/s.exec(text) ?? [];
    if (!name) return;
    const next = list[i + 1] ?? { text: "", live: false };
    const flag = findFlag(name, program);
    if (flag) return value !== undefined ? put(flag, value, live) : flag.type === "b" ? put(flag, "true", false) : put(flag, next.text, next.live);
    if (dashes.length > 1) return;
    for (let rest = value === undefined ? name : `${name}=${value}`; rest; rest = rest.slice(1)) {
      const short = findShort(rest[0], program);
      if (!short) continue;
      if (short.type === "b") put(short, "true", false);
      else return rest.length > 1 ? put(short, rest.slice(1).replace(/^=/, ""), live) : put(short, next.text, next.live);
    }
  });
  return found;
}

// --- What the line adds up to ----------------------------------------------------------------------------

export const CAPS = Object.freeze(["CHOWN", "DAC_OVERRIDE", "DAC_READ_SEARCH", "FOWNER", "FSETID", "KILL", "SETGID", "SETUID", "SETPCAP", "LINUX_IMMUTABLE", "NET_BIND_SERVICE", "NET_BROADCAST", "NET_ADMIN", "NET_RAW", "IPC_LOCK", "IPC_OWNER", "SYS_MODULE", "SYS_RAWIO", "SYS_CHROOT", "SYS_PTRACE", "SYS_PACCT", "SYS_ADMIN", "SYS_BOOT", "SYS_NICE", "SYS_RESOURCE", "SYS_TIME", "SYS_TTY_CONFIG", "MKNOD", "LEASE", "AUDIT_WRITE", "AUDIT_CONTROL", "SETFCAP", "MAC_OVERRIDE", "MAC_ADMIN", "SYSLOG", "WAKE_ALARM", "BLOCK_SUSPEND", "AUDIT_READ", "PERFMON", "BPF", "CHECKPOINT_RESTORE"]);
const KEPT = ["CHOWN", "DAC_OVERRIDE", "FOWNER", "FSETID", "KILL", "SETGID", "SETUID", "SETPCAP", "NET_BIND_SERVICE", "SYS_CHROOT", "SETFCAP"];
const KEPT_DOCKER = [...KEPT, "NET_RAW", "MKNOD", "AUDIT_WRITE"];
const ROOT_CAPS = ["ALL", "SYS_ADMIN", "SYS_MODULE", "SYS_RAWIO", "DAC_READ_SEARCH"];
/** Rights that Podman 4.9.3 did not let a program use when it had only that one: its filter for system calls stopped it. */
export const STOPPED_IN_PODMAN = Object.freeze(["PERFMON", "BPF", "AUDIT_CONTROL", "AUDIT_READ"]);
/** Folders with other file systems mounted further in. In some versions :ro does not cover those, and the page cannot see the version. */
const SYS_WITH_MORE = /^\/sys(\/(fs|kernel(\/debug)?))?$/;
/** Folders that the files of running containers are mounted in. */
const STORE = /^\/var(\/lib(\/(docker(\/(overlay2|rootfs)(\/.*)?)?|containers(\/storage(\/overlay(\/.*)?)?)?))?)?$/;
/** SELinux types that nothing holds back, by the policy for containers. The last four are the machine's own. */
const FREE_LABEL = /^(disable|type[:=](spc_t|container_runtime_t|docker_t|kubelet_t|unconfined_t|unconfined_service_t|init_t|initrc_t|kernel_t))$/;
/** The profiles that a container gets without the flag. */
const USUAL = { seccomp: /^builtin$/, apparmor: /^(docker-default|containers-default-[\w.-]+)$/, label: /^type[:=]container_t$/ };
const capName = (text) => text.trim().toUpperCase().replace(/^CAP_/, "");

const SECRET_NAME = /(PASS(?!ENGER|IVE)(WORD|WD|PHRASE)?|._PWD|SECRET|TOKEN(?!IZ)|CREDENTIAL|PRIVATE[_-]?KEY|API[_-]?KEY|ACCESS[_-]?KEY)/i;
export const secretName = (text) => SECRET_NAME.test(text) && !/_FILE$/i.test(text);
/** What secrets look like. Every length has a limit, so that a long hostile text takes no time. [pattern, what is kept] */
const SECRET_SHAPES = [
  [/(:\/\/[^\s/:@]{0,100}):[^\s@]{1,300}@/g, "$1:•••@"], // https://name:password@host
  [/([\w.-]{0,40}(?:pass|_pwd|secret|token|credential|private[_-]?key|api[_-]?key|access[_-]?key)[\w.-]{0,40}["']?\s{0,3}[=:]\s{0,3})(?![/$])(?:"[^"]{1,500}"|'[^']{1,500}'|[^\s,;&"']{1,500})/gi, "$1•••"], // password=…
  [/(--?[\w-]{0,40}(?:pass|secret|token|credential|api-?key|access-?key)[\w-]{0,40}\s{1,3})(?![-/$])\S{1,500}/gi, "$1•••"], // --password …
  [/((?:^|\s)(?:-u ?|--user[ =])[^\s:]{1,100}):\S{1,300}/g, "$1:•••"], // curl -u name:password
  [/\b(?:gh[pousr]_[A-Za-z0-9]{20,255}|github_pat_\w{20,255}|glpat-[\w-]{16,255}|A[KS]IA[0-9A-Z]{16}|xox[abeprs]-[\w-]{10,255}|sk[-_][\w-]{20,255}|npm_[A-Za-z0-9]{30,255}|dckr_pat_[\w-]{20,255}|AIza[\w-]{30,255}|eyJ[\w-]{8,2000}\.[\w-]{8,2000}\.?[\w-]{0,2000})/g, "•••"],
  [/-----BEGIN [A-Z ]{0,40}PRIVATE KEY[\s\S]{0,4000}/g, "•••"],
];
/** The text with everything that looks like a secret taken out. */
export const hideSecrets = (text) => SECRET_SHAPES.reduce((left, [pattern, kept]) => left.replace(pattern, kept), String(text));
const holdsSecret = (text) => hideSecrets(text) !== String(text);
/** Services that are usually meant for the machine or its containers alone. */
const INSIDE_PORTS = { 2375: "Docker API", 2376: "Docker API", 3306: "MySQL", 5432: "PostgreSQL", 6379: "Redis", 9200: "Elasticsearch", 11211: "Memcached", 27017: "MongoDB", 5672: "RabbitMQ", 8086: "InfluxDB", 1433: "SQL Server" };

/** Flags that say so themselves when their value comes from a variable. */
const SPEAKS = ["env", "env-merge", "volume", "mount", "publish", "user"];
/** Flags that open nothing on the machine, whatever their value is. A flag that is not here and that no finding is about is named in one. */
const HARMLESS = [
  "add-host", "arch", "attach", "blkio-weight", "blkio-weight-device", "cpu-count", "cpu-percent", "cpu-period", "cpu-quota", "cpu-shares", "cpus", "cpuset-cpus", "cpuset-mems", "detach", "detach-keys", "device-read-bps", "device-read-iops", "device-write-bps", "device-write-iops",
  "disable-content-trust", "dns", "dns-option", "dns-search", "domainname", "entrypoint", "expose", "help", "hostname", "init", "interactive", "io-maxbandwidth", "io-maxiops", "ip", "ip6", "kernel-memory", "label", "label-file", "link-local-ip", "log-opt", "mac-address",
  "memory", "memory-reservation", "memory-swap", "memory-swappiness", "name", "network-alias", "no-healthcheck", "no-hostname", "no-hosts", "os", "pids-limit", "platform", "pull", "quiet", "restart", "retry", "retry-delay", "shm-size", "sig-proxy", "stop-signal", "stop-timeout", "timeout", "tmpfs", "tty", "tz", "umask", "unsetenv", "unsetenv-all", "variant", "workdir",
];
/** Limits: harmless, but if the value is not known neither is the limit. */
const LIMITS = ["cpus", "cpu-quota", "memory", "memory-swap", "pids-limit"];
/** Flags that findings() has something to say about for every value but the ordinary one. */
const JUDGED = [...SPEAKS, "privileged", "use-api-socket", "read-only", "read-only-tmpfs", "rootfs", "cap-add", "cap-drop", "security-opt", "device", "device-cgroup-rule", "gpus", "network", ...NAMESPACE_FLAGS, "publish-all", "oom-kill-disable", "oom-score-adj", "env-file", "env-host", "creds", "tls-verify", "volumes-from", "runtime", "replace", "rm", "pod"];
const isHarmless = (name) => HARMLESS.includes(name) || name.startsWith("health-");
/** Flags that are not judged, but that open nothing on the machine either. */
const WALLED = ["cgroup-parent", "chrootdirs", "cidfile", "conmon-pidfile", "cpu-rt-period", "cpu-rt-runtime", "http-proxy", "isolation", "link", "log-driver", "passwd", "pidfile", "pod-id-file", "rdt-class", "rmi", "sdnotify", "shm-size-systemd", "storage-opt", "sysctl", "ulimit"];
/** Everything the rest of the page needs, in one object. Later values win where the program lets them. */
export function summarize(parsed) {
  const all = (name) => parsed.flags.filter((entry) => entry.flag.name === name);
  const last = (name) => all(name).at(-1)?.value;
  const mounts = [...all("volume").map((e) => ({ ...e, read: readVolume(e.value) ?? (e.live ? readVolume(splitColons(e.value).slice(0, 2).join(":")) : null) })), ...all("mount").map((e) => ({ ...e, read: readMount(e.value) }))];
  // Docker does not know :U, :O and idmap, nor a mount of the kind glob.
  for (const m of mounts) if (parsed.engine === "docker" && m.read && (m.flag.name === "volume" ? /:[^:]*:(.*,)?(U|O|idmap[^,]*)(,|$)/.test(m.value) : /(^|,)"?type=(glob|ramfs|devpts|artifact)/i.test(m.value))) m.read = null;
  // A word that is not known: say so, and judge the rest as if the program may write there. A newer version may know the word.
  for (const m of mounts.filter((one) => !one.read)) {
    m.read = m.flag.name === "volume" ? readVolume(splitColons(m.value).slice(0, 2).join(":")) : readMount(m.value, true);
    if (m.read) m.read.ro = false;
    m.odd = !m.live || Boolean(m.read);
  }
  // Podman takes a list with commas here. Docker reads "A,B" as one name, which it does not know.
  const caps = (name) => [...new Set(all(name).filter((e) => !e.live).flatMap((e) => (parsed.engine === "podman" ? e.value.split(",") : [e.value])).map(capName))];
  // Values from variables that could open something. For a flag that counts once, only the last one counts.
  const live = [...new Set(parsed.flags.filter((e) => e.live && !SPEAKS.includes(e.flag.name) && (!isHarmless(e.flag.name) || LIMITS.includes(e.flag.name)) && (e.flag.type === "l" || all(e.flag.name).at(-1) === e)).map((e) => `--${e.flag.name}`))];
  return {
    all, last, live,
    on: (name) => last(name) === true,
    mounts: mounts.filter((m) => m.read).map((m) => ({ ...m.read, live: m.live, text: m.value })),
    networks: all("network").filter((entry) => !entry.live).map((entry) => readNetwork(entry.value)),
    networkText: all("network").filter((entry) => !entry.live).map((entry) => entry.value),
    unjudged: [...new Set(parsed.flags.filter((e) => !e.live && !JUDGED.includes(e.flag.name) && !isHarmless(e.flag.name) && !(e.flag.type === "b" && e.value === false)).map((e) => `--${e.flag.name}`))],
    publish: all("publish").map((entry) => ({ text: entry.value, live: entry.live, read: readPublish(entry.value, parsed.engine) })),
    badMounts: mounts.filter((m) => m.odd).map((m) => m.value),
    liveMounts: mounts.filter((m) => !m.read && m.live).map((m) => m.value),
    capAdd: caps("cap-add"),
    capDrop: caps("cap-drop"),
    env: [...all("env"), ...all("env-merge")].map((e) => ({ name: e.value.split("=")[0], value: e.value.includes("=") ? e.value.slice(e.value.indexOf("=") + 1) : "" })),
    security: all("security-opt").filter((e) => !e.live).map((e) => e.value),
    memory: last("memory") === undefined ? null : readBytes(last("memory")),
    pids: last("pids-limit") === undefined ? null : Number(last("pids-limit")),
  };
}

/**
 * What the line opens, weakens or strengthens: [{ level: "danger" | "warn" | "note" | "good", id, values, maybe }].
 * danger: the program inside can become root on the machine, or read all of it. The texts are in text-*.js.
 * What was possible in real containers for every right, namespace and folder is in tests/reach.json.
 * maybe: it stands after something that the page, or the program itself, cannot read, so it may not be a flag at all.
 */
export function findings(parsed) {
  const all = judge(parsed);
  if (!parsed.later.length && parsed.sure) return all;
  const key = (f) => JSON.stringify([f.level, f.id, f.values]);
  // Certain is only what stands before the unknown word, and of the good things only what the rest cannot take back.
  const sure = parsed.sure ? parsed.flags : parsed.flags.slice(0, parsed.certain);
  const before = parsed.sure ? all : judge({ ...parsed, flags: sure, image: null, command: [] });
  const more = judge({ ...parsed, flags: [...sure, ...parsed.later] });
  const [inAll, inMore] = [new Set(all.map(key)), new Set(more.map(key))];
  const certain = before.filter((f) => (f.level === "good" ? inAll.has(key(f)) && inMore.has(key(f)) : !ABSENT.includes(f.id) || inMore.has(key(f))));
  const known = new Set(certain.map(key));
  const maybe = [...all, ...more].filter((f) => ["danger", "warn"].includes(f.level) && !known.has(key(f)) && known.add(key(f)));
  // ${NAME:-/this} is judged by its name and by the path that it shows. If both say the same, that is one finding.
  const twice = (f) => [...certain, ...maybe].some((other) => other.id === f.id && other.level === f.level && other.values.path?.includes(`-${f.values.path}}`));
  return order([...certain, ...maybe.filter((f) => !twice(f)).map((f) => ({ ...f, maybe: true }))]);
}
/** Findings about something in the line that the page could not read, or that can be anything. */
const UNREAD = ["imageLive", "loose", "valueUnknown", "pathUnknown", "relativePath", "mountUnread", "publishUnread", "publishLive", "userLive", "valueStrange", "securityUnknown", "netOption", "volumeUnknown", "volumesFrom", "deviceUnknown", "memoryUnread", "nsJoin", "shares", "seccompOwn", "securityOther", "runtimeOther"];
/**
 * How many findings of each kind, and whether that is all there is to say: certain is false as soon as one thing in
 * the line was not read. Then no zero may be written, because what was not read can open anything.
 */
export function tally(parsed, found = findings(parsed)) {
  const count = (level, maybe = false) => found.filter((f) => f.level === level && Boolean(f.maybe) === maybe).length;
  const unread = parsed.unknown.length || !parsed.sure || parsed.problems.some((p) => p.kind === "dash") || found.some((f) => f.maybe || UNREAD.includes(f.id) || (f.id === "capUnknown" && f.level === "warn"));
  const aside = summarize(parsed).unjudged.some((name) => !WALLED.includes(name.slice(2)));
  return { certain: !unread && !aside, danger: count("danger"), warn: count("warn"), note: count("note"), good: count("good"), maybeDanger: count("danger", true), maybeWarn: count("warn", true) };
}
/** Findings about what is missing. A flag further on may have it. */
const ABSENT = ["userDefault", "noLimits", "could", "nowhereToWrite", "latest"];
const RANK = { danger: 0, warn: 1, note: 2, good: 3 };
const order = (list) => list.map((f, i) => [f, i]).sort(([a, i], [b, j]) => RANK[a.level] - RANK[b.level] || Number(a.maybe ?? false) - Number(b.maybe ?? false) || i - j).map(([f]) => f);

function judge(parsed) {
  const s = summarize(parsed);
  const list = [];
  const add = (level, id, values = {}, maybe = false) => list.push({ level, id, values, ...(maybe ? { maybe } : {}) });
  const docker = parsed.engine === "docker";
  const net = s.networks.some(isMachine);
  const pidHost = isMachine(s.last("pid"));
  const privileged = s.on("privileged");
  // Who may mount can take "read-only" away again (tried in Docker, without AppArmor).
  const mayMount = privileged || ["ALL", "SYS_ADMIN"].some((cap) => s.capAdd.includes(cap));
  // Docker leaves the right to make device files (MKNOD). With a rule for block devices the program makes its own disk,
  // or uses a device file that is mounted.
  const rules = s.all("device-cgroup-rule").filter((e) => !e.live).map((e) => readRule(e.value) ?? e.value);
  const mayMake = privileged || ["ALL", "MKNOD"].some((cap) => s.capAdd.includes(cap)) || (docker && !["ALL", "MKNOD"].some((cap) => s.capDrop.includes(cap)));
  const memoryRight = privileged || ["ALL", "SYS_RAWIO"].some((cap) => s.capAdd.includes(cap));
  const diskRule = privileged || rules.some((rule) => rule.disk && rule.use);

  if (parsed.remote) add("note", "remote");
  if (parsed.imageLive) add("warn", "imageLive", { text: parsed.image });
  if (parsed.loose.length) add("note", "loose", { text: [...new Set(parsed.loose)].join(", ") });
  if (s.live.length) add("warn", "valueUnknown", { flags: s.live.join(", ") });
  if (privileged) add("danger", "privileged");
  if (s.on("use-api-socket")) add("danger", "apiSocket");

  let procs = pidHost; // does it see the machine's processes?
  /** A folder, a file or a socket of the machine that the container sees. */
  const seen = (from, isLive, readOnly) => {
    const place = hostPlace(from, isLive);
    const path = place === "unknown" || !from.startsWith("/") ? from : tidyPath(from);
    const ro = readOnly && !mayMount;
    procs ||= ["root", "procs"].includes(place);
    if (place === "root") add("danger", ro ? "hostRootRead" : "hostRoot");
    else if (place === "procs") add("danger", path === "/proc" && !ro ? "procsWrite" : "procs", { path });
    else if (place === "terminals") add("danger", ro ? "terminals" : "devWrite", { path });
    else if (place === "shm") add("warn", "shmFolder", { path });
    else if (place === "socket") add("danger", "socket", { path });
    else if (place === "bus") add("danger", "busSocket", { path });
    else if (place === "run") add("danger", "runDir", { path });
    else if (place === "sockets") {
      add("warn", "socketOther", { path });
      if (path === "/tmp") add("note", ro ? "dataRead" : "dataWrite", { path });
    }
    else if (place === "system" && ro && SYS_WITH_MORE.test(path)) add("danger", "sysRead", { path });
    else if (place === "system" && ro && STORE.test(path)) add("danger", "storeRead", { path });
    else if (place === "system") add(ro ? "warn" : "danger", ro ? "systemRead" : "systemWrite", { path });
    else if (place === "public") add(ro || path.startsWith("/proc/") ? "note" : "danger", ro || path.startsWith("/proc/") ? "publicFile" : "systemWrite", { path });
    else if (place === "unknown") {
      add("warn", "pathUnknown", { path });
      const named = namesSocket(from);
      if (named) add(named === "socket" ? "danger" : "warn", named === "socket" ? "socket" : "socketOther", { path }, true);
    }
    else if (place === "device") {
      const kind = deviceKind(path);
      if (kind === "plain") add("note", "device", { path });
      else if (diskRule && kind !== "memory") add(kind === "disk" ? "danger" : "warn", kind === "disk" ? "disk" : "deviceUnknown", { path });
      else if (kind === "memory" && privileged) add("danger", "disk", { path });
      else add("warn", "deviceMount", { path });
    } else add("note", ro ? "dataRead" : "dataWrite", { path });
    return path;
  };
  const own = [];
  for (const m of s.mounts) {
    if (m.kind === "bind" && !m.live && /^\.\.?(\/|$)/.test(m.from)) add("note", "relativePath", { path: m.from });
    if (m.shared) add("warn", "sharedMount", { path: m.from });
    if (m.kind === "bind") {
      const path = seen(m.from, m.live, m.ro);
      if (m.relabel) add("warn", "relabel", { path });
      if (m.chown) add("warn", "chown", { path });
      if (rules.some((rule) => rule.disk && rule.use) && /^\/(dev)?$/.test(path)) add("danger", "deviceRuleDisk");
    } else if (m.kind === "disk") add("danger", "disk", { path: tidyPath(m.from) });
    else if (m.kind === "unknown") add("warn", m.live ? "pathUnknown" : "volumeUnknown", { path: m.text, text: m.text });
    else if (m.kind === "volume" && m.live && /[$`*?[{]/.test(m.from)) add("warn", "pathUnknown", { path: m.from });
    else if (m.kind === "volume") add("note", "volumeNamed", { name: m.from });
    else if (m.kind === "image") add("note", "imageMount", { name: m.from });
    else own.push(m.to);
  }
  if (own.length) add("note", "ownFolders", { paths: own.join(", ") });
  if (mayMount && (s.on("read-only") || s.mounts.some((m) => m.ro))) add("warn", "roUndone");
  for (const bad of s.badMounts) add("warn", "mountUnread", { text: bad });
  for (const text of s.liveMounts) add("warn", "pathUnknown", { path: text });
  if (s.on("rootfs") && parsed.image && !parsed.imageLive) {
    const [, folder, option] = /^(.*?)(?::(O|idmap.*))?$/s.exec(parsed.image);
    seen(folder, false, option === "O"); // :O keeps the changes to itself
  }
  for (const cap of s.capAdd) {
    if (cap !== "ALL" && !CAPS.includes(cap)) add("warn", "capUnknown", { cap });
    else if (ROOT_CAPS.includes(cap)) add("danger", cap === "ALL" ? "capAll" : "capRoot", { cap });
    else if (cap === "SYS_PTRACE") add(procs ? "danger" : "warn", procs ? "ptraceHost" : "ptrace");
    else if (cap === "PERFMON") add("danger", "capPerfmon", { cap });
    else if (cap === "NET_ADMIN") add(net ? "danger" : "warn", net ? "netAdminHost" : "netAdmin");
    else if ((docker ? KEPT_DOCKER : KEPT).includes(cap)) {
      // Dropped and given back: the flag is needed, and dropAll says so.
      if (!s.capDrop.includes("ALL") && !s.capDrop.includes(cap)) add("note", "capKept", { cap });
    }
    else add("warn", "capExtra", { cap });
  }
  for (const cap of s.capDrop) if (cap !== "ALL" && !CAPS.includes(cap)) add("note", "capUnknown", { cap });
  const known = s.capDrop.filter((cap) => CAPS.includes(cap));
  // An added right wins over a dropped one, also with ALL. What was not there from the start cannot be dropped.
  const gone = known.filter((cap) => (s.capAdd.includes("ALL") || (docker ? KEPT_DOCKER : KEPT).includes(cap)) && !s.capAdd.includes(cap));
  const dropsAll = s.capDrop.includes("ALL");
  if (s.capDrop.length && (privileged || (dropsAll && s.capAdd.includes("ALL")))) add("warn", "dropLost");
  else if (dropsAll) add("good", "dropAll");
  else {
    if (gone.length) add("good", "dropSome", { caps: gone.join(", ") });
    if (known.length > gone.length) add("note", "dropNothing", { caps: known.filter((cap) => !gone.includes(cap)).join(", ") });
  }

  let nnp = false;
  for (const option of s.security) {
    const [key, value = ""] = [option.split(/[=:]/)[0], option.slice(option.split(/[=:]/)[0].length + 1)];
    if (key === "no-new-privileges") {
      nnp = value === "" || readBool(value) === true;
      if (!nnp) add("note", "nnpOff");
    } else if (value !== "" && Object.hasOwn(USUAL, key) && USUAL[key].test(value)) add("note", "securityKept", { option: key });
    else if (key === "seccomp") value === "unconfined" ? add("danger", "seccompOff") : add("note", "seccompOwn", { option: key });
    else if (key === "apparmor") value === "unconfined" ? add("warn", "apparmorOff") : add("note", "securityOther", { option: key });
    else if (key === "label") FREE_LABEL.test(value) ? add("warn", "labelOff") : add("note", "securityOther", { option: key });
    else if ((key === "systempaths" && value === "unconfined") || key === "unmask") add(key === "systempaths" || /(^|:)(ALL|\/proc(\/sys)?|\/\*?)(:|\/|$)/i.test(value) ? "danger" : "warn", "unmask");
    else add("warn", "securityUnknown", { option: key });
  }
  if (nnp) add("good", "nnp");

  for (const { value, live } of s.all("device")) {
    if (live) continue;
    const path = value.startsWith("/") ? tidyPath(value.split(":")[0]) : value;
    const kind = deviceKind(path);
    if (kind === "disk") add("danger", "disk", { path });
    else if (kind === "memory") add(memoryRight ? "danger" : "warn", memoryRight ? "disk" : "memoryDevice", { path });
    else add(kind === "plain" ? "note" : "warn", kind === "plain" ? "device" : "deviceUnknown", { path });
  }
  if (mayMake && rules.some((rule) => rule.disk && rule.use)) add("danger", "deviceRuleDisk");
  else if (rules.length) add("warn", "deviceRule");
  if (s.last("gpus") !== undefined) add("note", "gpus");

  if (net) add("warn", "netHost");
  if (s.networks.includes("none") && !mayMount) add("good", "netNone");
  const named = s.networks.filter((name) => !isMachine(name) && !/^(|default|bridge|none|private|slirp4netns|pasta|(container|ns):.*)$/.test(name));
  if (named.length) add("note", "netNamed", { names: named.join(", ") });
  for (const text of docker ? [] : s.networkText) {
    const opens = networkOptions(text);
    if (opens.has("loopback")) add("warn", "hostLoopback", { text });
    if (opens.has("ports")) add("warn", "netPorts", { text });
    if (opens.has("unknown")) add("warn", "netOption", { text });
  }
  if (pidHost) add("danger", "pidHost");
  if (isMachine(s.last("ipc"))) add("warn", "ipcHost");
  if (isMachine(s.last("uts"))) add("note", "utsHost");
  if (isMachine(s.last("cgroupns"))) add("note", "cgroupnsHost");
  if (isMachine(s.last("userns"))) add("note", "usernsHost");
  else if (!docker && /^(auto|keep-id|nomap|private)(:|$)/.test(s.last("userns") ?? "")) add("note", "usernsOn");
  if (s.last("ipc") === "shareable") add("note", "shareable");
  for (const name of NAMESPACE_FLAGS) {
    const entry = s.all(name).at(-1);
    if (entry && !entry.live && !knownMode(name, entry.value, parsed.engine)) add("warn", "valueStrange", { flag: `--${name}`, value: entry.value });
  }
  const joined = [...s.networks, ...NAMESPACE_FLAGS.map((name) => s.last(name) ?? "")];
  for (const path of new Set(joined.filter((v) => v.startsWith("ns:")))) add("warn", "nsJoin", { path: path.slice(3) });
  if (joined.some((v) => v.startsWith("container:")) || s.last("pod") !== undefined) add("note", "shares");

  if ((s.publish.length || s.on("publish-all")) && (net || s.networks.includes("none"))) add("note", "publishLost");
  else {
    const on = (kind) => s.publish.filter((p) => p.read && addressKind(p.read.ip) === kind);
    const shown = (p) => (p.read.host ? p.read.host[0] : "?") + (p.read.host && p.read.host[1] !== p.read.host[0] ? `-${p.read.host[1]}` : "");
    const [wide, local, address] = [on("all"), on("machine"), on("address")];
    if (wide.length) add("warn", "publishAll", { ports: wide.map(shown).join(", ") });
    for (const [port, service] of Object.entries(INSIDE_PORTS)) if (wide.some((p) => p.read.port[0] <= port && port <= p.read.port[1])) add(service === "Docker API" ? "danger" : "warn", "publishInside", { port, service });
    if (local.length && !s.live.includes("--network")) add("good", "publishLocal", { ports: local.map(shown).join(", ") });
    if (address.length) add("note", "publishAddress", { address: [...new Set(address.map((p) => p.read.ip))].join(", ") });
    for (const p of s.publish) if (!p.read) add("warn", p.live ? "publishLive" : "publishUnread", { text: p.text });
    if (s.on("publish-all")) add("warn", "publishEvery");
  }

  const user = s.last("user");
  const kind = userKind(user ?? "");
  if (s.all("user").at(-1)?.live) add("warn", "userLive");
  else if (kind === "image") add("note", "userDefault");
  else if (kind === "root") add("warn", "userRoot", { user });
  else {
    add(kind === "number" ? "good" : "note", kind === "number" ? "user" : "userName", { user });
    if (/^[^:]*:([+-]?0+|root)$/.test(user)) add("note", "groupRoot");
  }

  const missing = [];
  const live = (...names) => names.some((name) => s.live.includes(`--${name}`));
  const noGroup = s.last("cgroups") === "disabled";
  const swap = s.last("memory-swap"); // -1: no limit. What cannot be read is no limit to count on either.
  const freeSwap = swap !== undefined && !((readBytes(swap) ?? -1) >= 0);
  if (noGroup) add("warn", "noCgroup");
  if (!(s.memory > 0) && !live("memory")) missing.push("--memory");
  if ((docker ? !(s.pids > 0) : s.pids !== null && !(s.pids > 0)) && !live("pids-limit")) missing.push("--pids-limit");
  if (!(Number(s.last("cpus")) > 0) && !(Number(s.last("cpu-quota")) > 0) && !live("cpus", "cpu-quota")) missing.push("--cpus");
  if (missing.length) add("note", "noLimits", { list: missing.join(", ") });
  else if (!live("memory", "memory-swap", "pids-limit", "cpus", "cpu-quota") && !mayMount && !noGroup && !freeSwap) add("good", "limits"); // who may mount can lift them
  if (/^\s*-\d/.test(swap ?? "") && s.memory > 0) add("warn", "swapOpen");
  if (s.memory === null && s.last("memory") !== undefined && !live("memory")) add("warn", "memoryUnread");
  if (s.on("oom-kill-disable")) add("warn", "oomOff");
  if (Number(s.last("oom-score-adj")) < 0) add("warn", "oomScore");

  if (s.on("read-only") && !mayMount) add("good", "readOnly");
  // Podman puts writable folders in /tmp and /run by itself, unless --read-only-tmpfs is turned off.
  if (s.on("read-only") && !s.all("tmpfs").length && !s.mounts.some((m) => m.kind === "memory") && (docker || s.last("read-only-tmpfs") === false)) add("note", "nowhereToWrite");
  const could = [];
  if (!nnp && !live("security-opt")) could.push("--security-opt no-new-privileges");
  if (!s.on("read-only") && !live("read-only")) could.push("--read-only");
  if (!s.capDrop.length && !live("cap-drop")) could.push("--cap-drop ALL");
  if (could.length) add("note", "could", { list: could.join(", ") });

  const secrets = s.env.filter((e) => e.value && (secretName(e.name) || holdsSecret(e.value))).map((e) => e.name);
  if (secrets.length) add("warn", "envSecret", { names: secrets.join(", ") });
  // A user and a path in -v can look like name:password, but never are.
  const others = parsed.flags.filter((e) => e.flag.type !== "b" && !["env", "env-merge", "creds", "user", "volume"].includes(e.flag.name) && holdsSecret(e.value)).map((e) => `--${e.flag.name}`);
  if (others.length) add("warn", "secretFlag", { flags: [...new Set(others)].join(", ") });
  if (holdsSecret(parsed.command.join(" "))) add("warn", "secretCommand");
  if (s.all("env-file").length) add("note", "envFile");
  if (s.on("env-host")) add("warn", "envHost");
  if (s.last("creds") !== undefined) add("warn", "creds");
  if (s.last("tls-verify") === false) add("warn", "tlsOff");
  if (s.all("volumes-from").some((e) => !e.live)) add("warn", "volumesFrom");
  const runtime = live("runtime") ? "" : (s.last("runtime") ?? "").split("/").at(-1);
  if (/^(runsc|kata)/.test(runtime)) add("note", "sandbox", { runtime: s.last("runtime") });
  else if (!["", "runc", "io.containerd.runc.v2", ...(docker ? [] : ["crun"])].includes(runtime)) add("warn", "runtimeOther", { runtime: s.last("runtime") });
  if (/^(always|unless-stopped)$/.test(s.last("restart") ?? "")) add("note", "restart");
  if (s.on("replace")) add("warn", "replace");
  if (s.on("rm")) add("note", "removed");
  if (s.unjudged.length) add("note", "unjudged", { flags: s.unjudged.join(", ") });
  const old = parsed.flags.filter((e) => docker && ["kernel-memory", "disable-content-trust"].includes(e.flag.name)).map((e) => `--${e.flag.name}`);
  if (old.length) add("note", "oldFlag", { flags: [...new Set(old)].join(", ") });
  const fresh = docker ? [...new Set(parsed.flags.map((e) => e.flag.name).filter((name) => Object.hasOwn(NEWER, name)))] : [];
  if (fresh.length) add("note", "newFlag", { list: fresh.map((name) => `--${name} (${NEWER[name].join(", ")})`).join(", ") });

  const image = parsed.image;
  if (image && !parsed.imageLive && !s.on("rootfs") && !parsed.problems.some((p) => ["dash", "badImage"].includes(p.kind))) {
    if (/@sha256:[0-9a-f]{64}$/.test(image)) add("good", "digest");
    else if (!/:[^/:]+$/.test(image) || /:latest$/.test(image)) add("note", "latest");
  }
  const seenKeys = new Set();
  const once = list.filter((f) => {
    const key = JSON.stringify(f);
    return seenKeys.has(key) ? false : seenKeys.add(key);
  });
  return order(once.map((f) => ({ ...f, values: Object.fromEntries(Object.entries(f.values).map(([name, value]) => [name, short(value)])) })));
}

const short = (value, most = 160) => {
  const text = hideSecrets(value);
  return text.length > most ? `${text.slice(0, most - 1)}…` : text;
};
/** How a value may be shown: the values of variables, login details and what looks like a secret never are. */
export function shownValue({ flag, value, live, raw }) {
  if (flag.type === "b") return live ? short(raw, 80) : value ? "" : "false";
  if (flag.name === "env" || flag.name === "env-merge") return value.includes("=") ? `${value.split("=")[0]}=•••` : value;
  if (flag.name === "creds") return "•••";
  return short(value, 80);
}
/** The image, as it may be shown. After an unknown flag with the name of a secret it may be the secret itself. */
export const shownImage = (parsed) => (!parsed.sure && parsed.unknown.some(secretName) ? "•••" : short(parsed.image, 160));
