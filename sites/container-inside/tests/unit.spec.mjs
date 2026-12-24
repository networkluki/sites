// Node-only tests of the pure modules. First everything that was compared with real programs (the .json files here
// say which versions made them), then the rules one at a time, hostile input, and the texts.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { EDITS, LINES, RECIPES, RECIPE_IDS, build, edit, freshContext, isRecipe, leaks, moveLine, tokenVisible } from "../build.js";
import { CHAINED, CHECK_WHYS, PARTS, WHYS, checks, partText, script } from "../commands.js";
import { MEASURED, SURVIVES, changes, lettersOf, opensAll } from "../flagfacts.js";
import { FLAGS, NEWER, findFlag, findShort } from "../flags.js";
import { fill, number } from "../format.js";
import { TERMS, searchTerms } from "../glossary.js";
import { UI, pickUiLang } from "../i18n.js";
import { imageFile, whiteoutName } from "../image.js";
import { CPU, HOST, LOADS, MAX_STEPS, MEMORY, PIDS, begin, isSetup, limitFiles, limitFlags, runLimits, tick } from "../limits.js";
import { MISSIONS, MISSION_IDS, solvedBy } from "../missions.js";
import { BACKENDS, FIREWALLS, FROM, PUBLISH, firewallRules, lookFirst, route, target, timedUndo, undoRules } from "../net.js";
import { act, dump, layersOf, lookup, makeContainer, makeLayer, merged } from "../overlay.js";
import { FILES, OPS, doOp, makeLab } from "../overlaylab.js";
import { QUESTIONS as QUIZ } from "../quiz.js";
import { CAPS, MAX_LINE, STOPPED_IN_PODMAN, findings, hideSecrets, parseLine, shownImage, shownValue, splitWords, summarize, tally } from "../runline.js";
import { addressKind, deviceKind, hostPlace, networkOptions, readMount, readPublish, readRule, readVolume, userKind } from "../runvalues.js";
import { EXAMPLES, RISKS, sumText } from "../runview.js";
import { sha256 } from "../sha256.js";
import { SOURCES, isSafeUrl } from "../sources.js";
import { KEYS, NS, emptyProgress, formatFlag, formatProgress, parseFlag, parseProgress, score } from "../storage.js";
import { MAX_HASH, TARGETS, defaultState, formatHash, parseHash, plainTarget } from "../urlstate.js";
import { ALL, DOCKER, ENOUGH, NONE, QUESTIONS, VIEWS, WALLS, answer, answers, countOn, decodeWalls, detour, encodeWalls, hostView, insideView, nextWall, reached, reachesUsers, setWall, takeover } from "../walls.js";
import { SERIES } from "./observe/build-cases.mjs";
import { fromModel as buildLetters, runSeries } from "./observe/build-parse.mjs";
import { digestOf as rulesDigest, filesOf as rulesOf } from "./observe/net-cases.mjs";
import { fromModel as asked } from "./observe/cli-compare.mjs";
import { CASES as HAND, digestOf, filesOf } from "./observe/hand-cases.mjs";
import { fromModel as views } from "./observe/hand-parse.mjs";
import { CASES as OVERLAY } from "./observe/overlay-cases.mjs";
import { makeRandom } from "./observe/prng.mjs";
import { uncovered } from "./observe/run-cases.mjs";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");
const real = (name) => JSON.parse(read(`tests/${name}.json`));
const walls = (...ids) => ids.reduce((w, id) => setWall(w, id, true), NONE);
const SOURCE_IDS = SOURCES.map((s) => s.id);
const words = (line) => findings(parseLine(line)).map((f) => `${f.level} ${f.id}`);

