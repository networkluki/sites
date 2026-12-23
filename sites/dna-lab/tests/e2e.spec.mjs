// The page in a browser: every bench in both languages, playing and stepping, the reader's own
// sequences (never written over), links, storage, missions, quiz, keyboard and names for screen readers.
import { MISSIONS } from "../missions.js";
import { QUESTIONS } from "../quiz.js";
import { GROUPS, SCENES, TIMED, groupOf } from "../settings.js";
import { MAX_OWN } from "../storage.js";
import { NS, PAGE, at, expect, expectNoBrokenNumbers, frames, open, out, picture, playing, step, stored, test } from "./helpers.mjs";

const look = (page) => page.locator("#look");
async function show(page, scene) {
  const group = groupOf(scene);
  await page.locator(`[data-group-id="${group}"]`).click();
  if (GROUPS[group].length > 1) await page.locator(`#subs [data-scene="${scene}"]`).click();
  await expect(page.locator("#lab-core")).toHaveAttribute("data-scene", scene);
}
const own = async (page) => JSON.parse((await stored(page, "sequences")) ?? '{"list":[]}').list.map((e) => e.seq);
const slide = (page, id, value) => page.locator(`#set-${id}`).fill(String(value));
const GENE = "ATGGCTTGGAAACGTTAA"; // M-A-W-K-R

