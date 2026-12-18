/* MCP-labbet: a tiny MCP client and a demo MCP server that run in the browser, plus a client for real remote servers. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const E = KIT.esc, t = KIT.t;
const PROTOCOL = "2025-06-18";

const D = {
  sv: {
    title: "MCP-labbet", h: "MCP-labbet", back: "← Alla sidor", h1: "Så pratar en AI med sina verktyg",
    lead: "<b>MCP (Model Context Protocol)</b> är ett öppet protokoll som låter AI-assistenter använda verktyg och data på ett gemensamt sätt. Här ser du exakt vilka meddelanden som skickas mellan <b>klienten</b> (i AI-appen) och <b>servern</b> (som har verktygen). Klicka dig igenom stegen.",
    flowA: "Flöde: AI-modell, värdapp med MCP-klient, MCP-server och datakällor", fAi: "AI-modellen", fAiS: "t.ex. Claude", fHost: "Värdapp + klient", fHostS: "Claude Desktop, Code …", fServer: "MCP-server", fServerS: "verktyg, resurser", fData: "Data", fDataS: "API:er, filer", fTr: "via stdio eller HTTP",
    modeA: "Vilken server", mDemo: "🧪 Demoserver i webbläsaren", mRemote: "🌐 Riktig server (URL)", urlL: "Adress till en MCP-server med Streamable HTTP som tillåter CORS", keyP: "Nyckel (valfri)",
    urlNote: "Anropen går direkt från din webbläsare till servern. Inget sparas. Fungerar t.ex. med nqu97-mcp på Cloudflare Workers.",
    voice: "Röststyrning", voiceHelpLocal: "Säg till exempel ”steg ett”, ”lista verktyg”, ”anropa” eller ”spela upp allt”. Talet tolkas av en AI-modell här på datorn, och första gången laddas den ner (cirka 120 MB).", vConsent: "Röststyrning: första gången laddas en taligenkänningsmodell ner (cirka {mb} MB). Den sparas i webbläsaren och ljudet lämnar aldrig datorn. Fortsätt?", vLoading: "Laddar taligenkänningen … {p}", vListening: "Lyssnar …", vThinking: "Tolkar …", voiceHelp: "Säg till exempel ”steg ett”, ”lista verktyg”, ”anropa”, ”resurser”, ”prompter”, ”spela upp allt” eller ”börja om”. I Chrome skickas ljudet till Googles taligenkänning.", heard: "Hörde: ”{t}”", notUnderstood: "Hörde ”{t}” men förstod inte – prova ”steg ett” eller ”spela upp allt”.",
    stepsH: "Steg för steg", s1: "initialize", s2: "initialized", s3: "tools/list", s4: "tools/call", s5: "resources", s6: "prompts", sErr1: "⚠️ Okänt verktyg", sErr2: "⚠️ Fel parametrar", sAuto: "▶ Spela upp allt", sReset: "↺ Börja om",
    callH: "Anropa ett verktyg", toolL: "Verktyg", send: "Skicka tools/call", argsL: "Argument (JSON)", noTools: "Kör tools/list först", badJson: "Argumenten är inte giltig JSON: {e}",
    logH: "Meddelanden", lReq: "anrop", lRes: "svar", lNote: "notis", lErr: "fel", laneC: "Klient", laneS: "Server", empty: "Inga meddelanden än – börja med steg 1.",
    whatH: "Vad händer?", glossH: "Ordlista", result: "Resultat som AI:n får", netErr: "Kunde inte nå servern: {e}", needUrl: "Skriv in en adress till servern först.",
    ex: {
      start: "Välj ett steg. Vänster sida är klienten (i AI-appen), höger sida är servern. Allt är JSON-RPC 2.0: anrop har ett <code>id</code> och får ett svar med samma id.",
      init: "<b>Handskakning.</b> Klienten presenterar sig och talar om vilken protokollversion den kan. Servern svarar med sitt namn och sina <i>capabilities</i>, alltså om den har verktyg, resurser och prompter.",
      initialized: "<b>Notis</b>: <code>notifications/initialized</code> har inget <code>id</code> och får inget svar. Den säger att handskakningen är klar. Först nu får vanliga anrop skickas.",
      tools: "<b>Vilka verktyg finns?</b> Varje verktyg har ett namn, en beskrivning och ett <i>JSON Schema</i> för argumenten. Det är så AI-modellen vet vad verktyget gör och hur det ska anropas.",
      call: "<b>AI:n använder ett verktyg.</b> Modellen väljer verktyg och argument. Klienten skickar <code>tools/call</code>, servern kör verktyget och svarar med innehåll (text och bilder). Värdappen brukar fråga dig om lov först.",
      resources: "<b>Resurser</b> är data som går att läsa via en URI, till exempel en fil eller en lista. De utför inget, till skillnad från verktyg. Värdappen kan lägga in dem i AI:ns sammanhang.",
      prompts: "<b>Prompter</b> är färdiga mallar som servern erbjuder. I appen syns de ofta som snedstreckskommandon. Med <code>prompts/get</code> fylls argumenten i och färdiga meddelanden kommer tillbaka.",
      errTool: "<b>Fel:</b> verktyget finns inte. Servern svarar med ett strukturerat JSON-RPC-fel (kod −32602). Klienten kan då visa felet eller låta AI:n försöka igen.",
      errArgs: "<b>Fel:</b> argumenten följer inte schemat, till exempel text i stället för ett tal. Servern stoppar anropet <i>innan</i> verktyget körs. Det skyddar både servern och dig.",
      notInit: "Servern vägrade eftersom handskakningen inte är klar (kod −32002). Kör steg 1 och 2 först.",
      remote: "Du pratar nu med en riktig server över <b>Streamable HTTP</b>. Varje meddelande skickas med <code>POST</code>, och svaret kommer som JSON eller som en ström (SSE)."
    },
    gloss: [["MCP", "Model Context Protocol – öppet protokoll för att koppla AI-assistenter till verktyg och data."], ["Värdapp", "Appen du använder (Claude Desktop, Claude Code …). Den startar klienterna och frågar dig om lov."], ["Klient", "Den del av värdappen som pratar med en server, en per server."], ["Server", "Ett program som erbjuder verktyg, resurser och prompter."], ["Verktyg", "En funktion AI:n kan anropa, med ett JSON Schema för argumenten."], ["Resurs", "Data som kan läsas via en URI."], ["Prompt", "En färdig mall som användaren kan välja."], ["JSON-RPC 2.0", "Meddelandeformatet: anrop med id, svar med samma id, notiser utan id."], ["stdio", "Servern körs som ett program på din dator och pratar via in- och utdata."], ["Streamable HTTP", "Servern finns på nätet och tar emot meddelanden med POST."]]
  },
  en: {
    title: "MCP lab", h: "MCP lab", back: "← All sites", h1: "How an AI talks to its tools",
    lead: "<b>MCP (Model Context Protocol)</b> is an open protocol that lets AI assistants use tools and data in a standard way. Here you see exactly which messages are sent between the <b>client</b> (in the AI app) and the <b>server</b> (which has the tools). Click through the steps.",
    flowA: "Flow: AI model, host app with MCP client, MCP server and data sources", fAi: "The AI model", fAiS: "e.g. Claude", fHost: "Host app + client", fHostS: "Claude Desktop, Code …", fServer: "MCP server", fServerS: "tools, resources", fData: "Data", fDataS: "APIs, files", fTr: "over stdio or HTTP",
    modeA: "Which server", mDemo: "🧪 Demo server in the browser", mRemote: "🌐 Real server (URL)", urlL: "Address of an MCP server with Streamable HTTP that allows CORS", keyP: "Key (optional)",
    urlNote: "Requests go straight from your browser to the server. Nothing is stored. Works with, for example, nqu97-mcp on Cloudflare Workers.",
    voice: "Voice control", voiceHelpLocal: "Say for example “step one”, “list tools”, “call a tool” or “play everything”. The speech is understood by an AI model on this computer, which is downloaded the first time (about 41 MB).", vConsent: "Voice control: the first time, a speech recognition model is downloaded (about {mb} MB). It is kept in the browser and the audio never leaves the computer. Continue?", vLoading: "Loading speech recognition … {p}", vListening: "Listening …", vThinking: "Understanding …", voiceHelp: "Say for example “step one”, “list tools”, “call a tool”, “resources”, “prompts”, “play everything” or “start over”. In Chrome the audio is sent to Google's speech recognition.", heard: "Heard: “{t}”", notUnderstood: "Heard “{t}” but did not understand – try “step one” or “play everything”.",
    stepsH: "Step by step", s1: "initialize", s2: "initialized", s3: "tools/list", s4: "tools/call", s5: "resources", s6: "prompts", sErr1: "⚠️ Unknown tool", sErr2: "⚠️ Wrong arguments", sAuto: "▶ Play everything", sReset: "↺ Start over",
    callH: "Call a tool", toolL: "Tool", send: "Send tools/call", argsL: "Arguments (JSON)", noTools: "Run tools/list first", badJson: "The arguments are not valid JSON: {e}",
    logH: "Messages", lReq: "request", lRes: "response", lNote: "notification", lErr: "error", laneC: "Client", laneS: "Server", empty: "No messages yet – start with step 1.",
    whatH: "What is happening?", glossH: "Glossary", result: "Result the AI gets", netErr: "Could not reach the server: {e}", needUrl: "Enter the server address first.",
    ex: {
      start: "Pick a step. The left side is the client (in the AI app), the right side is the server. Everything is JSON-RPC 2.0: requests have an <code>id</code> and get a response with the same id.",
      init: "<b>Handshake.</b> The client introduces itself and says which protocol version it speaks. The server answers with its name and its <i>capabilities</i>: whether it has tools, resources and prompts.",
      initialized: "<b>A notification</b>: <code>notifications/initialized</code> has no <code>id</code> and gets no response. It says the handshake is done. Only now may normal requests be sent.",
      tools: "<b>Which tools exist?</b> Each tool has a name, a description and a <i>JSON Schema</i> for its arguments. That is how the AI model knows what a tool does and how to call it.",
      call: "<b>The AI uses a tool.</b> The model picks a tool and arguments. The client sends <code>tools/call</code>, the server runs the tool and answers with content (text and images). The host app usually asks you for permission first.",
      resources: "<b>Resources</b> are data that can be read via a URI, for example a file or a list. Unlike tools, they do not do anything. The host app can add them to the AI's context.",
      prompts: "<b>Prompts</b> are ready-made templates the server offers. In the app they often appear as slash commands. With <code>prompts/get</code> the arguments are filled in and ready messages come back.",
      errTool: "<b>Error:</b> the tool does not exist. The server answers with a structured JSON-RPC error (code −32602). The client can then show it or let the AI try again.",
      errArgs: "<b>Error:</b> the arguments do not match the schema, for example text instead of a number. The server stops the call <i>before</i> the tool runs. That protects both the server and you.",
      notInit: "The server refused because the handshake is not finished (code −32002). Run steps 1 and 2 first.",
      remote: "You are now talking to a real server over <b>Streamable HTTP</b>. Each message is sent with <code>POST</code>, and the answer comes as JSON or as a stream (SSE)."
    },
    gloss: [["MCP", "Model Context Protocol – an open protocol connecting AI assistants to tools and data."], ["Host app", "The app you use (Claude Desktop, Claude Code …). It starts the clients and asks you for permission."], ["Client", "The part of the host app that talks to one server, one per server."], ["Server", "A program that offers tools, resources and prompts."], ["Tool", "A function the AI can call, with a JSON Schema for the arguments."], ["Resource", "Data that can be read via a URI."], ["Prompt", "A ready-made template the user can pick."], ["JSON-RPC 2.0", "The message format: requests with an id, responses with the same id, notifications without an id."], ["stdio", "The server runs as a program on your computer and talks via standard input and output."], ["Streamable HTTP", "The server is on the internet and receives messages with POST."]]
  }
};

/* ---------- the demo server (runs in this page) ---------- */
function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = (h + l - 7 * m + 114) % 31 + 1; return new Date(Date.UTC(y, mo - 1, da)); }
const iso = d => d.toISOString().slice(0, 10), addD = (d, n) => new Date(d.getTime() + n * 864e5);
const firstDow = (y, mo, from, to, dow) => { for (let d = from; d <= to; d++) { const x = new Date(Date.UTC(y, mo - 1, d)); if (x.getUTCDay() === dow) return x; } };
function holidays(y) {
  const E2 = easter(y), U = (m, d) => new Date(Date.UTC(y, m - 1, d));
  return [["Nyårsdagen", U(1, 1)], ["Trettondedag jul", U(1, 6)], ["Långfredagen", addD(E2, -2)], ["Påskdagen", E2], ["Annandag påsk", addD(E2, 1)], ["Första maj", U(5, 1)], ["Kristi himmelsfärdsdag", addD(E2, 39)], ["Pingstdagen", addD(E2, 49)], ["Sveriges nationaldag", U(6, 6)], ["Midsommarafton", firstDow(y, 6, 19, 25, 5)], ["Midsommardagen", firstDow(y, 6, 20, 26, 6)], ["Alla helgons dag", firstDow(y, 10, 31, 31, 6) || firstDow(y, 11, 1, 6, 6)], ["Julafton", U(12, 24)], ["Juldagen", U(12, 25)], ["Annandag jul", U(12, 26)], ["Nyårsafton", U(12, 31)]].map(([n, d]) => `${iso(d)}  ${n}`).join("\n");
}
function subnet(cidr) {
  const m = String(cidr).trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/);
  if (!m || m.slice(1, 5).some(x => +x > 255) || +m[5] > 32) throw new Error('Write the network like "192.168.1.10/24".');
  const ip = m.slice(1, 5).reduce((a, x) => a * 256 + +x, 0), p = +m[5], size = 2 ** (32 - p), net = Math.floor(ip / size) * size;
  const s = n => [24, 16, 8, 0].map(k => Math.floor(n / 2 ** k) % 256).join(".");
  return `Network ${s(net)}/${p}\nMask ${s(2 ** 32 - size)}\nFirst host ${s(p >= 31 ? net : net + 1)}\nLast host ${s(p >= 31 ? net + size - 1 : net + size - 2)}\nBroadcast ${p >= 31 ? "—" : s(net + size - 1)}\nUsable hosts ${p >= 31 ? size : size - 2}`;
}
const txt = s => ({ content: [{ type: "text", text: String(s) }] });
const TOOLS = [
  { name: "calculate", title: "Calculator", description: "Calculate a maths expression, e.g. 12*(3+4)^2 or sqrt(2)*pi.", inputSchema: { type: "object", properties: { expression: { type: "string", description: "The expression" } }, required: ["expression"] }, example: { expression: "12*(3+4)^2" },
    run: a => { const v = CL.calc(a.expression); if (v === null) return { ...txt(`Cannot calculate "${a.expression}".`), isError: true }; return txt(`${a.expression} = ${CL.tidy(v)}`); } },
  { name: "convert_units", title: "Unit converter", description: "Convert units, e.g. '5 km i miles', '20 c to f' or '3 dl i msk'.", inputSchema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] }, example: { query: "5 km i miles" },
    run: a => { const r = CL.parseConvert(a.query); if (!r || r.type !== "convert") return { ...txt(`Cannot convert "${a.query}".`), isError: true }; return txt(`${r.n} ${r.from} = ${r.value} ${r.to}`); } },
  { name: "subnet_calc", title: "Subnet calculator", description: "IPv4 subnet details for a CIDR network.", inputSchema: { type: "object", properties: { cidr: { type: "string", description: "e.g. 192.168.1.10/24" } }, required: ["cidr"] }, example: { cidr: "192.168.1.130/26" },
    run: a => { try { return txt(subnet(a.cidr)); } catch (e) { return { ...txt(e.message), isError: true }; } } },
  { name: "roll_dice", title: "Dice", description: "Roll dice.", inputSchema: { type: "object", properties: { count: { type: "integer", minimum: 1, maximum: 10, default: 1 }, sides: { type: "integer", minimum: 2, maximum: 100, default: 6 } } }, example: { count: 3, sides: 6 },
    run: a => { const n = a.count ?? 1, s = a.sides ?? 6, r = Array.from({ length: n }, () => 1 + Math.floor(crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32 * s)); return txt(`${n}d${s}: ${r.join(", ")}${n > 1 ? ` (sum ${r.reduce((x, y) => x + y, 0)})` : ""}`); } },
  { name: "swedish_holidays", title: "Swedish holidays", description: "Swedish public holidays for a year.", inputSchema: { type: "object", properties: { year: { type: "integer", minimum: 1900, maximum: 2200 } }, required: ["year"] }, example: { year: new Date().getFullYear() },
    run: a => txt(holidays(a.year)) }
];
const RESOURCES = [{ uri: "nqu97://sites", name: "sites", title: "All pages on nqu97.github.io", mimeType: "application/json" }, { uri: "nqu97://about", name: "about", title: "About this demo server", mimeType: "text/plain" }];
const PROMPTS = [{ name: "explain_subnet", title: "Explain a subnet", description: "Ask the AI to explain a network step by step.", arguments: [{ name: "cidr", description: "e.g. 10.0.0.0/22", required: true }] }];

