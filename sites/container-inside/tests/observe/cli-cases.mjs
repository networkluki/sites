// Runs the real docker command against a small stand-in for the daemon and keeps what it asked for.
// Nothing is started: the stand-in only takes the request for "create" and answers with an error.
// node cli-cases.mjs > ../run-cli.json   (needs the docker command, no daemon)
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const I = "web:1";
export const LINES = [
  ...["-p 8080:80", "-p8080:80", "-p=8080:80", "--publish 8080:80", "--publish=8080:80", "-p 80", "-p 127.0.0.1:8080:80", "-p 127.0.0.1::80", "-p 0.0.0.0:53:53/udp", "-p [::1]:8080:80", "-p [::]:8080:80", "-p 8000-8002:8000-8002", "-p 8000-8010:80", "-p 203.0.113.10:80:80/TCP", "-p 80:80 -p 443:443", "-P"],
  ...["-d", "-it -d", "-itd", "-dit --rm", "-d=true", "-d=false --rm=true", "--rm=false", "--privileged", "--privileged=false", "--privileged --privileged=false", "--privileged=1", "--read-only", "--init"],
  ...["-v /srv/data:/data", "-v /srv/data:/data:ro", "-v data:/data", "-v data:/data:ro", "-v /data", "-v /var/run/docker.sock:/var/run/docker.sock", "-v /:/host:ro,rslave", "-v /srv//a/../b/:/data", "-v ./here:/data", "--volume=/etc:/etc2:ro"],
  ...["--mount type=bind,source=/srv,target=/data", "--mount type=bind,src=/srv,dst=/data,readonly", "--mount type=volume,src=data,dst=/data,ro", "--mount type=tmpfs,destination=/tmp", "--mount target=/data", "--mount type=bind,src=/srv,dst=/d,bind-propagation=rshared", "--tmpfs /tmp:size=64m"],
  ...["--network host", "--network=host", "--net host", "--net=none", "--network name=front,alias=web", "--network front --network-alias web", "--network container:db", "--pid host", "--ipc=host", "--uts host", "--userns host", "--cgroupns host", "--pid=container:db"],
  ...["--cap-add SYS_ADMIN", "--cap-add=net_admin", "--cap-add CAP_SYS_PTRACE", "--cap-add NET_ADMIN --cap-add SYS_TIME", "--cap-add NET_ADMIN,SYS_TIME", "--cap-drop ALL", "--cap-drop all --cap-add CHOWN", "--cap-add ALL"],
  ...["--security-opt no-new-privileges", "--security-opt no-new-privileges:true", "--security-opt=no-new-privileges=true", "--security-opt seccomp=unconfined", "--security-opt apparmor=unconfined --security-opt label=disable", "--security-opt systempaths=unconfined"],
  ...["-m 512m", "-m 1.5g", "--memory=64MB", "--memory 100000000", "-m512m", "--memory 512m --memory-swap 512m", "--memory-swap=-1 -m 1g", "--cpus 0.5", "--cpus=1.5", "--cpu-shares 512", "-c 512", "--pids-limit 100", "--pids-limit=-1", "--oom-kill-disable", "--oom-score-adj -500"],
  ...["-u 1000", "-u 1000:1000", "--user=root", "-e A=1", "-e A=1 -eB=2 --env C=3", "-e COLOR", "-e MISSING", "-h web", "--hostname=web.example", "--name web", "-w /app", "--entrypoint sh", "--restart always", "--restart=unless-stopped", "--restart on-failure:3", "-l a=b --label c=d", "--device /dev/kvm", "--device=/dev/sda:/dev/xvda:r", "--runtime runsc", "--ulimit nofile=1024:2048", "--sysctl net.core.somaxconn=1024", "--dns 192.0.2.53", "--add-host db:192.0.2.5", "--stop-timeout 5", "--shm-size 256m", "--group-add 999"],
].map((flags) => `docker run ${flags} ${I}`).concat([
  `docker run ${I}`, `docker run ${I} sh -c "echo hello"`, `docker run -- ${I} --privileged`, `docker run ${I} --privileged -p 80:80`, `docker run -e "A=two words" ${I}`, `docker run -e 'A=it is' -e B=\\$x ${I}`,
  `docker container run -d ${I}`, `sudo docker run -d ${I}`, `docker --log-level error run -d ${I}`, `docker -l error run -d ${I}`, `docker run \\\n  -d \\\n  -p 80:80 \\\n  ${I}`, `docker run -d registry.example:5000/web@sha256:${"a".repeat(64)}`, `docker run -d -it --rm -v data:/data -p 127.0.0.1:5432:5432 -e POSTGRES_PASSWORD=x postgres:17`,
  `docker run --not-a-flag ${I}`, `docker run -y ${I}`, `docker run --privileged=maybe ${I}`, `docker run --env-host ${I}`, `docker run -p`, `docker run -dz ${I}`, `docker run -p 80:80:80:80 ${I}`, `docker run -m lots ${I}`, `docker run -p 99999:80 ${I}`, `docker run -v data:relative ${I}`,
  // Odd spellings. Where the real program takes them, the page has to read them the same way.
  "docker run -p :8080:80 web:1", "docker run -p ::1:80:80 web:1", "docker run -p [0:0:0:0:0:0:0:0]:80:80 web:1", "docker run -p 0:80:80 web:1", "docker run -p published=80,target=80,ip=127.0.0.1 web:1",
  "docker run -p published=80,target=80 web:1", "docker run -p 80:80/TCP web:1", "docker run -p 00.0.0.0:80:80 web:1", "docker run -v '~/x:/x' web:1", "docker run --mount type=BIND,src=/,dst=/h web:1",
  "docker run --mount source=/srv,src=/,type=bind,dst=/a,target=/b web:1", "docker run --mount type=image,src=a,dst=/h web:1", "docker run --mount '\"type=bind\",\"src=/a,b\",dst=/h' web:1", "docker run --kernel-memory 50m web:1", "docker run --user :1000 web:1",
  "docker run –privileged web:1", "docker run Web:1", "docker run --cap-add SYS_ADMIN,NET_ADMIN web:1", "docker run --device-cgroup-rule 'b 8:* r' web:1", "docker run --device /dev/sda:r web:1",
  "docker run --ipc weird web:1", "docker run --network HOST web:1", "docker run --security-opt systempaths=Unconfined web:1", "docker run --security-opt seccomp:unconfined web:1", "docker run --security-opt writable-cgroups=true web:1",
  "docker run --security-opt what=ever web:1", "docker run -v /:/h:RO web:1", "docker run -v /:/h:ro,ro web:1", "docker run -v a:/h:z web:1", "docker run --mount type=bind,src=/,dst=/h,Readonly web:1",
  "docker run --network name=host web:1", "docker run --mount type=tmpfs,dst=/h,src=/ web:1", "docker run -v /a:/b:/c web:1", "docker run --privileged=True web:1",
]);

