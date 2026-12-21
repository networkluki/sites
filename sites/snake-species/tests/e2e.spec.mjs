// Browser tests: catalogue, filters, search, sort, table, dialog (keyboard, focus, deep link),
// comparison, Sweden, first aid, quiz and storage, language switch. Every test fails on console
// problems or requests to other hosts.
import { filterSpecies } from "../logic.js";
import { QUESTIONS } from "../quiz.js";
import { SPECIES, getSpecies } from "../species.js";
import { defaultState } from "../urlstate.js";
import { NS, PAGE, expect, expectNoBrokenNumbers, open, stored, test } from "./helpers.mjs";

const TOTAL = SPECIES.length;
const cards = (page) => page.locator("#grid > li.card");
const cardIds = (page) => cards(page).evaluateAll((nodes) => nodes.map((n) => n.dataset.id));
const viewer = (page) => page.locator("#viewer");
const opener = (page, id) => page.locator(`#grid [data-open="${id}"]`);
const expected = (over, lang = "en") => filterSpecies({ ...defaultState(), ...over }, lang).map((x) => x.id);
const hash = (page) => new URL(page.url()).hash;

test.describe("catalogue", () => {
  test("shows every species with status in words and as an icon, and no broken text", async ({ page }) => {
    await open(page);
    expect(await cardIds(page)).toEqual(expected({}));
    await expect(page.locator("#shown")).toHaveText(`${TOTAL} of ${TOTAL} species shown.`);
    const words = { dangerous: "Dangerous venom", venomous: "Venomous", mild: "Mildly venomous", none: "No venom" };
    for (const x of SPECIES) {
      const card = page.locator(`#grid li[data-id="${x.id}"]`);
      await expect(card.locator(".badge span")).toHaveText(words[x.status]);
      await expect(card.locator(`.badge svg.s-${x.status}`)).toHaveCount(1);
    }
    await expect(page.locator("#legend li")).toHaveCount(4);
    await expect(page.locator('#grid li[data-id="vipera-berus"] svg.snake')).toHaveAttribute("aria-label", /European adder, not for identification/);
    await expect(page.locator("#art-note")).toContainText("not for identification");
    await expectNoBrokenNumbers(page);
  });

  test("status, continent and family filters combine, and reset", async ({ page }) => {
    await open(page);
    await page.selectOption("#f-status", "dangerous");
    await expect.poll(() => cardIds(page)).toEqual(expected({ status: "dangerous" }));
    await page.selectOption("#f-region", "africa");
    await page.selectOption("#f-family", "Viperidae");
    await expect.poll(() => cardIds(page)).toEqual(["bitis-gabonica", "bitis-arietans"]);
    expect(hash(page)).toBe("#status=dangerous&region=africa&family=Viperidae");
    await page.selectOption("#f-status", "none");
    await expect(page.locator("#shown")).toHaveText("No species match these filters.");
    await page.click("#reset");
    await expect(cards(page)).toHaveCount(TOTAL);
    await expect(page.locator("#f-region")).toHaveValue("all");
    expect(hash(page)).toBe("");
  });

  test("search in Swedish, English and scientific names, shown as text", async ({ page }) => {
    await open(page);
    for (const [query, id] of [["askulapsnok", "zamenis-longissimus"], ["Äskulapsnok", "zamenis-longissimus"], ["black mamba", "dendroaspis-polylepis"], ["ophiophagus", "ophiophagus-hannah"], ["kungskobra", "ophiophagus-hannah"]]) {
      await page.fill("#f-q", query);
      await expect.poll(() => cardIds(page), query).toEqual([id]);
    }
    await expect(page.locator("#shown")).toHaveText(`1 of ${TOTAL} species shown.`);
    await page.fill("#f-q", "<img src=x onerror=alert(1)>");
    await expect(page.locator("#shown")).toHaveText("No species match these filters.");
    await expect(page.locator("main img")).toHaveCount(0);
    expect(decodeURIComponent(page.url())).not.toContain("<");
  });

  test("sort by length", async ({ page }) => {
    await open(page);
    await page.selectOption("#f-sort", "long");
    await expect.poll(() => cardIds(page)).toEqual(expected({ sort: "long" }));
    expect((await cardIds(page))[0]).toBe("malayopython-reticulatus");
    await page.selectOption("#f-sort", "short");
    await expect.poll(async () => (await cardIds(page))[0]).toBe("tetracheilostoma-carlae");
  });

  test("the table shows the same species and opens the details", async ({ page }) => {
    await open(page, { hash: "#region=europe" });
    await page.check("#f-table");
    await expect(page.locator("#grid")).toBeHidden();
    const rows = page.locator("#table tbody tr");
    expect(await rows.evaluateAll((nodes) => nodes.map((n) => n.dataset.id))).toEqual(expected({ region: "europe" }));
    await expect(page.locator('#table tr[data-id="vipera-berus"]')).toContainText("Vipera berus");
    await expect(page.locator('#table tr[data-id="vipera-berus"]')).toContainText("Venomous");
    expect(hash(page)).toBe("#region=europe&view=table");
    const button = page.locator('#table [data-open="vipera-berus"]');
    await button.click();
    await expect(viewer(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(button).toBeFocused();
  });

  test("filters come back from the hash; a bad hash is ignored with a notice", async ({ page }) => {
    await open(page, { hash: "#status=mild&sort=long" });
    expect(await cardIds(page)).toEqual(expected({ status: "mild", sort: "long" }));
    await expect(page.locator("#f-status")).toHaveValue("mild");
    await page.evaluate(() => { window.location.hash = "#status=friendly&q=%3Cb%3E&s=nessie"; });
    await expect(page.locator("#notice-text")).toHaveText("Parts of the link were not understood and were ignored: status, q, s.");
    await expect(cards(page)).toHaveCount(TOTAL);
    await expect(viewer(page)).toBeHidden();
    await page.click("#notice-close");
    await expect(page.locator("#notice")).toBeHidden();
  });
});

test.describe("details", () => {
  test("opens from a card with status, warning, facts and sources; Esc returns focus", async ({ page }) => {
    await open(page);
    await opener(page, "ophiophagus-hannah").click();
    await expect(viewer(page)).toBeVisible();
    expect(hash(page)).toBe("#s=ophiophagus-hannah");
    await expect(page.locator("#v-title")).toHaveText("King cobra");
    await expect(page.locator("#v-sci")).toHaveText("Ophiophagus hannah");
    await expect(page.locator("#v-status")).toContainText("Dangerous: a bite can be life-threatening");
    await expect(page.locator("#v-warn")).toContainText("emergency");
    await expect(page.locator("#v-facts")).toContainText("about 300–370\u00a0cm");
    await expect(page.locator("#v-facts")).toContainText("Kungskobra");
    await expect(page.locator("#v-facts")).toContainText("Vulnerable (VU), IUCN 2012");
    await expect(page.locator("#v-art svg[role=img]")).toHaveAttribute("aria-label", /not for identification/);
    const links = await page.locator("#v-src a").evaluateAll((nodes) => nodes.map((n) => [n.protocol, n.rel]));
    expect(links).toHaveLength(getSpecies("ophiophagus-hannah").src.length);
    for (const link of links) expect(link).toEqual(["https:", "noopener noreferrer"]);
    await expect(page.locator("#v-close")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(viewer(page)).toBeHidden();
    await expect(opener(page, "ophiophagus-hannah")).toBeFocused();
    expect(hash(page)).toBe("");
  });

  test("the warning follows the status: none for a snake without venom", async ({ page }) => {
    await open(page, { hash: "#s=vipera-berus" });
    await expect(page.locator("#v-warn")).toContainText("Always seek medical care at once");
    await page.keyboard.press("Escape");
    await opener(page, "python-regius").click();
    await expect(page.locator("#v-status")).toContainText("No venom that harms people");
    await expect(page.locator("#v-warn")).toBeHidden();
  });

  test("the first-aid link closes the dialog and goes to the section", async ({ page }) => {
    await open(page, { hash: "#s=naja-naja" });
    await page.click("#v-warn a");
    await expect(viewer(page)).toBeHidden();
    await expect(page.locator("#bite-title")).toBeFocused();
    await expect(page.locator("#bite-title")).toBeInViewport();
  });

  test("arrow keys and buttons step through the filtered list and wrap", async ({ page }) => {
    await open(page, { hash: "#region=sea" });
    const order = expected({ region: "sea" });
    await opener(page, order[0]).click();
    await expect(page.locator("#v-pos")).toHaveText(`1 of ${order.length}`);
    await page.keyboard.press("ArrowLeft");
    await expect(viewer(page)).toHaveAttribute("data-id", order.at(-1));
    await page.keyboard.press("ArrowRight");
    await expect(viewer(page)).toHaveAttribute("data-id", order[0]);
    await page.click("#v-next");
    await expect(viewer(page)).toHaveAttribute("data-id", order[1]);
    expect(hash(page)).toBe(`#region=sea&s=${order[1]}`);
    await page.click("#v-close");
    await expect(opener(page, order[0])).toBeFocused();
  });

  test("focus stays inside the dialog", async ({ page }) => {
    await open(page);
    await opener(page, "vipera-berus").click();
    const inside = () => page.evaluate(() => Boolean(document.activeElement?.closest("#viewer")));
    for (let i = 0; i < 16; i++) {
      await page.keyboard.press("Tab");
      expect(await inside()).toBe(true);
    }
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press("Shift+Tab");
      expect(await inside()).toBe(true);
    }
  });

  test("a deep link opens the species; back in the page the hash steers the dialog", async ({ page }) => {
    await open(page, { hash: "#s=crotalus-cerastes" });
    await expect(page.locator("#v-title")).toHaveText("Sidewinder");
    await page.keyboard.press("Escape");
    await expect(opener(page, "crotalus-cerastes")).toBeFocused();
    await page.evaluate(() => { window.location.hash = "#s=boa-constrictor"; });
    await expect(page.locator("#v-title")).toHaveText("Boa constrictor");
  });

  test("a bad species id is ignored with a notice", async ({ page }) => {
    await open(page, { hash: "#s=%3Cscript%3E" });
    await expect(viewer(page)).toBeHidden();
    await expect(page.locator("#notice-text")).toContainText("ignored: s");
  });

  test("species without a Swedish name show the scientific name in Swedish", async ({ page }) => {
    await open(page, { lang: "sv", hash: "#s=notechis-scutatus" });
    await expect(page.locator("#v-title i[lang=la]")).toHaveText("Notechis scutatus");
    await expect(page.locator("#v-sci")).toBeHidden();
    await expect(page.locator("#v-facts")).toContainText("Tiger snake");
    await expect(page.locator("#v-facts")).toContainText("Inget etablerat svenskt namn hittades");
  });
});

test.describe("compare", () => {
  test("bars to one scale with the person, and a table side by side", async ({ page }) => {
    await open(page);
    await expect(page.locator("#compare-result")).toHaveText("Choose at least two species to compare them.");
    await page.selectOption("#c-0", "vipera-berus");
    await page.selectOption("#c-1", "malayopython-reticulatus");
    await expect(page.locator("#compare-result .bar-row")).toHaveCount(3);
    expect(hash(page)).toBe("#c=vipera-berus,malayopython-reticulatus");
    const width = (sel) => page.locator(sel).evaluate((n) => n.getBoundingClientRect().width);
    const full = await width("#compare-result .bars");
    expect((await width("#compare-result .person")) / full).toBeCloseTo(180 / 800, 2);
    expect((await width('[data-bar="malayopython-reticulatus"] .bar-max')) / full).toBeCloseTo(770 / 800, 2);
    expect((await width('[data-bar="malayopython-reticulatus"] .bar-typical')) / full).toBeCloseTo(600 / 800, 2);
    expect((await width('[data-bar="vipera-berus"] .bar-max')) / full).toBeCloseTo(90 / 800, 2);
    await expect(page.locator("#compare-result .note")).toContainText("8\u00a0metres");
    const venom = page.locator("#compare-result tbody tr").first();
    await expect(venom).toContainText("Venomous: needs medical care");
    await expect(venom).toContainText("No venom that harms people");
    // A species chosen in one list is not offered in the others.
    await expect(page.locator('#c-2 option[value="vipera-berus"]')).toHaveCount(0);
    await page.selectOption("#c-1", "");
    await expect(page.locator("#compare-result .bar-row")).toHaveCount(0);
  });

  test("adding from the details keeps at most three; the hash brings them back", async ({ page }) => {
    await open(page, { hash: "#c=vipera-berus,naja-naja,boa-constrictor&s=python-regius" });
    await page.click("#v-compare");
    await page.keyboard.press("Escape");
    await expect(page.locator("#notice-text")).toHaveText("Ball python was added to the comparison.");
    await expect(page.locator("#c-2")).toHaveValue("python-regius");
    expect(hash(page)).toBe("#c=vipera-berus,naja-naja,python-regius");
    await expect(page.locator("#compare-result thead [data-open]")).toHaveCount(3);
  });
});

test.describe("sections", () => {
  test("snakes in Sweden: three species, the table, the rule and the exception", async ({ page }) => {
    await open(page, { lang: "sv" });
    await expect(page.locator("#trio > li h3")).toHaveText(["Huggorm", "Vanlig snok", "Hasselsnok"]);
    await expect(page.locator("#trio > li .badge")).toHaveText(["Giftig", "Inget gift", "Inget gift"]);
    await expect(page.locator("#sweden-table tbody tr")).toHaveCount(8);
    await expect(page.locator("#sweden")).toContainText("förbjudet att döda, skada eller fånga ormar");
    await expect(page.locator("#sweden")).toContainText("Undantaget är om du hittar en huggorm på din tomt");
    await expect(page.locator("#sweden")).toContainText("helt svarta huggormar");
    await expect(page.locator('#sweden-src a[href*="naturvardsverket.se"]')).toHaveCount(1);
    await page.locator('#trio [data-open="natrix-natrix"]').click();
    await expect(page.locator("#v-title")).toHaveText("Vanlig snok");
  });

  test("first aid: emergency number, disclaimer, do and do not, in both languages", async ({ page }) => {
    await open(page);
    const bite = page.locator("#bite");
    await expect(page.locator("#urgent")).toContainText("112 in Sweden");
    await expect(page.locator(".bite-call a")).toHaveAttribute("href", "tel:112");
    await expect(page.locator(".bite-call a")).toHaveText("Call 112");
    await expect(bite).toContainText("call the local emergency number");
    await expect(bite).toContainText(/010-456\s67\s00/);
    await expect(page.locator("#bite-disclaimer")).toBeVisible();
    await expect(page.locator("#bite-disclaimer")).toContainText("general information, not medical advice");
    await expect(page.locator("#bite-do li")).toHaveCount(7);
    await expect(page.locator("#bite-dont li")).toHaveCount(6);
    await expect(page.locator("#bite-dont")).toContainText("Do not tie a tourniquet");
    await expect(page.locator('#bite-src a[href*="1177.se"]')).toHaveCount(1);
    await page.click('[data-ui-lang="sv"]');
    await expect(page.locator("#urgent")).toContainText("112 i Sverige");
    await expect(page.locator(".bite-call a")).toHaveText("Ring 112");
    await expect(page.locator("#bite-disclaimer")).toContainText("allmän information, inte medicinsk rådgivning");
    await expect(page.locator("#bite-do")).toContainText("Håll den bitna kroppsdelen stilla");
    await expect(page.locator("#bite-dont")).toContainText("Försök inte suga ut giftet");
  });

  test("facts, movement drawings, records and myths", async ({ page }) => {
    await open(page);
    await expect(page.locator("#fact-list article")).toHaveCount(11);
    await expect(page.locator("#move-list svg[role=img]")).toHaveCount(4);
    const myth = page.locator('#myth-list details[data-myth="rhyme"]');
    await expect(myth.locator("p").first()).toBeHidden();
    await myth.locator("summary").click();
    await expect(myth.locator("p").first()).toContainText("Do not trust them");
    // An open myth stays open when the language changes.
    await page.click('[data-ui-lang="sv"]');
    await expect(myth.locator("p").first()).toContainText("Lita inte på dem");
    await page.locator('#records [data-open="eunectes-murinus"]').click();
    await expect(page.locator("#v-title")).toHaveText("Grön anakonda");
  });

  test("glossary search and sources", async ({ page }) => {
    await open(page);
    await expect(page.locator("#glossary-list dt")).toHaveCount(31);
    await page.fill("#g-q", "fridlyst");
    await expect(page.locator("#g-fridlyst")).toBeVisible();
    await page.fill("#g-q", "zzqx");
    await expect(page.locator("#glossary-count")).toHaveText("No terms match.");
    const hrefs = await page.locator("#sources a").evaluateAll((nodes) => nodes.map((n) => n.protocol));
    expect(hrefs.length).toBeGreaterThan(100);
    expect(new Set(hrefs)).toEqual(new Set(["https:"]));
  });
});

test.describe("quiz and storage", () => {
  test("answers are scored, saved and survive a reload; clearing needs confirmation", async ({ page }) => {
    await open(page);
    const [q, second] = QUESTIONS;
    await page.check(`#${q.id}-${q.answer}`);
    await expect(page.locator(`#quiz-${q.id} .feedback`)).toContainText("Correct!");
    await expect(page.locator(`#${q.id}-${q.answer}`)).toBeFocused();
    await page.check(`#${second.id}-0`);
    await expect(page.locator(`#quiz-${second.id} .feedback`)).toContainText("The answer is: Call 112 at once");
    await expect(page.locator("#quiz-score")).toHaveText("1 of 2 answered correctly (10 questions).");
    expect(JSON.parse(await stored(page, "quiz"))).toEqual({ v: 1, answers: { [q.id]: q.answer, [second.id]: 0 } });
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator(`#${q.id}-${q.answer}`)).toBeChecked();
    await page.click("#quiz-clear");
    await expect(page.locator("#quiz-no")).toBeFocused();
    await page.click("#quiz-no");
    expect(await stored(page, "quiz")).not.toBeNull();
    await page.click("#quiz-clear");
    await page.click("#quiz-yes");
    expect(await stored(page, "quiz")).toBeNull();
    await expect(page.locator("#quiz-score")).toHaveText("0 of 0 answered correctly (10 questions).");
  });

  test("a quiz link opens the species without losing the filters", async ({ page }) => {
    await open(page, { hash: "#status=none" });
    await page.check("#q3-0");
    await page.click("#quiz-q3 .feedback a");
    await expect(page.locator("#v-title")).toHaveText("Reticulated python");
    await page.keyboard.press("Escape");
    await expect(page.locator("#quiz-q3 .feedback a")).toBeFocused();
    expect(hash(page)).toBe("#status=none");
  });

  test("corrupt progress is backed up, not lost, and the page still works", async ({ page }) => {
    await open(page, { local: { [`${NS}.quiz`]: "{not json<script>" } });
    await expect(page.locator("#notice-text")).toHaveText("Saved quiz answers could not be read. They were kept as a backup and the quiz starts over.");
    expect(await stored(page, "quiz.backup")).toBe("{not json<script>");
    expect(await stored(page, "quiz")).toBeNull();
    await expect(cards(page)).toHaveCount(TOTAL);
  });

  test("blocked storage does not break the page", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
    });
    await page.goto(PAGE);
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await page.check("#q1-1");
    await expect(page.locator("#notice-text")).toContainText("does not allow saving");
    await expect(page.locator("#quiz-q1 .feedback")).toContainText("Correct!");
  });
});

test.describe("language", () => {
  test("switching to Swedish translates everything and is remembered", async ({ page }) => {
    await open(page);
    await page.click('[data-ui-lang="sv"]');
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page).toHaveTitle("Världens ormar");
    await expect(page.locator("h1")).toHaveText("Världens ormar");
    await expect(page.locator("#shown")).toHaveText(`${TOTAL} av ${TOTAL} arter visas.`);
    expect(await cardIds(page)).toEqual(expected({}, "sv"));
    await expect(page.locator('#grid li[data-id="dendroaspis-polylepis"] h3')).toHaveText("Svart mamba");
    expect(await stored(page, "lang")).toBe("sv");
    await expectNoBrokenNumbers(page);
    await page.reload();
    await expect(page.locator("h1")).toHaveText("Världens ormar");
  });

  test("the browser language is used when nothing is stored", async ({ browser }) => {
    const context = await browser.newContext({ locale: "sv-SE" });
    const page = await context.newPage();
    await page.goto(PAGE);
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await context.close();
  });
});