test.describe("the lab", () => {
  test.use({ reducedMotion: "reduce" });

  test("starts still, with a note; every bench draws, has words in both languages, and no broken numbers", async ({ page }) => {
    await open(page);
    await expect(page.locator("#reduced-note")).toBeVisible();
    expect(await playing(page)).toBe("false");
    await expect(look(page)).toContainText("MDNALIFE"); // the first gene is shown when it has been read
    const said = {};
    for (const lang of ["en", "sv"]) {
      if (lang === "sv") await page.locator('[data-ui-lang="sv"]').click();
      for (const scene of SCENES) {
        await show(page, scene);
        await expect.poll(async () => (await picture(page)).colours, { message: scene }).toBeGreaterThan(3); // drawn on the next frame
        if (TIMED.includes(scene)) {
          const last = Number(await page.locator("#lab").getAttribute("data-count"));
          await page.locator("#reset").click();
          await step(page, Math.ceil(last / 2));
          expect(await at(page)).toBe(Math.ceil(last / 2));
          await frames(page, 2);
          await step(page, last);
          expect(await at(page), `${scene} stops at the end`).toBe(last);
        }
        await expect(page.locator("#view"), scene).toHaveAccessibleName(/\S.{8}/);
        const words = await look(page).textContent();
        expect(words.length, scene).toBeGreaterThan(15);
        expect(words, scene).not.toBe(said[scene]);
        said[scene] = words;
        await expectNoBrokenNumbers(page);
      }
    }
  });

  test("gene to protein: step by step, by jumps, the other strand and another frame", async ({ page }) => {
    await open(page);
    await page.locator("#reset").click();
    await expect(look(page)).toContainText("Length: 80");
    await page.locator("#jump-mrna").click();
    await expect(look(page)).toContainText("Length when the introns are gone: 42.");
    await step(page);
    await expect(look(page)).toContainText("AUG means methionine");
    await page.locator("#jump-protein").click();
    await expect(look(page)).toContainText("MDNALIFE");
    expect(await out(page, "protein")).toBe("8 amino acids");
    await expect(page.locator("#codons b")).toHaveText(["M", "D", "N", "A", "L", "I", "F", "E", "*"]);
    await page.locator("#set-splice").uncheck();
    await expect(page.locator("#out-protein")).not.toHaveText("8 amino acids");
    await page.locator("#set-splice").check();
    await page.locator('#set-strand button').nth(1).click();
    await expect(page.locator("#out-protein")).not.toHaveText("8 amino acids");
    // Without a start codon: said to be so, not shown as an empty protein.
    await page.locator("#dna-pick").selectOption("ex:silent");
    await page.locator('#set-strand button').nth(0).click();
    await page.locator("#jump-protein").click();
    expect(await out(page, "state")).toBe("No start codon");
    expect(await out(page, "protein")).toBe("–");
    // An open end is unknown.
    await page.locator("#dna-pick").selectOption("ex:hbb");
    expect(await out(page, "state")).toBe("No stop: the end is unknown");
  });

  test("own DNA: typed, pasted, wrong letters named, and kept after a reload", async ({ page }) => {
    await open(page);
    const field = page.locator("#dna");
    await field.fill(GENE);
    await expect(page.locator("#out-protein")).toHaveText("5 amino acids");
    await expect(page.locator("#dna-state")).toContainText("Saved in this browser");
    await field.fill("ATGGCTNGG UAA");
    await expect(page.locator("#dna-state")).toContainText("2 characters are not A, C, G or T: “N” at place 7, “U” at place 11. U belongs to RNA");
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#out-protein")).toHaveText("5 amino acids"); // the last one that could be read
    expect(await own(page)).toEqual([GENE]);
    await field.fill("A".repeat(601));
    await expect(page.locator("#dna-state")).toContainText("At most 600 letters");
    await field.fill("1 atggcttgg\n10 aaacgttga");
    await expect(page.locator("#dna-state")).toContainText("Everything was in small letters");
    await expect(field).toHaveValue("1 atggcttgg\n10 aaacgttga");
    expect(await own(page)).toEqual(["ATGGCTTGGAAACGTTGA"]);
    await page.reload();
    await expect(page.locator("#dna")).toHaveValue("ATGGCTTGGAAACGTTGA");
    await page.locator("#dna-delete").click();
    expect(await own(page)).toEqual([]);
    await expect(page.locator("#dna-pick")).toBeFocused();
    await expect(page.locator("#dna-delete")).toBeDisabled();
  });

  test("links, examples and chance never write over an own sequence; the ninth is said not to be saved", async ({ page }) => {
    await open(page);
    await page.locator("#dna").fill(GENE);
    await page.locator("#dna-pick").selectOption("ex:hbb");
    await page.locator("#dna-random").click();
    await page.evaluate(() => (window.location.hash = "#v=gene&dna=ATGCCCTAA"));
    await expect(page.locator("#dna")).toHaveValue("ATGCCCTAA");
    await expect(page.locator("#dna-state")).toContainText("Your own sequences are untouched");
    expect(await own(page)).toEqual([GENE]);
    // Editing what came from the link makes a new one.
    await page.locator("#dna").fill("ATGCCCTAAG");
    expect(await own(page)).toEqual([GENE, "ATGCCCTAAG"]);
    for (let i = 2; i < MAX_OWN; i += 1) {
      await page.locator("#dna-pick").selectOption("ex:hbb");
      await page.locator("#dna").fill(`ATG${"C".repeat(i)}`);
    }
    const full = await own(page);
    expect(full).toHaveLength(MAX_OWN);
    await page.locator("#dna-pick").selectOption("ex:hbb");
    await page.locator("#dna").fill("ATGTTTTTTTAA");
    await expect(page.locator("#dna-state")).toContainText("You already have 8 saved sequences");
    await expect(page.locator("#out-protein")).toHaveText("3 amino acids");
    expect(await own(page)).toEqual(full);
    // It is still there after a look at something else.
    await page.locator("#dna-pick").selectOption("ex:first");
    await page.locator("#dna-pick").selectOption({ label: "Not saved: ATGTTTTTTT…" });
    await expect(page.locator("#dna")).toHaveValue("ATGTTTTTTTAA");
  });

  test("two tabs: a sequence made in one is not lost when the other saves", async ({ page, context }) => {
    await open(page);
    await page.locator("#dna").fill(GENE);
    const other = await context.newPage();
    await other.goto(PAGE);
    await expect(other.locator("html")).toHaveAttribute("data-ready", "true");
    await other.locator("#dna-pick").selectOption("ex:hbb");
    await other.locator("#dna").fill("ATGTGA");
    await other.close();
    await expect(page.locator("#dna-pick option")).toContainText(["A first gene", "", "", "", "", "My sequence 1", "My sequence 2"]);
    await page.locator("#dna").fill(`${GENE}G`);
    expect(await own(page)).toEqual([`${GENE}G`, "ATGTGA"]);
  });

  test("mutations: the sickle-cell change, a shifted frame, a lost start, and an impossible one", async ({ page }) => {
    await open(page);
    await show(page, "mutate");
    await page.locator("#preset").selectOption("sickle");
    await expect(look(page)).toContainText("Missense.");
    expect([await out(page, "dnaName"), await out(page, "proteinName")]).toEqual(["c.20A>T", "p.(Glu7Val)"]);
    await expect(page.locator("#numbering")).toContainText("6");
    await expect(page.locator("#card-compare mark")).toHaveText(["V"]);
    await page.locator("#set-op button").nth(2).click();
    await expect(look(page)).toContainText("Frameshift.");
    await expect(page.locator("#preset")).toHaveValue("shift");
    await slide(page, "n", 3);
    await expect(look(page)).toContainText("In-frame change.");
    await slide(page, "at", 1);
    await expect(look(page)).toContainText("Start lost.");
    await page.locator("#forth").click();
    await expect(page.locator("#set-at")).toHaveValue("2");
    await slide(page, "at", 90);
    await expect(look(page)).toContainText("The change cannot be made.");
    expect(await out(page, "after")).toBe("–");
    await page.locator("#preset").selectOption("splice");
    await expect(look(page)).toContainText("cannot be told from the letters");
    expect(await out(page, "after")).toBe("?");
    // Inserted letters: only A, C, G and T.
    await page.locator("#set-op button").nth(1).click();
    await page.locator("#set-ins").fill("gat");
    await expect(page.locator("#set-ins")).toHaveAttribute("aria-invalid", "false");
    await page.locator("#set-ins").fill("GAX");
    await expect(page.locator("#set-ins")).toHaveAttribute("aria-invalid", "true");
    // The bench works on the own sequence too, also one that has no start.
    await page.locator("#to-gene").click();
    await page.locator("#dna").fill("CCCTTTGGG");
    await show(page, "mutate");
    await expect(look(page)).toContainText("Cannot be told.");
    expect(await out(page, "before")).toBe("?");
  });

  test("cells: independent assortment and crossing-over; the same draw gives the same cells", async ({ page }) => {
    await open(page, { hash: "#v=meiosis&seed=3" });
    const table = page.locator("#table-gametes");
    const first = await table.textContent();
    await page.locator("#set-crossing").uncheck();
    expect(await table.textContent()).not.toBe(first);
    expect(await out(page, "crossings")).toBe("0");
    await page.locator("#set-crossing").check();
    expect(await table.textContent()).toBe(first);
    await page.locator("#roll").click();
    expect(await table.textContent()).not.toBe(first);
    await expect(page.locator("#lab")).toContainText("8,388,608");
  });

  test("inheritance: a cross, its families, blood groups, a family riddle and many genes", async ({ page }) => {
    await open(page);
    await show(page, "cross");
    await expect(look(page)).toContainText("3/4");
    await page.locator("#set-trait").selectOption("peas");
    await expect(look(page)).toContainText("9/16");
    await page.locator("#set-trait").selectOption("vision");
    await expect(page.locator("#set-mother option")).toHaveCount(3);
    await expect(page.locator("#set-father option")).toHaveCount(2);
    await show(page, "abo");
    await expect(look(page)).toContainText("All four groups are possible.");
    await page.locator("#set-mother").selectOption("O");
    await page.locator("#set-father").selectOption("AB");
    await expect(look(page)).toContainText("A and B");
    await show(page, "pedigree");
    expect(await out(page, "fitting")).not.toMatch(/\d/);
    await expect(page.locator("#why")).toHaveCount(0);
    await page.locator("#mode-AD").check();
    await page.locator("#check-tree").click();
    await expect(page.locator("#why dt")).toHaveText([/^✓/, /^✓/, /^✕/, /^✕/, /^✕/]);
    await expect(page.locator('[data-mission="tree"]')).not.toHaveClass(/solved/);
    await page.locator("#mode-AR").check();
    await expect(page.locator("#why")).toHaveCount(0); // a new guess hides the answer again
    await page.locator("#check-tree").click();
    await expect(page.locator("#missions-score")).toHaveText("Done: 1 of 10.");
    await show(page, "many");
    expect(await out(page, "kinds")).toBe("7");
    await slide(page, "env", 50);
    await expect(page.locator("#lab")).toContainText("50");
  });

  test("the laboratory: PCR doubles, enzymes cut, the trace is judged, reads are joined", async ({ page }) => {
    await open(page);
    await show(page, "pcr");
    await step(page, 200);
    await expect(look(page)).toContainText("After cycle 35.");
    await show(page, "gel");
    expect([await out(page, "pieces"), await out(page, "longest"), await out(page, "sum")]).toEqual(["3", "1,250 bp", "3,000 bp"]);
    await page.locator("#set-EcoRI").uncheck();
    await expect(look(page)).toContainText(/uncut|whole|no enzyme/i);
    await page.locator("#set-show button").nth(1).click();
    const { traceCase } = await import("../lab.js");
    const { answer } = traceCase(1);
    const wrong = ["1", "2", "3", "none"].find((x) => x !== answer);
    await page.locator(`#guess-${wrong}`).click();
    await expect(page.locator("#missions-score")).toHaveText("Done: 0 of 10.");
    await page.locator(`#guess-${answer}`).click();
    await expect(page.locator("#missions-score")).toHaveText("Done: 1 of 10.");
    await show(page, "reads");
    await slide(page, "count", 4);
    await expect(look(page)).toContainText("joined pieces");
    await show(page, "compare");
    await slide(page, "people", 8);
    await slide(page, "rare", 6);
    expect(await out(page, "expectedMatches")).toBe("100");
  });
});

