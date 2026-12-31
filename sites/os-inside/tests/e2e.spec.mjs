import { colours, expect, k, NS, open, run, set, state, test } from "./helpers.mjs";

const say = (page) => page.locator("#say");

test("the programs run and the rules are compared", async ({ page }) => {
  await open(page);
  await expect(say(page)).toHaveText("A is running. Nobody is waiting.");
  await k(page, "next").click();
  await k(page, "next").click();
  await expect(say(page)).toHaveText("A is running. In the queue: B.");
  await run(page, 900);
  await expect(say(page)).toContainText("All are finished. The programs waited 4.8 steps on average");
  await expect(k(page, "next")).toBeDisabled();
  await expect(page.locator("#compare tr.now")).toContainText("First come");
  expect(await colours(page)).toBeGreaterThan(20);
  await k(page, "plan-srtf").click();
  await expect(page.locator("#compare tr.now")).toHaveText("Least left3.00.595");
  expect((await state(page)).time).toBe(0);
});

test("the length of a turn only matters when taking turns", async ({ page }) => {
  await open(page);
  await expect(k(page, "quantum")).toBeDisabled();
  await k(page, "plan-rr").click();
  await expect(k(page, "quantum")).toBeEnabled();
  await set(page, "quantum", 1);
  await set(page, "swap", 1);
  await run(page, 1500);
  await expect(say(page)).toContainText("All are finished");
  const before = (await state(page)).jobs;
  await k(page, "jobs-random").click();
  expect((await state(page)).jobs).not.toEqual(before);
});

test("more memory can make it worse", async ({ page }) => {
  await open(page, { url: "?lab=memory" });
  await expect(page.locator("#compare tbody tr").first()).toHaveText("Oldest1291055");
  await expect(page.locator("#facts")).toContainText("Bélády's anomaly");
  await run(page, 1200);
  await expect(say(page)).toHaveText("Finished. 9 of 12 pages had to be fetched from disk.");
  await set(page, "frames", 4);
  await run(page, 1200);
  await expect(say(page)).toHaveText("Finished. 10 of 12 pages had to be fetched from disk.");
});

test("the visitor can cause a deadlock and prevent it", async ({ page }) => {
  await open(page, { url: "?lab=locks" });
  for (const i of [0, 1, 0, 1]) await k(page, `step-${i}`).click();
  await expect(say(page)).toContainText("Deadlock! A → B");
  await expect(k(page, "step-0")).toBeDisabled();
  await k(page, "fix-order").click();
  await expect(say(page)).toHaveText("All locks are free.");
  await run(page, 2400);
  expect((await state(page)).stuck).toEqual([]);
  await expect(k(page, "step-4")).toBeHidden();
  await set(page, "programs", 5);
  await expect(k(page, "step-4")).toBeVisible();
});

test("the race loses an addition, and a lock saves it", async ({ page }) => {
  await open(page, { url: "?lab=race" });
  for (const i of [0, 1, 0, 1, 0, 1]) await k(page, `race-${i}`).click();
  expect((await state(page)).value).toBe(1);
  await expect(page.locator("#log li")).toHaveCount(6);
  await run(page, 900);
  await expect(say(page)).toContainText(/The answer was \d/);
  await k(page, "many").click();
  await expect(page.locator("#many li")).toHaveCount(5);
  await k(page, "locked").check();
  await expect(page.locator("#many")).toHaveCount(0);
  await k(page, "many").click();
  await expect(page.locator("#many li").last()).toContainText("1,000");
  await run(page, 1800);
  await expect(say(page)).toHaveText("The answer was 6. This time it was right.");
});

test("pressing run when all is finished starts again", async ({ page }) => {
  await open(page);
  await run(page, 900);
  await k(page, "play").click();
  await expect(k(page, "play")).toHaveText("Pause");
  expect((await state(page)).time).toBeLessThan(5);
});

test("the choice of lab is saved", async ({ page }) => {
  await open(page);
  await k(page, "lab-race").click();
  await page.reload();
  expect((await state(page)).lab).toBe("race");
});

test("a strange lab is ignored", async ({ page }) => {
  await open(page, { url: "?lab=toString", local: { [`${NS}lab`]: "nothing" } });
  expect((await state(page)).lab).toBe("cpu");
});

test("time goes by itself unless motion is unwanted", async ({ page }) => {
  await open(page, { motion: "no-preference" });
  await expect(k(page, "play")).toHaveText("Pause");
  await expect.poll(async () => (await state(page)).time).toBeGreaterThan(0);
  await k(page, "play").click();
  await expect(k(page, "play")).toHaveText("Run");
});
