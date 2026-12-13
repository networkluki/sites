import { expect, test } from "@playwright/test";
import {
  PLANS,
  YEARLY_DISCOUNT_PCT,
  billingNote,
  formatCents,
  getPlan,
  parseSeats,
  priceFor,
  yearlyTotalCents,
} from "../pricing.js";
import { MAX_LENGTH, MAX_LOCAL, validateEmail } from "../email.js";

const URL = "/sites/landing-page/";
const KEY_THEME = "sites.landing-page.theme";

// ---------------------------------------------------------------------------
// Unit tests (Node, no browser)
// ---------------------------------------------------------------------------

test.describe("pricing maths", () => {
  test("yearly total takes the discount off twelve months, in whole cents", () => {
    expect(YEARLY_DISCOUNT_PCT).toBe(20);
    expect(yearlyTotalCents(700)).toBe(6720);
    expect(yearlyTotalCents(1200)).toBe(11520);
    expect(yearlyTotalCents(0)).toBe(0);
    expect(yearlyTotalCents(999, 15)).toBe(10190); // 999 * 12 * 0.85 = 10189.8, rounded once
    expect(yearlyTotalCents(1000, 0)).toBe(12000);
    expect(() => yearlyTotalCents(-1)).toThrow(RangeError);
    expect(() => yearlyTotalCents(1.5)).toThrow(RangeError);
    expect(() => yearlyTotalCents(100, 101)).toThrow(RangeError);
  });

  test("monthly and yearly prices for every plan", () => {
    expect(priceFor("free", "yearly")).toEqual({
      plan: "free", cycle: "yearly", seats: 1, perMonthCents: 0, totalPerMonthCents: 0, billedCents: 0, savingsCents: 0,
    });
    expect(priceFor("plus", "monthly")).toMatchObject({ perMonthCents: 700, billedCents: 700, savingsCents: 0 });
    expect(priceFor("plus", "yearly")).toMatchObject({ perMonthCents: 560, billedCents: 6720, savingsCents: 1680 });
    expect(priceFor("team", "monthly", 3)).toMatchObject({ seats: 3, perMonthCents: 1200, totalPerMonthCents: 3600, billedCents: 3600 });
    expect(priceFor("team", "yearly", 3)).toMatchObject({
      seats: 3, perMonthCents: 960, totalPerMonthCents: 2880, billedCents: 34560, savingsCents: 8640,
    });
    // Seats are ignored for plans that are not per seat.
    expect(priceFor("plus", "yearly", 9).billedCents).toBe(6720);
  });

  test("yearly is always cheaper than twelve monthly payments for paid plans", () => {
    for (const plan of PLANS) {
      const seats = plan.perSeat ? plan.minSeats : 1;
      const monthly = priceFor(plan, "monthly", seats);
      const yearly = priceFor(plan, "yearly", seats);
      expect(yearly.billedCents + yearly.savingsCents).toBe(monthly.billedCents * 12);
      if (plan.monthlyCents > 0) expect(yearly.billedCents).toBeLessThan(monthly.billedCents * 12);
    }
  });

  test("rejects unknown plans, cycles and seat counts", () => {
    expect(() => getPlan("gold")).toThrow(/Unknown plan/);
    expect(() => priceFor("plus", "weekly")).toThrow(/billing cycle/);
    expect(() => priceFor("team", "monthly", 1)).toThrow(/seats/);
    expect(() => priceFor("team", "monthly", 101)).toThrow(/seats/);
    expect(() => priceFor("team", "monthly", 2.5)).toThrow(/seats/);
  });

  test("parses seat counts typed by visitors", () => {
    expect(parseSeats("3")).toEqual({ ok: true, value: 3 });
    expect(parseSeats(" 12 ")).toEqual({ ok: true, value: 12 });
    expect(parseSeats(2)).toEqual({ ok: true, value: 2 });
    for (const bad of ["", "1", "101", "abc", "2.5", "-3", "1e2", "99999", null, undefined, {}]) {
      expect(parseSeats(bad).ok, String(bad)).toBe(false);
    }
    expect(parseSeats("1").error).toBe("Choose between 2 and 100 seats.");
  });

  test("formats prices and billing notes", () => {
    expect(formatCents(700)).toBe("$7");
    expect(formatCents(560)).toBe("$5.60");
    expect(formatCents(0)).toBe("$0");
    expect(formatCents(123456)).toBe("$1,234.56");
    expect(() => formatCents(-5)).toThrow(RangeError);
    expect(billingNote(priceFor("free", "monthly"))).toBe("Free forever. No card needed.");
    expect(billingNote(priceFor("plus", "monthly"))).toBe("Billed $7 every month.");
    expect(billingNote(priceFor("plus", "yearly"))).toBe("Billed $67.20 once a year. You save $16.80.");
    expect(billingNote(priceFor("team", "yearly", 3))).toBe("Billed $345.60 once a year for 3 seats. You save $86.40.");
  });
});

