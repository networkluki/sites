// The numbers of real databases that the page shows or tells about, against the recordings.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { UI, UI_LANGS } from "../i18n.js";
import { INNODB_KEYS, PG_DELETED, PG_KEYS, PG_WRITES, VERSIONS } from "../recorded.js";

const load = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
const [sizes, plans, facts, crashes, orders, fuzz, pages] = ["./index-size.json", "./plans.json", "./facts.json", "./crash-real.json", "./txn-real.json", "./txn-fuzz.json", "./pages.json"].map(load);

test("the tables of measured values are the recorded ones", () => {
  for (const row of PG_KEYS) {
    const kind = sizes.inserted.find((x) => x.keys === row.keys);
    expect({ leaves: row.leaves, full: row.full, wal: row.wal }).toEqual({ leaves: kind.leaves, full: Math.round(kind.density * 10) / 10, wal: kind.wal });
    expect(kind.rows).toBe(200_000);
  }
  const everywhere = sizes.deleted[0];
  expect(PG_DELETED).toEqual({ before: everywhere.before.leaves, after: everywhere.after.leaves, rebuilt: everywhere.reindexed.leaves });
  expect([...PG_WRITES]).toEqual(plans.pg.writes.map((x) => x.insert));
  expect(INNODB_KEYS).toEqual({ rows: facts.innodb[0].rows, sequence: facts.innodb.find((x) => x.keys === "sequence").leaves, random: facts.innodb.find((x) => x.keys !== "sequence").leaves });
});

test("one set of versions, the same in every recording and in the texts", () => {
  const of = { pg: [sizes.version, plans.pg.version, facts.pg, crashes.version, orders.versions.pg, fuzz.versions.pg, pages.version], my: [plans.my.version, facts.my, orders.versions.my, fuzz.versions.my], lite: [plans.lite.version, facts.lite] };
  for (const [db, list] of Object.entries(of)) for (const version of list) expect(VERSIONS[db]).toBe(`${{ pg: "PostgreSQL", my: "MySQL", lite: "SQLite" }[db]} ${version.split(/[ -]/)[0]}`);
  for (const lang of UI_LANGS) {
    const text = JSON.stringify(UI[lang]);
    for (const version of Object.values(VERSIONS)) expect(text).toContain(version.split(" ")[1]);
    // Every full version number in the texts is one of the three.
    for (const [number] of text.matchAll(/\b(?:16|8\.0|3)\.\d{2,}(?:\.\d+)?\b/g)) expect(Object.values(VERSIONS).some((v) => v.endsWith(` ${number}`)), number).toBe(true);
  }
});

test("claims in the texts about real databases hold in the recordings", () => {
  const { hash, like, settings, mySettings } = facts;
  expect(hash.equal.join(" ")).toContain("t_hash");
  expect(hash.range.join(" ") + hash.sorted.join(" ")).not.toContain("t_hash");
  expect([hash.unique, hash.twoColumns]).toEqual(["0A000", "0A000"]);
  expect(facts.innodbHash, "USING HASH becomes a B-tree").toBe("BTREE");
  expect(like.plainIndex.join(" ")).toContain("Seq Scan");
  expect(like.patternIndex.join(" ")).toContain("Index Scan");
  expect(settings.default_transaction_isolation).toBe("read committed");
  expect(settings.boot_deadlock_timeout).toBe("1000ms");
  expect(settings.boot_checksums, "to be chosen in version 16").toBe("off");
  expect(mySettings).toMatchObject({ innodb_page_size: "16384", transaction_isolation: "REPEATABLE-READ", innodb_flush_log_at_trx_commit: "1", innodb_doublewrite: "ON", innodb_deadlock_detect: "1" });
  // "all 547 leaves were still there; REINDEX made 55 of them", in both languages.
  for (const lang of UI_LANGS) expect(UI[lang].tree.real[1]).toMatch(/547.*55/s);
  // "MySQL has no partial indexes": nothing recorded for those sets.
  expect(plans.my.chosen.open.filter((x) => x === null)).toHaveLength(128);
});

test("the numbers of checks that the page gives are the ones the tests make", () => {
  const runs = Object.values(orders.runs).reduce((sum, run) => sum + Object.keys(run.orders).length, 0);
  const scripts = Object.entries(fuzz).filter(([key]) => key.includes("/")).reduce((sum, [, text]) => sum + text.length / 8, 0);
  const snapshots = pages.runs.reduce((sum, run) => sum + run.digest.length / 8, 0);
  expect({ runs, scripts, snapshots, crashes: crashes.configs.length * crashes.trials, texts: facts.inject.length }).toEqual({ runs: 2768, scripts: 4200, snapshots: 3600, crashes: 360, texts: 1200 });
  for (const lang of UI_LANGS) {
    const { about2, txn, index, safe } = UI[lang];
    for (const number of [6968, 3600, 3568, 3584, 360]) expect(about2).toContain(String(number));
    for (const number of [2768, 4200]) expect(txn.model).toContain(String(number));
    for (const number of [3568, 3584]) expect(index.model).toContain(String(number));
    for (const number of [1200, 964, 236]) expect(safe.inputNote).toContain(String(number));
  }
});
