// The security corner against recorded answers of SQLite (1200 texts) and PostgreSQL (16 sets of rights).
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { EXAMPLES, MAX_INPUT, effect, glued, tokens, withGlue, withParameter } from "../inject.js";
import { ACTIONS, RIGHTS, allowed, bitsOf, grantSql, revokeSql, rightsOf } from "../roles.js";

const real = JSON.parse(readFileSync(new URL("./facts.json", import.meta.url), "utf8"));
const ids = (rows) => rows.map((row) => row.id).join("");

test(`1200 texts, glued and as a parameter: the answers of SQLite ${real.lite}, or an honest "cannot say"`, () => {
  expect(real.inject).toHaveLength(1200);
  const kinds = { rows: 0, error: 0, other: 0 };
  const effects = { stays: 0, changes: 0, breaks: 0, escapes: 0 };
  const wrong = [];
  for (const [text, gluedAnswer, parameterAnswer] of real.inject) {
    const result = withGlue(text);
    kinds[result.kind] += 1;
    const model = result.kind === "rows" ? ids(result.rows) : result.kind === "error" ? "!" : null;
    if (model !== null && model !== gluedAnswer) wrong.push([text, model, gluedAnswer]);
    if (ids(withParameter(text)) !== parameterAnswer) wrong.push([text, "parameter"]);
    effects[effect(text)] += 1;
    if (effect(text) === "breaks" && gluedAnswer !== "!") wrong.push([text, "said to break", gluedAnswer]);
    if (effect(text) === "stays" && gluedAnswer !== parameterAnswer) wrong.push([text, "said to stay a value", gluedAnswer]);
  }
  expect(wrong).toEqual([]);
  expect(kinds).toEqual({ rows: 720, error: 244, other: 236 });
  expect(effects).toEqual({ stays: 420, changes: 59, breaks: 244, escapes: 477 });
});

test("the examples: a name, an apostrophe, an escape and a comment", () => {
  expect([...EXAMPLES, "O''Brien"].map((text) => [withGlue(text).kind, withGlue(text).kind === "rows" ? ids(withGlue(text).rows) : "", ids(withParameter(text)), effect(text)])).toEqual([
    ["rows", "1", "1", "stays"],
    ["error", "", "3", "breaks"],
    ["rows", "123", "", "escapes"],
    ["rows", "1", "", "escapes"],
    ["rows", "3", "", "changes"],
  ]);
  for (const text of ["", "'", "''''", "'".repeat(MAX_INPUT), "/*", "x'/*", "\u0000", "😀' OR 1=1 --"]) {
    expect(["rows", "error", "other"]).toContain(withGlue(text).kind);
    expect(tokens(glued(text)).map((t) => t.text).join("").replace(/\s/g, "")).toBe(glued(text).replace(/\s/g, ""));
  }
});

test(`rights: all 16 combinations and 9 attempts as in PostgreSQL ${real.pg.split(" ")[0]}`, () => {
  expect(real.roles).toHaveLength(16);
  real.roles.forEach((row, bits) => {
    const rights = rightsOf(bits);
    expect(bitsOf(rights)).toBe(bits);
    for (const action of ACTIONS) expect(allowed(action, rights), `${action.id} with ${rights.join(", ") || "nothing"}`).toBe(row[action.id] === "ok");
    for (const answer of Object.values(row)) expect(["ok", "42501"]).toContain(answer);
  });
  expect(grantSql(RIGHTS)).toBe("GRANT SELECT, INSERT, UPDATE, DELETE ON orders TO shop_app;");
  expect(revokeSql(["SELECT"])).toBe("REVOKE SELECT ON orders FROM shop_app;");
  expect(grantSql([])).toBe("");
});
