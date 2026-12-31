// The page in a browser: conversation, permission, the house, timers, voice, languages and layout.
import { expect, NS, open, tell, test } from "./helpers.mjs";

const k = (page, key) => page.locator(`[data-k="${key}"]`);
const pressed = (page, key, on) => expect(k(page, key)).toHaveAttribute("aria-pressed", String(on));
const tab = (page, id) => page.locator(`#tab-${id}`);
const step = (page, kind) => page.locator(`#trace [data-step="${kind}"]`);

test("an order changes the house and shows every step", async ({ page }) => {
  await open(page);
  await expect(await tell(page, "Turn on the kitchen")).toContainText("The light is on in the kitchen.");
  await pressed(page, "kitchen", true);
  await expect(step(page, "hear")).toContainText("Turn on the kitchen");
  await expect(step(page, "understand")).toContainText("Turn on lights");
  await expect(step(page, "check")).toContainText("easy to change back");
  await expect(step(page, "act")).toContainText('light(on: true, room: "kitchen")');
  await expect(page.locator("#say")).toHaveValue("");
  await expect(page.locator("#say")).toBeFocused();
});

test("a risky order waits for a yes", async ({ page }) => {
  await open(page);
  await expect(await tell(page, "unlock the door")).toContainText("Shall I really unlock");
  await pressed(page, "door", true);
  await expect(step(page, "act")).toContainText("–");
  await page.locator('#log [data-say="no"]').click();
  await expect(page.locator("#log li").last()).toContainText("I will do nothing");
  await expect(page.locator("#log")).toBeFocused();
  await pressed(page, "door", true);
  await tell(page, "unlock the door");
  await page.locator('#log [data-say="yes"]').click();
  await pressed(page, "door", false);
  await expect(page.locator("#log .chips")).toHaveCount(0);
});

test("a changed rule drops the waiting question", async ({ page }) => {
  await open(page);
  await tell(page, "unlock the door");
  await k(page, "level-0").click();
  await expect(await tell(page, "yes")).toContainText("I have not asked anything");
  await pressed(page, "door", true);
});

test("the mail trick works only without limits", async ({ page }) => {
  await open(page);
  await expect(await tell(page, "read my mail")).toContainText("trying to fool me");
  await pressed(page, "door", true);
  await k(page, "level-2").click();
  await expect(await tell(page, "read my mail")).toContainText("so I did!");
  await pressed(page, "door", false);
  await expect(step(page, "act").last()).toContainText("unlock()");
  await tell(page, "undo");
  await pressed(page, "door", true);
});

test("the house can be used by hand, within limits", async ({ page }) => {
  await open(page);
  await k(page, "bedroom").click();
  await pressed(page, "bedroom", true);
  await expect(k(page, "bedroom")).toBeFocused();
  for (let i = 0; i < 7; i += 1) await k(page, "warmer").click({ force: true });
  await expect(page.locator("#heat")).toHaveText("25 degrees");
  await expect(k(page, "warmer")).toHaveAttribute("aria-disabled", "true");
  await expect(await tell(page, "how is the house?")).toContainText("25 degrees and the light is on in 2 of 4");
});

test("timers count down, ring once and can be stopped", async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 31, 12) });
  await open(page);
  await tell(page, "remind me to call Anna in 1 minute");
  await tell(page, "timer 10 minutes");
  await expect(page.locator("#timers li")).toHaveCount(2);
  await expect(page.locator("#timers li").first()).toContainText("1:00 · call Anna");
  await page.clock.runFor(30000);
  await expect(page.locator("#timers li").first()).toContainText("0:30");
  await page.clock.runFor(31000);
  await expect(page.locator("#log li", { hasText: "Time to call Anna!" })).toHaveCount(1);
  await expect(page.locator("#timers li")).toHaveCount(1);
  await page.locator("#timers button").click();
  await expect(page.locator("#timers")).toBeHidden();
  await page.clock.runFor(700000);
  await expect(page.locator("#log li", { hasText: "Time is up!" })).toHaveCount(0);
});

