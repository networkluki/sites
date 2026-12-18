#!/usr/bin/env node
// Runs every snippet with the language's real toolchain and compares what it prints with the
// expected output stored next to it. Not part of the Playwright suite (CI has none of these
// toolchains); run it by hand after changing a snippet:
//
//   node sites/code-snippets/tests/verify-snippets.mjs --tmp DIR [--tools DIR] [--lang a,b]
//        [--topic a,b] [--jobs N] [--write]
//
//   --tmp DIR    every snippet runs in a fresh folder under DIR (required; never the repository)
//   --tools DIR  optional extra toolchains and libraries, laid out as:
//                  DIR/kotlin/kotlinc/bin/kotlinc     Kotlin compiler (or kotlinc on PATH)
//                  DIR/jars/*.jar                     Gson (+ error_prone_annotations), kotlinx-serialization
//                                                     (core and json),
//                                                     kotlinx-coroutines-core-jvm
//                  DIR/include/nlohmann/json.hpp      nlohmann/json for the C++ JSON snippet
//                  DIR/rsdeps/                        a Cargo project with the crates the Rust
//                                                     snippets need (Cargo.toml and Cargo.lock)
//                  DIR/tsenv/node_modules/@types/node type definitions for the TypeScript check
//   --write      record the snippets that ran and matched in data/verified.json; the page marks
//                only those as verified, and only while their code and output are unchanged
//
// Every compile step treats warnings as errors (javac: all lint warnings except "serial"), and a
// run must not write to standard error
// unless the snippet says "stderr: allowed". C and C++ are built and run with both GCC and Clang,
// with the address and undefined-behaviour sanitizers.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildIndex, parseSnippetFile, snippetHash } from "../data.js";
import { LANGUAGE_IDS } from "../languages.js";
import { DATA_FILES } from "../topics.js";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const COMPILE_TIMEOUT = 180_000;
const RUN_TIMEOUT = 20_000;

// --- Arguments -----------------------------------------------------------------------------------

function parseArgs(argv) {
  const opts = { tmp: null, tools: null, langs: null, topics: null, jobs: 4, write: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === "--tmp") opts.tmp = path.resolve(next());
    else if (a === "--tools") opts.tools = path.resolve(next());
    else if (a === "--lang") opts.langs = next().split(",");
    else if (a === "--topic") opts.topics = next().split(",");
    else if (a === "--jobs") opts.jobs = Math.max(1, Number(next()) || 1);
    else if (a === "--write") opts.write = true;
    else throw new Error(`unknown argument ${a}`);
  }
  if (!opts.tmp) throw new Error("--tmp DIR is required (snippets never run inside the repository)");
  if (opts.tmp.startsWith(path.resolve(SITE, "..", ".."))) throw new Error("--tmp must be outside the repository");
  return opts;
}

// --- Process helpers -----------------------------------------------------------------------------

const has = (cmd) => spawnSync("sh", ["-c", `command -v ${cmd}`], { encoding: "utf8" }).status === 0;

function version(cmd, args, pick = (s) => s) {
  const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 60_000, env: ENV });
  const text = `${r.stdout ?? ""}${r.stderr ?? ""}`.split("\n").filter((l) => !/^Picked up /.test(l)).join("\n").trim();
  return r.status === 0 ? pick(text).split("\n")[0].trim() : null;
}

/** Runs a command; resolves { code, stdout, stderr, timedOut }. Never uses a shell. */
function run(cmd, args, { cwd, input = "", timeout = RUN_TIMEOUT, env = ENV }) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, env, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeout);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: `${stderr}${error.message}`, timedOut });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

// Lines the JVM prints to standard error because of this machine's settings, not the snippet.
const cleanStderr = (text) =>
  text
    .split("\n")
    .filter((l) => !/^Picked up (JAVA_TOOL_OPTIONS|_JAVA_OPTIONS)/.test(l))
    .join("\n")
    .trim();

