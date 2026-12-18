/* SQL-lekplatsen: SQLite (sql.js, WebAssembly) in the browser with Swedish municipality, county and election data.
   Tasks are checked by comparing the result of the user's query with a reference query. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "SQL-lekplatsen", h: "SQL-lekplatsen", back: "← Alla sidor", h1: "SQL-lekplatsen",
    lead: "SQL är språket för att ställa frågor till databaser. Här körs en riktig SQLite-databas i din webbläsare med data om Sveriges 290 kommuner, 21 län och riksdagsvalet 2026. Lös uppgifterna eller skriv egna frågor.",
    loading: "Laddar databasen …", ready: "Databasen är klar: {n} rader i {t} tabeller.", loadErr: "Databasen gick inte att ladda: {e}",
    tH: "Uppgifter", prog: "{n} av {m} klara", hint: "Ledtråd", sol: "Visa en lösning", edH: "Din fråga", run: "▶ Kör (Ctrl+Enter)", check: "✓ Rätta", resetDb: "↺ Återställ databasen",
    schH: "Tabellerna", rows: "{n} rader", src: "Källor: SCB (folkmängd 31 december 2014 och 2024, landareal 2025) och Valmyndigheten (slutligt resultat i riksdagsvalet 2026). Procent avser andel av de giltiga rösterna i kommunen.",
    ms: "{n} ms", noRows: "Frågan gav inga rader.", changed: "Klart. {n} rader ändrades.", limited: "Visar de första {n} av {m} raderna.", resetDone: "Databasen är återställd.",
    ok: "✅ Rätt!", okMore: "Snyggt. Gå vidare till nästa uppgift.", bad: "❌ Inte riktigt.", errCols: "Svaret ska ha {a} kolumner, ditt har {b}.", errRows: "Svaret ska ha {a} rader, ditt har {b}.", errOrder: "Raderna stämmer men ordningen är fel.", errVal: "Rad {r} skiljer sig: förväntat {a}, ditt svar {b}.", errNone: "Frågan gav inget resultat att rätta.", tipErr: "Tips: kolla stavningen av tabeller och kolumner i listan nedan.",
    aboutH: "Om lekplatsen",
    about1: "Databasen är SQLite kompilerad till WebAssembly (sql.js). Allt körs i din webbläsare och ingenting sparas på någon server. Du kan ändra och ta bort data som du vill, och knappen Återställ ger dig originalet tillbaka.",
    about2: "Rättningen jämför ditt svar med en facitfråga. Kolumnernas namn spelar ingen roll, men antal kolumner, värdena och, när uppgiften säger det, ordningen måste stämma. Decimaltal jämförs med en liten marginal.",
    cols: { lan: "län", kommuner: "kommuner", partier: "partier", valresultat: "valresultat per kommun och parti" } },
  en: { title: "SQL playground", h: "SQL playground", back: "← All sites", h1: "SQL playground",
    lead: "SQL is the language for asking databases questions. A real SQLite database runs in your browser here, with data on Sweden's 290 municipalities, 21 counties and the 2026 general election. Solve the tasks or write your own queries.",
    loading: "Loading the database …", ready: "The database is ready: {n} rows in {t} tables.", loadErr: "The database could not be loaded: {e}",
    tH: "Tasks", prog: "{n} of {m} done", hint: "Hint", sol: "Show a solution", edH: "Your query", run: "▶ Run (Ctrl+Enter)", check: "✓ Check", resetDb: "↺ Reset the database",
    schH: "The tables", rows: "{n} rows", src: "Sources: Statistics Sweden (population 31 December 2014 and 2024, land area 2025) and the Swedish Election Authority (final result of the 2026 general election). Percentages are shares of the valid votes in the municipality.",
    ms: "{n} ms", noRows: "The query returned no rows.", changed: "Done. {n} rows changed.", limited: "Showing the first {n} of {m} rows.", resetDone: "The database has been reset.",
    ok: "✅ Correct!", okMore: "Nice. Move on to the next task.", bad: "❌ Not quite.", errCols: "The answer should have {a} columns, yours has {b}.", errRows: "The answer should have {a} rows, yours has {b}.", errOrder: "The rows are right but the order is wrong.", errVal: "Row {r} differs: expected {a}, your answer {b}.", errNone: "The query gave no result to check.", tipErr: "Tip: check the spelling of tables and columns in the list below.",
    aboutH: "About the playground",
    about1: "The database is SQLite compiled to WebAssembly (sql.js). Everything runs in your browser and nothing is stored on a server. You can change and delete data as you like, and the Reset button gives you the original back.",
    about2: "Checking compares your answer with a reference query. Column names do not matter, but the number of columns, the values and, when the task says so, the order must match. Decimals are compared with a small margin.",
    cols: { lan: "counties", kommuner: "municipalities", partier: "parties", valresultat: "election results per municipality and party" } }
};
// [title sv, title en, text sv, text en, hint sv, hint en, reference SQL, ordered]
const TASKS = [
  ["Alla län", "All counties", "Visa allt som finns i tabellen lan.", "Show everything in the table lan.", "SELECT * hämtar alla kolumner.", "SELECT * fetches every column.", "SELECT * FROM lan;", false],
  ["Västra Götaland", "Västra Götaland", "Visa namn och folkmängd 2024 för kommunerna i Västra Götalands län, som har länskoden '14'.", "Show the name and 2024 population of the municipalities in Västra Götaland county, which has county code '14'.", "Filtrera med WHERE lanskod = '14'.", "Filter with WHERE lanskod = '14'.", "SELECT namn, folkmangd_2024 FROM kommuner WHERE lanskod = '14';", false],
  ["De fem största", "The five largest", "Vilka är de fem kommunerna med flest invånare 2024? Visa namn och folkmängd, största först.", "Which five municipalities had the most inhabitants in 2024? Show name and population, largest first.", "ORDER BY … DESC sorterar fallande, och LIMIT 5 tar de fem första.", "ORDER BY … DESC sorts descending, and LIMIT 5 takes the first five.", "SELECT namn, folkmangd_2024 FROM kommuner ORDER BY folkmangd_2024 DESC LIMIT 5;", true],
  ["Små kommuner", "Small municipalities", "Hur många kommuner hade färre än 10 000 invånare 2024?", "How many municipalities had fewer than 10,000 inhabitants in 2024?", "COUNT(*) räknar raderna som WHERE släpper igenom.", "COUNT(*) counts the rows that WHERE lets through.", "SELECT COUNT(*) FROM kommuner WHERE folkmangd_2024 < 10000;", false],
  ["Kommuner per län", "Municipalities per county", "Hur många kommuner finns i varje län? Visa länskoden och antalet.", "How many municipalities are there in each county? Show the county code and the count.", "GROUP BY lanskod gör en grupp per län.", "GROUP BY lanskod makes one group per county.", "SELECT lanskod, COUNT(*) FROM kommuner GROUP BY lanskod;", false],
  ["Med länens namn", "With county names", "Samma sak, men visa länets namn i stället för koden.", "The same, but show the county name instead of the code.", "Koppla ihop tabellerna med JOIN lan ON lan.lanskod = kommuner.lanskod.", "Join the tables with JOIN lan ON lan.lanskod = kommuner.lanskod.", "SELECT l.namn, COUNT(*) FROM kommuner k JOIN lan l ON l.lanskod = k.lanskod GROUP BY l.namn;", false],
  ["Tätast befolkat", "Most densely populated", "Vilka tio kommuner har flest invånare per kvadratkilometer land 2024? Visa namn och tätheten, avrundad till en decimal, tätast först.", "Which ten municipalities have the most inhabitants per square kilometre of land in 2024? Show name and density rounded to one decimal, densest first.", "Räkna folkmangd_2024 / landareal_km2 och använd ROUND(…, 1).", "Compute folkmangd_2024 / landareal_km2 and use ROUND(…, 1).", "SELECT namn, ROUND(folkmangd_2024 / landareal_km2, 1) AS tathet FROM kommuner ORDER BY tathet DESC LIMIT 10;", true],
  ["Krympande kommuner", "Shrinking municipalities", "Vilka kommuner hade färre invånare 2024 än 2014? Visa namn och hur många färre, störst minskning först.", "Which municipalities had fewer inhabitants in 2024 than in 2014? Show name and how many fewer, largest decrease first.", "Du kan räkna med kolumner direkt: folkmangd_2014 - folkmangd_2024.", "You can compute with columns directly: folkmangd_2014 - folkmangd_2024.", "SELECT namn, folkmangd_2014 - folkmangd_2024 AS minskning FROM kommuner WHERE folkmangd_2024 < folkmangd_2014 ORDER BY minskning DESC;", true],
  ["SD över 35 %", "SD above 35%", "I vilka kommuner fick Sverigedemokraterna (SD) mer än 35 % 2026? Visa kommunens namn och procenten, högst först.", "In which municipalities did the Sweden Democrats (SD) get more than 35% in 2026? Show the municipality name and the percentage, highest first.", "Koppla valresultat till kommuner med kommunkod och filtrera på parti = 'SD'.", "Join valresultat to kommuner on kommunkod and filter on parti = 'SD'.", "SELECT k.namn, v.procent_2026 FROM valresultat v JOIN kommuner k ON k.kommunkod = v.kommunkod WHERE v.parti = 'SD' AND v.procent_2026 > 35 ORDER BY v.procent_2026 DESC;", true],
  ["Län med många kommuner", "Counties with many municipalities", "Vilka län har fler än 20 kommuner? Visa länets namn och antalet.", "Which counties have more than 20 municipalities? Show the county name and the count.", "Villkor på grupper skrivs med HAVING, efter GROUP BY.", "Conditions on groups go in HAVING, after GROUP BY.", "SELECT l.namn, COUNT(*) FROM kommuner k JOIN lan l ON l.lanskod = k.lanskod GROUP BY l.namn HAVING COUNT(*) > 20;", false],
  ["Största parti", "Largest party", "I hur många kommuner blev varje parti störst 2026? Visa partiet och antalet kommuner, flest först.", "In how many municipalities was each party the largest in 2026? Show the party and the number of municipalities, most first.", "En underfråga kan hämta det högsta resultatet i samma kommun: (SELECT MAX(procent_2026) FROM valresultat w WHERE w.kommunkod = v.kommunkod).", "A subquery can fetch the highest result in the same municipality: (SELECT MAX(procent_2026) FROM valresultat w WHERE w.kommunkod = v.kommunkod).", "SELECT parti, COUNT(*) AS antal FROM valresultat v WHERE procent_2026 = (SELECT MAX(procent_2026) FROM valresultat w WHERE w.kommunkod = v.kommunkod) GROUP BY parti ORDER BY antal DESC;", true],
  ["Störst i varje län", "Largest in each county", "Vilken är den största kommunen i varje län 2024? Visa länets och kommunens namn.", "Which is the largest municipality in each county in 2024? Show the county and municipality names.", "En fönsterfunktion som RANK() OVER (PARTITION BY lanskod ORDER BY folkmangd_2024 DESC) numrerar kommunerna inom varje län.", "A window function such as RANK() OVER (PARTITION BY lanskod ORDER BY folkmangd_2024 DESC) numbers the municipalities within each county.", "SELECT lan, kommun FROM (SELECT l.namn AS lan, k.namn AS kommun, RANK() OVER (PARTITION BY k.lanskod ORDER BY k.folkmangd_2024 DESC) AS r FROM kommuner k JOIN lan l ON l.lanskod = k.lanskod) WHERE r = 1;", false],
  ["Störst ökning", "Biggest increase", "I vilka tio kommuner ökade SD mest mellan 2022 och 2026? Visa namn och ökningen i procentenheter, avrundad till två decimaler, störst först.", "In which ten municipalities did SD gain the most between 2022 and 2026? Show name and the increase in percentage points, rounded to two decimals, largest first.", "Räkna procent_2026 - procent_2022.", "Compute procent_2026 - procent_2022.", "SELECT k.namn, ROUND(v.procent_2026 - v.procent_2022, 2) AS okning FROM valresultat v JOIN kommuner k ON k.kommunkod = v.kommunkod WHERE v.parti = 'SD' ORDER BY okning DESC LIMIT 10;", true],
  ["Hela landets resultat", "The national result", "Räkna fram varje partis resultat i hela landet från kommunerna. Väg procenten med antalet giltiga röster i kommunen (roster_2026), avrunda till två decimaler och visa störst först. Jämför med det officiella resultatet: S fick 28,02 %.", "Work out each party's national result from the municipalities. Weight the percentages by the number of valid votes in the municipality (roster_2026), round to two decimals and show the largest first. Compare with the official result: S got 28.02%.", "Ett vägt medelvärde är SUM(procent * röster) / SUM(röster).", "A weighted mean is SUM(percent * votes) / SUM(votes).", "SELECT v.parti, ROUND(SUM(v.procent_2026 * k.roster_2026) / SUM(k.roster_2026), 2) AS procent FROM valresultat v JOIN kommuner k ON k.kommunkod = v.kommunkod GROUP BY v.parti ORDER BY procent DESC;", true]
];
let SQL = null, db = null, seedSql = "", cur = KIT.store.get("sql:cur", 0), done = new Set(KIT.store.get("sql:done", [])), drafts = KIT.store.get("sql:drafts", {});
const L = () => (KIT.lang === "en" ? 1 : 0);
const nf = v => v.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: 6 });

/* ---------- database ---------- */
async function init() {
  try {
    // Fetch the engine as plain bytes: streaming compilation needs the host to label .wasm as application/wasm,
    // and where it does not, sql.js logs errors and leaves its first download hanging.
    const wasm = await fetch("../_kit/vendor/sqljs/sql-wasm.wasm");
    if (!wasm.ok) throw new Error("HTTP " + wasm.status);
    SQL = await initSqlJs({ wasmBinary: await wasm.arrayBuffer() });
    seedSql = await (await fetch("data.sql")).text();
    resetDb(true);
  } catch (e) { $("#dbStatus").textContent = t("loadErr", { e: e.message || e }); }
}
function resetDb(first) {
  if (db) db.close(); db = new SQL.Database(); db.exec(seedSql); schema();
  const n = db.exec("SELECT (SELECT COUNT(*) FROM lan)+(SELECT COUNT(*) FROM kommuner)+(SELECT COUNT(*) FROM partier)+(SELECT COUNT(*) FROM valresultat)")[0].values[0][0];
  $("#dbStatus").textContent = t("ready", { n: nf(n), t: 4 }); if (!first) $("#timing").textContent = t("resetDone");
}
function schema() {
  const tables = db.exec("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY rowid")[0]?.values.map(r => r[0]) || [];
  $("#schema").innerHTML = tables.map(tb => {
    const cols = db.exec(`PRAGMA table_info("${tb.replace(/"/g, '""')}")`)[0]?.values || [], n = db.exec(`SELECT COUNT(*) FROM "${tb.replace(/"/g, '""')}"`)[0].values[0][0];
    return `<div><b><button type="button" data-ins="${E(tb)}">${E(tb)}</button> <small>${E(t("cols")[tb] || "")} · ${E(t("rows", { n: nf(n) }))}</small></b>${cols.map(c => `<button type="button" data-ins="${E(c[1])}" title="${E(c[2])}">${E(c[1])}</button>`).join("")}</div>`;
  }).join("");
}
$("#schema").addEventListener("click", e => {
  const b = e.target.closest("[data-ins]"); if (!b) return; const ta = $("#sql"), s = ta.selectionStart, en = ta.selectionEnd, txt = b.dataset.ins;
  ta.value = ta.value.slice(0, s) + txt + ta.value.slice(en); ta.focus(); ta.selectionStart = ta.selectionEnd = s + txt.length;
});
function exec(sql) { const t0 = performance.now(); const res = db.exec(sql); return { res, ms: performance.now() - t0, changes: db.getRowsModified() }; }