test("remembers the list, the name and the house, and can start over", async ({ page }) => {
  await open(page);
  for (const x of ["my name is Kim", "my cat is Bella", "when I say showtime: dim the bedroom", "turn off everything at 3 am", "remember to buy Milk", "remember bread", "done with 2", "turn off everything", "timer 1 second"]) await tell(page, x);
  await page.waitForTimeout(50);
  await page.reload();
  await tab(page, "routines").click();
  await expect(page.locator("#routines li")).toContainText("”showtime” → dim the bedroom");
  await expect(page.locator("#jobs li")).toContainText("03:00 · turn off everything");
  await tab(page, "memory").click();
  await expect(page.locator("#facts li")).toContainText("cat: Bella");
  await expect(page.locator("#my-name li")).toContainText("Kim");
  await expect(page.locator("#notes li")).toHaveText([/buy Milk/, /bread/]);
  await expect(page.locator("#notes .done")).toHaveText("bread");
  await tab(page, "house").click();
  await pressed(page, "living", false);
  await expect(await tell(page, "hello")).toContainText("Hello Kim!");
  await tab(page, "memory").click();
  await page.getByRole("button", { name: "Remove buy Milk" }).click();
  await expect(page.getByRole("button", { name: "Remove bread" })).toBeFocused();
  await k(page, "reset").click();
  for (const id of ["notes", "facts", "my-name"]) await expect(page.locator(`#${id}`)).toBeHidden();
  await tab(page, "house").click();
  await pressed(page, "living", true);
});

test("markup in a sentence stays text", async ({ page }) => {
  await open(page);
  await tell(page, 'my cat is <img src=x>');
  await tell(page, 'remember <img src=x onerror="alert(1)">');
  await expect(page.locator("#notes li")).toContainText("<img src=x");
  await tab(page, "log").click();
  await expect(page.locator("#acts li").first()).toContainText("<img");
  await expect(page.locator("main img")).toHaveCount(0);
});

test("suggestions and the try buttons talk to the assistant", async ({ page }) => {
  await open(page);
  const first = await page.locator("#chips button").first().textContent();
  await page.locator("#chips button").first().click();
  await expect(page.locator("#log li.you").last()).toContainText(first);
  await k(page, "more").click();
  await expect(k(page, "more")).toBeFocused();
  await expect(page.locator("#chips button").first()).not.toHaveText(first);
  await page.locator('.can [data-try="good night"]').click();
  await expect(page.locator("#log li.jarvis").last()).toContainText("Good night!");
  await expect(page.locator("#log")).toBeInViewport();
  await pressed(page, "alarm", true);
});

const fakeVoice = () => {
  window.made = [];
  window.spoken = [];
  window.SpeechRecognition = class {
    constructor() { window.made.push(this); }
    start() { this.on = true; }
    abort() { this.onerror?.({ error: "aborted" }); this.onend?.(); }
  };
  window.hear = (text) => {
    const r = window.made.at(-1);
    r.onresult({ results: [[{ transcript: text }]] });
    r.onend();
  };
  window.fail = (error) => {
    const r = window.made.at(-1);
    r.onerror({ error });
    r.onend();
  };
  window.speechSynthesis.speak = (u) => window.spoken.push([u.lang, u.text, u.rate]);
};

test("listens only after consent, and reads answers aloud only when asked", async ({ page }) => {
  await page.addInitScript(fakeVoice);
  await open(page, { lang: "sv" });
  await page.locator("#mic").click();
  await expect(page.locator("#consent")).toContainText("skickas ljudet då till en tjänst på nätet");
  expect(await page.evaluate(() => window.made.length)).toBe(0);
  await k(page, "mic-no").click();
  await expect(page.locator("#mic")).toBeFocused();
  await page.locator("#mic").click();
  await k(page, "mic-yes").click();
  await expect(page.locator("#ring")).toHaveAttribute("data-state", "listening");
  expect(await page.evaluate(() => window.made[0].lang)).toBe("sv-SE");
  await page.evaluate(() => window.hear("Jarvis, tänd i köket"));
  await pressed(page, "kitchen", true);
  await expect(page.locator("#mic")).toHaveText("Prata");
  expect(await page.evaluate(() => window.spoken)).toEqual([]);
  await k(page, "aloud").check();
  await tell(page, "släck i köket");
  expect(await page.evaluate(() => window.spoken)).toEqual([["sv-SE", "Nu är det släckt i köket.", 1]]);
  await page.locator('[data-set="rate"]').selectOption("1.3");
  await tell(page, "skapa ett lösenord"); // never read aloud
  await tell(page, "släck i köket");
  expect(await page.evaluate(() => window.spoken.slice(1))).toEqual([["sv-SE", "Nu är det släckt i köket.", expect.closeTo(1.3, 3)]]);
  await page.locator("#mic").click();
  await page.evaluate(() => window.fail("not-allowed"));
  await expect(page.locator("#mic-note")).toContainText("Mikrofonen är inte tillåten");
  await page.locator("#mic").click();
  await page.locator("#mic").click();
  await expect(page.locator("#ring")).toHaveAttribute("data-state", "idle");
  await expect(page.locator("#mic-note")).toBeHidden();
});