test.describe("the rest of the page", () => {
  test.use({ reducedMotion: "reduce" });

  test("missions open their bench, are noticed, and stay done after a reload", async ({ page }) => {
    await open(page, { local: { [`${NS}.progress`]: '{"v":1,"answers":{},"solved":["four"]}' } });
    await expect(page.locator("#missions-score")).toHaveText("Done: 1 of 10.");
    for (const id of ["ratio", "sickle", "trace", "tree", "fooled", "hidden"]) {
      const { scene } = MISSIONS.find((m) => m.id === id);
      await page.locator(`[data-go="${id}"]`).click();
      await expect(page.locator("#lab-core")).toHaveAttribute("data-scene", scene);
      await expect(page.locator("#lab")).toBeFocused();
      await expect(page.locator("#view")).toBeInViewport();
    }
    await page.locator("#dna").fill(GENE);
    await expect(page.locator("#toast")).toHaveText("✓ Mission done: Your own protein");
    await expect(page.locator("#missions-score")).toHaveText("Done: 2 of 10.");
    await page.reload();
    await expect(page.locator("#missions-score")).toHaveText("Done: 2 of 10.");
  });

  test("the quiz is counted, kept and cleared; the glossary searches", async ({ page }) => {
    await open(page);
    await page.locator(`#q1-${QUESTIONS[0].answer}`).check();
    await page.locator(`#q2-${(QUESTIONS[1].answer + 1) % 3}`).check();
    await expect(page.locator("#quiz-score")).toHaveText("Answered 2 of 12, 1 right.");
    await expect(page.locator("#quiz-list")).toContainText("The answer is: 61.");
    await page.reload();
    await expect(page.locator("#quiz-score")).toHaveText("Answered 2 of 12, 1 right.");
    await page.locator("#quiz-reset").click();
    await expect(page.locator("#quiz-score")).toHaveText("Answered 0 of 12, 0 right.");
    await page.locator("#glossary-q").fill("anticodon");
    await expect(page.locator("#glossary-list dt").first()).toHaveText("anticodon (antikodon)");
    await page.locator("#glossary-q").fill("zzz");
    await expect(page.locator("#glossary-count")).toContainText("No word matches");
  });

  test("a link carries the bench; bad links are reported; a changed address is followed", async ({ page, context }) => {
    await open(page, { hash: "#v=mutate&dna=ATGGAATGGTAA&op=del&at=4&n=3" });
    await expect(look(page)).toContainText("In-frame change.");
    await slide(page, "n", 2);
    const url = page.url();
    expect(url).toContain("n=2");
    const other = await context.newPage();
    await other.goto(url);
    await expect(other.locator("#look")).toContainText("Frameshift.");
    await other.close();
    await page.evaluate(() => (window.location.hash = "#v=cross&trait=peas&mother=RrYy&father=rryy&families=9999&zz=1"));
    await expect(look(page)).toContainText("1/4");
    await expect(page.locator("#notice-text")).toContainText("families, zz");
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.locator("#share").click();
    await expect(page.locator("#notice-text")).toContainText("copied");
  });

  test("a plain link goes to its place on the page", async ({ page }) => {
    await open(page, { hash: "#quiz" });
    await expect(page.locator("#quiz-title")).toBeInViewport();
    await expect(page.locator("#notice")).toBeHidden();
    await page.locator('a[href="#glossary"]').first().click();
    await expect(page.locator("#glossary-title")).toBeInViewport();
    await expect(page.locator("#notice")).toBeHidden();
  });

  test("damaged storage is put aside, what can be read is kept, and the page says so", async ({ page }) => {
    const bad = '{"v":1,"list":[{"id":"a1","seq":"ATGTAA"},{"id":"b2","seq":"<b>"}]}';
    await open(page, { local: { [`${NS}.progress`]: '{"v":1,"answers":[', [`${NS}.sequences`]: bad } });
    await expect(page.locator("#notice-text")).toContainText("could not be read in full");
    expect(await stored(page, "progress.backup")).toBe('{"v":1,"answers":[');
    expect(await stored(page, "sequences.backup")).toBe(bad);
    expect(await own(page)).toEqual(["ATGTAA"]);
  });

  test("with blocked storage everything works for the visit, and nothing is said to be saved", async ({ page }) => {
    await page.addInitScript(() => {
      for (const name of ["getItem", "setItem"]) Storage.prototype[name] = function blocked() { throw new DOMException("blocked", "SecurityError"); };
    });
    await page.goto(PAGE);
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#notice")).toBeVisible();
    await page.locator("#dna").fill(GENE);
    await expect(page.locator("#dna-state")).toContainText("Kept until you close the page.");
    await page.locator("#dna-pick").selectOption("ex:hbb");
    await page.locator("#dna-pick").selectOption({ label: "My sequence 1: ATGGCTTGGA…" });
    await expect(page.locator("#dna")).toHaveValue(GENE);
    await page.locator("#q1-0").check();
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("h1")).toHaveText("DNA-labbet");
    await expect(page.locator("#quiz-score")).toContainText("1 av 12");
  });

  test("the language changes every part, keeps the state and what is half typed, and is remembered", async ({ page }) => {
    await open(page, { hash: "#v=gene&ex=hbb" });
    await page.locator("#reset").click();
    await step(page, 7);
    await page.locator("#fold-aminos summary").click();
    await page.locator("#dna").fill("ATGXX");
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page).toHaveTitle("DNA-labbet");
    await expect(page.locator("#dna")).toHaveValue("ATGXX");
    await expect(page.locator("#dna-state")).toContainText("tecken är inte");
    expect(await at(page)).toBe(7);
    await expect(page.locator("#fold-aminos")).toHaveAttribute("open", "");
    await expect(page.locator("#fold-aminos")).toContainText("metionin");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  });

  test("one h1, headings in order, unique ids, and every control has a name", async ({ page }) => {
    await open(page);
    for (const id of SCENES) {
      await show(page, id);
      if (id === "gel") await page.locator("#set-show button").nth(1).click();
      if (id === "pedigree") await page.locator("#check-tree").click();
      const result = await page.evaluate(() => {
        const levels = [...document.querySelectorAll("h1, h2, h3, h4")].map((el) => Number(el.tagName[1]));
        const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
        const dangling = [...document.querySelectorAll("[aria-labelledby], [aria-describedby]")].flatMap((el) => `${el.getAttribute("aria-labelledby") ?? ""} ${el.getAttribute("aria-describedby") ?? ""}`.trim().split(/\s+/)).filter((x) => !document.getElementById(x));
        return { h1: levels.filter((l) => l === 1).length, jumps: levels.filter((l, i) => i && l > levels[i - 1] + 1).length, twice: ids.filter((x, i) => ids.indexOf(x) !== i), dangling };
      });
      expect(result, id).toEqual({ h1: 1, jumps: 0, twice: [], dangling: [] });
      for (const el of await page.locator("#lab :is(button, select, input, textarea, canvas, summary):visible").all()) await expect(el).toHaveAccessibleName(/\S/);
    }
  });

  test("the keyboard: Tab reaches the controls in order, focus stays put, typing is never a shortcut", async ({ page }) => {
    await open(page);
    await page.keyboard.press("Tab");
    await expect(page.locator(".skip")).toBeFocused();
    await page.locator('[data-group-id="cell"]').focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('#subs [data-scene="copy"]')).toHaveAttribute("aria-pressed", "true");
    await page.locator('#subs [data-scene="mitosis"]').focus();
    await page.keyboard.press("Space");
    await expect(page.locator('#subs [data-scene="mitosis"]')).toBeFocused();
    await page.keyboard.press("r");
    await page.keyboard.press(".");
    await page.keyboard.press(".");
    expect(await at(page)).toBe(2);
    await page.keyboard.press(",");
    expect(await at(page)).toBe(1);
    await expect(page.locator("#live")).toContainText((await look(page).textContent()).slice(0, 20));
    await page.keyboard.press("r");
    expect(await at(page)).toBe(0);
    await page.locator("#set-pairs").focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#set-pairs")).toHaveValue("3");
    await expect(page.locator("#set-pairs")).toBeFocused();
    await page.locator("#glossary-q").focus();
    await page.keyboard.type(". r");
    expect(await at(page)).toBe(0);
    await page.locator("details", { has: page.locator("#shortcuts") }).locator("summary").click();
    await page.locator("#shortcuts").uncheck();
    await page.locator("#lab").focus();
    await page.keyboard.press(".");
    expect(await at(page)).toBe(0);
  });
});