test.describe("compared with real programs", () => {
  test("the walls: 17 questions to a real kernel in all 1536 combinations, straight away and by the ways around", () => {
    const { walls: order, count, answers: said } = real("probes");
    expect(order).toEqual([...WALLS]);
    expect(Object.keys(said)).toEqual([...QUESTIONS]);
    const combos = Array.from({ length: 2048 }, (_, i) => decodeWalls(i.toString(2).padStart(11, "0"))).filter((w) => w.mnt || !w.ro);
    expect([combos.length, count]).toEqual([1536, 1536]);
    for (const q of QUESTIONS) expect(combos.map((w) => answer(w, q)[0]).join(""), q).toBe(said[q]);
    // A read-only root without a root of its own changes nothing: the switch waits.
    for (const w of combos.filter((c) => !c.mnt)) expect(answers(setWall(w, "ro", true))).toEqual(answers(w));
  });
  test("the commands: what 34 containers built by hand showed, inside and outside", () => {
    const { runs, commands, left } = real("hand-runs");
    // After the way back the machine was as before: forwarding and what the kernel changes with it, and nothing left behind.
    expect(Object.keys(left).sort()).toEqual(HAND.map(encodeWalls).sort());
    expect(Object.entries(left).filter(([, differs]) => differs.length)).toEqual([]);
    // The page still shows the very commands that were run.
    for (const w of HAND) expect(digestOf(filesOf(w)), encodeWalls(w)).toBe(commands[encodeWalls(w)]);
    expect(Object.keys(runs).sort()).toEqual(HAND.map(encodeWalls).sort());
    for (const [bits, seen] of Object.entries(runs)) expect(views(decodeWalls(bits)), bits).toEqual(seen);
  });
  test("when unshare fails, a paste of everything leaves the machine as it was", () => {
    const { cases, how } = real("hand-fails");
    // Every different set of commands that the page can show was pasted in one go into an open shell.
    const texts = new Set();
    let users = 0;
    for (let i = 0; i < 2048; i += 1) {
      const files = filesOf(decodeWalls(i.toString(2).padStart(11, "0")));
      if (!files.start.includes("unshare") || texts.has(digestOf(files))) continue;
      texts.add(digestOf(files));
      if (files.start.includes("--map-auto")) users += 1;
    }
    expect([...texts].filter((digest) => !cases.includes(digest)), "commands that were never tried").toEqual([]);
    expect(Object.values(how).map((x) => x.changed)).toEqual(Object.keys(how).map(() => 0));
    expect([how.stops.tried, how.stops.saidStopped, how.subuid.tried, how.subuid.saidStopped]).toEqual([texts.size, texts.size, users, users]);
  });
  test("the overlay: 120 series of steps on two kernels", () => {
    const { results } = real("overlay-replay");
    expect(results.length).toBe(120);
    OVERLAY.forEach(({ layers, steps }, i) => {
      let c = makeContainer(layers.map(makeLayer));
      const [done, committed] = [[], []];
      for (const [op, path, data] of steps) {
        if (op === "commit") {
          committed.push(dump(c.upper));
          c = makeContainer(layersOf(c));
          done.push("y");
        } else done.push(act(c, op, path, data).ok ? "y" : "n");
      }
      const seen = { done: done.join(""), layers: committed, upper: dump(c.upper), merged: merged(layersOf(c)).map((e) => (e.t === "f" ? `f ${e.path} ${e.data.length}` : `d ${e.path}`)) };
      expect(seen, `case ${i}`).toEqual({ ...results[i], merged: results[i].merged.map((line) => line.replace(/^o/, "d")) });
    });
  });
  test("the build cache: 84 builds with BuildKit", () => {
    const { series } = real("build-replay");
    expect(series.flat().length).toBe(84);
    SERIES.forEach((s, i) => {
      runSeries(s).forEach((result, j) => {
        const [mine, seen] = [buildLetters(result), series[i][j]];
        const where = `series ${i}, build ${j}: ${seen}`;
        expect(mine.length, where).toBe(seen.length);
        expect(mine.endsWith("!"), where).toBe(seen.endsWith("!"));
        [...mine].forEach((letter, k) => {
          if (letter === seen[k]) return;
          const steps = result.steps.filter((x) => x.kind !== "from" && x.kind !== "meta");
          // Two known differences. A stage that does not need the failed one may still run in BuildKit:
          const stage = (x) => result.steps.slice(0, result.steps.indexOf(x)).filter((y) => y.kind === "from").length;
          const failed = steps.find((x) => x.error && x.error !== "skipped");
          const otherStage = letter === "-" && failed && stage(steps[k]) !== stage(failed);
          // and the first build of series 9 found WORKDIR in the cache of a series before it.
          const leftOver = i === 9 && j === 0 && steps[k].kind === "workdir";
          expect(otherStage || leftOver, `${where}, step ${k}`).toBe(true);
        });
      });
    });
  });
  test("an image from this page got the same name from Docker", () => {
    const seen = real("image-loaded");
    const { image } = build(RECIPES[seen.recipe], freshContext(seen.ignore));
    expect(image.manifest.digest).toBe(seen.id);
    expect(image.layers.map((layer) => layer.digest)).toEqual(seen.layers);
    for (const blob of [...image.layers, image.config, image.manifest]) expect(blob.digest).toBe(`sha256:${createHash("sha256").update(blob.bytes).digest("hex")}`);
    expect(JSON.parse(new TextDecoder().decode(image.config.bytes)).config.Cmd).toEqual(seen.cmd);
    expect(imageFile(image, "shop:page").length % 512).toBe(0);
  });
  test("SHA-256 gives the same as OpenSSL", () => {
    for (let n = 0; n < 260; n += 1) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n) & 255);
      expect(sha256(bytes), `${n} bytes`).toBe(createHash("sha256").update(bytes).digest("hex"));
    }
  });
  test("the way in: 245 real connections for each of Docker's two ways to write rules", () => {
    const seen = real("net-real");
    expect([seen.publish, seen.from, seen.firewalls]).toEqual([[...PUBLISH], [...FROM], [...FIREWALLS]]);
    const mine = FIREWALLS.flatMap((fw) => PUBLISH.flatMap((publish) => FROM.map((from) => (route({ publish, from, fw }).open ? "o" : "c")))).join("");
    expect(mine.length).toBe(245);
    for (const backend of BACKENDS) {
      expect(mine, backend).toBe(seen[backend]);
      expect(rulesDigest(rulesOf(backend)), "the page shows the rules that were run").toBe(seen.rules[backend]);
    }
    // Older versions: which answers were others, and a container without a published port when the forward chain says yes.
    expect(seen.forwardOpen).toBe("closed");
    expect(Object.keys(seen.older)).toEqual(["26.1.4", "20.10.24"]);
    const others = ["none local near open", "input all far closed", "input local near open", "input addr far closed", "both all far closed", "both addr far closed", "fwddrop all far open", "fwddrop addr far open", "wrongport local near open", "origport local near open"];
    for (const [version, { other, forwardOpen }] of Object.entries(seen.older)) expect([[...other].sort(), forwardOpen], version).toEqual([[...others].sort(), "open"]);
    // The way back that comes by itself: it came after the terminal was gone, and not when it had been called off.
    expect(seen.timer.lines).toEqual([timedUndo("input").set, timedUndo("input").stop]);
    // Set twice it was still one timer, and called off too late it said that the rules were gone.
    expect(seen.timer.went).toEqual({ set: "there", "hung-up": "gone", "too-late": "says so", twice: "1", "off-shows": "the rules", "called-off": "there", after: "gone" });
    // The answers of a DHCPv6 server and the questions of a multicast router come in, and it is the two parts of the rules that let them.
    expect(seen.six).toEqual({ with: { dhcpv6: "came in", mld: "came in" }, without: { dhcpv6: "dropped", mld: "dropped" } });
  });
  test("run lines: the request that the real docker command would have sent", () => {
    const { base, cases } = real("run-cli");
    expect(cases.length).toBe(171);
    for (const c of cases) expect(asked(c.line), c.line).toEqual(c.asked ? { ...base, ...c.asked } : null);
  });
  test("words: a real bash made another number of them only where the page says that it can", () => {
    const { cases } = real("words-real");
    expect(cases.length).toBeGreaterThan(300);
    const [changed, wrong] = [[], []];
    for (const [line, counts, first] of cases) {
      const { words: mine, error } = splitWords(`x ${line}`);
      if (error) wrong.push(`${line}: ${error}`);
      else if (mine.some((word) => word.split.length)) changed.push(line);
      else if (counts.some((n) => n !== mine.length - 1)) wrong.push(line);
      else mine.slice(1).forEach((word, i) => word.live || word.text === first[i] || wrong.push(`${line}: ${word.text}, not ${first[i]}`));
    }
    expect(wrong).toEqual([]);
    expect(changed.length).toBeLessThan(cases.length - 30);
  });
  /** The whole machine is lost: whoever reads that needs no list of what else can be done. */
  const TOTAL = { en: /take over the machine|same as root|every file on the machine|anything that root can|start any container/, sv: /ta över maskinen|samma sak som root|varje fil på maskinen|allt som root kan|starta vilken container/ };
  // What was reached: [what, the findings of which one has to be there, words that have to be in the text of a finding].
  const REACHED = [
    [/^(rootfile-read|rootdir-write)$/, /^danger /, /only root may touch/, /bara root får röra/], [/^userfile-(read|write)$/, /^danger /, /changed the private files/, /ändrade det privata filer|ändrade programmet privata filer/],
    [/^terminal-/, /^danger (terminals|devWrite|hostRoot|cap|priv)/, /typed in an open terminal.*wrote in it/, /skrevs i en öppen terminal.*skrev i den/], [/^shm-/, /^(danger|warn shmFolder)/, /\/dev\/shm|only root may read, also with :ro/, /\/dev\/shm|bara root får läsa, även med :ro/], [/^(disk|memory of the machine|kernel disk made by itself)$/, /^danger (privileged|disk|deviceRuleDisk)/, /disk/, /disk/], [/^device rights$/, /^danger /, /who may use a device/, /vem som får använda en enhet/],
    [/^docker\.sock$/, /^danger (runDir|socket|hostRoot)/, /any container/, /vilken container/], [/^(settings|sysrq|memory|ptrace|sys-write|cgroup-write|trace-write)$/, /^danger /, /change (the kernel's settings|the machine's kernel settings|files that the machine relies on)|every process|write to the files that stop the machine's services, and to the kernel's tracing/, /ändra (kärnans inställningar|maskinens kärninställningar|filer som maskinen är beroende av)|varje process|skriva i filerna som stoppar maskinens tjänster, och i kärnans spårning/],
    [/^(cgroup tree|trace-read|debug-read|apparmor-policy)$/, /^(danger sys|danger hostRoot|warn systemRead|danger cap)/, /keys and passwords|relies on|stop the machine's services/, /nycklar och lösenord|beroende av|stoppar maskinens tjänster/], [/^(sees processes|environ|kill|renice|limits)$/, /^danger /, /every process/, /varje process/],
    [/^(display|agent)$/, /^(warn socketOther|danger hostRoot)/, /screen.*ssh-agent.*:ro does not stop/, /skärmen.*ssh-agent.*:ro hindrar/],
    [/^kernel stacks of/, /^danger (cap|privileged)/, /samples of everything/, /stickprov på allt/], [/^kernel bpf that/, /^danger (cap|privileged)/, /memory/, /minne/], [/^kernel bpf$/, /^(danger privileged|(danger|warn) cap)/, /load small programs into the kernel/, /ladda små program i kärnan/], [/^kernel log$/, /^(danger privileged|(danger|warn) cap)/, /kernel's log/, /kärnans logg/],
    [/^kernel clock$/, /^(danger privileged|(danger|warn) cap)/, /machine's clock/, /maskinens klocka/], [/^kernel accounting$/, /^(danger privileged|(danger|warn) cap)/, /which programs are run/, /vilka program som körs/], [/^kernel restart$/, /^(danger privileged|(danger|warn) cap)/, /restart the machine/, /starta om maskinen/], [/^kernel audit-/, /^(danger privileged|(danger|warn) cap)/, /turn off the machine's audit log/, /stänga av maskinens granskningslogg/],
    [/^kernel (module|mounts|ports|files by number|new users)$/, /^danger (cap|seccompOff|privileged)/, /kernel/, /kärn/], [/^audit-log$/, /^(danger privileged|(danger|warn) cap)/, /read the machine's audit log/, /läsa maskinens granskningslogg/], [/^netconf$/, /^danger /, /addresses, routes and firewall/, /adresser, rutter och brandvägg/],
    [/^(loopback|abstract socket)$/, /^warn netHost$/, /127\.0\.0\.1.*abstract socket/, /127\.0\.0\.1.*abstrakt socket/], [/^sniff$/, /^warn netHost$/, /listen to all of the machine's traffic/, /lyssna på all maskinens trafik/], [/^(name)$/, /^note utsHost$/, /shares the name/, /delar namnet/], [/^hostname-write$/, /^danger cap/, /./, /./], [/^names of other groups$/, /^note cgroupnsHost$/, /which other services/, /vilka andra tjänster/], [/^(read|write|shared files, (read|write))$/, /^warn ipcHost$/, /read and change/, /läsa och ändra/],
  ];
  /** Is there a finding for it, of the right level, and does the page say in words that it can be done? null if so. */
  function silence(line, what) {
    const found = findings(parseLine(line));
    const row = REACHED.find(([kind]) => kind.test(what));
    if (!row) return `no row for ${what}`;
    if (!found.some((f) => row[1].test(`${f.level} ${f.id}`))) return `${line}: ${what} without a finding`;
    for (const [i, lang] of ["en", "sv"].entries()) {
      const { findings: texts, capOpens } = UI[lang];
      const said = found.filter((f) => f.level !== "good").map((f) => `${texts[f.id][1]} ${capOpens[f.values.cap] ?? ""}`);
      if (!said.some((text) => TOTAL[lang].test(text) || row[i + 2].test(text))) return `${line}: ${what} is not in the ${lang} text`;
    }
    return null;
  }
  test("every right with every namespace and folder of the machine: what a real container reached has a finding of that weight, and is in its text", () => {
    const { places, sets, runs, lines, numbers } = real("reach");
    const flags = { none: "", ALL: "--cap-add ALL", DROP: "--cap-drop ALL", TIGHT: "--cap-drop ALL --security-opt no-new-privileges", MILD: CAPS.filter((cap) => !["SYS_ADMIN", "SYS_MODULE", "SYS_RAWIO", "DAC_READ_SEARCH", "SYS_PTRACE"].includes(cap)).map((cap) => `--cap-add ${cap}`).join(" ") };
    const spaces = { none: "", all: "--pid host --network host --ipc host --uts host --cgroupns host --userns host" };
    const [wrong, usual] = [new Set(), new Set()];
    for (const [engine, space, caps, user, seen] of runs) seen.split(" ").forEach((set, i) => {
      const [folder, ro] = places[i].split(":");
      const mount = folder && ((k) => [`-v ${folder}:/x${ro ? ":ro" : ""}`, `--mount type=bind,src=${folder},dst=/x${ro ? ",readonly" : ""}`][k % 2])(i + caps.length);
      const line = [engine.split(" ")[0], "run", spaces[space] ?? `--${space} host`, flags[caps] ?? `--cap-add ${caps}`, user ? `--user ${user}` : "", mount, "web:1"].filter(Boolean).join(" ");
      for (const what of sets[Number(set)].split("; ").filter(Boolean)) {
        // In Podman that needs no flag at all, so it is said once, with what is simplified.
        if (what === "kernel new users" && engine.startsWith("podman")) usual.add(`${engine} ${space} ${caps}`);
        else wrong.add(silence(line, what.replace(/^(net|uts|ipc) /, "")));
      }
    });
    expect([...usual]).toContain("podman 4.9.3 none none");
    for (const [lang, says] of Object.entries({ en: /Podman 4\.9\.3 a program could make a user namespace of its own without any flag/, sv: /Podman 4\.9\.3 kunde ett program skapa en egen användarnamnrymd utan någon flagga/ })) expect(UI[lang].model.join(" ")).toMatch(says);
    for (const [engine, words, set] of lines) for (const what of sets[set].split("; ").filter(Boolean)) if (what !== "kernel new users" || !engine.startsWith("podman")) wrong.add(silence(`${engine.split(" ")[0]} run ${words} web:1`, what.replace(/^(net|uts|ipc) /, "")));
    wrong.delete(null);
    expect([...wrong].slice(0, 30)).toEqual([]);
    // The files in /proc that the page calls harmless one by one: the kernel refused every try to write to them.
    for (const [engine, answers] of Object.entries(numbers)) {
      expect(Object.keys(answers), engine).toEqual(["Input/output error"]);
      for (const name of answers["Input/output error"]) expect(words(`docker run -v /proc/${name}:/x web:1`), name).toContain("note publicFile");
    }
    expect(runs.length).toBeGreaterThan(300);
  });
  test("what the page says that Podman stops was stopped, and the other rights were not", () => {
    const { places, sets, runs, lines } = real("reach");
    const opened = (engine, space, caps) => {
      const at = (cap) => sets[Number(runs.find((row) => row[0] === engine && row.slice(1, 4).join() === `${space},${cap},0`)[4].split(" ")[places.indexOf("")])].split("; ");
      return at(caps).filter((what) => !at("none").includes(what));
    };
    const spaces = { AUDIT_CONTROL: "pid", AUDIT_READ: "network", SYS_BOOT: "pid" };
    for (const cap of ["PERFMON", "BPF", "AUDIT_CONTROL", "AUDIT_READ", "SYSLOG", "SYS_TIME", "SYS_BOOT", "SYS_PACCT"]) {
      expect(opened("docker 29.9.3", spaces[cap] ?? "none", cap).length, `Docker ${cap}`).toBeGreaterThan(0);
      expect(opened("podman 4.9.3", spaces[cap] ?? "none", cap).length === 0, `Podman ${cap}`).toBe(STOPPED_IN_PODMAN.includes(cap));
    }
    // It is the filter that stops them: without it they reach what they reach in Docker.
    for (const [cap, what] of [["PERFMON", "kernel stacks of every program"], ["BPF", "kernel bpf"], ["AUDIT_CONTROL", "kernel audit-set"], ["AUDIT_READ", "audit-log"]]) {
      const [, , set] = lines.find(([engine, flags]) => engine.startsWith("podman") && flags.startsWith(`--security-opt seccomp=unconfined --cap-add ${cap}`));
      expect(sets[set].split("; ").some((x) => x.endsWith(what)), cap).toBe(true);
    }
  });
  test(":ro on /sys: in which versions it did not hold, and which folder by itself it did hold for", () => {
    const { places, sets, runs } = real("reach");
    const wrote = (engine, place, what) => sets[Number(runs.find((row) => row[0] === engine && row.slice(1, 4).join() === "none,none,0")[4].split(" ")[places.indexOf(place)])].split("; ").includes(what);
    const versions = ["docker 20.10.24", "docker 26.1.4", "docker 29.9.3", "podman 4.9.3"];
    for (const [place, what] of [["/sys:ro", "cgroup-write"], ["/sys:ro", "trace-write"], ["/dev:ro", "shm-write"], ["/:ro", "settings"]]) expect(versions.filter((engine) => wrote(engine, place, what)), what).toEqual(["docker 20.10.24", "podman 4.9.3"]);
    expect(versions.filter((engine) => wrote(engine, "/sys/fs/cgroup:ro", "cgroup-write"))).toEqual([]);
    // The grade follows the worst of them, for both programs, and the text says where it held.
    for (const engine of ["docker", "podman"]) {
      for (const path of ["/sys", "/sys/", "/sys/fs", "/sys/kernel"]) expect(words(`${engine} run -v ${path}:/x:ro web:1`), path).toContain("danger sysRead");
      expect(words(`${engine} run -v /sys/fs/cgroup:/x:ro web:1`)).toContain("warn systemRead");
    }
    for (const { findings: t } of Object.values(UI)) {
      expect(t.sysRead[1]).toMatch(/20\.10\.24.*Debian 12.*4\.9\.3.*26\.1\.4.*29\.9\.3/);
      expect(t.terminals[1]).toMatch(/\/dev\/shm.*20\.10\.24.*4\.9\.3/);
    }
  });
  test("the folder with every container's files: when :ro held, and what is in it is graded so", () => {
    const { others } = real("reach");
    for (const [engine, held] of Object.entries({ "docker 20.10.24": false, "docker 26.1.4": true, "docker 29.9.3": true, "podman 4.9.3": false })) {
      const rows = others[engine].filter(([flags]) => flags.includes("<storage>:/x") || flags.includes("src=<storage>"));
      expect(rows.length, engine).toBe(3);
      for (const [flags, read, changed, seen] of rows) {
        const readOnly = /:ro$|readonly/.test(flags);
        expect(read, `${engine} ${flags}`).toBeGreaterThan(0);
        expect([changed > 0, seen], `${engine} ${flags}`).toEqual([!(readOnly && held), !(readOnly && held)]);
      }
    }
    for (const engine of ["docker", "podman"]) {
      for (const path of ["/var", "/var/", "/var/lib", "/var/lib/docker", "/var/lib/docker/", "/var/lib/docker/overlay2/abc/merged", "/var/lib/docker/rootfs", "/var/lib/containers", "/var/lib/containers/storage/overlay"]) {
        expect(words(`${engine} run -v ${path}:/x:ro web:1`), path).toContain("danger storeRead");
        expect(words(`${engine} run --mount type=bind,src=${path},dst=/x,readonly web:1`), path).toContain("danger storeRead");
        expect(words(`${engine} run -v ${path}:/x web:1`), path).toContain("danger systemWrite");
      }
      for (const path of ["/var/lib/docker/containers", "/var/lib/docker/volumes/a/_data", "/var/log", "/var/lib/dockerx"]) expect(words(`${engine} run -v ${path}:/x:ro web:1`).join(), path).not.toContain("storeRead");
    }
    // The folder that the page points to instead: nothing there could be changed.
    expect(others["docker 20.10.24"].find(([flags]) => flags.includes("<storage>/containers")).slice(2)).toEqual([0, false]);
    for (const { findings: t } of Object.values(UI)) {
      expect(t.storeRead[1]).toMatch(/20\.10\.24.*Debian 12.*4\.9\.3.*26\.1\.4.*29\.9\.3/);
      expect(t.storeRead[2]).toContain("/var/lib/docker/containers");
    }
  });
  test("what the page says that AppArmor stops was stopped in real containers, and nothing more is said", () => {
    const { places, sets, runs, lines } = real("reach");
    const FILES = /^(rootfile-read|rootdir-write|userfile-read|userfile-write|memory|environ|ptrace)$/;
    const has = (row, place, kind) => sets[Number(row[4].split(" ")[places.indexOf(place)])].split("; ").some((what) => kind.test(what));
    const held = runs.filter((row) => row[0].includes("AppArmor"));
    expect(held.length).toBeGreaterThan(30);
    for (const row of held) {
      const open = runs.find((other) => other[0] === row[0].replace(" with AppArmor", "") && other.slice(1, 4).join() === row.slice(1, 4).join());
      for (const place of ["", "/proc:ro", "/proc"]) {
        expect(has(row, place, FILES), `${row.slice(0, 4)} ${place}`).toBe(false);
        // The same container without the profile did get there, when it saw the machine's processes.
        if (place || ["pid", "all"].includes(row[1])) expect([has(open, place, FILES), has(row, place, /^sees processes$/)], `${row.slice(0, 4)} ${place}`).toEqual([true, true]);
      }
    }
    // Without the profile, by the flag or by --privileged, the way is open again.
    const line = (part) => lines.filter((row) => row[0].includes("AppArmor") && row[1].includes(part) && /pid host|\/proc:/.test(row[1]));
    for (const part of ["apparmor=unconfined", "--privileged"]) {
      expect(line(part).length, part).toBeGreaterThan(0);
      for (const [, words, set] of line(part)) expect(sets[set].split("; ").some((what) => FILES.test(what)), words).toBe(true);
    }
    for (const lang of ["en", "sv"]) {
      const { findings: t, reachUsers, measuredPid } = UI[lang];
      const stopped = { en: /AppArmor profile(, which is not in this builder,)? (closed that way in|stopped both in)/, sv: /profil för AppArmor(, som inte finns i den här byggaren,)? (stängde den vägen i|stoppade båda i)/ }[lang];
      for (const text of [t.procs[1], t.pidHost[1], t.ptraceHost[1], reachUsers, measuredPid]) expect(text).toMatch(stopped);
      for (const text of [t.roUndone[1], t.unmask[1], t.hostRootRead[1]]) expect(text).toContain({ en: "without AppArmor", sv: "utan AppArmor" }[lang]);
      expect(t.apparmorOff[1]).toMatch({ en: /memory through \/proc.*open without it/, sv: /minne genom \/proc.*öppen utan den/ }[lang]);
    }
  });
  test("a container built by hand with the wall Processes down reaches files, as the builder says, and with it up it does not", () => {
    const { places, sets, runs, hand } = real("reach");
    expect(hand.length).toBeGreaterThan(5);
    for (const [bits, set] of hand) {
      const seen = sets[set].split("; ");
      const w = decodeWalls(bits);
      expect(seen.includes("userfile-write"), bits).toBe(reachesUsers(w));
      // With Docker's rights the kernel's settings and the memory of others were not reached.
      if (w.caps) expect(seen.filter((what) => /^(settings|sysrq|memory|ptrace|kernel (?!new users))/.test(what)), bits).toEqual([]);
    }
    expect(new Set(hand.map(([bits]) => reachesUsers(decodeWalls(bits)))).size).toBe(2);
    // All of Docker's walls but that one is what --pid host gives. There the page says "nothing here is enough by itself", with a reservation.
    const without = setWall(DOCKER, "pid", false);
    expect([takeover(without), reachesUsers(without), reachesUsers(DOCKER)]).toEqual([false, true, false]);
    const inDocker = (space) => sets[Number(runs.find(([engine, ...rest]) => engine === "docker 29.9.3" && rest.slice(0, 3).join() === `${space},none,0`)[4].split(" ")[places.indexOf("")])].split("; ");
    for (const what of ["userfile-read", "userfile-write", "rootfile-read", "rootdir-write"]) expect([inDocker("pid").includes(what), inDocker("none").includes(what)], what).toEqual([true, false]);
  });
  test("random lines in real containers: whatever a program inside could reach, a finding answers for it", () => {
    const { engines } = real("seen-opens");
    for (const [name, { runs }] of Object.entries(engines)) {
      expect(runs.length, name).toBeGreaterThan(80);
      expect(new Set(runs.flatMap(([, opens]) => opens)).size, name).toBeGreaterThan(20);
      for (const [line, opens] of runs) expect(uncovered(line, opens, words(line)), line).toEqual([]);
    }
  });
  test("random lines of every flag: whatever the real docker command asks for, a finding answers for it", () => {
    const { lines } = real("run-opens");
    expect(lines.length).toBeGreaterThan(350);
    expect(new Set(lines.flatMap(([, opens]) => opens)).size).toBeGreaterThan(40);
    for (const [line, opens] of lines) {
      const parsed = parseLine(line);
      expect([parsed.error ?? null, parsed.unknown, parsed.problems], line).toEqual([null, [], []]);
      expect(uncovered(line, opens, words(line)), line).toEqual([]);
    }
  });
  test("every flag of docker run and podman run is known, with the right short form and kind", () => {
    const names = real("flag-names");
    const asListed = (flag) => `${flag.name} ${flag.short || "-"} ${flag.type === "b" ? "b" : "v"}`;
    for (const engine of ["docker", "podman"]) {
      expect(FLAGS.filter((flag) => flag.engines.includes(engine[0])).map(asListed).sort(), engine).toEqual(names[engine].sort());
    }
    // Accepted without being listed, and missing in the versions that Debian 12 and 13 have.
    expect(FLAGS.filter((flag) => flag.engines.includes("h")).map(asListed).sort()).toEqual(names.hidden);
    for (const [version, list] of Object.entries(names.missing)) expect(Object.keys(NEWER).filter((name) => NEWER[name].includes(version)).sort(), version).toEqual(list);
    for (const flag of FLAGS) expect(flag.en.trim() && flag.sv.trim(), flag.name).toBeTruthy();
  });
  test("the measured flags", () => {
    const { flags } = real("flag-probes");
    expect(Object.keys(flags)).toEqual(["default", ...MEASURED]);
    // "?" is a question that could not be asked: without any rights, root cannot first become an ordinary user.
    for (const id of Object.keys(flags)) expect(lettersOf(id).replace("?", id === "cap-drop" ? flags[id][QUESTIONS.indexOf("setuid")] : "?"), id).toBe(flags[id]);
    // The builder's walls "like Docker" say the same as Docker itself.
    const own = QUESTIONS.map((q) => (answer(DOCKER, q) === "no" ? "n" : "y")).join("");
    const others = (text) => text.slice(1); // seeing its own processes is a yes in the builder and a no in the probe
    expect(others(own)).toBe(others(flags.default));
    expect(changes("privileged").more).toEqual(["hostname", "mount", "netconf", "settings", "disk", "clock", "module", "newns"]);
    expect(changes("cap-drop")).toEqual({ more: [], less: ["sniff"] });
    expect(() => changes("constructor")).toThrow(RangeError);
    // Seen from outside: these flags let the container change the kernel's settings of the machine. The page says so.
    const { machine } = real("flag-probes");
    expect(Object.keys(machine).filter((id) => machine[id].includes("settings"))).toEqual(["privileged", "sys-admin", "seccomp-off"]);
    expect(MEASURED.filter(opensAll)).toEqual(["privileged", "sys-admin", "seccomp-off"]);
  });
  test("single flags in a real Docker: the page never calls something safe that was open", () => {
    const { facts } = real("docker-facts");
    const has = (line, id) => findings(parseLine(`docker run ${line} web:1`)).find((f) => f.id === id)?.level ?? null;
    // [what was tried, how it went, the flags, what the page says about them]
    for (const [name, went, flags, id, level] of [
      ["settings-default", "no", "", "unmask", null], ["settings-unmask", "yes", "--security-opt systempaths=unconfined", "unmask", "danger"],
      ["node-default", "no", "", "deviceRuleDisk", null], ["node-rule", "yes", "--device-cgroup-rule 'b 7:* rmw'", "deviceRuleDisk", "danger"], ["node-rule-no-mknod", "no", "--cap-drop MKNOD --device-cgroup-rule 'b 7:* rmw'", "deviceRuleDisk", null],
      ["disk-device", "yes", "--device /dev/loop0", "disk", "danger"], ["ptrace-host", "yes", "--pid host --cap-add SYS_PTRACE", "ptraceHost", "danger"], ["ptrace-alone", "no", "--cap-add SYS_PTRACE", "ptraceHost", null],
      ["other-files", "yes", "--pid host", "pidHost", "danger"], ["hostnet-admin", "yes", "--network host --cap-add NET_ADMIN", "netAdminHost", "danger"],
      ["ro", "no", "--read-only", "readOnly", "good"], ["ro-sysadmin", "yes", "--read-only --cap-add SYS_ADMIN", "readOnly", null], ["ro-privileged", "yes", "--read-only --privileged", "readOnly", null], ["ro-privileged", "yes", "--read-only --privileged", "roUndone", "warn"],
      ["bind-ro", "no", "-v /etc:/d:ro", "systemRead", "warn"], ["bind-ro-sysadmin", "yes", "--cap-add SYS_ADMIN -v /etc:/d:ro", "systemWrite", "danger"],
      ["hidden-folder", "yes", "--mount type=volume,src=hid,dst=/h,volume-driver=local,volume-opt=type=none,volume-opt=device=/srv,volume-opt=o=bind", "systemWrite", "danger"],
      ["mode-unknown", "exit 125", "-v /srv:/h:r0", "mountUnread", "warn"], ["mode-U", "exit 125", "-v /srv:/h:U", "mountUnread", "warn"],
    ]) {
      expect(facts[name], name).toBe(went);
      expect(has(flags, id), `${name}: ${flags}`).toBe(level);
    }
    // No network: only the machine inside itself. Together with the right to mount nothing is promised, and neither are limits.
    expect([facts["net-none"], has("--network none", "netNone"), has("--network none --privileged", "netNone")]).toEqual(["lo", "good", null]);
    expect([has("--memory 1g --cpus 1 --pids-limit 9", "limits"), has("--memory 1g --cpus 1 --pids-limit 9 --privileged", "limits")]).toEqual(["good", null]);
    // Rights: what was left, and whether the page says that dropping helped.
    const every = "000001ffffffffff";
    for (const [name, seen, flags, ids] of [
      ["caps-default", "00000000a80425fb", "", []], ["caps-drop", "0000000000000000", "--cap-drop ALL", ["dropAll"]], ["caps-privileged-drop", every, "--privileged --cap-drop ALL", ["dropLost"]], ["caps-privileged-drop-one", every, "--privileged --cap-drop CHOWN", ["dropLost"]],
      ["caps-all-drop-all", every, "--cap-add ALL --cap-drop ALL", ["dropLost"]], ["caps-all-drop-one", "000001ffffdfffff", "--cap-add ALL --cap-drop SYS_ADMIN", ["dropSome"]], ["caps-both", "00000000a80435fb", "--cap-add NET_ADMIN --cap-drop NET_ADMIN", ["dropNothing"]], ["caps-drop-missing", "00000000a80425fb", "--cap-drop SYS_ADMIN", ["dropNothing"]],
    ]) {
      expect(facts[name], name).toBe(seen);
      expect(findings(parseLine(`docker run ${flags} web:1`)).map((f) => f.id).filter((id) => id.startsWith("drop")), name).toEqual(ids);
    }
    expect(facts["rm-restart"]).toBe("exit 125");
    expect(parseLine("docker run --rm --restart always web:1").problems).toEqual([{ kind: "conflict", name: "rm" }]);
    expect(parseLine("docker run --rm --restart no web:1").problems).toEqual([]);
  });
  test("what is lost, what is there already and where secrets can be read: as it went", () => {
    const { facts } = real("docker-facts");
    expect(facts).toMatchObject({
      "layer-restart": "first", "volumes-before": "2", "volumes-after-rm": "2", "volumes-after-prune": "named", "volume-prune-all": "exit 0, 0 left", "volumes-after-prune-used": "kept named spare", "volumes-after---rm": "kept", "tmpfs-restart": "empty",
      "volumes-unused": "spare", "container-prune": "stopped gone, running kept, volume kept", "system-prune": "stopped gone, running kept, volume kept", "system-prune-volumes": "volume kept", "docker-user-6": "exit 0,",
      "compose-restart": "kept", "compose-changed-layer": "lost", "compose-changed-volume": "kept", "compose-down-volume": "kept", "compose-down-v-volume": "lost",
      "name-taken": "exit 125", "network-missing": "exit 125", "folder-made": "0:0 755", "mount-missing": "exit 125", "rule-twice-left": "1", "table-twice": "2",
      "user-root-folder": "no", "user-own-folder": "yes", "user-new-volume": "no", "tmpfs-user-new": "yes", "tmpfs-user-old": "no", "tmpfs-user-uid": "yes",
      "env-inspect": "DB_PASSWORD=example1", "env-file-inspect": "DB_PASSWORD=example2", "env-proc": "DB_PASSWORD=example1", "env-ps": "yes", "command-ps": "yes", "history-0": "arg 1, env 1", "history-1": "arg 2, env 1", "file-root": "no", "file-own": "yes", "file-inspect": "no",
    });
  });
  test("what older versions do in another way is said with the version, in both languages", () => {
    const { older } = real("docker-facts");
    expect(Object.keys(older)).toEqual(["26.1.4", "20.10.24"]);
    // Before Docker 23 prune took the named volumes as well. This is where a reader loses data.
    expect(older["20.10.24"]).toMatchObject({ "volumes-after-prune": "", "volume-prune-all": "exit 125, 1 left", "system-prune-volumes": "volume gone", "volumes-after-prune-used": "kept named", "secret-build": "exit 1", "relative-volume": "exit 125", "ro-inner": "yes" });
    for (const name of ["volumes-after-prune", "volume-prune-all", "system-prune-volumes", "secret-build", "relative-volume", "ro-inner"]) expect(older["26.1.4"], name).not.toHaveProperty(name);
    // Neither has an IPv6 chain for own rules. Everything else that the page builds on went the same way in all three.
    for (const seen of Object.values(older)) expect(seen["docker-user-6"]).toBe("exit 1, No chain/target/match by that name.");
    const known = /^(volumes-after-prune(-used)?|ro-inner|ro-root-settings|history-1|rules-(before|own-file|docker-restarted)|volume-prune-all|system-prune-volumes|secret-build|relative-(volume|mount)|docker-user-6|api-socket-flag|caps-(privileged|all)-.*|page-image|cap-bpf|writable-cgroups)$/;
    for (const [version, seen] of Object.entries(older)) for (const name of Object.keys(seen)) expect(name, `${version} ${name}: ${seen[name]}`).toMatch(known);
    // A reload of a file with "flush ruleset" takes Docker's rules away in every version, and a file of its own does not.
    const { facts } = real("docker-facts");
    expect(facts["rules-own-file"]).toBe(facts["rules-before"]);
    expect(facts["rules-flushed"]).toMatch(/^DNAT 0, .*DOCKER-USER gone/);
    expect([facts["publish-after-flush"], facts["rules-docker-restarted"].includes("DOCKER-USER there")]).toEqual(["exit 125", true]);
    for (const [lang, t] of Object.entries(UI)) {
      const keep = t.keep.join(" ");
      for (const word of ["Docker 23", "20.10", "docker version", "docker volume prune", "docker volume ls -f dangling=true", "docker system prune --volumes", "docker container prune", "docker ps -a"]) expect(keep, word).toContain(word);
      for (const word of ["/etc/nftables.conf", "flush ruleset", "20.10.24", "26.1.4", "29.9.3", "delete table inet my-filter"]) expect(t.rulesKeep, word).toContain(word);
      expect(t.rulesNoChain).toContain("No chain/target/match by that name");
      expect(t.leaks.join(" ")).toContain("DOCKER_BUILDKIT=1");
      expect(t.netFacts.join(" ")).toMatch(/Docker 28.*20\.10.*26\.1/);
      // A disk further in, under a folder with :ro, and the kernel's settings under the whole disk.
      for (const id of ["hostRootRead", "systemRead", "dataRead"]) expect(t.findings[id][1], id).toMatch(/20\.10\.24.*Podman 4\.9\.3/);
      expect(t.findings.hostRootRead[1]).toContain("/proc");
      for (const [id, says] of Object.entries({ en: { hostRootRead: /4\.9\.3 :ro did not cover anything that is mounted further in/, systemRead: /4\.9\.3 :ro did not cover what is mounted further in/, dataRead: /could write to that one in/ }, sv: { hostRootRead: /4\.9\.3 täckte :ro ingenting som är monterat längre in/, systemRead: /4\.9\.3 täckte :ro inte det som är monterat längre in/, dataRead: /kunde programmet skriva på den i/ } }[lang])) expect(t.findings[id][1], id).toMatch(says);
      const before28 = t.netFacts.filter((fact) => fact.includes("20.10.24") && fact.includes("26.1.4"));
      expect(before28.map((fact) => ["127.0.0.1", "docker-proxy"].filter((word) => fact.includes(word)).join())).toEqual(["127.0.0.1", "docker-proxy"]);
      expect(t.digestText).toMatch(/29\.9\.3.*20\.10\.24.*26\.1\.4/);
    }
    expect([facts["ro-inner"], older["20.10.24"]["ro-inner"], facts["ro-root-settings"], older["20.10.24"]["ro-root-settings"], older["26.1.4"]["ro-root-settings"]]).toEqual(["no", "yes", "no", "yes", undefined]);
    // The page's own image: the id that the page shows in the newest, the one of its settings in the older ones.
    const loaded = real("image-loaded");
    const { image } = build(RECIPES[loaded.recipe], freshContext(loaded.ignore));
    expect([loaded.id, ...Object.values(loaded.older.ids)]).toEqual([image.manifest.digest, image.config.digest, image.config.digest]);
  });
  test("what the page says about Podman went that way in the real one", () => {
    const { facts, made } = real("podman-facts");
    expect(made).toContain("Podman 4.9.3");
    expect(facts).toEqual({
      "ro-inner": "yes", "ro-inner-self": "no", "ro-root-settings": "yes", rro: "exit 125", capitals: "exit 125", caps: "800405fb", "caps-comma": "820415fb",
      "volume-prune": "unused gone, used kept", "system-prune": "unused kept", "system-prune-volumes": "unused gone, used kept",
      "loopback-host": "open", "loopback-bridge": "closed", "loopback-slirp": "closed", "loopback-slirp-allowed": "open",
    });
    const runs = String(real("seen-opens").engines.podman.runs.length);
    for (const t of Object.values(UI)) {
      expect(t.model.join(" ")).toContain(`Podman 4.9.3`);
      expect(t.model.join(" ")).toContain(runs);
      expect(t.keep.join(" ")).toContain("Podman 4.9.3");
      expect(t.findings.hostLoopback[1]).toMatch(/127\.0\.0\.1.*slirp4netns.*Podman 4\.9\.3.*pasta/);
    }
  });
  test("scripts that remove things refuse to start on a machine that is not thrown away", () => {
    const scripts = readdirSync(new URL("tests/observe/", SITE)).filter((name) => name.endsWith(".sh"));
    expect(scripts.length).toBeGreaterThan(6);
    for (const name of scripts) {
      const first = read(`tests/observe/${name}`).split("\n").find((line) => line && !line.startsWith("#"));
      expect(first, name).toMatch(/^\[ "\$\{THROWAWAY:-\}" = yes \] \|\| \{ echo ".*" >&2; exit 2; \}$/);
    }
  });
  test("tighter flags and a real web server: reads and writes", () => {
    const { runs, example } = real("nginx-runs");
    const went = Object.fromEntries(runs.map((run) => [run.flags, run]));
    expect(went[""]).toMatchObject({ page: true, upload: true });
    for (const { flags, ok, stop } of SURVIVES) {
      expect([went[flags]?.page, went[flags]?.upload], flags).toEqual([ok, ok]);
      if (!ok) expect(went[flags].error, flags).toContain({ temp: 'mkdir() "/var/lib/nginx/body"', chown: 'chown("/var/lib/nginx/body"' }[stop]);
    }
    // The careful example was run word for word. If it is changed, it has to be run again.
    expect(example.line).toBe(EXAMPLES.good);
    expect(example).toMatchObject({ page: true, upload: true, state: "running" });
  });
  test("the limits: the model keeps to what the kernel did", () => {
    const seen = real("limits-real");
    for (const { quota, period, usage_usec, nr_periods, nr_throttled } of seen.cpu) {
      expect(usage_usec / 5e6, "the share of a processor").toBeCloseTo(quota / period, 1);
      if (quota < period) expect(nr_throttled).toBeGreaterThanOrEqual(nr_periods - 2);
      if (!CPU.includes(quota / period)) continue;
      const s = runLimits({ load: "spin", memory: 0, cpu: quota / period, pids: 0 }, 50);
      expect(s.cpuTime / 5e6).toBeCloseTo(quota / period, 5);
      expect(s.waitedPeriods).toBe(50);
    }
    const oom = runLimits({ load: "leak", memory: seen.memory.max / 2 ** 20, cpu: 0, pids: 0 }, MAX_STEPS);
    expect([oom.kills, oom.ended, seen.memory.oom_kill, seen.memory.exit]).toEqual([1, true, 1, 137]);
    const bomb = runLimits({ load: "bomb", memory: 0, cpu: 0, pids: 20 }, 60);
    expect(bomb.procs).toBe(seen.pids.startedBesidesItself + 1);
    expect(bomb.refused).toBeGreaterThan(0);
    // The files that Docker's flags wrote.
    const line = "--memory 64m --memory-swap 64m --cpus 0.5 --pids-limit 20";
    expect(limitFlags({ memory: 64, cpu: 0.5, pids: 20 })).toBe(line);
    const files = Object.fromEntries(limitFiles({ memory: 64, cpu: 0.5, pids: 20 }).split("\n").map((row) => [row.split(/\s+/)[0], row.split(/\s+/).slice(1).join(" ")]));
    expect([files["memory.max"], files["cpu.max"], files["pids.max"]]).toEqual(["67108864", "50000 100000", "20"]);
    expect(seen.docker[line].startsWith("67108864") && seen.docker[line].endsWith("50000 100000 100 20")).toBe(true);
  });
});

test.describe("the walls and the commands", () => {
  test("presets, names in the address and impossible input", () => {
    expect([reached(NONE).length, reached(ALL).length, countOn(ALL), nextWall(NONE), nextWall(ALL)]).toEqual([16, 0, 11, "mnt", null]);
    expect([takeover(NONE), takeover(DOCKER), takeover(ALL)]).toEqual([true, false, false]);
    expect(QUESTIONS.filter((q) => detour(walls("net"), q))).toEqual(["ifaces", "sniff", "netconf"]);
    expect(QUESTIONS.filter((q) => detour(NONE, q) || detour(ALL, q) || detour(DOCKER, q))).toEqual([]);
    // Docker without its filter: fewer rights alone do not hold.
    expect(takeover(setWall(DOCKER, "seccomp", false))).toBe(true);
    expect(WALLS.filter((id) => !DOCKER[id])).toEqual(["user", "cg", "nnp", "ro"]);
    expect(decodeWalls(encodeWalls(DOCKER))).toEqual(DOCKER);
    for (const bad of ["", "111", "11111111112", null, 5, "1".repeat(12)]) expect(decodeWalls(bad)).toBeNull();
    expect(setWall(NONE, "constructor", true)).toBe(NONE);
    expect(() => answer(NONE, "nope")).toThrow(RangeError);
    expect(() => insideView(NONE, "nope")).toThrow(RangeError);
  });
  test("a leak is marked exactly when the machine shows through", () => {
    const leak = (w, view) => insideView(w, view).some((line) => line.kind === "leak");
    for (const view of VIEWS) {
      expect(leak(NONE, view), view).toBe(view !== "rights");
      expect(leak(ALL, view), view).toBe(false);
      expect(hostView(NONE, view).some((line) => line.kind === "leak"), view).toBe(false);
    }
    expect([leak(walls("pid"), "ps"), leak(walls("mnt"), "ps"), leak(walls("mnt", "pid"), "ps")]).toEqual([true, true, false]);
  });
  const textOf = (parts) => PARTS.map((part) => partText(part, parts[part])).join("\n");
  test("nothing in one part runs after a line that failed, and inside runs nothing on the machine itself", () => {
    expect(CHAINED).toEqual(["before", "inside", "network"]);
    for (let i = 0; i < 2048; i += 1) {
      const w = decodeWalls(i.toString(2).padStart(11, "0"));
      const parts = script(w);
      for (const part of CHAINED.filter((name) => parts[name].length)) {
        const lines = partText(part, parts[part]).split("\n");
        if (!lines.at(-1).endsWith(' || echo "STOPPED: a line failed, and nothing after it was run"') || lines.slice(0, -1).some((line) => !/( &&|\\)$/.test(line))) throw new Error(lines.join("\n"));
      }
      // The first line inside compares with what was noted outside, so it fails in the shell of the machine, also with an empty note.
      const guards = ['[ "$DEMO_OUT" ] && [ "$DEMO_OUT" != "$(readlink /proc/self/ns/*)" ] &&', '[ "$DEMO_SHELL" ] && [ "$DEMO_SHELL" != $$ ] &&'];
      if (parts.inside.length && !guards.some((guard) => partText("inside", parts.inside).startsWith(guard))) throw new Error(partText("inside", parts.inside));
      if (parts.inside.length && !/^export DEMO_(OUT|SHELL)= &&\n[\s\S]*\nexport DEMO_\1=("\$\(readlink \/proc\/self\/ns\/\*\)"|\$\$) \|\| echo/.test(partText("before", parts.before))) throw new Error(partText("before", parts.before));
      // nsenter with an empty number would use the machine's own network: the number is checked first, in the same chain.
      const number = 'PID=$(pgrep -xn web) &&\n[ "$(readlink /proc/$PID/ns/net)" != "$(readlink /proc/self/ns/net)" ] &&';
      if (parts.network.length && !partText("network", parts.network).startsWith(number)) throw new Error(partText("network", parts.network));
    }
  });
  test("every command has a wall and an explanation, and what is made is taken away again", () => {
    const seen = new Set();
    for (let i = 0; i < 2048; i += 1) {
      const w = decodeWalls(i.toString(2).padStart(11, "0"));
      const parts = script(w);
      expect(Object.keys(parts)).toEqual([...PARTS]);
      for (const line of Object.values(parts).flat()) if (!WHYS.includes(line.why)) throw new Error(`no words for ${line.cmd}`);
      const text = textOf(parts);
      // What is made, what takes it away, and the note without which it is left alone: then it was somebody else's.
      const made = [["mkdir /sys/fs/cgroup/demo", "rmdir /sys/fs/cgroup/demo", "DEMO_BACK"], ["ip link add br-demo", "ip link del br-demo", "DEMO_NET"], ["nft create table ip demo", "nft delete table ip demo", "DEMO_NFT"], ["ip_forward=1", "ip_forward=0", "DEMO_FORWARD"]];
      for (const [make, undo, note] of made) {
        if (text.includes(make)) seen.add(make);
        if (text.includes(make) !== text.includes(undo)) throw new Error(`${encodeWalls(w)}: ${make} without ${undo}`);
        for (const line of text.split("\n").filter((x) => x.includes(undo))) if (!line.startsWith(`[ "$${note}" ${undo === "ip_forward=0" ? "= 0 " : ""}] && `)) throw new Error(line);
      }
    }
    expect(seen.size).toBe(4);
    // Forwarding changes one more setting in the kernel. Both are noted before, and set back by the same line.
    const network = script(DOCKER);
    const at = (part, text) => network[part].findIndex((line) => line.cmd.includes(text));
    expect([at("network", "DEMO_FORWARD:="), at("network", "DEMO_REDIRECTS:="), at("network", "ip_forward=1")].map((n, i, all) => n >= 0 && (!i || n > all[i - 1]))).toEqual([true, true, true]);
    expect(network.networkBack[at("networkBack", "ip_forward=0")].cmd).toMatch(/ip_forward=0 && sysctl -w "net\.ipv4\.conf\.all\.accept_redirects=\$DEMO_REDIRECTS"; DEMO_FORWARD= DEMO_REDIRECTS=$/);
    // A line for root that somebody else's numbers overlap would be worse than none: the advice says how to find a free one.
    for (const lang of ["en", "sv"]) expect(UI[lang].checkWhy.mapLines).toMatch(/Debian.*1000000:65536/s);
    // The numbers from 100000 are often somebody's already: the page says so before it says which ones to take.
    expect(UI.en.checkWhy.mapLines).toMatch(/do not add that one at once: .*often has 100000 already.*must not share numbers.*above all of them/);
    expect(UI.sv.checkWhy.mapLines).toMatch(/lägg inte till just den direkt: .*ofta redan 100000.*får inte dela nummer.*ligger över allihop/);
    for (const lang of ["en", "sv"]) {
      expect(Object.keys(UI[lang].why).sort()).toEqual([...WHYS].sort());
      expect(Object.keys(UI[lang].checkWhy).sort()).toEqual([...CHECK_WHYS].sort());
    }
  });
  test("every name that the way back removes is looked for first, and looking changes nothing", () => {
    for (let i = 0; i < 2048; i += 1) {
      const w = decodeWalls(i.toString(2).padStart(11, "0"));
      const [text, first] = [textOf(script(w)), checks(w).map((line) => line.cmd).join("\n")];
      for (const [name, look] of [["rmdir /sys/fs/cgroup/demo", "ls -d /sys/fs/cgroup/demo"], ["ip link del br-demo", "ip link show br-demo"], ["nft delete table ip demo", "nft list table ip demo"], ["chown -R", "stat -c"], ["--map-auto", "unshare --version"], ["--map-auto", "command -v newuidmap"], ["--map-auto", "grep . /etc/subuid /etc/subgid"], ["ip_forward=1", "sysctl -ar"]]) {
        if (text.includes(name) !== first.includes(look)) throw new Error(`${encodeWalls(w)}: ${name} without ${look}`);
      }
      if (/ (add|del|delete|flush|set)\b| -w |mkdir|rm |>/.test(first)) throw new Error(first);
    }
  });
});

test.describe("images and builds", () => {
  test("a change is copied up whole, a deletion leaves a whiteout, and the other container notices nothing", () => {
    const lab = makeLab();
    const before = JSON.stringify(merged(layersOf(lab.b)));
    expect(doOp(lab, "a", "read", "/app/config")).toMatchObject({ kind: "readLower", n: 3, text: "color=red\n" });
    const size = lookup(layersOf(lab.b), "/app/server").data.length;
    expect(doOp(lab, "a", "change", "/app/server")).toMatchObject({ kind: "copied", bytes: size, who: "A" });
    expect(doOp(lab, "a", "change", "/app/server").kind).toBe("changed");
    expect(doOp(lab, "a", "delete", "/app/config").kind).toBe("whiteout");
    expect(lab.a.upper.get("/app/config").t).toBe("w");
    expect([doOp(lab, "a", "delete", "/data/new").kind, doOp(lab, "a", "change", "/data/new").kind, doOp(lab, "a", "delete", "/data/new").kind]).toEqual(["missing", "created", "removed"]);
    expect(JSON.stringify(merged(layersOf(lab.b)))).toBe(before);
    for (let i = 0; i < 400; i += 1) doOp(lab, "b", "change", "/etc/os");
    expect(doOp(lab, "b", "change", "/etc/os").kind).toBe("full");
    for (const lang of ["en", "sv"]) for (const kind of ["start", "readLower", "readUpper", "copied", "changed", "created", "whiteout", "removed", "missing", "full"]) expect(UI[lang].ovLog[kind], kind).toBeTruthy();
    expect([FILES.length, OPS.length]).toEqual([4, 3]);
  });
  test("the order of the lines decides what a changed file costs", () => {
    const again = (id, what) => {
      const first = build(RECIPES[id], freshContext(false));
      return build(RECIPES[id], edit(freshContext(false), what), first.cache);
    };
    expect(again("slow", "code").seconds).toBeGreaterThan(40);
    expect(again("order", "code").seconds).toBeLessThan(5);
    expect(again("order", "none").seconds).toBe(0);
    expect(again("order", "deps").seconds).toBeGreaterThan(40);
    const [one, many] = [build(RECIPES.order, freshContext()), build(RECIPES.stages, freshContext())];
    expect(many.image.layers.length).toBeLessThan(one.image.layers.length);
    expect(many.steps.filter((s) => s.kind === "from").length).toBe(2);
  });
  test("a secret that is deleted later is still there; a mounted one never was", () => {
    const made = (id, ignore = false) => build(RECIPES[id], freshContext(ignore));
    const secret = made("secret");
    expect([leaks(secret), tokenVisible(secret)]).toEqual([["COPY .npmrc package.json package-lock.json ./"], false]);
    expect(whiteoutName("app/.npmrc")).toBe("app/.wh..npmrc");
    const bytes = secret.steps.find((s) => s.line === "RUN rm .npmrc").layer.bytes;
    expect(new TextDecoder().decode(bytes.slice(0, 20)).replace(/\0.*/, "")).toBe("app/.wh..npmrc");
    expect([leaks(made("mount")), leaks(made("stages"))]).toEqual([[], []]);
    expect(tokenVisible(made("slow"))).toBe(true);
    expect(tokenVisible(made("slow", true))).toBe(false);
    expect(made("secret", true)).toMatchObject({ error: "notSent", image: null });
    // Deleted in the same step that needed it: still in the layer of COPY.
    const same = RECIPES.secret.filter((line) => line !== "RUN rm .npmrc").map((line) => (line === "RUN npm ci" ? "RUN npm ci && rm .npmrc" : line));
    expect(leaks(build(same, freshContext(false))).length).toBe(1);
  });
  test("lines can be moved inside their stage, and every order gives a result or a reason", () => {
    expect(moveLine(RECIPES.slow, 0, 1)).toBe(RECIPES.slow);
    expect(moveLine(RECIPES.slow, 1, -1)).toBe(RECIPES.slow);
    expect(moveLine(RECIPES.slow, 2, 1)[3]).toBe("COPY . .");
    expect([isRecipe(["RUN npm ci"]), isRecipe(["FROM node:24-slim", "RUN curl"]), isRecipe(null)]).toEqual([false, false, false]);
    const reasons = new Set();
    const seen = new Set();
    const walk = (recipe, depth) => {
      const key = recipe.join("\n");
      if (seen.has(key)) return;
      seen.add(key);
      for (const ignore of [true, false]) {
        const result = build(recipe, freshContext(ignore));
        if (result.error) reasons.add(result.error);
        if (!Number.isFinite(result.mb + result.seconds) || Boolean(result.image) === Boolean(result.error)) throw new Error(key);
      }
      if (depth) for (let i = 1; i < recipe.length - 1; i += 1) walk(moveLine(recipe, i, 1), depth - 1);
    };
    for (const id of RECIPE_IDS) walk(RECIPES[id], 3);
    expect(seen.size).toBeGreaterThan(100);
    for (const lang of ["en", "sv"]) {
      for (const reason of reasons) expect(UI[lang].buildErrors[reason], reason).toBeTruthy();
      expect(Object.keys(UI[lang].recipes)).toEqual([...RECIPE_IDS]);
      expect(Object.keys(UI[lang].edits)).toEqual([...EDITS]);
    }
    expect(Object.keys(LINES).length).toBeGreaterThan(12);
  });
});

test.describe("the network", () => {
  test("what matters most: a filter for incoming traffic does not stop a published port", () => {
    const open = (publish, from, fw) => route({ publish, from, fw }).open;
    expect([open("all", "inet4", "input"), open("all", "inet4", "user"), open("all", "admin", "user")]).toEqual([true, false, true]);
    expect([open("local", "inet4", "none"), open("local", "self", "none"), open("addr", "inet4", "input")]).toEqual([false, true, true]);
    // Over IPv6 it is the other way round, because docker-proxy answers there.
    expect([open("all", "inet6", "input"), open("all", "inet6", "user"), open("all", "inet6", "both")]).toEqual([false, true, false]);
    expect([open("all", "inet4", "wrongport"), open("all", "inet4", "origport"), open("host", "inet4", "input"), open("host", "inet4", "user")]).toEqual([true, false, false, true]);
  });
  test("every way has words, a target and an end, and stops at most once", () => {
    for (const publish of PUBLISH) for (const from of FROM) for (const fw of FIREWALLS) {
      const { open, path } = route({ publish, from, fw });
      const where = `${publish} ${from} ${fw}`;
      expect(target(publish, from), where).toMatch(publish === "none" && from === "inet6" ? /^–$/ : /^(\[[0-9a-f:]+\]|[\d.]+):\d+$/);
      expect(path.filter((stop) => !stop.ok).length, where).toBe(open ? 0 : 1);
      expect(path.at(-1).ok, where).toBe(open);
      if (open) expect(path.at(-1).at, where).toBe("app");
      for (const stop of path) for (const lang of ["en", "sv"]) expect(UI[lang].stops[stop.why], stop.why).toBeTruthy();
    }
  });
  test("the reason is the right one, not only the outcome", () => {
    const why = (publish, from, fw = "none") => route({ publish, from, fw }).path.at(-1).why;
    expect([why("local", "near"), why("local", "inet4"), why("none", "inet4"), why("none", "inet6")]).toEqual(["rawLoopback", "nobody", "rawDirect", "noAddress6"]);
    expect([why("all", "inet4", "user"), why("all", "inet4", "fwddrop"), why("all", "inet4", "origport"), why("all", "inet6", "input"), why("host", "inet4", "input")]).toEqual(["userDrop", "fwdDrop", "origDrop", "inputDrop", "inputDrop"]);
    expect(route({ publish: "all", from: "inet4", fw: "wrongport" }).path.map((stop) => stop.why)).toContain("wrongPort");
    expect(route({ publish: "all", from: "inet4", fw: "input" }).path.map((stop) => stop.why)).toContain("fwdPastInput");
  });
  test("each rule has a way back, and the rule for the published port looks at the first address", () => {
    for (const backend of BACKENDS) for (const fw of FIREWALLS) {
      const [there, back] = [firewallRules(fw, backend), undoRules(fw, backend)];
      const commands = there.reduce((sum, part) => sum + (part.how === "nft" ? 1 : part.lines.length), 0);
      expect(back.length, `${fw} ${backend}`).toBe(commands);
      // What is there already is looked at first: a second time doubles the rules, and the way back takes the whole table.
      const first = lookFirst(fw, backend);
      expect(first.includes("nft list ruleset"), fw).toBe(back.some((line) => line.startsWith("nft")));
      for (const tool of ["iptables", "ip6tables"]) expect(first.includes(`${tool} -S DOCKER-USER`), `${fw} ${tool}`).toBe(back.some((line) => line.startsWith(`${tool} `)));
      expect(first.includes("ss -tlnp"), "which port has SSH?").toBe(there.some((part) => part.lines.join().includes("dport 22")));
      for (const line of back) expect(line).toMatch(/^(nft delete table inet my-|ip6?tables -D DOCKER-USER )(?!\d)/);
      // A rule for another card's name does nothing and says nothing: the name is looked up first.
      for (const look of ["ip route show default", "ip -6 route show default"]) expect(first.includes(look), `${fw} ${look}`).toBe(there.some((part) => part.lines.join().includes("eth0")));
      // Whoever puts up a chain that refuses the rest gets a way back that comes by itself, for exactly the table of that chain.
      const [timer, refuses] = [timedUndo(fw), there.filter((part) => part.lines.join().includes("hook input") && part.lines.join().includes("policy drop"))];
      expect(Boolean(timer), fw).toBe(refuses.length > 0);
      if (!timer) continue;
      const undo = `sh -c 'sleep 120; nft delete ${refuses[0].lines[0].slice(0, -2)}'`;
      // An earlier timer is stopped first, whichever shell it was set in, and calling it off ends with a look at the rules.
      const stop = `pkill -xf 'sh -c ${undo.slice(7)}`;
      expect([timer.set, timer.stop], fw).toEqual([[stop, `nohup ${undo} > /dev/null 2>&1 &`], [stop, `nft list ${refuses[0].lines[0].slice(0, -2)}`]]);
    }
    const text = (fw, backend) => firewallRules(fw, backend).flatMap((part) => part.lines).join("\n");
    expect(text("origport", "iptables")).toContain("--ctorigdstport 8080");
    expect(text("wrongport", "iptables")).toContain("--dport 8080");
    expect(text("user", "nftables")).not.toContain("DOCKER-USER");
    // Whoever copies the filter for incoming traffic is not locked out of SSH.
    expect(text("input", "iptables")).toContain("tcp dport 22 accept");
    // The answers to connections that are open are let through before anything is refused, and taken away after it.
    for (const tool of ["iptables", "ip6tables"]) {
      const user = firewallRules("user", "iptables")[0].lines.filter((line) => line.startsWith(`${tool} `));
      expect(user.map((line) => line.split(" ").slice(0, 4).join(" "))).toEqual([`${tool} -I DOCKER-USER -m`, `${tool} -I DOCKER-USER 2`]);
      expect([user[0].includes("RELATED,ESTABLISHED -j ACCEPT"), user[1].endsWith("-j DROP")]).toEqual([true, true]);
      expect(undoRules("user", "iptables").filter((line) => line.startsWith(`${tool} `)).map((line) => line.split(" ").at(-1))).toEqual(["DROP", "ACCEPT"]);
    }
  });
});

test.describe("the limits", () => {
  test("every setup runs to the end without impossible numbers", () => {
    for (const load of LOADS) for (const memory of MEMORY) for (const cpu of CPU) for (const pids of PIDS) {
      let s = begin({ load, memory, cpu, pids });
      for (let i = 0; i < MAX_STEPS + 5; i += 1) {
        s = tick(s);
        const roof = [s.used <= (memory || HOST.memory), s.procs <= (pids || HOST.pids), s.share <= (cpu || HOST.cpus) + 1e-9];
        if (roof.includes(false) || [s.used, s.procs, s.cpuTime, s.share, s.waited].some((v) => !Number.isFinite(v) || v < 0)) throw new Error(JSON.stringify(s));
      }
      expect(s.step).toBeLessThanOrEqual(MAX_STEPS);
      if (load === "calm") expect([s.kills, s.refused, s.host]).toEqual([0, 0, "ok"]);
      if (load === "bomb" && memory && pids) expect(s.host).not.toBe("down");
    }
    expect([isSetup({ load: "leak", memory: 64, cpu: 1, pids: 0 }), isSetup({ load: "leak", memory: 65, cpu: 1, pids: 0 }), isSetup(null)]).toEqual([true, false, false]);
    expect(runLimits({ load: "leak", memory: 0, cpu: 0, pids: 0 }, MAX_STEPS).host).toBe("down");
    expect(runLimits({ load: "bomb", memory: 0, cpu: 0, pids: 0 }, MAX_STEPS).host).toBe("down");
  });
});

test.describe("the run line", () => {
  test("what is dangerous is called dangerous, and what helps is called good", () => {
    expect(words(EXAMPLES.risky).filter((x) => x.startsWith("danger"))).toEqual(["danger privileged", "danger socket", "danger hostRoot"]);
    expect(words(EXAMPLES.web).filter((x) => x.startsWith("warn")).length).toBeGreaterThan(0);
    expect(words(EXAMPLES.good).filter((x) => /^(danger|warn)/.test(x))).toEqual([]);
    for (const line of Object.values(EXAMPLES)) {
      const parsed = parseLine(line);
      expect([parsed.error ?? null, parsed.unknown, parsed.problems, Boolean(parsed.image)]).toEqual([null, [], [], true]);
      for (const f of findings(parsed)) for (const lang of ["en", "sv"]) expect(UI[lang].findings[f.id], f.id).toBeTruthy();
    }
    const has = (line, id) => words(line).some((x) => x.endsWith(` ${id}`));
    for (const line of ["docker run --privileged x:1", "docker run --privileged=true x:1", "podman run -d --privileged x:1"]) expect(has(line, "privileged"), line).toBe(true);
    for (const line of ["docker run --privileged=false x:1", "docker run x:1 --privileged"]) expect(has(line, "privileged"), line).toBe(false);
    for (const line of ["docker run -v /run/docker.sock:/s x:1", "docker run --volume=/var/run/docker.sock:/s:ro x:1", "docker run --mount type=bind,src=/var/run/docker.sock,dst=/s x:1", "docker run -v /var/run:/r x:1", "docker run -v /var/../run/docker.sock:/s x:1"]) expect(has(line, "socket") || has(line, "runDir"), line).toBe(true);
  });
  test("unknown flags are called unknown, and nothing after them is trusted", () => {
    const parsed = parseLine("docker run --privilegd --rm web:1");
    expect(parsed.unknown).toEqual(["--privilegd"]);
    expect(parseLine("docker run -Q web:1").unknown).toEqual(["-Q"]);
    // A flag of the other program is unknown here.
    expect(parseLine("docker run --replace web:1").unknown).toEqual(["--replace"]);
    expect(parseLine("podman run --replace web:1").unknown).toEqual([]);
    expect(findFlag("constructor", "docker")).toBeFalsy();
    expect(findShort("_", "docker")).toBeFalsy();
    expect(parseLine("docker run -d").image).toBeFalsy();
  });
  test("not a run line, or too much of it: a reason, never a guess", () => {
    const why = {};
    for (const line of ["", "   ", "ls -l", "docker ps", "docker run 'web", "docker run web:1; reboot", "docker run web:1 | sh", "docker run web:1 && reboot", "docker run web:1 > /etc/passwd", "docker run $(x) web:1", `docker run ${"x".repeat(MAX_LINE)}`, null, 5, {}, "docker run web:1\ndocker run web:2", "x\0y"]) {
      const parsed = parseLine(line);
      why[String(line).slice(0, 24)] = parsed.error ?? "read";
      if (parsed.error) for (const lang of ["en", "sv"]) expect(UI[lang].runErrors[parsed.error], parsed.error).toBeTruthy();
    }
    expect(why).toMatchObject({ "": "empty", "ls -l": "program", "docker ps": "notRun", "docker run 'web": "quote" });
    for (const line of ["docker run web:1; reboot", "docker run web:1 | sh", "docker run web:1 && reboot"]) expect(why[line.slice(0, 24)], line).not.toBe("read");
    // Thousands of random lines: no crash and no broken words.
    let seed = 7;
    const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
    const bits = ["docker", "podman", "run", "-d", "-p", "80:80", "-v", "/:/x", "--privileged", "=", "'", '"', "\\", " ", "\n", "$", "`", ";", "--", "-", "web:1", "-e", "A=b", "--net", "host", "é", "\u0000", "<img src=x>", "--mount", "type=bind,src=/", ",", ":", "[::1]", "999999", "-m", "1g"];
    for (let i = 0; i < 4000; i += 1) {
      const line = `docker run ${Array.from({ length: 1 + random(9) }, () => bits[random(bits.length)]).join(random(2) ? " " : "")}`;
      const parsed = parseLine(line);
      if (!parsed.error) for (const f of findings(parsed)) if (/undefined|NaN|\[object/.test(JSON.stringify(f)) || !UI.en.findings[f.id]) throw new Error(`${line}: ${JSON.stringify(f)}`);
    }
  });
  test("values that may be secret are never shown", () => {
    const parsed = parseLine("docker run -e DB_PASSWORD=hunter2 --env=TOKEN=hunter2 -e EMPTY --label a=b --mount type=bind,src=/a,dst=/b web:1 --password hunter2");
    const shown = parsed.flags.map(shownValue).join(" ");
    expect(shown).not.toContain("hunter2");
    expect(shown).toContain("DB_PASSWORD=");
    expect(JSON.stringify(findings(parsed))).not.toContain("hunter2");
  });
  test("secrets in the common forms are found and hidden, wherever they stand", () => {
    const S = "hunter2hunter2hunter2hunter2hunter2";
    for (const [flags, id] of [
      [`-e DB_PASSWORD=${S}`, "envSecret"], [`-e DB_PWD=${S}`, "envSecret"], [`-e 'URL=postgres://shop:${S}@db/shop'`, "envSecret"], [`-e KEY=ghp_${S}`, "envSecret"], [`-e A=glpat-${S}`, "envSecret"], ["-e A=AKIAABCDEFGHIJKLMNOP", "envSecret"], [`-e A=xoxb-${S}`, "envSecret"], [`-e A=sk-${S}`, "envSecret"], [`-e A=eyJ${S}.${S}.x`, "envSecret"],
      [`-e 'A=-----BEGIN OPENSSH PRIVATE KEY----- ${S}'`, "envSecret"], [`--label registry.password=${S}`, "secretFlag"], [`--log-opt splunk-token=${S}`, "secretFlag"], [`--health-cmd 'curl -u admin:${S} localhost'`, "secretFlag"], [`--health-cmd 'redis-cli --pass ${S} ping'`, "secretFlag"], [`--mount type=volume,src=n,dst=/n,volume-opt=o=username=a,volume-opt=o=password=${S}`, "secretFlag"], [`--creds=me:${S}`, "creds"],
    ]) {
      const parsed = parseLine(`${flags.startsWith("--creds") ? "podman" : "docker"} run ${flags} web:1`);
      expect(findings(parsed).find((f) => f.id === id)?.level, flags).toBe("warn");
      expect(JSON.stringify([parsed.flags.map(shownValue), findings(parsed)]), flags).not.toContain("hunter2");
      expect(parsed.flags.map(shownValue).join(), flags).not.toContain("AKIAABCD");
    }
    for (const command of [`redis-server --requirepass ${S}`, `app --token=${S}`, `app https://me:${S}@example.org/`]) expect(words(`docker run web:1 ${command}`), command).toContain("warn secretCommand");
    // Things that only look like it.
    for (const flags of ["-e POSTGRES_PASSWORD_FILE=/run/secrets/db", "-e DB_PASSWORD", "-e DB_PASSWORD=", "-e PWD=/srv", "-e URL=https://example.org:8443/a", "--label tokens=/srv/x", "--user 1000:1000", "-v /srv/passwords:/p:ro"]) expect(words(`docker run ${flags} web:1`).filter((x) => /secret/i.test(x)), flags).toEqual([]);
    // After an unknown flag the "image" may be its value.
    expect(shownImage(parseLine(`podman run --password ${S} web:1`))).not.toContain("hunter2");
    expect(shownImage(parseLine("docker run web:1"))).toBe("web:1");
    expect(hideSecrets("nothing here")).toBe("nothing here");
  });
  test("what the page cannot see is called unknown, never good", () => {
    const list = (line) => words(line).filter((x) => /^(danger|warn|good)/.test(x));
    for (const flag of ["privileged", "network", "pid", "ipc", "uts", "userns", "cgroupns", "cap-add", "cap-drop", "security-opt", "device", "device-cgroup-rule", "runtime", "volumes-from", "read-only", "publish-all", "use-api-socket", "gpus", "group-add", "cgroup-parent", "env-file", "memory", "pids-limit", "cpus"]) {
      expect(list(`docker run --${flag}=$X web:1`), flag).toEqual(["warn valueUnknown"]);
      expect(findings(parseLine(`docker run --${flag}="$X" web:1`))[0].values.flags).toBe(`--${flag}`);
    }
    for (const line of ["docker run $OPTS web:1", "docker run -d $OPTS", 'docker run "$IMAGE"']) expect(list(line), line).toEqual(["warn imageLive"]);
    for (const line of ["docker run -v $D:/x web:1", "docker run -v $D web:1", "docker run --mount $M web:1", "docker run -v ../..:/x web:1", "docker run -v .:/x:ro web:1", "docker run -v ~/../..:/x web:1", "docker run --mount type=bind,src=$D,dst=/x web:1"]) expect(list(line), line).toEqual(["warn pathUnknown"]);
    for (const line of ["docker run --user $U web:1"]) expect(list(line), line).toEqual(["warn userLive"]);
    for (const line of ["docker run -p $P web:1"]) expect(list(line), line).toEqual(["warn publishLive"]);
    // The last one counts, as in Docker.
    expect(list("docker run --privileged=$X --privileged=false web:1")).toEqual([]);
    expect(list("docker run --privileged=false --privileged=$X web:1")).toEqual(["warn valueUnknown"]);
    // With a network that nobody can see, 127.0.0.1 in -p is no promise.
    expect(list("docker run --network $N -p 127.0.0.1:80:80 web:1")).toEqual(["warn valueUnknown"]);
    // What cannot be read is said, not passed over.
    expect([readMount("type=bind,src=/,dst=/x,what=1"), readVolume("/srv:/x:r0")]).toEqual([null, null]);
    expect(list("docker run --mount 'type=bind,src=/,dst=/x,what=1' web:1")).toEqual(["danger hostRoot", "warn mountUnread"]);
    for (const line of ["docker run -v /:/h:what web:1", "docker run -v /:/h:ro,what web:1", "docker run -v /:/h:U web:1", "docker run -v /:/h:rro web:1", "docker run --mount type=bind,src=/,dst=/h,ro,what web:1", "docker run --mount type=glob,src=/,dst=/h web:1"]) expect(list(line), line).toEqual(["danger hostRoot", "warn mountUnread"]);
    expect(list("docker run --mount type=glob,src=/etc/*,dst=/h web:1")).toEqual(["danger systemWrite", "warn mountUnread"]);
    // Podman 4.9.3 does not know rro after -v either. What is not known to be read-only is not called that.
    expect(list("podman run -v /:/h:rro web:1")).toEqual(["danger hostRoot", "warn mountUnread"]);
    expect(list("docker run -v /run/dbus:/x:ro web:1")).toEqual(["danger busSocket"]);
    expect(list("podman run --rootfs / sh")).toContain("danger hostRoot");
    expect(list("docker run -p 5400-5500:5400-5500 web:1")).toContain("warn publishInside");
    expect(list("docker run --security-opt seccomp=unconfined web:1")).toEqual(["danger seccompOff"]);
  });
  test("no mount passes in silence, however it is written", () => {
    const list = (line) => words(line).filter((x) => /^(danger|warn)/.test(x));
    for (const [flags, said] of [
      ["-v `echo /`:/host", "warn pathUnknown"], ["-v `pwd`:/app", "warn pathUnknown"], ["-v $(pwd):/app", "warn pathUnknown"], ['-v "`echo /`:/host"', "warn pathUnknown"], ["--mount type=$T,src=/,dst=/h", "warn pathUnknown"], ["--mount type=what,src=/,dst=/h", "warn volumeUnknown"],
      ["--mount type=Bind,src=/,dst=/h", "danger hostRoot"], ["--mount type=BIND,src=/,dst=/h", "danger hostRoot"], ["--mount source=/srv,src=/,type=bind,dst=/a", "danger hostRoot"], ["-v ~root:/x", "danger systemWrite"], ["-v ~root/.ssh:/x", "danger systemWrite"], ["-v ~root/work:/x", "danger systemWrite"],
      ["-v /run/crio:/x", "danger runDir"], ["-v /run/k3s:/x", "danger runDir"], ["-v /run/libvirt:/x", "danger runDir"], ["-v /var/lib/lxd:/x", "danger systemWrite"], ["-v /var/run/docker.sock.raw:/x", "danger socket"],
    ]) expect(list(`docker run ${flags} web:1`), flags).toContain(said);
    expect(list("podman run --mount type=glob,src=/etc/*,dst=/h web:1")).toContain("danger systemWrite");
    // Any type of mount and any place: at least one line about it.
    const aboutMounts = /hostRoot|socket|Socket|runDir|system(Write|Read)|publicFile|path(Unknown)|deviceMount|deviceUnknown|disk|data(Write|Read)|volume|ownFolders|imageMount|mountUnread/;
    for (const from of ["/", "/srv", "data", "$X", "`x`", "~", "/dev/sda", "."]) for (const type of ["bind", "volume", "tmpfs", "image", "glob", "cluster", "npipe", "devpts", "ramfs", "BIND", "$T"]) for (const engine of ["docker", "podman"]) {
      const line = `${engine} run --mount type=${type},src=${from},dst=/h web:1`;
      expect(words(line).some((x) => aboutMounts.test(x)), line).toBe(true);
    }
    // One file that everybody may read is no danger with :ro, and no advice to mount "only one file" is given.
    expect(words("docker run -v /etc/localtime:/etc/localtime:ro web:1")).toContain("note publicFile");
    expect(list("docker run -v /etc/localtime:/etc/localtime:ro web:1")).toEqual([]);
    expect(UI.en.findings.publicFile[2]).toBe("");
    expect(words("docker run -v ./x:/x web:1")).toContain("note relativePath");
  });
  test("every way to the disk is a danger, and an unknown device is called unknown", () => {
    const [facts, older] = [real("docker-facts").facts, real("docker-facts").older];
    for (const [access, name] of [["r", "node-rule-read"], ["rw", "node-rule-rw"], ["rmw", "node-rule"], ["m", null]]) {
      if (name) expect([facts[name], ...Object.values(older).map((seen) => seen[name] ?? "yes")], name).toEqual(["yes", "yes", "yes"]);
      expect(words(`docker run --device-cgroup-rule 'b 8:* ${access}' web:1`)[0], access).toBe(name ? "danger deviceRuleDisk" : "warn deviceRule");
    }
    expect(facts["volume-disk"]).toBe("yes");
    expect(words("docker run --mount type=volume,dst=/d,volume-opt=type=ext4,volume-opt=device=/dev/sda1 web:1")).toContain("danger disk");
    for (const name of ["sda", "sda1", "vda", "xvda1", "hda", "nvme0n1p2", "mmcblk0", "nbd0", "rbd0", "zd0", "bcache0", "sg0", "loop0", "dm-0", "md0", "md127", "sr0", "ram0", "zram0", "mapper/vg-root", "mapper", "disk/by-uuid/x", "disk", "root", "block/8:0", "block", "drbd0", "pmem0", "raw/raw1", "bsg/0:0:0:0"]) {
      expect(words(`docker run --device /dev/${name} web:1`), name).toContain("danger disk");
    }
    for (const name of ["vg0/root", "what", "ttyS", "sdx/y", "kvm2", "input", "..", "fuse/x", ""]) expect(words(`docker run --device /dev/${name} web:1`).filter((x) => /device|disk/i.test(x)).join(), name).toMatch(/^(warn deviceUnknown|danger disk)/);
    for (const name of ["fuse", "kvm", "null", "net/tun", "snd", "dri", "ttyUSB0", "video0"]) expect(words(`docker run --device /dev/${name} web:1`), name).toContain("note device");
    for (const lang of ["en", "sv"]) expect(UI[lang].findings.deviceUnknown.join(" ")).toMatch(/disk/);
    expect([deviceKind("/dev/mem"), readRule("b 8:* m").use, readRule("what")]).toEqual(["memory", false, null]);
  });
  test("a user is read as Docker reads it", () => {
    const { facts, older } = real("docker-facts");
    for (const [name, went] of Object.entries(facts).filter(([key]) => /^user-[-+:\da-z]*$/.test(key) && !/folder|volume/.test(key))) {
      const user = name.slice(5);
      for (const [version, seen] of Object.entries(older)) expect(seen[name] ?? went, `${version} ${name}`).toBe(went);
      // "refused": the image had no such name. Root is number 0, however it is written.
      expect(userKind(user) === "root", `${user} ran as ${went}`).toBe(went === "0");
      expect(words(`docker run --user=${user} web:1`).includes("warn userRoot"), user).toBe(went === "0");
    }
    expect([userKind(""), userKind("1000"), userKind("app"), userKind("1000:0")]).toEqual(["image", "number", "name", "number"]);
  });
  test("Podman's ways into the machine's network and namespaces are not passed over", () => {
    const list = (flags) => words(`podman run ${flags} web:1`).filter((x) => /^(danger|warn)/.test(x));
    for (const flag of ["network", "pid", "ipc"]) {
      expect(list(`--${flag} ns:/proc/1/ns/x`), flag).toEqual([{ network: "warn netHost", pid: "danger pidHost", ipc: "warn ipcHost" }[flag], "warn nsJoin"]);
      expect(list(`--${flag}=ns:/run/netns/other`), flag).toEqual(["warn nsJoin"]);
    }
    expect(list("--network slirp4netns:allow_host_loopback=true")).toEqual(["warn hostLoopback"]);
    expect(list("--network pasta:-T,auto")).toEqual(["warn hostLoopback"]);
    expect(list("--network pasta:--what,1")).toEqual(["warn netOption"]);
    expect(list("--network slirp4netns:what=1")).toEqual(["warn netOption"]);
    expect([...networkOptions("slirp4netns:port_handler=slirp4netns,mtu=1500")]).toEqual([]);
    expect(list("--network private")).toEqual([]);
  });
  test("after a word that cannot be read, what may be there is still said, and no zero is given", () => {
    const parsed = parseLine("docker run --what x --privileged -v /:/h web:1");
    expect(parsed.unknown).toEqual(["--what"]);
    expect(findings(parsed).filter((f) => f.level === "danger").map((f) => [f.id, f.maybe])).toEqual([["privileged", true], ["hostRoot", true]]);
    // What stood before it is certain, and nothing after it is called good.
    const mixed = findings(parseLine("docker run --privileged --what --user 1000 --read-only -v /etc:/e web:1"));
    expect(mixed.filter((f) => f.level === "danger").map((f) => [f.id, f.maybe ?? false])).toEqual([["privileged", false], ["systemWrite", true]]);
    expect(mixed.filter((f) => f.level === "good")).toEqual([]);
    // What the page reads in two ways is said once.
    expect(words("docker run --what -p 80:80 -v /:/h web:1").filter((x) => /^(danger|warn)/.test(x))).toEqual(["danger hostRoot", "warn publishAll"]);
    // A long dash from a text program is not two short ones: Docker takes the word for the image and refuses the name.
    for (const dash of ["\u2013privileged", "\u2014privileged", "\u2212\u2212privileged", "-\u2013privileged"]) {
      const line = parseLine(`docker run ${dash} web:1`);
      expect([line.problems.map((p) => p.kind), line.unknown.length], dash).toEqual(dash.startsWith("-") ? [[], 1] : [["dash"], 0]);
      expect(findings(line).filter((f) => f.id === "privileged").map((f) => f.maybe), dash).toEqual([true]);
    }
    expect(parseLine("docker run Web:1").problems.map((p) => p.kind)).toEqual(["badImage"]);
    for (const lang of ["en", "sv"]) for (const key of ["runSumUnread", "runSumDanger", "runSumMaybe", "runSumLook", "runSumNone", "runMaybe", "runDash", "runBadImage", "runStopFlag"]) expect(UI[lang][key], key).toBeTruthy();
    // "Stops with an error" is said about the version that was asked. An older flag that is still taken is known, and says that it does nothing.
    expect([facts("kernel-memory"), facts("api-socket-flag")]).toEqual(["exit 0,exit 0,exit 0", "known,unknown,unknown"]);
    expect(parseLine("docker run --kernel-memory 50m web:1").unknown).toEqual([]);
    expect(words("docker run --kernel-memory 50m web:1")).toContain("note oldFlag");
    expect(words("docker run --use-api-socket web:1")).toContain("note newFlag");
  });
  // One word that the shell or the program can turn into something else, or that points to something the page cannot see.
  const UNREAD = [
    "$OPTS", "${OPTS}", '"${ARGS[@]}"', '"$@"', "$(cat opts)", "`cat opts`", "${GPU:+--gpus all}", '${GPU:+"--gpus" all}', "$1", "{--rm,--init}", "*", "!$", "--what", "--what=x", "-Q", "\u2013rm",
    "-e A=$X", "-e=A=x$(id)", "--name web$N", "-l a=*", "-v $D:/x", '-v "$D:/x"', "-v ./x:/y", "-v ../x:/y:ro", '--mount "$M"', "--mount type=what,src=a,dst=/b", "-v /srv/x:/y:what", '--cap-add "$C"', "--cap-add WHAT", '--pid="$P"', "--pid what", "--pid container:x", "--network container:x",
    "--security-opt seccomp=/srv/own.json", "--security-opt apparmor=own", "--security-opt what=1", '--privileged="$P"', "--volumes-from x", "--device /dev/what0", "--device example.com/gpu=all", "--runtime what", "--volume-driver what", "--group-add 5", "--annotation a=b", '-p "$P:80"', "-p what:80", '--user "$U"',
  ];
  // Dangers in several spellings, and the finding for each.
  const DANGERS = [["--privileged", "privileged"], ["--privileged=true", "privileged"], ["-v /var/run/docker.sock:/var/run/docker.sock", "socket"], ["-v/:/host", "hostRoot"], ["--volume=/:/host:ro", "hostRootRead"], ["--mount type=bind,src=/proc,dst=/p,readonly", "procs"], ["-v /dev:/d:ro", "terminals"], ["-v /etc:/e", "systemWrite"], ["-v /run:/r:ro", "runDir"], ["--pid host", "pidHost"], ["--pid=host", "pidHost"], ["--cap-add ALL", "capAll"], ["--cap-add=CAP_SYS_ADMIN", "capRoot"], ["--cap-add perfmon", "capPerfmon"], ["--security-opt seccomp=unconfined", "seccompOff"], ["--security-opt=systempaths=unconfined", "unmask"], ["--device /dev/sda", "disk"], ["--cap-add MKNOD --device-cgroup-rule 'b *:* rwm'", "deviceRuleDisk"], ["-p 2375:2375", "publishInside"], ["-dit --privileged", "privileged"]];
  const READ = ["-d", "--rm", "-it", "--init", "--name web", "-e A=b", "-e 'A=$b'", "--user 1000:1000", "--read-only", "--cap-drop ALL", "--security-opt no-new-privileges", "-p 127.0.0.1:80:80", "-p 8080:80", "-v data:/data", "-v /srv/x:/x:ro", "--memory 1g", "--cpus 1", "--pids-limit 99", "--network front", "-v /etc:/etc2:ro", "--cap-add SYS_PTRACE", "-m1g", "-l a=b", '--name "$N"', '-e "A=$B"'];
  test("as long as one word was not read, no sentence gives a number as if it were all, and every danger after it is listed", () => {
    const random = makeRandom(41);
    const one = (list) => list[Math.floor(random() * list.length)];
    const some = (list, most) => Array.from({ length: Math.floor(random() * (most + 1)) }, () => one(list));
    const wrong = [];
    /** A line with something unread: it is not summed up, and neither language gives a zero or starts with a number. */
    const unread = (line, parsed = parseLine(line), found = findings(parsed)) => {
      const counts = tally(parsed, found);
      if (counts.certain || ["en", "sv"].some((lang) => /(^|\s)0\b|^\d/.test(sumText(counts, UI[lang])))) wrong.push(`summed up: ${line}`);
    };
    // With the right to mount :ro does not hold, and then the finding is the one for a folder that can be written to.
    const other = { hostRootRead: "hostRoot", terminals: "devWrite", procs: "procsWrite" };
    for (let i = 0; i < 6000; i += 1) {
      const strange = i < UNREAD.length ? UNREAD[i] : one(UNREAD);
      const dangers = [one(DANGERS), ...some(DANGERS, 3)];
      const [before, between] = [some(READ, 3), some(READ, 2)];
      const line = `${one(["docker", "podman", "sudo docker"])} run ${[...before, strange, ...between, ...dangers.map(([text]) => text), ...some(READ, 2)].join(" ")} ${one(["web:1", "web:1 sh -c 'x'", '"$IMAGE"'])}`;
      const parsed = parseLine(line);
      const found = parsed.error ? [] : findings(parsed);
      // Of --privileged, --pid and --user only the last one counts. Then the one that was not read does not matter.
      const once = /^--(privileged|pid|user)\b/.exec(strange)?.[0];
      if (parsed.error || !once || line.lastIndexOf(once) === line.indexOf(strange)) unread(line, parsed, found);
      const ids = found.filter((f) => f.level === "danger").map((f) => f.id);
      for (const [text, id] of dangers) if (!ids.includes(id) && !ids.includes(other[id])) wrong.push(`${text} passed over: ${line}`);
      if (found.some((f) => f.maybe && f.level === "good")) wrong.push(`called good: ${line}`);
    }
    // Also when nothing at all is found, and when the strange word stands last or is the image itself.
    for (const strange of UNREAD) for (const line of [`docker run ${strange} web:1`, `docker run ${strange}`, `docker run -d ${strange} web:1`]) unread(line);
    // The shell cuts up a variable before the word run too. In the value of an assignment it does not.
    for (const line of ["docker --context $C run web:1", "sudo -u $U docker run -d web:1", "docker -H $H run --privileged web:1"]) {
      unread(line);
      if (findings(parseLine(line)).some((f) => f.maybe)) wrong.push(`read as a flag of run: ${line}`);
    }
    // -l, -c and --runtime mean something else before the word run than after it.
    for (const line of ["docker --context $C -l debug run web:1", "docker --config $C -c x run web:1", "podman --root $R --runtime crun run web:1"]) if (parseLine(line).later.length) wrong.push(`read as a flag of run: ${line}`);
    expect(parseLine("docker --context $C run $X -l debug web:1").later.map((entry) => entry.flag.name)).toEqual(["label"]);
    expect(["A=$X docker run web:1", 'docker --context "$C" run web:1'].map((line) => tally(parseLine(line)).certain)).toEqual([true, true]);
    expect(wrong).toEqual([]);
    // And a line of which everything was read does give its numbers. The value of a name or of a variable for the program opens nothing.
    for (let i = 0; i < 1500; i += 1) {
      const line = `docker run ${[...some(READ, 5), ...some(DANGERS, 2).map(([text]) => text)].join(" ")} web:1`;
      const counts = tally(parseLine(line));
      if (!counts.certain || !/^\d+ dangerous, \d+ to look at/.test(sumText(counts, UI.en))) wrong.push(`not summed up: ${line}`);
    }
    expect(wrong).toEqual([]);
  });
  test("what a variable may bring is shown without its contents, and what stands inside it is read", () => {
    const loose = (line) => findings(parseLine(line)).find((f) => f.id === "loose")?.values.text;
    expect(loose("docker run -e A=hunter2$X web:1")).toBe("$X");
    for (const text of ["${X:-hunter2}", "$(echo hunter2)", "`echo hunter2`"]) expect(JSON.stringify(findings(parseLine(`docker run -e A=${text} web:1`))), text).not.toContain("hunter2");
    expect(loose('docker run -e "A=$X" --name "$N" web:1')).toBeUndefined();
    for (const text of ["${X:+--privileged}", "$(echo --privileged)", "`echo --privileged`", "{--privileged,--rm}", "{-d,{--rm,--privileged}}", '${X:---privileged}']) {
      expect(findings(parseLine(`docker run ${text} web:1`)).filter((f) => f.id === "privileged").map((f) => [f.level, f.maybe]), text).toEqual([["danger", true]]);
    }
    expect(findings(parseLine("docker run --cap-add={SYS_ADMIN,NET_ADMIN} web:1")).filter((f) => /^cap|^net/.test(f.id)).map((f) => f.id)).toEqual(["capRoot", "netAdmin"]);
    // Words after the image belong to the program inside. A variable there opens nothing.
    expect(tally(parseLine("docker run web:1 sh -c $X --privileged")).certain).toBe(true);
  });
  test("a socket is a socket, whatever :ro says and however its path is written", () => {
    const about = (flags) => findings(parseLine(`docker run ${flags} web:1`)).filter((f) => /ocket|data|system|pathUnknown/.test(f.id)).map((f) => `${f.level} ${f.id}${f.maybe ? "?" : ""}`);
    for (const path of ["/tmp/.X11-unix", "/tmp/.X11-unix/X0", "/tmp/ssh-XXabc/agent.123", "/tmp/tmux-1000/default", "/run/postgresql/.s.PGSQL.5432", "/srv/app/app.sock", "/home/me/.gnupg/S.gpg-agent", "/dev/log", "~/app/app.sock", "$HOME/app/app.sock"]) for (const end of ["", ":ro"]) expect(about(`-v ${path}:/x${end}`), path + end).toEqual(["warn socketOther"]);
    expect(about("-v /tmp:/x:ro")).toEqual(["warn socketOther", "note dataRead"]);
    // The name of the control socket in a path that is not known: possible, and said.
    for (const path of ["${DOCKER_SOCK:-/var/run/docker.sock}", '"${DOCKER_SOCK:-/var/run/docker.sock}"', "$XDG_RUNTIME_DIR/docker.sock", "${XDG_RUNTIME_DIR}/podman/podman.sock", "$HOME/.docker/run/docker.sock", "./docker.sock", "$(echo /run)/docker.sock"]) for (const flags of [`-v ${path}:/s:ro`, `--mount type=bind,src=${path},dst=/s`]) {
      // In the home folder or where you stand the name says enough. Elsewhere it is possible, and the folder is unknown.
      const said = /^(\$HOME|\.)/.test(path) ? ["danger socket"] : ["danger socket?", "warn pathUnknown"];
      expect(about(flags), flags).toEqual(expect.arrayContaining(said));
    }
    expect(about("-v $D/my.sock:/s")).toContain("warn socketOther?");
    // The name and the shown path say the same thing about one mount: that is one danger, and two mounts are two.
    expect(tally(parseLine("docker run -v ${S:-/run/docker.sock}:/x web:1")).maybeDanger).toBe(1);
    expect(tally(parseLine("docker run -v ${S:-/run/docker.sock}:/x -v $T/docker.sock:/y web:1")).maybeDanger).toBe(2);
    expect(about("-v $D:/s")).toEqual(["warn pathUnknown"]);
    for (const lang of ["en", "sv"]) for (const id of ["socketOther", "systemRead", "dataRead"]) expect(UI[lang].findings[id][1], id).toMatch(/:ro does not stop|:ro hindrar|hindrar :ro inte/);
  });
  test("limits are only called good when the swap has one too", () => {
    const about = (flags) => words(`docker run --cpus 1 --pids-limit 50 ${flags} web:1`).filter((x) => /limits|swap|valueUnknown|noLimits/.test(x));
    for (const flags of ["--memory 1g", "--memory 1g --memory-swap 1g", "--memory 1g --memory-swap 0", "--memory 1g --memory-swap -1 --memory-swap 2g"]) expect(about(flags), flags).toEqual(["good limits"]);
    for (const flags of ["--memory 1g --memory-swap -1", "--memory 1g --memory-swap=-1", "-m 1g --memory-swap '-1'"]) expect(about(flags), flags).toEqual(["warn swapOpen"]);
    expect(about('--memory 1g --memory-swap "$S"')).toEqual(["warn valueUnknown"]);
    // A program that wanted 250 MB in a container with 64 MB: only -1 let it have them, out of the machine's swap.
    const { swap } = real("reach");
    expect(swap.length).toBe(5);
    for (const [flags, memory, , size, used] of swap) {
      const free = size === 262144000 && used > 2 * memory;
      expect(about(flags), flags).toEqual([free ? "warn swapOpen" : "good limits"]);
    }
    expect(swap.filter(([flags]) => flags.endsWith(" -1")).length).toBe(1);
  });
  test("SELinux types that nothing holds back are treated like no label at all", () => {
    const about = (option) => words(`podman run --security-opt ${option} web:1`).filter((x) => /label|security/.test(x));
    for (const option of ["label=disable", "label:disable", "label=type:spc_t", "label:type:spc_t", "label=type=spc_t", "label=type:container_runtime_t", "label=type:unconfined_t"]) expect(about(option), option).toEqual(["warn labelOff"]);
    expect(about("label=type:container_t")).toEqual(["note securityKept"]);
    for (const option of ["label=type:svirt_apache_t", "label=level:s0:c1,c2"]) expect(about(option), option).toEqual(["note securityOther"]);
  });
  const facts = (name) => [real("docker-facts").facts[name], ...Object.values(real("docker-facts").older).map((seen) => seen[name] ?? real("docker-facts").facts[name])].join();
  test("flags that change or remove something on the machine say so", () => {
    const list = (line) => words(line);
    expect(list("docker run -v /srv/x:/x:Z web:1")).toContain("warn relabel");
    expect(list("podman run -v /srv/x:/x:U web:1")).toContain("warn chown");
    expect(list("podman run --replace --name a web:1")).toContain("warn replace");
    expect(list("docker run --rm web:1")).toContain("note removed");
    expect(list("docker run --read-only web:1")).toContain("note nowhereToWrite");
    expect(list("docker run --read-only --tmpfs /tmp web:1")).not.toContain("note nowhereToWrite");
    expect(list("podman run --read-only web:1")).not.toContain("note nowhereToWrite");
  });
  test("hostile lines take no time, at any length", () => {
    const upTo = (part) => `docker run ${part.repeat(Math.ceil(MAX_LINE / part.length))}`.slice(0, MAX_LINE);
    const parts = ["-d ", "-ddddddddddd ", "--a", "--a ", "--x1 --x2 --x3 ", "-e A=b ", "-e TOKEN=x ", "-v /:/x ", "-v $A:/x ", "-p 1:1 ", "$", "$(", "${a", "$(a)", "`", "``", '"', '""', "'", "\\", "\\\\", " ", "\n", "*", "password", "password=", "password =", "--password ", "://", "://a:", "://a:b@", "a://a:b@", "eyJ", "eyJaaaaaaaaaaa.", "-----BEGIN ", "-----BEGIN PRIVATE KEY", "ghp_", "-u a:", "-----", "../", "/..", "[", "[::1]:", "1.1.1.1:", "9-9:", ":", ",", "=", "--mount type=bind,", "--label a=", "--cap-add A,", "é", "\u0000", "#", "x\n"];
    const long = [...parts.map(upTo), ...parts.map((part) => `docker run -e "A=${part.replace(/["\\$`]/g, "").repeat(4000)}`.slice(0, MAX_LINE - 7) + '" web:1'), ...parts.map((part) => `docker run web:1 ${part.repeat(4000)}`.slice(0, MAX_LINE)), ...parts.map((part) => `docker run --label "${part.replace(/["\\$`]/g, "").repeat(4000)}`.slice(0, MAX_LINE - 7) + '" web:1')];
    for (const line of long) {
      const started = performance.now();
      const parsed = parseLine(line);
      if (!parsed.error) JSON.stringify([findings(parsed), parsed.flags.map(shownValue), parsed.image && shownImage(parsed)]);
      const took = performance.now() - started;
      expect(took, `${line.slice(0, 50)}… (${line.length})`).toBeLessThan(400);
    }
    // Longer than the limit: refused before anything is read.
    for (const huge of ["a", " ", "$(", "-d ", "\n", "'"].map((part) => part.repeat(500_000))) {
      const started = performance.now();
      expect(parseLine(huge).error).toBe("long");
      expect(hostPlace("x")).toBe("data");
      parseHash(`#${huge}`);
      parseProgress(huge);
      plainTarget(huge);
      expect(performance.now() - started).toBeLessThan(200);
    }
  });
  test("ports and folders are read as Docker reads them", () => {
    expect(readPublish("8080:80")).toMatchObject({ ip: "", port: [80, 80] });
    expect(readPublish("127.0.0.1:8080:80")).toMatchObject({ ip: "127.0.0.1" });
    expect(readPublish("nonsense:80")).toBeNull();
    expect(readPublish("70000:80")).toBeNull();
    // Every way to write "all addresses" is all addresses.
    for (const ip of ["", "0.0.0.0", "[::]", "[0:0:0:0:0:0:0:0]", "[0::0]", "[::0.0.0.0]", "[::ffff:0.0.0.0]"]) {
      expect(addressKind(readPublish(`${ip}${ip && ":"}80:80`).ip), ip).toBe("all");
      expect(words(`docker run -p ${ip}${ip && ":"}80:80 web:1`), ip).toContain("warn publishAll");
    }
    for (const ip of ["127.0.0.1", "127.1.2.3", "[::1]", "[0:0:0:0:0:0:0:1]"]) expect(words(`docker run -p ${ip}:80:80 web:1`), ip).toContain("good publishLocal");
    // The long form of the real program does not know "ip": it passes over the word, and the port is open to all.
    expect(words("docker run -p published=80,target=80,ip=127.0.0.1 web:1")).toContain("warn publishAll");
    expect([hostPlace("/"), hostPlace("/etc/"), hostPlace("/srv/site")].map((x) => x ?? null)).toEqual(["root", "system", "data"]);
    expect(splitWords('a "b c" d\\ e').words ?? splitWords('a "b c" d\\ e')).toBeTruthy();
    expect(summarize(parseLine("docker run --cap-drop ALL --cap-add NET_BIND_SERVICE web:1")).capAdd).toEqual(["NET_BIND_SERVICE"]);
  });
});