test.describe("email validation", () => {
  test("accepts ordinary addresses and lower-cases the domain", () => {
    expect(validateEmail("name@example.com")).toEqual({ ok: true, value: "name@example.com" });
    expect(validateEmail("  First.Last+tag@Mail.Example.CO  ")).toEqual({ ok: true, value: "First.Last+tag@mail.example.co" });
    expect(validateEmail("o'neil_99@sub-domain.example.org").ok).toBe(true);
    expect(validateEmail("a@xn--bcher-kva.example").ok).toBe(true);
    expect(validateEmail("me@example.xn--p1ai").ok).toBe(true);
  });

  test("rejects malformed addresses with a helpful code", () => {
    const cases = {
      "": "empty",
      "   ": "empty",
      plain: "at",
      "a@@example.com": "at",
      "a@b@example.com": "at",
      "a b@example.com": "space",
      "a@exa mple.com": "space",
      "tab\t@example.com": "space",
      "@example.com": "local",
      ".a@example.com": "local",
      "a.@example.com": "local",
      "a..b@example.com": "local",
      "<script>@example.com": "local",
      "a@": "domain",
      "a@example": "domain",
      "a@-example.com": "domain",
      "a@example-.com": "domain",
      "a@example..com": "domain",
      "a@example.c": "domain",
      "a@example.123": "domain",
      "a@exa_mple.com": "domain",
    };
    for (const [input, code] of Object.entries(cases)) {
      const result = validateEmail(input);
      expect(result.ok, JSON.stringify(input)).toBe(false);
      expect(result.code, JSON.stringify(input)).toBe(code);
      expect(result.error.length).toBeGreaterThan(5);
    }
    expect(validateEmail(null).code).toBe("empty");
    expect(validateEmail(42).code).toBe("empty");
  });

  test("enforces length limits", () => {
    expect(validateEmail(`${"a".repeat(MAX_LOCAL)}@example.com`).ok).toBe(true);
    expect(validateEmail(`${"a".repeat(MAX_LOCAL + 1)}@example.com`).code).toBe("local");
    expect(validateEmail(`a@${"b".repeat(63)}.com`).ok).toBe(true);
    expect(validateEmail(`a@${"b".repeat(64)}.com`).code).toBe("domain");
    const domain = `${"d".repeat(60)}.${"e".repeat(60)}.${"f".repeat(60)}.${"g".repeat(60)}.${"h".repeat(10)}.com`;
    const long = `ab@${domain}`;
    expect(long.length).toBeGreaterThan(MAX_LENGTH);
    expect(validateEmail(long).code).toBe("long");
  });
});

// ---------------------------------------------------------------------------
// Browser tests
// ---------------------------------------------------------------------------

// Block anything that is not this dev server, and record every request.
async function guardNetwork(page, baseURL) {
  const requests = [];
  await page.route("**/*", (route) => {
    const url = route.request().url();
    requests.push(url);
    return url.startsWith(baseURL) ? route.continue() : route.abort();
  });
  return requests;
}