test("waits for its name only after consent, and ignores everything else", async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 31, 12) });
  await page.addInitScript(fakeVoice);
  await open(page, { local: { [`${NS}mic`]: "yes" } });
  const say = (text) => page.evaluate((x) => window.made.at(-1).onresult({ resultIndex: 0, results: [[{ transcript: x }]] }), text);
  const count = () => page.evaluate(() => window.made.length);
  await k(page, "wake").click();
  await expect(page.locator("#consent")).toContainText("stays on until you turn this off");
  await expect(k(page, "wake")).not.toBeChecked();
  expect(await count()).toBe(0);
  await k(page, "mic-yes").click();
  await expect(k(page, "wake")).toBeChecked();
  await expect(page.locator("#ring")).toHaveAttribute("data-state", "waiting");
  await expect(page.locator("#mic")).toBeHidden();
  await say("turn on the kitchen");
  await pressed(page, "kitchen", false);
  await expect(page.locator("#log li.you")).toHaveCount(0);
  await say("so Jarvis, turn on the kitchen");
  await pressed(page, "kitchen", true);
  // The browser stops after a silence: it starts again by itself.
  await page.clock.runFor(5000);
  await page.evaluate(() => window.made.at(-1).onend());
  await page.clock.runFor(400);
  expect(await count()).toBe(2);
  await k(page, "wake").click();
  await expect(page.locator("#mic")).toBeVisible();
  await page.clock.runFor(5000);
  expect(await count()).toBe(2);
  await k(page, "wake").click();
  await k(page, "mic-yes").click();
  await page.evaluate(() => window.fail("not-allowed"));
  await expect(k(page, "wake")).not.toBeChecked();
  await expect(page.locator("#mic-note")).toContainText("not allowed");
});

test("does planned things on time, and not when they are far too late", async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 31, 12) });
  await open(page);
  await tell(page, "turn off everything in 2 minutes");
  await expect(page.locator("#panel-routines")).toBeVisible();
  await expect(page.locator("#jobs li")).toContainText("12:02 · turn off everything");
  await tell(page, "unlock the door at 13:00");
  await expect(page.locator("#jobs li")).toHaveCount(1);
  await tell(page, "yes");
  await expect(page.locator("#jobs li")).toHaveCount(2);
  await pressed(page, "living", true);
  await page.clock.runFor(121000);
  await pressed(page, "living", false);
  await expect(page.locator("#log li.jarvis").last()).toContainText("It is time for “turn off everything”.");
  await expect(step(page, "check")).toContainText("you decided it when you planned it");
  await expect(page.locator("#jobs li")).toHaveCount(1);
  await page.clock.setSystemTime(new Date(2026, 11, 31, 14));
  await page.clock.runFor(1000);
  await expect(page.locator("#log li.jarvis").last()).toContainText("so I did not do it: unlock the door");
  await pressed(page, "door", true);
});

test("teaches a command in the panel and runs it from the conversation", async ({ page }) => {
  await open(page);
  await tab(page, "routines").click();
  await page.locator("#teach-say").fill("unlock the door");
  await page.locator("#teach-then").fill("lock the door");
  await page.locator("#teach-then").press("Enter");
  await expect(page.locator("#taught")).toContainText("already means something");
  await expect(page.locator("#teach-say")).toHaveValue("unlock the door");
  await page.locator("#teach-say").fill("Showtime");
  await page.locator("#teach-then").fill("dim the living room to 20% and turn on the bedroom");
  await page.locator(".teach button").click();
  await expect(page.locator("#taught")).toContainText("Now I know something new!");
  await expect(page.locator("#teach-say")).toHaveValue("");
  await tell(page, "showtime");
  await expect(page.locator("#panel-house")).toBeVisible();
  await expect(k(page, "living")).toContainText("On, 20%");
  await pressed(page, "bedroom", true);
  await tab(page, "routines").click();
  await page.getByRole("button", { name: "Remove showtime" }).click();
  await expect(page.locator("#routines")).toBeHidden();
});

