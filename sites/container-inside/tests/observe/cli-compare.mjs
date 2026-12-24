// What runline.js reads from a line, in the same form as cli-cases.mjs keeps the request of the real command.
import { parseLine, summarize } from "../../runline.js";
import { readBytes, readMount, readVolume } from "../../runvalues.js";

export function fromModel(line) {
  const parsed = parseLine(line);
  if (parsed.error || parsed.unknown.length || parsed.problems.length || !parsed.image) return null;
  const s = summarize(parsed);
  if (s.publish.some((p) => !p.read) || (s.last("memory") !== undefined && s.memory === null)) return null;
  const cap = (name) => (name === "ALL" ? name : `CAP_${name}`);
  const range = (p) => Array.from({ length: p.port[1] - p.port[0] + 1 }, (_, i) => `${p.ip}|${!p.host ? "" : p.port[0] !== p.port[1] || p.host[0] === p.host[1] ? p.host[0] + i : p.host.join("-")}|${p.port[0] + i}/${p.proto}`);
  const mount = (e) => {
    if (e.flag.name === "mount") return ((m) => m && `${({ anon: "volume", memory: "tmpfs" })[m.kind] ?? m.kind}:${m.from}:${m.to}${m.ro ? ":ro" : ""}${m.shared ? ":rshared" : ""}`)(readMount(e.value));
    const read = readVolume(e.value);
    return read?.kind === "anon" ? `anon:${read.to}` : e.value;
  };
  const security = s.security.filter((v) => v !== "systempaths=unconfined");
  return {
    image: parsed.image, cmd: parsed.command, privileged: s.on("privileged"), readOnly: s.on("read-only"), remove: s.on("rm"), tty: s.on("tty"), open: s.on("interactive"), all: s.on("publish-all"), init: s.on("init"),
    network: s.networks[0] ?? "default", pid: s.last("pid") ?? "", ipc: s.last("ipc") ?? "", uts: s.last("uts") ?? "", userns: s.last("userns") ?? "", cgroupns: s.last("cgroupns") ?? "",
    ports: s.publish.flatMap((p) => range(p.read)).sort(), mounts: ["volume", "mount"].flatMap((name) => s.all(name)).map(mount), capAdd: s.capAdd.map(cap), capDrop: s.capDrop.map(cap), security, masked: security.length < s.security.length ? [] : null,
    memory: s.memory ?? 0, swap: s.last("memory-swap") === undefined ? 0 : readBytes(s.last("memory-swap")), nano: Math.round(Number(s.last("cpus") ?? 0) * 1e9), shares: Number(s.last("cpu-shares") ?? 0), pids: s.pids ?? 0, oomOff: s.on("oom-kill-disable"), oom: Number(s.last("oom-score-adj") ?? 0),
    user: s.last("user") ?? "", env: s.all("env").map((e) => (e.value === "COLOR" ? "COLOR=red" : e.value)).toSorted(), restart: (s.last("restart") ?? "no").split(":")[0], runtime: s.last("runtime") ?? "", name: s.last("name") ?? "", workdir: s.last("workdir") ?? "", devices: s.all("device").map((e) => e.value.split(":")[0]),
  };
}