/* ---------- running and checking ---------- */
const LIMIT = 500;
function show(r) {
  const out = $("#out"); $("#timing").textContent = t("ms", { n: nf(Math.round(r.ms * 10) / 10) });
  if (!r.res.length) { out.innerHTML = `<p class="info">${E(r.changes ? t("changed", { n: r.changes }) : t("noRows"))}</p>`; return; }
  out.innerHTML = r.res.slice(-3).map(set => {
    const rows = set.values.slice(0, LIMIT);
    return `<table><thead><tr>${set.columns.map(c => `<th scope="col">${E(c)}</th>`).join("")}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(v => v === null ? '<td class="null">NULL</td>' : typeof v === "number" ? `<td class="num">${E(nf(v))}</td>` : `<td>${E(String(v))}</td>`).join("")}</tr>`).join("")}</tbody></table>${set.values.length > LIMIT ? `<p class="info">${E(t("limited", { n: LIMIT, m: nf(set.values.length) }))}</p>` : ""}`;
  }).join("");
}
function run() {
  $("#verdict").hidden = true; if (!db) return null;
  try { const r = exec($("#sql").value); show(r); return r; }
  catch (e) { $("#out").innerHTML = `<p class="err">${E(e.message)}</p><p class="info">${E(t("tipErr"))}</p>`; $("#timing").textContent = ""; return null; }
}
const norm = v => typeof v === "number" ? v : v === null ? null : String(v).trim();
const same = (a, b) => (typeof a === "number" && typeof b === "number") ? Math.abs(a - b) <= 0.051 + Math.abs(b) * 1e-9 : String(a) === String(b);
const key = row => JSON.stringify(row.map(v => typeof v === "number" ? Math.round(v * 10) / 10 : v));
function compare(got, want, ordered) {
  if (got.columns.length !== want.columns.length) return t("errCols", { a: want.columns.length, b: got.columns.length });
  if (got.values.length !== want.values.length) return t("errRows", { a: want.values.length, b: got.values.length });
  let G = got.values.map(r => r.map(norm)), W = want.values.map(r => r.map(norm));
  const eq = (X, Y) => X.findIndex((r, i) => !r.every((v, j) => same(v, Y[i][j])));
  let bad = eq(G, W);
  if (bad < 0) return null;
  if (ordered) { const Gs = G.slice().sort((a, b) => key(a) < key(b) ? -1 : 1), Ws = W.slice().sort((a, b) => key(a) < key(b) ? -1 : 1); if (eq(Gs, Ws) < 0) return t("errOrder"); }
  else { G = G.slice().sort((a, b) => key(a) < key(b) ? -1 : 1); W = W.slice().sort((a, b) => key(a) < key(b) ? -1 : 1); bad = eq(G, W); if (bad < 0) return null; }
  const fmt = r => r.map(v => v === null ? "NULL" : typeof v === "number" ? nf(v) : v).join(" | ");
  return t("errVal", { r: bad + 1, a: fmt(W[bad]), b: fmt(G[bad]) });
}
function check() {
  const r = run(); const v = $("#verdict"); if (!r) return;
  const got = r.res[r.res.length - 1];
  let want; try { want = db.exec(TASKS[cur][6]).pop(); } catch (e) { want = null; }
  let msg = !got ? t("errNone") : !want ? null : compare(got, want, TASKS[cur][7]);
  v.hidden = false;
  if (!msg) { v.className = "verdict ok"; v.innerHTML = `${E(t("ok"))}<span>${E(t("okMore"))}</span>`; done.add(cur); KIT.store.set("sql:done", [...done]); tasks(); }
  else { v.className = "verdict bad"; v.innerHTML = `${E(t("bad"))}<span>${E(msg)}</span>`; }
}

/* ---------- tasks ---------- */
function tasks() {
  $("#taskList").innerHTML = TASKS.map((x, i) => `<li><button type="button" data-t="${i}" aria-current="${i === cur}"><span>${i + 1}. ${E(x[L()])}</span>${done.has(i) ? '<span class="ok" aria-label="✓">✓</span>' : ""}</button></li>`).join("");
  $("#prog").textContent = t("prog", { n: done.size, m: TASKS.length });
}
function openTask(i, keepEditor, save = true) {
  if (!keepEditor && save) { drafts[cur] = $("#sql").value; KIT.store.set("sql:drafts", drafts); }
  cur = i; KIT.store.set("sql:cur", cur); const x = TASKS[i], l = L();
  $("#curH").textContent = `${i + 1}. ${x[l]}`; $("#curText").textContent = x[2 + l]; $("#curHint").textContent = x[4 + l]; $("#curSol").textContent = x[6];
  $("#hintBox").open = false; $("#solBox").open = false; $("#verdict").hidden = true;
  if (!keepEditor) $("#sql").value = drafts[i] ?? (i === 0 ? "SELECT * FROM lan;" : "SELECT ");
  tasks();
}
$("#taskList").addEventListener("click", e => { const b = e.target.closest("[data-t]"); if (b) openTask(+b.dataset.t); });
$("#run").addEventListener("click", run);
$("#check").addEventListener("click", check);
$("#resetDb").addEventListener("click", () => { if (SQL) resetDb(false); });
$("#sql").addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); run(); } });
$("#sql").addEventListener("input", () => { drafts[cur] = $("#sql").value; KIT.store.set("sql:drafts", drafts); });
let first = true;
KIT.i18n(D, () => { openTask(Math.min(cur, TASKS.length - 1), !first, !first); first = false; if (db) schema(); });
init();