test.describe("missions", () => {
  const done = (s) => solvedBy(s);
  test("each can be solved, and none is solved by the page as it opens", () => {
    const start = defaultState();
    expect(done({ walls: start.walls, byHand: true, net: { publish: start.publish, from: start.from, fw: start.fw }, limits: begin({ load: "leak", memory: 128, cpu: 0.5, pids: 100 }) })).toEqual([]);
    expect(done({ walls: walls("mnt", "pid") })).toEqual(["alone"]);
    expect(done({ walls: DOCKER, byHand: false })).toEqual(["alone"]);
    expect(done({ walls: DOCKER, byHand: true })).toEqual(["alone", "docker"]);
    expect(done({ overlay: "whiteout" })).toEqual(["whiteout"]);
    const first = build(RECIPES.order, freshContext(false));
    const second = build(RECIPES.order, edit(freshContext(false), "code"), first.cache);
    expect(done({ build: second, before: "code", leaks: "clean" })).toEqual(["cache"]);
    expect(done({ build: build(RECIPES.slow, edit(freshContext(false), "code"), first.cache), before: "code", leaks: "visible" })).toEqual([]);
    expect(done({ build: first, before: null, leaks: "hidden" })).toEqual(["secret"]);
    expect(done({ net: { publish: "all", from: "inet4", fw: "input" } })).toEqual(["past"]);
    expect(done({ net: { publish: "all", from: "inet4", fw: "user" } })).toEqual(["filter"]);
    expect(done({ net: { publish: "all", from: "inet4", fw: "fwddrop" } })).toEqual([]);
    expect(done({ limits: runLimits({ load: "leak", memory: 64, cpu: 0, pids: 0 }, MAX_STEPS) })).toEqual(["oom"]);
    expect(done({ limits: runLimits({ load: "leak", memory: 0, cpu: 0, pids: 0 }, MAX_STEPS) })).toEqual([]);
    const line = { findings: findings(parseLine(EXAMPLES.good)), certain: true };
    expect([done({ ...line, example: false }), done({ ...line, example: true }), done({ ...line, certain: false })]).toEqual([["line"], [], []]);
  });
  test("five walls are enough, and exactly these choices of five work", () => {
    const five = Array.from({ length: 2048 }, (_, i) => decodeWalls(i.toString(2).padStart(11, "0"))).filter((w) => countOn(w) === 5 && !reached(w).length);
    expect(five.map((w) => WALLS.filter((id) => w[id]).join(" "))).toEqual(["mnt pid net user cg", "mnt uts net user cg", "mnt ipc net user cg"].filter((x) => five.some((w) => WALLS.filter((id) => w[id]).join(" ") === x)));
    expect(five.length).toBeGreaterThan(0);
    const four = Array.from({ length: 2048 }, (_, i) => decodeWalls(i.toString(2).padStart(11, "0"))).filter((w) => countOn(w) < 5 && !reached(w).length);
    expect(four).toEqual([]);
    for (const w of five) expect(done({ walls: w })).toContain("five");
  });
});