/** The parts of the request that runline.js also works out. */
export function pick(name, body) {
  const h = body.HostConfig;
  const ports = Object.entries(h.PortBindings ?? {}).flatMap(([port, list]) => (list ?? []).map((b) => `${b.HostIp ?? ""}|${b.HostPort ?? ""}|${port}`)).sort();
  const mounts = [...(h.Binds ?? []), ...Object.keys(body.Volumes ?? {}).map((v) => `anon:${v}`), ...(h.Mounts ?? []).map((m) => `${m.Type}:${m.Source ?? ""}:${m.Target}${m.ReadOnly ? ":ro" : ""}${m.BindOptions?.Propagation ? `:${m.BindOptions.Propagation}` : ""}`)];
  return {
    image: body.Image, cmd: body.Cmd ?? [], privileged: h.Privileged, readOnly: h.ReadonlyRootfs, remove: h.AutoRemove, tty: body.Tty, open: body.OpenStdin, all: h.PublishAllPorts, init: h.Init ?? false,
    network: h.NetworkMode, pid: h.PidMode, ipc: h.IpcMode, uts: h.UTSMode, userns: h.UsernsMode, cgroupns: h.CgroupnsMode, ports, mounts, capAdd: h.CapAdd ?? [], capDrop: h.CapDrop ?? [], security: h.SecurityOpt ?? [],
    memory: h.Memory, swap: h.MemorySwap, nano: h.NanoCpus, shares: h.CpuShares, pids: h.PidsLimit ?? 0, oomOff: h.OomKillDisable ?? false, oom: h.OomScoreAdj, user: body.User, env: (body.Env ?? []).toSorted(), masked: h.MaskedPaths ?? null, restart: h.RestartPolicy?.Name ?? "", runtime: h.Runtime ?? "", name, workdir: body.WorkingDir, devices: (h.Devices ?? []).map((d) => d.PathOnHost),
  };
}

/** What the real command asks for, line by line: { line, asked } or { line, error }. read(name, body) picks from the request. */
export async function askAll(lines, read) {
  let got = null;
  const server = createServer((request, response) => {
    let data = "";
    request.on("data", (part) => (data += part));
    request.on("end", () => {
      response.setHeader("Api-Version", "1.50");
      response.setHeader("Ostype", "linux");
      if (request.url.endsWith("/_ping")) return response.end("OK");
      if (request.url.includes("/containers/create")) got = read(new URL(request.url, "http://x").searchParams.get("name") ?? "", JSON.parse(data));
      response.statusCode = 418;
      response.setHeader("Content-Type", "application/json");
      response.end('{"message":"stand-in"}');
    });
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const dir = mkdtempSync(join(tmpdir(), "cli-"));
  writeFileSync(join(dir, "sudo"), '#!/bin/sh\nexec "$@"\n', { mode: 0o755 });
  const env = { HOME: dir, COLOR: "red", PATH: `${dir}:${process.env.PATH}`, DOCKER_HOST: `tcp://127.0.0.1:${server.address().port}` };
  const cases = [];
  for (const line of lines) {
    got = null;
    const error = await new Promise((done) => {
      const child = spawn("sh", ["-c", line], { cwd: dir, env, stdio: ["ignore", "ignore", "pipe"] });
      let text = "";
      child.stderr.on("data", (part) => (text += part));
      child.on("close", () => done(text.trim().split("\n")[0]));
    });
    const asked = got && JSON.parse(JSON.stringify(got).replaceAll(dir, "."));
    cases.push(asked ? { line, asked } : { line, error: error.replaceAll(dir, ".") });
  }
  server.close();
  return { made: spawnSync("docker", ["--version"], { encoding: "utf8" }).stdout.trim(), cases };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { made, cases } = await askAll(LINES, pick);
  // Only what differs from the empty line is kept.
  const base = cases.find((c) => c.line === `docker run ${I}`).asked;
  for (const c of cases) if (c.asked && c.asked !== base) c.asked = Object.fromEntries(Object.entries(c.asked).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(base[key])));
  console.log(JSON.stringify({ made, base, cases }, null, 0));
}