function watchConsole(page) {
  const problems = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") problems.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

test.describe("page", () => {
  test("loads only its own files and logs no errors", async ({ page, baseURL }) => {
    const problems = watchConsole(page);
    const requests = await guardNetwork(page, baseURL);
    await page.goto(URL);
    await expect(page.locator(".plan[data-plan=plus] [data-amount]")).toHaveText("$7");
    await page.mouse.wheel(0, 20000);
    await page.waitForLoadState("networkidle");
    expect(requests.length).toBeGreaterThan(3);
    for (const url of requests) expect(url.startsWith(`${baseURL}${URL}`), url).toBe(true);
    expect(problems).toEqual([]);
  });

  test("has sound landmarks, heading order and text alternatives", async ({ page }) => {
    await page.goto(URL);
    await expect(page.getByRole("banner")).toHaveCount(1);
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("contentinfo")).toHaveCount(1);
    await expect(page.getByRole("link", { name: "← Dashboard" })).toHaveAttribute("href", "../../");
    await expect(page.locator("h1")).toHaveCount(1);
    const levels = await page.locator("h1, h2, h3, h4, h5, h6").evaluateAll((els) => els.map((el) => Number(el.tagName[1])));
    expect(levels[0]).toBe(1);
    for (let i = 1; i < levels.length; i += 1) expect(levels[i] - levels[i - 1], `heading ${i}`).toBeLessThanOrEqual(1);
    await expect(page.getByRole("img", { name: "Illustration of the Tidelark app" })).toBeVisible();
    // Every visible button and link has an accessible name.
    for (const role of ["button", "link"]) {
      const nameless = await page.getByRole(role).evaluateAll((els) =>
        els.filter((el) => el.offsetParent !== null && !(el.getAttribute("aria-label") || el.textContent.trim())).length,
      );
      expect(nameless, role).toBe(0);
    }
    // Placeholder content is labelled as such.
    await expect(page.locator(".logos-note")).toContainText("not real companies");
    await expect(page.locator(".quote .sample-badge")).toHaveCount(3);
    await expect(page.locator("#quotes-title + .section-lead, .quotes .section-lead")).toContainText("not from real customers");
  });

  test("mobile menu is an accessible disclosure", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(URL);
    const toggle = page.getByRole("button", { name: "Menu" });
    const pricingLink = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Pricing" });
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toHaveAttribute("aria-controls", "primary-menu");
    await expect(pricingLink).toBeHidden();

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(pricingLink).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Features" })).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();
    await expect(pricingLink).toBeHidden();

    // Keyboard: open with Enter, Tab through, choose a link.
    await page.keyboard.press("Enter");
    await expect(pricingLink).toBeVisible();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(pricingLink).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page).toHaveURL(/#pricing$/);
    await expect(page.locator("#pricing-title")).toBeInViewport();

    // A click outside closes it.
    await toggle.click();
    await expect(pricingLink).toBeVisible();
    await page.locator("#pricing-title").click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  test("desktop shows the links without a menu button", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(URL);
    await expect(page.getByRole("button", { name: "Menu" })).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Pricing" })).toBeVisible();
  });

  test("pricing toggle recomputes every card", async ({ page }) => {
    await page.goto(URL);
    const amount = (plan) => page.locator(`.plan[data-plan=${plan}] [data-amount]`);
    const note = (plan) => page.locator(`.plan[data-plan=${plan}] [data-note]`);
    await expect(page.getByRole("radio", { name: "Monthly" })).toBeChecked();
    await expect(amount("free")).toHaveText("$0");
    await expect(amount("plus")).toHaveText("$7");
    await expect(amount("team")).toHaveText("$12");
    await expect(note("plus")).toHaveText("Billed $7 every month.");
    await expect(note("team")).toHaveText("Billed $36 every month for 3 seats.");
    await expect(page.locator("#save-badge")).toHaveText("save 20%");

    await page.locator(".cycle-option", { hasText: "Yearly" }).click();
    await expect(page.getByRole("radio", { name: /Yearly/ })).toBeChecked();
    await expect(amount("plus")).toHaveText("$5.60");
    await expect(amount("team")).toHaveText("$9.60");
    await expect(note("plus")).toHaveText("Billed $67.20 once a year. You save $16.80.");
    await expect(note("team")).toHaveText("Billed $345.60 once a year for 3 seats. You save $86.40.");
    await expect(page.locator("#pricing-status")).toHaveText("Showing yearly prices.");

    // The page shows exactly what the pricing module computes.
    for (const plan of PLANS) {
      const p = priceFor(plan, "yearly", plan.perSeat ? 3 : 1);
      await expect(amount(plan.id)).toHaveText(formatCents(p.perMonthCents));
      await expect(note(plan.id)).toHaveText(billingNote(p));
    }

    // Keyboard: arrow keys move between the radio options.
    await page.getByRole("radio", { name: /Yearly/ }).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByRole("radio", { name: "Monthly" })).toBeChecked();
    await expect(amount("plus")).toHaveText("$7");
  });

  test("team seats are validated and change the total", async ({ page }) => {
    await page.goto(URL);
    const seats = page.getByLabel("Seats");
    const note = page.locator(".plan[data-plan=team] [data-note]");
    await page.getByRole("button", { name: "More seats" }).click();
    await expect(seats).toHaveValue("4");
    await expect(note).toHaveText("Billed $48 every month for 4 seats.");

    await seats.fill("1");
    await expect(seats).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#seats-error")).toHaveText("Choose between 2 and 100 seats.");
    await expect(note).toHaveText("Billed $48 every month for 4 seats.");

    await seats.fill("abc");
    await expect(page.locator("#seats-error")).toHaveText("Enter a whole number of seats from 2 to 100.");

    await seats.fill("10");
    await expect(seats).not.toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#seats-error")).toBeHidden();
    await expect(note).toHaveText("Billed $120 every month for 10 seats.");

    await seats.fill("2");
    await page.getByRole("button", { name: "Fewer seats" }).click();
    await expect(seats).toHaveValue("2");
  });

  test("FAQ items open and close with the keyboard", async ({ page }) => {
    await page.goto(URL);
    const items = page.locator(".faq-item");
    await expect(items).toHaveCount(5);
    const first = items.nth(0);
    const second = items.nth(1);
    const firstAnswer = first.locator(".faq-body");

    await expect(firstAnswer).toBeHidden();
    await first.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(first).toHaveAttribute("open", "");
    await expect(firstAnswer).toBeVisible();
    await expect(firstAnswer).toContainText("fictional product");

    await page.keyboard.press("Space");
    await expect(first).not.toHaveAttribute("open", "");
    await expect(firstAnswer).toBeHidden();

    await page.keyboard.press("Tab");
    await expect(second.locator("summary")).toBeFocused();
    await page.keyboard.press("Space");
    await expect(second).toHaveAttribute("open", "");
    await expect(second.locator(".faq-body")).toContainText("Nothing leaves your browser");
  });

  test("signup form validates, then shows a no-network success state", async ({ page, baseURL }) => {
    const requests = await guardNetwork(page, baseURL);
    await page.goto(URL);
    await page.waitForLoadState("networkidle");
    const before = requests.length;

    const email = page.getByLabel("Email address");
    const submit = page.locator("#signup-form").getByRole("button", { name: "Join the waitlist" });
    const error = page.locator("#email-error");

    await submit.click();
    await expect(error).toHaveText("Enter your email address.");
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await expect(email).toBeFocused();
    await expect(email).toHaveAttribute("aria-describedby", /email-error/);

    await email.fill("someone@");
    await expect(error).toHaveText("Check the part after the @, like example.com.");
    await email.fill("some one@example.com");
    await expect(error).toHaveText("Email addresses cannot contain spaces.");
    await email.fill("someone@example.com");
    await expect(error).toBeHidden();
    await expect(email).not.toHaveAttribute("aria-invalid", "true");

    await email.press("Enter");
    const success = page.locator("#signup-success");
    await expect(success).toBeVisible();
    await expect(page.locator("#signup-form")).toBeHidden();
    await expect(success).toContainText("This demo sends nothing");
    await expect(page.locator("#success-email")).toHaveText("someone@example.com");
    await expect(page.getByRole("heading", { name: "You are on the list (in spirit)" })).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`${URL}$`));
    expect(requests.length).toBe(before);
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(stored).not.toContain("someone@example.com");

    await page.getByRole("button", { name: "Try another address" }).click();
    await expect(page.locator("#signup-form")).toBeVisible();
    await expect(email).toHaveValue("");
    await expect(email).toBeFocused();
  });

  test("user input is shown as text, not HTML", async ({ page }) => {
    await page.goto(URL);
    // A valid address can contain an entity-like "&amp", which innerHTML would decode to "&".
    const tricky = "o'brien&amp{x}@example.com";
    await page.getByLabel("Email address").fill(tricky);
    await page.getByLabel("Email address").press("Enter");
    await expect(page.locator("#success-email")).toHaveText(tricky);
    await expect(page.locator("#success-email *")).toHaveCount(0);
  });

  test("theme toggle switches, persists and ignores bad stored values", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(URL);
    const html = page.locator("html");
    const toggle = page.getByRole("button", { name: "Dark theme" });
    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

    await toggle.click();
    await expect(html).toHaveAttribute("data-theme", "dark");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe(lightBg);
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY_THEME)).toBe("dark");

    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "dark");

    await page.evaluate((k) => localStorage.setItem(k, "<b>neon</b>"), KEY_THEME);
    await page.emulateMedia({ colorScheme: "dark" });
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "dark");
    await page.emulateMedia({ colorScheme: "light" });
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "light");
  });

  test("text meets WCAG AA contrast in both themes", async ({ page }) => {
    await page.goto(URL);
    for (const theme of ["light", "dark"]) {
      await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
      const failures = await page.evaluate(() => {
        const parse = (c) => (c.match(/[\d.]+/g) || []).map(Number);
        const lum = ([r, g, b]) => {
          const ch = (v) => {
            const s = v / 255;
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          };
          return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
        };
        const background = (el) => {
          for (let node = el; node; node = node.parentElement) {
            const c = parse(getComputedStyle(node).backgroundColor);
            if (c.length === 3 || (c.length === 4 && c[3] === 1)) return c.slice(0, 3);
          }
          return [255, 255, 255];
        };
        const selectors = [
          "h1", ".hero-sub", ".eyebrow", ".hero-fineprint", ".logos-note", ".logo", ".feature p", ".step-body p",
          ".quote figcaption", ".sample-badge", ".price-note", ".plan-tagline", ".plan-flag", ".button-primary",
          ".step-marker", ".field-hint", ".site-footer p", ".back", ".menu-list a:not(.button)", ".save-badge",
        ];
        const out = [];
        for (const sel of selectors) {
          const el = document.querySelector(sel);
          if (!el) {
            out.push(`${sel}: missing`);
            continue;
          }
          const fg = parse(getComputedStyle(el).color).slice(0, 3);
          const a = lum(fg);
          const b = lum(background(el));
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          if (ratio < 4.5) out.push(`${sel}: ${ratio.toFixed(2)}`);
        }
        return out;
      });
      expect(failures, theme).toEqual([]);
    }
  });

  test("reveal animations run with motion and are skipped with reduced motion", async ({ browser, baseURL }) => {
    const reduced = await browser.newContext({ baseURL, reducedMotion: "reduce" });
    const page = await reduced.newPage();
    await page.goto(URL);
    const total = await page.locator(".reveal").count();
    await expect(page.locator(".reveal.is-visible")).toHaveCount(total);
    expect(await page.locator(".art-card-timer").evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
    expect(await page.locator(".signup-card").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    await reduced.close();

    const moving = await browser.newContext({ baseURL, reducedMotion: "no-preference" });
    const page2 = await moving.newPage();
    await page2.goto(URL);
    const card = page2.locator(".signup-card");
    await expect(card).not.toHaveClass(/is-visible/);
    expect(await card.evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
    expect(await page2.locator(".art-card-timer").evaluate((el) => getComputedStyle(el).animationName)).toBe("bob");
    await card.scrollIntoViewIfNeeded();
    await expect(card).toHaveClass(/is-visible/);
    await expect.poll(() => card.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    await moving.close();
  });

  for (const width of [360, 320]) {
    test(`no horizontal scrolling at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await page.goto(URL);
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(await overflow()).toBe(0);
      await page.getByRole("button", { name: "Menu" }).click();
      expect(await overflow()).toBe(0);
      await page.keyboard.press("Escape");
      await page.locator(".cycle-option", { hasText: "Yearly" }).click();
      await page.getByLabel("Seats").fill("100");
      expect(await overflow()).toBe(0);
      // Nothing sticks out of the viewport on the right.
      const widest = await page.evaluate(() =>
        Math.max(...[...document.querySelectorAll("body *")].map((el) => el.getBoundingClientRect().right)),
      );
      expect(widest).toBeLessThanOrEqual(width + 0.5);
    });
  }
});