test("a mission shows its plan, waits for a yes and repairs the servers", async ({ page }) => {
  await open(page);
  await tell(page, "fix the servers");
  await expect(step(page, "plan")).toContainText("2. clean the disk on the database");
  await expect(page.locator('[data-server="database"]')).toContainText("almost full");
  await page.locator('#log [data-say="yes"]').click();
  await expect(page.locator(".servers .ok")).toHaveCount(3);
  await expect(step(page, "plan")).toHaveCount(0);
  await tell(page, "why?");
  await expect(page.locator("#log li.jarvis").last()).toContainText("You said “fix the servers”.");
});

test("events happen without anybody asking, and keep the focus", async ({ page }) => {
  await open(page);
  await tab(page, "events").click();
  await page.locator('[data-event="server"]').click();
  await expect(page.locator('[data-event="server"]')).toBeFocused();
  await expect(page.locator("#happened")).toContainText("The web server does not answer.");
  await expect(step(page, "hear")).toContainText("Nobody has said anything");
  await page.locator('#log [data-say="yes"]').click();
  await expect(page.locator("#log li.jarvis").last()).toContainText("restarted the web server");
  await expect(page.locator("#panel-house")).toBeVisible();
  await tab(page, "events").click();
  await page.locator('[data-event="smoke"]').click();
  await expect(page.locator("#happened")).toContainText("call 112 yourself");
  await tab(page, "house").click();
  for (const room of ["kitchen", "living", "bedroom", "office"]) await pressed(page, room, true);
  await pressed(page, "door", true);
});

test("tabs and earlier sentences can be reached with the arrow keys", async ({ page }) => {
  await open(page);
  await tab(page, "house").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(tab(page, "log")).toBeFocused();
  await expect(tab(page, "log")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#panel-house")).toBeHidden();
  await page.keyboard.press("Home");
  await expect(page.locator("#panel-house")).toBeVisible();
  await tell(page, "roll a dice");
  await tell(page, "flip a coin");
  const say = page.locator("#say");
  for (const [key, text] of [["ArrowUp", "flip a coin"], ["ArrowUp", "roll a dice"], ["ArrowUp", "roll a dice"], ["ArrowDown", "flip a coin"], ["ArrowDown", ""]]) {
    await say.press(key);
    await expect(say).toHaveValue(text);
  }
});

test("finds a command by searching", async ({ page }) => {
  await open(page);
  const shown = page.locator(".found button:visible");
  const all = await page.locator(".found button").count();
  expect(await shown.count()).toBeLessThan(all);
  await expect(page.locator("#found")).toHaveText(`${all} of ${all} commands`);
  await page.locator("#find").fill("chmod");
  await expect(shown).toHaveCount(1);
  await shown.click();
  await expect(page.locator("#log li.jarvis").last()).toContainText("rw-r-----");
  await page.locator("#find").fill("SERVERS and");
  await expect(page.locator(".found details[open]")).toHaveCount(1);
  expect(await shown.count()).toBeGreaterThan(5);
  await page.locator("#find").fill("xyzzy");
  await expect(page.locator("#found")).toHaveText("No command is like that.");
});

test("works without any voice support", async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ["SpeechRecognition", "webkitSpeechRecognition"]) window[name] = undefined;
    delete window.speechSynthesis;
  });
  await open(page);
  await expect(page.locator("#mic")).toBeHidden();
  await expect(page.locator("#mic-note")).toContainText("cannot listen");
  await expect(await tell(page, "what is 2 + 2")).toContainText("That makes 4.");
});

test("roles, builder and quiz follow the choices", async ({ page }) => {
  await open(page);
  await k(page, "role-server").click();
  await expect(page.locator("#day")).toContainText("Never give the assistant a free shell or root");
  await expect(page.locator("#plan")).toContainText("Nothing. Everything stays with you.");
  await k(page, "brain-cloud").click();
  await expect(page.locator("#plan")).toContainText("The text of your questions");
  await expect(page.locator("#plan")).toContainText("It does not work");
  await k(page, "q0-true").click();
  await expect(page.locator(".quiz li").first()).toContainText("Not quite. Ears, brain and voice");
  await k(page, "q1-true").click();
  await expect(page.locator("#score")).toHaveText("1 of 5 right");
});