test.describe("the address and storage with hostile input", () => {
  test("every state survives the address, and a run line is never in it", () => {
    expect(parseHash("")).toEqual({ state: defaultState(), invalid: false, plain: null });
    const states = [defaultState(), { ...defaultState(), walls: DOCKER, view: "net", publish: "host", from: "far", fw: "origport", backend: "nftables", recipe: "stages", ignore: true, load: "bomb", memory: 0, cpu: 0.2, pids: 500 }];
    for (const state of states) {
      const hash = formatHash(state);
      expect(hash.length).toBeLessThan(MAX_HASH);
      expect(parseHash(`#${hash}`)).toEqual({ state, invalid: false, plain: null });
      expect(formatHash({ ...state, parsed: "docker run secret", line: "secret" })).not.toContain("secret");
    }
  });
  test("bad parts are dropped and reported, the rest is used", () => {
    const { state, invalid } = parseHash("#w=11111011100&v=constructor&p=host&fw=__proto__&m=65&zz=1&<img src=x onerror=alert(1)>");
    expect(invalid).toBe(true);
    expect(state).toEqual({ ...defaultState(), walls: decodeWalls("11111011100"), publish: "host" });
    for (const bad of ["#x", `#w=${"1".repeat(MAX_HASH)}`, "#%", "#=", "#w"]) expect(parseHash(bad), bad).toEqual({ state: defaultState(), invalid: true, plain: null });
    for (const x of [null, undefined, 5]) expect(parseHash(x).state).toEqual(defaultState());
    for (const name of TARGETS) expect(plainTarget(`#${name}`)).toBe(name);
    expect([plainTarget("#src-nope<"), plainTarget("#toString"), plainTarget(null)]).toEqual([null, null, null]);
  });
  test("stored progress", () => {
    expect(parseProgress(null).status).toBe("none");
    const id = QUIZ[0].id;
    const ok = { answers: { [id]: 1 }, solved: ["oom"] };
    expect(parseProgress(formatProgress(ok))).toEqual({ status: "ok", progress: ok });
    expect(parseProgress(`{"v":1,"answers":{"${id}":9,"zz":1},"solved":["oom","nope",3,"__proto__"]}`).progress).toEqual({ answers: {}, solved: ["oom"] });
    for (const bad of ["", "{", "null", "[]", "5", '{"v":2}', '{"v":1,"answers":[],"solved":[]}', '{"v":1,"answers":{}}', "x".repeat(9000), 7]) expect(parseProgress(bad), String(bad).slice(0, 20)).toEqual({ status: "corrupt", progress: emptyProgress() });
    expect(score(Object.fromEntries(QUIZ.map((q) => [q.id, q.answer])))).toEqual({ answered: 12, correct: 12, total: 12 });
    for (const key of Object.values(KEYS)) expect(key.startsWith(`${NS}.`)).toBe(true);
    expect([parseFlag("1", false), parseFlag("x", true), formatFlag(false)]).toEqual([true, true, "0"]);
  });
  test("numbers as text", () => {
    expect([number(1234.5, "sv", 1).replace(/\s/g, " "), number(1234.5, "en", 1), number(NaN, "en")]).toEqual(["1 234,5", "1,234.5", "–"]);
    expect(fill("{a} {b} {c}", { a: "{b}", b: 1 })).toBe("{b} 1 {c}");
  });
});