function validate(schema, a) {
  if (a === null || typeof a !== "object" || Array.isArray(a)) return "arguments must be an object";
  for (const r of schema.required || []) if (a[r] === undefined) return `missing required argument "${r}"`;
  for (const [k, v] of Object.entries(a)) {
    const p = (schema.properties || {})[k];
    if (!p) return `unknown argument "${k}"`;
    if (p.type === "string" && typeof v !== "string") return `"${k}" must be a string`;
    if (p.type === "integer" && !Number.isInteger(v)) return `"${k}" must be an integer`;
    if (p.minimum != null && v < p.minimum) return `"${k}" must be at least ${p.minimum}`;
    if (p.maximum != null && v > p.maximum) return `"${k}" must be at most ${p.maximum}`;
  }
  return null;
}
let demoReady = false;
const rpcErr = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
async function demoServer(msg) {
  const { id, method, params = {} } = msg, ok = result => ({ jsonrpc: "2.0", id, result });
  if (msg.jsonrpc !== "2.0" || typeof method !== "string") return rpcErr(id ?? null, -32600, "Invalid Request");
  if (id === undefined) { if (method === "notifications/initialized") demoReady = true; return null; }
  if (method === "initialize") return ok({ protocolVersion: PROTOCOL, capabilities: { tools: { listChanged: false }, resources: {}, prompts: {} }, serverInfo: { name: "mcp-lab-demo", title: "MCP lab demo server", version: "1.0.0" }, instructions: "A small demo server that runs inside the web page." });
  if (method === "ping") return ok({});
  if (!demoReady) return rpcErr(id, -32002, "Server not initialized: send initialize and notifications/initialized first");
  switch (method) {
    case "tools/list": return ok({ tools: TOOLS.map(({ run, example, ...x }) => x) });
    case "tools/call": {
      const tool = TOOLS.find(x => x.name === params.name);
      if (!tool) return rpcErr(id, -32602, `Unknown tool: ${params.name}`);
      const bad = validate(tool.inputSchema, params.arguments ?? {});
      if (bad) return rpcErr(id, -32602, `Invalid arguments for tool ${tool.name}: ${bad}`);
      return ok(tool.run(params.arguments ?? {}));
    }
    case "resources/list": return ok({ resources: RESOURCES });
    case "resources/read": {
      if (params.uri === "nqu97://about") return ok({ contents: [{ uri: params.uri, mimeType: "text/plain", text: "This server is written in about 100 lines of JavaScript and runs in your browser tab. A real MCP server works the same way, but runs as a program (stdio) or on the web (HTTP)." }] });
      if (params.uri === "nqu97://sites") { const m = await fetch("../manifest.json").then(r => r.json()), s = (Array.isArray(m && m.sites) ? m.sites : []).slice().sort((a, b) => String(a.created).localeCompare(String(b.created))); return ok({ contents: [{ uri: params.uri, mimeType: "application/json", text: JSON.stringify(s.slice(-5).map(x => ({ slug: x.slug, title: x.title })), null, 2) }] }); }
      return rpcErr(id, -32002, `Resource not found: ${params.uri}`);
    }
    case "prompts/list": return ok({ prompts: PROMPTS });
    case "prompts/get": {
      if (params.name !== "explain_subnet") return rpcErr(id, -32602, `Unknown prompt: ${params.name}`);
      const c = (params.arguments || {}).cidr; if (!c) return rpcErr(id, -32602, 'Missing required argument "cidr"');
      return ok({ description: "Explain a subnet", messages: [{ role: "user", content: { type: "text", text: `Explain the network ${c} step by step for a beginner: what the /number means, the network and broadcast addresses and how many hosts fit. Use the subnet_calc tool to check.` } }] });
    }
  }
  return rpcErr(id, -32601, `Method not found: ${method}`);
}