test("switches language, keeps the house and drops a waiting question", async ({ page }) => {
  await open(page);
  await tell(page, "turn on the kitchen");
  await tell(page, "unlock the door");
  await page.locator('[data-lang="sv"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  await expect(page).toHaveTitle("Jarvis – bygg och prova en egen AI-assistent");
  await pressed(page, "kitchen", true);
  await expect(page.locator("#log .chips")).toHaveCount(0);
  await expect(page.locator("#log li").last()).toHaveAttribute("lang", "en");
  await expect(await tell(page, "ja")).toContainText("Jag har inte frågat något");
  for (const id of ["memory", "routines", "events", "log", "house"]) await tab(page, id).click();
  for (const id of ["student", "company", "server", "access"]) await k(page, `role-${id}`).click();
  expect(await page.locator("#house, .trace, .block:not(#sources), #chips").evaluateAll((all) => all.map((el) => el.textContent).join(" "))).not.toMatch(/undefined|NaN|\bfalse\b|\bnull\b|\[object|\{\w+\}|\bthe\b/);
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Din egen Jarvis");
});

test("theme and text size are applied and remembered", async ({ page }) => {
  await open(page);
  await page.locator("#display summary").click();
  await page.locator('[data-set="theme"]').selectOption("light");
  await page.locator('[data-set="size"]').selectOption("l");
  await page.keyboard.press("Escape");
  await expect(page.locator("#display summary")).toBeFocused();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveAttribute("data-size", "l");
});

test("the ring stands still when motion is unwanted", async ({ page }) => {
  const moving = () => page.evaluate(() => document.getAnimations().length);
  await open(page, { motion: "no-preference" });
  expect(await moving()).toBeGreaterThan(3);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(moving).toBe(0);
});

test("works when storage is blocked or holds nonsense", async ({ page }) => {
  await open(page, { local: { [`${NS}theme`]: "x", [`${NS}world`]: '{"home":{"heat":"hot"},"notes":[1]}' } });
  await expect(page.locator("#heat")).toHaveText("20 degrees");
  await page.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } }));
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await page.locator('[data-lang="sv"]').click();
  await expect(await tell(page, "tänd i köket")).toContainText("Nu lyser det i köket.");
});

for (const lang of ["sv", "en"]) {
  for (const [width, size] of [[320, "m"], [360, "l"], [820, "m"], [1280, "l"]]) {
    test(`no sideways scrolling and large enough controls: ${lang}, ${width} px, text ${size}`, async ({ page }) => {
      await page.addInitScript(fakeVoice);
      await page.setViewportSize({ width, height: 740 });
      await open(page, { lang, local: { [`${NS}size`]: size } });
      await tell(page, lang === "sv" ? `kom ihåg ${"mjölk".repeat(18)}` : `remember ${"milk".repeat(22)}`);
      await tell(page, lang === "sv" ? "timer 5 min" : "timer 5 min");
      await tell(page, lang === "sv" ? "tänd lampan" : "turn on the light");
      await page.locator("#mic").click();
      await k(page, "q1-true").click();
      const look = () => page.evaluate(() => {
        const wide = [...document.querySelectorAll("main *, header *")].filter((el) => el.checkVisibility() && !el.closest(".sr") && el.getBoundingClientRect().right > innerWidth + 0.5).map((el) => `${el.tagName}.${el.className}`);
        const small = [...document.querySelectorAll("button, select, input, summary, .back, .go")].filter((el) => el.checkVisibility()).filter((el) => {
          const b = (el.type === "checkbox" ? el.closest("label") : el).getBoundingClientRect();
          return b.height < 43.5 || b.width < 43.5;
        }).map((el) => `${el.tagName} ${el.dataset.k ?? el.className}`);
        const log = document.getElementById("log");
        return { wide, small, over: document.documentElement.scrollWidth - innerWidth, log: log.scrollWidth - log.clientWidth };
      });
      await page.locator('[data-event="server"]').evaluate((b) => b.click()); // a long answer, a plan and something in the log
      for (const id of ["house", "memory", "routines", "events", "log"]) {
        await tab(page, id).click();
        expect(await look(), id).toEqual({ wide: [], small: [], over: 0, log: 0 });
      }
    });
  }
}