const filesIn = (dir, ext) => {
  const out = [];
  const walk = (rel) => {
    for (const ent of readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${ent.name}` : ent.name;
      if (ent.isDirectory()) walk(r);
      else if (ent.name.endsWith(ext)) out.push(r);
    }
  };
  walk("");
  return out.sort();
};

// --- Environment ---------------------------------------------------------------------------------

let ENV = { ...process.env };
let TOOLS = null;

function setupEnv(opts) {
  const cache = path.join(opts.tmp, "cache");
  mkdirSync(cache, { recursive: true });
  ENV = {
    ...process.env,
    GOCACHE: path.join(cache, "go-build"),
    GOTOOLCHAIN: "local",
    GOFLAGS: "",
    CARGO_TARGET_DIR: path.join(cache, "cargo-target"),
    DOTNET_CLI_TELEMETRY_OPTOUT: "1",
    DOTNET_NOLOGO: "1",
    DOTNET_SKIP_FIRST_TIME_EXPERIENCE: "1",
    PYTHONDONTWRITEBYTECODE: "1",
    NO_COLOR: "1",
    LC_ALL: "C.UTF-8",
    LANG: "C.UTF-8",
    TZ: "UTC",
  };
  TOOLS = opts.tools;
}

const tool = (...parts) => (TOOLS ? path.join(TOOLS, ...parts) : null);
const jar = (prefix) => {
  const dir = tool("jars");
  if (!dir || !existsSync(dir)) return null;
  const hit = readdirSync(dir).find((f) => f.startsWith(prefix) && f.endsWith(".jar"));
  return hit ? path.join(dir, hit) : null;
};
const kotlinc = () => {
  const local = tool("kotlin", "kotlinc", "bin", "kotlinc");
  if (local && existsSync(local)) return local;
  return has("kotlinc") ? "kotlinc" : null;
};

// --- Runners -------------------------------------------------------------------------------------
// Each runner: { available() -> version string or null, steps(snippet, dir) -> [{ cmd, args, run? }] }.
// The last step (or the ones marked run: true) gets the snippet's arguments and standard input.

/** "gcc (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0" -> "GCC 13.3.0"; "Ubuntu clang version 18.1.3 (1ubuntu1)" -> "Clang 18.1.3". */
const ccName = (t) => {
  const v = /(\d+\.\d+\.\d+)(?!.*\d+\.\d+\.\d+)/.exec(t.replace(/\(.*?\)/g, ""))?.[1] ?? "";
  return `${/clang/i.test(t) ? "Clang" : "GCC"} ${v}`;
};

const sanitize = ["-fsanitize=address,undefined", "-fno-sanitize-recover=all", "-g"];

function cFamily(compilers, std, ext, extra) {
  return (s, dir) => {
    const sources = filesIn(dir, ext);
    // Third-party headers (nlohmann/json) come from DIR/include and are not held to -Werror.
    const include = s.requires.includes("nlohmann-json") ? ["-isystem", tool("include")] : [];
    const steps = [];
    for (const cc of compilers) {
      const out = `main-${cc.replace(/\W/g, "")}`;
      steps.push({ cmd: cc, args: [`-std=${std}`, "-Wall", "-Wextra", "-Wpedantic", "-Werror", ...sanitize, ...include, ...sources, "-o", out, ...extra] });
    }
    for (const cc of compilers) steps.push({ cmd: `./main-${cc.replace(/\W/g, "")}`, args: s.args, run: true });
    return steps;
  };
}

const RUNNERS = {
  python: {
    available: () => version("python3", ["--version"]),
    steps: (s) => [{ cmd: "python3", args: ["-W", "error", "main.py", ...s.args], run: true }],
  },
  javascript: {
    available: () => (has("node") ? `Node.js ${version("node", ["--version"], (t) => t.replace(/^v/, ""))}` : null),
    steps: (s) => [{ cmd: "node", args: ["--check", "main.mjs"] }, { cmd: "node", args: ["main.mjs", ...s.args], run: true }],
  },
  typescript: {
    available: () => {
      const types = tool("tsenv", "node_modules", "@types", "node");
      if (!has("tsc") || !has("node") || !types || !existsSync(types)) return null;
      return `TypeScript ${version("tsc", ["--version"], (t) => t.replace(/^Version /, ""))} (strict), Node.js ${version("node", ["--version"], (t) => t.replace(/^v/, ""))}`;
    },
    prepare: (s, dir) => {
      writeFileSync(path.join(dir, "package.json"), JSON.stringify({ type: "module" }));
      const config = {
        compilerOptions: {
          strict: true,
          target: "es2022",
          module: "nodenext",
          moduleResolution: "nodenext",
          outDir: "out",
          rootDir: ".",
          typeRoots: [tool("tsenv", "node_modules", "@types")],
          types: ["node"],
          noUnusedLocals: true,
          noUnusedParameters: true,
          noFallthroughCasesInSwitch: true,
          skipLibCheck: true,
        },
        include: ["**/*.ts"],
      };
      writeFileSync(path.join(dir, "tsconfig.json"), JSON.stringify(config));
    },
    steps: (s) => [{ cmd: "tsc", args: ["-p", "."] }, { cmd: "node", args: ["out/main.js", ...s.args], run: true }],
  },
  go: {
    available: () => version("go", ["version"], (t) => t.replace(/^go version go(\S+).*/, "Go $1")),
    steps: (s, dir) => {
      const gofiles = filesIn(dir, ".go");
      const modular = existsSync(path.join(dir, "go.mod"));
      return [
        { cmd: "gofmt", args: ["-l", ...gofiles], expectEmpty: true },
        { cmd: "go", args: ["vet", ...(modular ? ["./..."] : ["main.go"])] },
        { cmd: "go", args: ["build", "-o", "main-bin", ...(modular ? ["."] : ["main.go"])] },
        { cmd: "./main-bin", args: s.args, run: true },
      ];
    },
  },
  rust: {
    available: () => version("rustc", ["--version"], (t) => t.replace(/^rustc (\S+).*/, "Rust $1")),
    prepare: (s, dir) => {
      if (!s.requires.length) return;
      const deps = tool("rsdeps");
      if (!deps || !existsSync(path.join(deps, "Cargo.toml"))) throw new Error("needs --tools DIR with rsdeps/ (a Cargo project with the crates)");
      const toml = readFileSync(path.join(deps, "Cargo.toml"), "utf8").replace(/^name = .*$/m, 'name = "snippet"');
      writeFileSync(path.join(dir, "Cargo.toml"), toml);
      const lock = path.join(deps, "Cargo.lock");
      if (existsSync(lock)) copyFileSync(lock, path.join(dir, "Cargo.lock"));
      mkdirSync(path.join(dir, "src"), { recursive: true });
      for (const f of filesIn(dir, ".rs")) {
        if (f.startsWith("src/")) continue;
        copyFileSync(path.join(dir, f), path.join(dir, "src", f));
        rmSync(path.join(dir, f));
      }
    },
    steps: (s) =>
      s.requires.length
        ? [
            { cmd: "cargo", args: ["build", "--offline", "--quiet"], env: { RUSTFLAGS: "-D warnings" } },
            { cmd: path.join(ENV.CARGO_TARGET_DIR, "debug", "snippet"), args: s.args, run: true },
          ]
        : [
            { cmd: "rustc", args: ["--edition", "2024", "-D", "warnings", "main.rs", "-o", "main-bin"] },
            { cmd: "./main-bin", args: s.args, run: true },
          ],
  },
  c: {
    available: () => (has("gcc") && has("clang") ? `${version("gcc", ["--version"], ccName)} and ${version("clang", ["--version"], ccName)}` : null),
    steps: cFamily(["gcc", "clang"], "c17", ".c", ["-lm", "-pthread"]),
  },
  cpp: {
    available: () => (has("g++") && has("clang++") ? `${version("g++", ["--version"], ccName)} and ${version("clang++", ["--version"], ccName)}` : null),
    steps: cFamily(["g++", "clang++"], "c++20", ".cpp", ["-pthread"]),
  },
  java: {
    available: () => (has("javac") ? version("javac", ["-version"], (t) => t.replace(/^javac (\S+).*/, "Java $1")) : null),
    steps: (s, dir) => {
      // Gson and its one dependency, as Maven or Gradle would put them on the class path.
      const cp = s.requires.includes("gson") ? [jar("gson-"), jar("error_prone_annotations-")].filter(Boolean) : [];
      const sources = filesIn(dir, ".java");
      return [
        { cmd: "javac", args: ["-Xlint:all,-serial", "-Werror", "-d", "out", ...(cp.length ? ["-cp", cp.join(":")] : []), ...sources] },
        { cmd: "java", args: ["-cp", ["out", ...cp].join(":"), "Main", ...s.args], run: true },
      ];
    },
  },
  csharp: {
    available: () => (has("dotnet") ? `.NET SDK ${version("dotnet", ["--version"])}` : null),
    prepare: (s, dir) => {
      // File-based apps read Directory.Build.props: treat every warning as an error.
      writeFileSync(
        path.join(dir, "Directory.Build.props"),
        "<Project><PropertyGroup><TreatWarningsAsErrors>true</TreatWarningsAsErrors><Nullable>enable</Nullable></PropertyGroup></Project>\n",
      );
    },
    steps: (s) => [{ cmd: "dotnet", args: ["build", "main.cs"], timeout: COMPILE_TIMEOUT }, { cmd: "dotnet", args: ["run", "--no-build", "main.cs", "--", ...s.args], run: true, timeout: 60_000 }],
  },
  kotlin: {
    available: () => {
      const k = kotlinc();
      return k ? version(k, ["-version"], (t) => t.replace(/^info: kotlinc-jvm (\S+) \(JRE (\S+?)[+-].*$/m, "Kotlin $1 on Java $2").split("\n")[0]) : null;
    },
    steps: (s, dir) => {
      const k = kotlinc();
      const serial = s.requires.includes("kotlinx-serialization");
      const cp = [
        ...(serial ? [jar("kotlinx-serialization-core-jvm"), jar("kotlinx-serialization-json-jvm")] : []),
        ...(s.requires.includes("kotlinx-coroutines") ? [jar("kotlinx-coroutines-core-jvm")] : []),
      ].filter(Boolean);
      const plugin = serial ? ["-Xplugin=" + path.join(path.dirname(path.dirname(k)), "lib", "kotlinx-serialization-compiler-plugin.jar")] : [];
      return [
        { cmd: k, args: ["-Werror", ...plugin, ...(cp.length ? ["-cp", cp.join(":")] : []), ...filesIn(dir, ".kt"), "-include-runtime", "-d", "main.jar"], timeout: COMPILE_TIMEOUT },
        { cmd: "java", args: ["-cp", ["main.jar", ...cp].join(":"), "MainKt", ...s.args], run: true },
      ];
    },
  },
  swift: {
    available: () => (has("swiftc") ? version("swiftc", ["--version"]) : null),
    steps: (s, dir) => [{ cmd: "swiftc", args: ["-warnings-as-errors", ...filesIn(dir, ".swift"), "-o", "main-bin"], timeout: COMPILE_TIMEOUT }, { cmd: "./main-bin", args: s.args, run: true }],
  },
  php: {
    available: () => version("php", ["--version"], (t) => t.replace(/^PHP (\S+).*/, "PHP $1")),
    steps: (s) => [
      { cmd: "php", args: ["-l", "main.php"] },
      { cmd: "php", args: ["-d", "error_reporting=-1", "-d", "display_errors=stderr", "main.php", ...s.args], run: true },
    ],
  },
  ruby: {
    available: () => version("ruby", ["--version"], (t) => t.replace(/^ruby (\S+).*/, "Ruby $1")),
    steps: (s) => [{ cmd: "ruby", args: ["-w", "main.rb", ...s.args], run: true }],
  },
  bash: {
    available: () => version("bash", ["--version"], (t) => t.replace(/^GNU bash, version (\d+\.\d+\.\d+).*/, "Bash $1")),
    steps: (s) => [{ cmd: "bash", args: ["-n", "main.sh"] }, { cmd: "bash", args: ["main.sh", ...s.args], run: true }],
  },
  lua: {
    available: () => (has("lua5.4") || has("lua") ? version(has("lua5.4") ? "lua5.4" : "lua", ["-v"], (t) => t.replace(/^Lua (\S+).*/, "Lua $1")) : null),
    steps: (s) => [{ cmd: has("lua5.4") ? "lua5.4" : "lua", args: ["main.lua", ...s.args], run: true }],
  },
  sql: {
    available: () => (has("sqlite3") ? `SQLite ${version("sqlite3", ["--version"], (t) => t.split(" ")[0])}` : null),
    steps: () => [{ cmd: "sqlite3", args: ["-batch", "-bail", "-init", "/dev/null", ":memory:"], run: true, stdinFile: "main.sql" }],
  },
};

const MAIN_FILE = {
  python: "main.py",
  javascript: "main.mjs",
  typescript: "main.ts",
  go: "main.go",
  rust: "main.rs",
  c: "main.c",
  cpp: "main.cpp",
  java: "Main.java",
  csharp: "main.cs",
  kotlin: "main.kt",
  swift: "main.swift",
  php: "main.php",
  ruby: "main.rb",
  bash: "main.sh",
  lua: "main.lua",
  sql: "main.sql",
};

// --- Checking one snippet ------------------------------------------------------------------------

const normalise = (text) => text.replace(/\r\n?/g, "\n").replace(/\s+$/, "");

/** Compares the actual output with the expected output (or the per-line patterns in outre). */
export function outputMatches(snippet, actual) {
  const got = normalise(actual);
  if (snippet.outre === null) return got === normalise(snippet.out);
  const lines = got.split("\n");
  const patterns = snippet.outre.split("\n");
  return lines.length === patterns.length && patterns.every((p, i) => new RegExp(`^(?:${p})$`, "u").test(lines[i]));
}

async function verifySnippet(snippet, runner, base) {
  const dir = mkdtempSync(path.join(base, `${snippet.topic}-${snippet.lang}-`));
  try {
    for (const f of snippet.files) {
      mkdirSync(path.dirname(path.join(dir, f.name)), { recursive: true });
      writeFileSync(path.join(dir, f.name), `${f.code}\n`);
    }
    const main = [snippet.prelude, snippet.code, snippet.postlude].filter(Boolean).join("\n");
    writeFileSync(path.join(dir, MAIN_FILE[snippet.lang]), `${main}\n`);
    runner.prepare?.(snippet, dir);
    const steps = runner.steps(snippet, dir);
    const outputs = [];
    for (const step of steps) {
      // Standard input is sent as typed lines: each one ends with a newline.
      const typed = snippet.stdin ? `${snippet.stdin}\n` : "";
      const input = step.stdinFile ? readFileSync(path.join(dir, step.stdinFile), "utf8") : step.run ? typed : "";
      const r = await run(step.cmd, step.args, {
        cwd: dir,
        input,
        timeout: step.timeout ?? (step.run ? RUN_TIMEOUT : COMPILE_TIMEOUT),
        env: step.env ? { ...ENV, ...step.env } : ENV,
      });
      const stderr = cleanStderr(r.stderr);
      const label = `${path.basename(step.cmd)} ${step.args.slice(0, 3).join(" ")}`;
      if (r.timedOut) return { ok: false, why: `${label}: timed out` };
      if (step.run) {
        if (r.code !== snippet.exitCode) return { ok: false, why: `${label}: exit ${r.code}, expected ${snippet.exitCode}\n${stderr}\n${r.stdout}` };
        if (stderr && !snippet.stderrAllowed) return { ok: false, why: `${label}: wrote to stderr:\n${stderr}` };
        outputs.push(r.stdout);
      } else {
        if (r.code !== 0) return { ok: false, why: `${label}: exit ${r.code}\n${stderr}\n${r.stdout}`.slice(0, 4000) };
        if (step.expectEmpty && r.stdout.trim()) return { ok: false, why: `${label}: ${r.stdout.trim()}` };
      }
    }
    for (const out of outputs) {
      if (!outputMatches(snippet, out)) return { ok: false, why: `output differs:\n--- expected\n${snippet.out}\n--- actual\n${normalise(out)}` };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, why: error.message };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// --- Main ----------------------------------------------------------------------------------------

export function loadAll() {
  const entries = [];
  const errors = [];
  for (const file of DATA_FILES) {
    const text = readFileSync(path.join(SITE, "data", `${file}.txt`), "utf8");
    const parsed = parseSnippetFile(text, `${file}.txt`);
    entries.push(...parsed.entries);
    errors.push(...parsed.errors);
  }
  const index = buildIndex(entries);
  return { index, errors: [...errors, ...index.errors] };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  mkdirSync(opts.tmp, { recursive: true });
  const base = mkdtempSync(path.join(opts.tmp, "verify-"));
  setupEnv({ ...opts, tmp: base });
  const { index, errors } = loadAll();
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
    return;
  }
  const langs = (opts.langs ?? LANGUAGE_IDS).filter((l) => LANGUAGE_IDS.includes(l));
  const toolchains = {};
  for (const lang of langs) toolchains[lang] = RUNNERS[lang].available();

  const results = {}; // id -> { ok, why }
  const queues = langs.map((lang) => {
    const list = [...index.byId.values()].filter((e) => e.lang === lang && !e.na && (!opts.topics || opts.topics.includes(e.topic)));
    return { lang, list };
  });
  // Languages run in parallel (up to --jobs at a time); snippets of one language run in order.
  let next = 0;
  async function worker() {
    while (next < queues.length) {
      const { lang, list } = queues[next++];
      if (!toolchains[lang]) {
        for (const s of list) results[s.id] = { ok: false, skipped: true, why: "no toolchain" };
        continue;
      }
      for (const s of list) {
        results[s.id] = await verifySnippet(s, RUNNERS[lang], base);
        process.stdout.write(results[s.id].ok ? "." : "F");
      }
    }
  }
  await Promise.all(Array.from({ length: opts.jobs }, worker));
  process.stdout.write("\n");

  let failed = 0;
  for (const [id, r] of Object.entries(results)) {
    if (!r.ok && !r.skipped) {
      failed += 1;
      console.log(`\nFAIL ${id}\n${r.why}`);
    }
  }
  console.log("\nlanguage     snippets  ran+matched  failed  not run  toolchain");
  for (const lang of langs) {
    const ids = Object.keys(results).filter((id) => id.endsWith(`/${lang}`));
    const ok = ids.filter((id) => results[id].ok).length;
    const bad = ids.filter((id) => !results[id].ok && !results[id].skipped).length;
    const skipped = ids.filter((id) => results[id].skipped).length;
    console.log(`${lang.padEnd(12)} ${String(ids.length).padStart(8)}  ${String(ok).padStart(11)}  ${String(bad).padStart(6)}  ${String(skipped).padStart(7)}  ${toolchains[lang] ?? "(none here)"}`);
  }

  if (opts.write) {
    const file = path.join(SITE, "data", "verified.json");
    let old = { toolchains: {}, snippets: {} };
    try {
      old = JSON.parse(readFileSync(file, "utf8"));
    } catch {
      // First run, or an unreadable record: start again.
    }
    const snippets = {};
    for (const s of index.byId.values()) {
      if (s.na) continue;
      const r = results[s.id];
      if (r) {
        if (r.ok) snippets[s.id] = snippetHash(s);
      } else if (old.snippets?.[s.id] === snippetHash(s)) {
        snippets[s.id] = old.snippets[s.id]; // not run this time, unchanged since it last passed
      }
    }
    const tools = { ...(old.toolchains ?? {}) };
    for (const lang of langs) {
      if (toolchains[lang]) tools[lang] = toolchains[lang];
    }
    for (const lang of Object.keys(tools)) if (!LANGUAGE_IDS.includes(lang)) delete tools[lang];
    const sorted = Object.fromEntries(Object.keys(snippets).sort().map((k) => [k, snippets[k]]));
    const total = [...index.byId.values()].filter((e) => !e.na).length;
    const record = { date: new Date().toISOString().slice(0, 10), total, toolchains: tools, snippets: sorted };
    writeFileSync(file, `${JSON.stringify(record, null, 1)}\n`);
    console.log(`\nwrote ${path.relative(process.cwd(), file)}: ${Object.keys(sorted).length} verified snippet(s)`);
  }
  rmSync(base, { recursive: true, force: true });
  if (failed) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
