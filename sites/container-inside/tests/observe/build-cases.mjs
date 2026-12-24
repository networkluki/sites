// The series of builds that tests/build-replay.json holds real answers for.
// node build-cases.mjs <empty folder>: writes one folder per build: Dockerfile, the context and "series".
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { RECIPES, RECIPE_IDS, contextFiles, edit, freshContext, moveLine } from "../../build.js";

const moved = [
  moveLine(RECIPES.order, 4, -1), // COPY . . before npm ci
  moveLine(RECIPES.order, 3, -1), // npm ci before its files: fails
  moveLine(RECIPES.secret, 4, -1), // rm before npm ci
  moveLine(RECIPES.stages, 5, -1), // the build before its source: fails
];
/** [{ recipe, ignore, edits }]: each series starts with an empty cache. */
export const SERIES = [
  ...RECIPE_IDS.flatMap((id) => [true, false].map((ignore) => ({ recipe: RECIPES[id], ignore: id === "secret" ? false : ignore }))).filter((s, i, list) => list.findIndex((o) => JSON.stringify(o) === JSON.stringify(s)) === i),
  { recipe: RECIPES.secret, ignore: true },
  ...moved.map((recipe) => ({ recipe, ignore: recipe !== moved[2] })),
].map((s) => ({ ...s, edits: ["none", "none", "code", "readme", "deps", "none"] }));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  SERIES.forEach(({ recipe, ignore, edits }, i) => {
    let context = freshContext(ignore);
    edits.forEach((what, j) => {
      context = edit(context, what);
      const folder = `${process.argv[2]}/${String(i).padStart(2, "0")}-${j}`;
      mkdirSync(folder, { recursive: true });
      for (const [name, text] of Object.entries(contextFiles(context, recipe))) writeFileSync(`${folder}/${name}`, text);
    });
  });
}