/* ---------- client: demo or remote ---------- */
let mode = "demo", nextId = 1, tools = [], session = null, remoteVersion = null;
async function remote(msg) {
  const url = $("#url").value.trim();
  if (!/^https:\/\//i.test(url)) throw new Error(t("needUrl"));
  const h = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
  if (remoteVersion) h["MCP-Protocol-Version"] = remoteVersion;
  if (session) h["Mcp-Session-Id"] = session;
  const key = $("#key").value.trim(); if (key) h.Authorization = "Bearer " + key;
  const r = await fetch(url, { method: "POST", headers: h, body: JSON.stringify(msg), credentials: "omit", referrerPolicy: "no-referrer" });
  const sid = r.headers.get("mcp-session-id"); if (sid) session = sid;
  if (r.status === 202 || msg.id === undefined) return null;
  const ct = r.headers.get("content-type") || "";
  if (ct.includes("text/event-stream")) {
    const body = await r.text();
    const msgs = body.split(/\r?\n\r?\n/).map(ev => ev.split(/\r?\n/).filter(l => l.startsWith("data:")).map(l => l.slice(5).trim()).join("")).filter(Boolean).map(s => JSON.parse(s));
    return msgs.find(m => m.id === msg.id) || msgs[msgs.length - 1] || rpcErr(msg.id, -32603, "Empty stream");
  }
  const text = await r.text();
  try { return JSON.parse(text); } catch (e) { return rpcErr(msg.id, -32603, `HTTP ${r.status}: ${text.slice(0, 200)}`); }
}
async function send(method, params, notify = false) {
  const msg = { jsonrpc: "2.0", ...(notify ? {} : { id: nextId++ }), method, ...(params ? { params } : {}) };
  addLog("c2s", notify ? "note" : "req", msg);
  const t0 = performance.now();
  let res;
  try { res = mode === "demo" ? await demoServer(msg) : await remote(msg); }
  catch (e) { addLog("s2c", "err", { error: t("netErr", { e: e.message }) }, 0, true); return null; }
  if (res) {
    addLog("s2c", res.error ? "err" : "res", res, performance.now() - t0);
    if (method === "initialize" && res.result && mode === "remote") remoteVersion = res.result.protocolVersion;
  }
  return res;
}

/* ---------- log ---------- */
function hlJSON(o) {
  const s = E(JSON.stringify(o, null, 2));
  return s.replace(/(&quot;(?:[^&]|&(?!quot;))*?&quot;)(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/gi, (m, str, colon, lit, num) => str ? `<span class="${colon ? "k" : "s"}">${str}</span>${colon || ""}` : lit ? `<span class="l">${lit}</span>` : `<span class="n">${num}</span>`);
}
function preview(res) {
  const c = res && res.result && res.result.content;
  if (!Array.isArray(c)) return "";
  return `<div class="prev"><b>${E(t("result"))}${res.result.isError ? " ⚠️" : ""}</b>${c.map(x => x.type === "text" ? `<pre>${E(x.text.length > 1200 ? x.text.slice(0, 1200) + " …" : x.text)}</pre>` : x.type === "image" && /^image\/(png|jpeg|gif|webp)$/.test(x.mimeType) && /^[A-Za-z0-9+/=]+$/.test(x.data) ? `<img alt="" src="data:${x.mimeType};base64,${x.data}">` : `<p class="muted">[${E(x.type)}]</p>`).join("")}</div>`;
}
function addLog(dir, kind, msg, ms, raw) {
  $("#empty").hidden = true;
  const label = raw ? msg.error : msg.method ? `${msg.method}${msg.id !== undefined ? ` · id ${msg.id}` : ""}` : `id ${msg.id}${msg.error ? ` · error ${msg.error.code}` : ""}`;
  const big = JSON.stringify(msg).length > 4000;
  const li = document.createElement("li");
  li.className = `${dir} ${kind}`;
  li.innerHTML = `<div class="mh"><span class="arrow">${dir === "c2s" ? "→" : "←"}</span><span class="mm">${E(label)}</span><span class="kind">${E(t({ req: "lReq", res: "lRes", note: "lNote", err: "lErr" }[kind]))}</span>${ms ? `<span class="ms">${Math.round(ms)} ms</span>` : ""}</div>` +
    (raw ? "" : `<details${big ? "" : " open"}><summary>JSON</summary><pre class="json">${hlJSON(msg)}</pre></details>`) + (kind === "res" ? preview(msg) : "");
  $("#log").appendChild(li);
  li.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
let exKey = "start";
const explain = k => { exKey = k; $("#explain").innerHTML = `<p>${t("ex")[k]}</p>`; };

/* ---------- steps ---------- */
function fillTools(list) {
  tools = list || [];
  $("#tool").innerHTML = tools.length ? tools.map(x => `<option value="${E(x.name)}">${E(x.title || x.name)} (${E(x.name)})</option>`).join("") : `<option value="">${E(t("noTools"))}</option>`;
  setArgs();
}
function exampleArgs(tool) {
  const demo = TOOLS.find(x => x.name === tool.name);
  if (demo) return demo.example;
  const out = {}, props = (tool.inputSchema && tool.inputSchema.properties) || {};
  for (const r of (tool.inputSchema && tool.inputSchema.required) || []) { const p = props[r] || {}; out[r] = p.default ?? (p.enum ? p.enum[0] : p.type === "number" || p.type === "integer" ? (p.minimum ?? 1) : p.type === "boolean" ? true : p.type === "array" ? [] : "example"); }
  return out;
}
function setArgs() {
  const tool = tools.find(x => x.name === $("#tool").value);
  $("#args").value = tool ? JSON.stringify(exampleArgs(tool)) : "";
  $("#toolDesc").textContent = tool ? tool.description || "" : "";
}
async function step(s) {
  if (s === "reset") { $("#log").innerHTML = ""; $("#empty").hidden = false; nextId = 1; demoReady = false; session = null; remoteVersion = null; fillTools([]); explain("start"); return; }
  if (s === "init") { explain(mode === "remote" ? "remote" : "init"); await send("initialize", { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: "mcp-lab", title: "MCP-labbet", version: "1.0.0" } }); return; }
  if (s === "initialized") { explain("initialized"); await send("notifications/initialized", undefined, true); return; }
  if (s === "tools") { explain("tools"); const r = await send("tools/list", {}); if (r && r.error && r.error.code === -32002) explain("notInit"); if (r && r.result) fillTools(r.result.tools); return; }
  if (s === "call") {
    explain("call");
    if (!tools.length) { const r = await send("tools/list", {}); if (r && r.result) fillTools(r.result.tools); else { if (r && r.error && r.error.code === -32002) explain("notInit"); return; } }
    let a; try { a = JSON.parse($("#args").value || "{}"); } catch (e) { $("#toolDesc").textContent = t("badJson", { e: e.message }); return; }
    const r = await send("tools/call", { name: $("#tool").value, arguments: a });
    if (r && r.error && r.error.code === -32002) explain("notInit");
    return;
  }
  if (s === "resources") {
    explain("resources"); const r = await send("resources/list", {});
    if (r && r.error && r.error.code === -32002) { explain("notInit"); return; }
    const first = r && r.result && r.result.resources && r.result.resources[0];
    if (first) await send("resources/read", { uri: first.uri });
    return;
  }
  if (s === "prompts") {
    explain("prompts"); const r = await send("prompts/list", {});
    if (r && r.error && r.error.code === -32002) { explain("notInit"); return; }
    const p = r && r.result && r.result.prompts && r.result.prompts[0];
    if (p) { const args = {}; (p.arguments || []).forEach(x => { if (x.required) args[x.name] = x.name === "cidr" ? "10.0.0.0/22" : x.name === "domain" ? "example.se" : x.name === "slug" ? "chess-trainer" : "subnet"; }); await send("prompts/get", { name: p.name, arguments: args }); }
    return;
  }
  if (s === "errTool") { explain("errTool"); await send("tools/call", { name: "launch_rocket", arguments: {} }); return; }
  if (s === "errArgs") { explain("errArgs"); const tool = tools[0] || TOOLS[0]; const bad = {}; const p = tool.inputSchema.properties || {}; const k = Object.keys(p)[0] || "x"; bad[k] = p[k] && p[k].type === "string" ? 42 : "not a number"; await send("tools/call", { name: tool.name, arguments: bad }); return; }
  if (s === "auto") {
    await step("reset");
    const pause = () => new Promise(r => setTimeout(r, matchMedia("(prefers-reduced-motion: reduce)").matches ? 50 : 650));
    for (const x of ["init", "initialized", "tools", "call", "resources", "prompts", "errArgs"]) { await step(x); await pause(); }
  }
}

/* ---------- events ---------- */
$("#steps").addEventListener("click", async e => {
  const b = e.target.closest("[data-step]"); if (!b) return;
  $$("#steps button").forEach(x => { x.disabled = true; });
  try { await step(b.dataset.step); } finally { $$("#steps button").forEach(x => { x.disabled = false; }); }
});
$("#send").addEventListener("click", () => step("call"));
$("#tool").addEventListener("change", setArgs);
$$(".mode").forEach(b => b.addEventListener("click", () => {
  mode = b.dataset.mode;
  $$(".mode").forEach(x => x.setAttribute("aria-pressed", x === b));
  $("#remoteBox").hidden = mode !== "remote";
  step("reset");
  if (mode === "remote") { explain("remote"); $("#url").focus(); }
}));

/* ---------- voice control (Web Speech API) ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const VOICE = [
  [/\b(spela upp|play)\b.*\b(allt|all|everything)\b|\bauto\b/, "auto"], [/\b(borja om|aterstall|start over|reset)\b/, "reset"],
  [/\b(okant|unknown)\b/, "errTool"], [/\b(fel parametr|wrong arg|bad arg)/, "errArgs"],
  [/\b(steg )?(ett|1|one|initiali[sz]e)\b|handskak|handshake/, "init"], [/\b(steg )?(tva|2|two)\b|initialized/, "initialized"],
  [/\b(steg )?(tre|3|three)\b|(lista|list).*(verktyg|tools)|tools ?list/, "tools"], [/\b(steg )?(fyra|4|four)\b|anropa|call|kor verktyg|run tool/, "call"],
  [/\b(steg )?(fem|5|five)\b|resurs|resource/, "resources"], [/\b(steg )?(sex|6|six)\b|prompt/, "prompts"]
];
let vrec = null, vjob = null;
async function heard(said) {
  const low = said.toLowerCase().replace(/[åä]/g, "a").replace(/ö/g, "o").replace(/[.!?,]/g, "");
  const hit = VOICE.find(([re]) => re.test(low));
  $("#voiceHelp").textContent = hit ? t("heard", { t: said }) : t("notUnderstood", { t: said });
  if (hit) { $$("#steps button").forEach(x => { x.disabled = true; }); try { await step(hit[1]); } finally { $$("#steps button").forEach(x => { x.disabled = false; }); } }
}
/* no Web Speech API (e.g. Firefox): Whisper runs locally in a Web Worker, the audio never leaves the computer */
async function listenLocal() {
  if (vjob) { vjob.stop(); return; }
  const lang = KIT.lang === "en" ? "en" : "sv";
  const v = await import("../_kit/voice.js");
  if (!v.hasConsent(lang)) { if (!confirm(t("vConsent", { mb: v.MODELS[lang].mb }))) return; v.giveConsent(lang); }
  $("#voice").setAttribute("aria-pressed", "true");
  vjob = v.listen({ lang, maxMs: 6000, silenceMs: 900, onState: (st, info) => { $("#voiceHelp").textContent = st === "loading" ? t("vLoading", { p: info && info.total ? Math.round(info.ratio * 100) + " %" : "" }) : st === "listening" ? t("vListening") : t("vThinking"); } });
  try { const said = await vjob.promise; if (said) await heard(said); else $("#voiceHelp").textContent = t("notUnderstood", { t: "…" }); }
  catch (e) { $("#voiceHelp").textContent = e && e.message || String(e); }
  finally { $("#voice").setAttribute("aria-pressed", "false"); vjob = null; }
}
function listen() {
  if (vrec) { vrec.stop(); return; }
  vrec = new SR(); vrec.lang = KIT.lang === "en" ? "en-GB" : "sv-SE"; vrec.interimResults = false;
  $("#voice").setAttribute("aria-pressed", "true");
  vrec.onresult = e => heard(e.results[e.results.length - 1][0].transcript.trim());
  vrec.onend = () => { $("#voice").setAttribute("aria-pressed", "false"); vrec = null; };
  vrec.onerror = e => { $("#voiceHelp").textContent = e.error; };
  try { vrec.start(); } catch (err) { vrec = null; }
}
const LOCAL_OK = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder && window.Worker);
if (SR || LOCAL_OK) { $("#voice").hidden = false; $("#voiceHelp").hidden = false; $("#voice").addEventListener("click", () => SR ? listen() : listenLocal()); }

KIT.i18n(D, () => {
  if (SR || LOCAL_OK) $("#voiceHelp").textContent = t(SR ? "voiceHelp" : "voiceHelpLocal");
  $("#gloss").innerHTML = t("gloss").map(([a, b]) => `<dt>${E(a)}</dt><dd>${E(b)}</dd>`).join("");
  explain(exKey);
  if (!tools.length) fillTools([]);
  $$("#log .kind").forEach(el => { const li = el.closest("li"), k = ["req", "res", "note", "err"].find(c => li.classList.contains(c)); el.textContent = t({ req: "lReq", res: "lRes", note: "lNote", err: "lErr" }[k]); });
});