test.describe("playing", () => {
  test.use({ reducedMotion: "no-preference", viewport: { width: 1280, height: 900 } });

  test("starts by itself; pause freezes it, Space starts it again, and it stops at the end", async ({ page }) => {
    await open(page);
    await expect(page.locator("#reduced-note")).toBeHidden();
    expect(await playing(page)).toBe("true");
    await expect.poll(() => at(page)).toBeGreaterThan(0);
    await page.locator("#spin").click(); // the helix turns on its own until it is stopped
    await page.locator("#play").click();
    await frames(page, 2);
    const stopped = await at(page);
    const images = [await picture(page), await picture(page, "side")];
    await frames(page, 6);
    expect(await at(page)).toBe(stopped);
    expect([await picture(page), await picture(page, "side")]).toEqual(images);
    await page.locator("#speed").selectOption("8");
    await page.locator("#lab").focus();
    await page.keyboard.press("Space");
    await expect.poll(() => at(page)).toBeGreaterThan(stopped);
    await page.locator("#jump-protein").click();
    await step(page, 1);
    await page.locator("#play").click(); // from the end it begins again
    await expect.poll(() => at(page)).toBeLessThan(20);
  });

  test("the helix turns until it is stopped, and everything rests while the lab is off the screen", async ({ page }) => {
    await open(page);
    const first = await picture(page, "side");
    await expect.poll(async () => (await picture(page, "side")).sum).not.toBe(first.sum);
    await page.locator("#source-list").scrollIntoViewIfNeeded();
    await expect(page.locator("#stages")).not.toBeInViewport();
    await frames(page, 4);
    const rested = [await at(page), (await picture(page, "side")).sum];
    await frames(page, 6);
    expect([await at(page), (await picture(page, "side")).sum]).toEqual(rested);
  });

  test("a link to a sequence is shown still, and a plain link starts nothing", async ({ page }) => {
    await open(page, { hash: "#v=gene&dna=ATGCCCTAA" });
    expect(await playing(page)).toBe("false");
    await expect(page.locator("#dna")).toHaveValue("ATGCCCTAA");
  });
});