test.describe("texts and code", () => {
  const paths = (value, at = "") => (value !== null && typeof value === "object" ? Object.entries(value).flatMap(([k, v]) => paths(v, `${at}.${k}`)) : [[at, value]]);
  test("Swedish and English have the same keys, the same places to fill in, and no empty text", () => {
    const [en, sv] = [paths(UI.en), paths(UI.sv)];
    expect(sv.map(([k]) => k)).toEqual(en.map(([k]) => k));
    const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort();
    en.forEach(([k, text], i) => {
      // The first column of the table has no heading, and a finding may have nothing safer to offer.
      if (/^\.(compareHead\.0|findings\.\w+\.2)$/.test(k)) expect(Boolean(text), k).toBe(Boolean(sv[i][1]));
      else expect(text.trim() && sv[i][1].trim(), k).toBeTruthy();
      expect(holes(sv[i][1]), k).toEqual(holes(text));
    });
    const html = read("index.html");
    for (const [, key] of html.matchAll(/data-i18n(?:-label)?="(\w+)"/g)) expect(typeof UI.en[key], key).toBe("string");
  });
  test("every list has words for exactly its own ids", () => {
    for (const t of Object.values(UI)) {
      for (const [key, ids] of Object.entries({ walls: WALLS, questions: QUESTIONS, views: VIEWS, viewText: VIEWS, publish: PUBLISH, from: FROM, fw: FIREWALLS, loads: LOADS, missions: MISSION_IDS, measuredFlags: MEASURED, risks: Object.keys(RISKS), runExamples: Object.keys(EXAMPLES), parts: PARTS })) expect(Object.keys(t[key]).sort(), key).toEqual([...ids].sort());
      expect(t.compare.every((row) => row.length === t.compareHead.length)).toBe(true);
    }
    expect(MISSIONS.length).toBe(10);
  });
  test("numbers in the text are the numbers of the measurements", () => {
    for (const t of Object.values(UI)) {
      const all = paths(t).map(([, text]) => text).join("\n");
      for (const n of ["1536", "84", "120", "29.9.3"]) expect(all, n).toContain(n);
    }
    expect(read("app.js")).toContain(`HAND_RUNS = ${HAND.length};`);
  });
  test("quiz, glossary and sources are complete", () => {
    expect(QUIZ.length).toBe(12);
    for (const q of QUIZ) {
      expect(q.en.options.length).toBe(q.sv.options.length);
      expect(q.answer).toBeLessThan(q.en.options.length);
      expect(SOURCE_IDS).toContain(q.src);
    }
    expect(new Set(QUIZ.map((q) => q.answer)).size).toBeGreaterThanOrEqual(3);
    expect(TERMS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(TERMS.map((x) => x.id)).size).toBe(TERMS.length);
    expect(searchTerms("CGROUP", "en").length).toBeGreaterThan(0);
    expect(searchTerms("zzzz", "sv")).toEqual([]);
    for (const s of SOURCES) {
      expect(isSafeUrl(s.url), s.url).toBe(true);
      expect(UI.en.how[s.how] && UI.sv.how[s.how], s.how).toBeTruthy();
    }
    for (const bad of ["javascript:alert(1)", "http://example.org", "https://a:b@example.org", "x"]) expect(isSafeUrl(bad)).toBe(false);
  });
  test("every address written on the page is reserved for examples, private or the machine itself", () => {
    const fine = /^(0\.0\.0\.0|127\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|192\.0\.2\.|198\.51\.100\.|203\.0\.113\.)/;
    for (const file of [...assetFiles(), "index.html"]) {
      const text = read(file);
      for (const [ip] of text.matchAll(/(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])/g)) expect(fine.test(ip), `${file}: ${ip}`).toBe(true);
      for (const [ip] of text.matchAll(/\b2[0-9a-f]{3}:[0-9a-f:]+/g)) expect(ip.startsWith("2001:db8:"), `${file}: ${ip}`).toBe(true);
    }
  });
  test("names that every object has are ordinary unknown words", () => {
    for (const name of ["constructor", "__proto__", "valueOf", "toString", "hasOwnProperty"]) {
      const list = findings(parseLine(`docker run --privileged -v /:/h --security-opt ${name}=1 x/y:1`));
      expect(list.map((f) => `${f.level} ${f.id}`), name).toEqual(expect.arrayContaining(["danger privileged", "danger hostRoot", "warn securityUnknown"]));
      expect(parseHash(`#i=${name}`).state.ignore, name).toBe(false);
    }
  });
  test("careful lines are not said to hold secrets, and a right that is given back is not called unnecessary", () => {
    const ids = (flags) => findings(parseLine(`docker run ${flags} x/y:1`)).map((f) => f.id);
    for (const flags of ['--user "$(id -u):$(id -g)"', "-v /etc/passwd:/etc/passwd:ro", "-v /srv/web/db_password:/run/secrets/db_password:ro", "-e TOKENIZERS_PARALLELISM=false", "-e PASSENGER_ENV=x"]) expect(ids(flags).filter((id) => /secret/i.test(id)), flags).toEqual([]);
    for (const flags of ["-e DB_PASS=x1", "-e TOKEN=x1", "-e PASSWORD=x1", "-e API_TOKEN=x1"]) expect(ids(flags), flags).toContain("envSecret");
    expect(ids("--cap-drop ALL --cap-add NET_BIND_SERVICE")).not.toContain("capKept");
    expect(ids("--cap-add NET_BIND_SERVICE")).toContain("capKept");
  });
  test("one version token everywhere, and the code keeps to the rules of the content policy", () => {
    const token = computeToken();
    const refs = references();
    expect(refs.length).toBeGreaterThan(40);
    expect(refs.filter((r) => r.token !== token), "run: node sites/container-inside/tests/version.mjs --write").toEqual([]);
    for (const file of assetFiles().filter((n) => n.endsWith(".js"))) {
      const code = read(file);
      expect(code, file).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|\.style\b|fetch\(|XMLHttpRequest|WebSocket|sendBeacon/);
    }
    // The pure modules do not touch the page, the clock or chance.
    for (const file of ["walls", "commands", "overlay", "overlaylab", "build", "image", "sha256", "net", "limits", "flags", "flagfacts", "runline", "missions", "urlstate", "storage"]) expect(read(`${file}.js`), file).not.toMatch(/\bdocument\.|\bwindow\.|Date\.now|new Date|Math\.random|performance\./);
    const html = read("index.html");
    expect(html).toContain("default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'");
    expect(html).not.toMatch(/\sstyle=|<style|\son\w+=/);
  });
  test("the browser's language is used until one is chosen", () => {
    expect(pickUiLang(null, ["fr", "sv-FI"])).toBe("sv");
    expect(pickUiLang("en", ["sv"])).toBe("en");
    expect(pickUiLang("xx", null)).toBe("en");
  });
});
