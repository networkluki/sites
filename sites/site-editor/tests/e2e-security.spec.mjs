// End-to-end tests for isolation and robustness: user code in the sandboxed preview cannot
// reach the editor, forged messages are ignored, corrupt stored projects are backed up with
// a notice, storage errors are shown, and a normal session logs no console errors.
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { canvas, downloadZip, mockCdn, openEditor, pageText, runFrame, URL as EDITOR, watchErrors } from "./helpers.mjs";

const SITE = new URL("../", import.meta.url);

// Directive name -> source list of a CSP string.
const directives = (csp) => Object.fromEntries(csp.split(";").map((d) => d.trim().split(/\s+/)).filter((d) => d[0]).map(([name, ...values]) => [name, values]));
// The editor allows 'unsafe-inline' only for style="..." attributes (see index.html).
const unsafeInlineDirectives = (csp) => Object.entries(directives(csp)).filter(([, values]) => values.includes("'unsafe-inline'")).map(([name]) => name);

const ATTACK = `
const r = {};
try { r.parentDoc = String(parent.document.title); } catch (e) { r.parentDoc = "denied:" + e.name; }
try { r.parentStorage = String(parent.localStorage.length); } catch (e) { r.parentStorage = "denied:" + e.name; }
try { r.topHref = String(top.location.href); } catch (e) { r.topHref = "denied:" + e.name; }
try { r.localStorage = String(localStorage.getItem("sites.site-editor.lastProject")); } catch (e) { r.localStorage = "denied:" + e.name; }
try { r.cookie = "[" + document.cookie + "]"; } catch (e) { r.cookie = "denied:" + e.name; }
try { indexedDB.open("sites.site-editor"); r.indexedDB = "opened"; } catch (e) { r.indexedDB = "denied:" + e.name; }
r.origin = String(window.origin);
// Forged messages without the channel token must be ignored by the editor.
parent.postMessage({ type: "navigate", page: "evil.html" }, "*");
parent.postMessage({ type: "select", id: "e1", token: "0".repeat(32) }, "*");
parent.postMessage({ type: "textcommit", id: "e4", text: "hacked", rich: false }, "*");
fetch(location.origin + "/sites/site-editor/index.html").then(() => console.log("ATTACK fetch: allowed"), (e) => console.log("ATTACK fetch: denied:" + e.name));
console.log("ATTACK " + JSON.stringify(r));
try { top.location.href = "https://evil.example/"; console.log("ATTACK topnav: no error"); } catch (e) { console.log("ATTACK topnav: denied:" + e.name); }
`;

test.describe("isolation and robustness", () => {
  test("user code in the preview cannot reach the editor's DOM, storage, cookies or origin", async ({ page, context }) => {
    await openEditor(page, { template: "blank" });
    await context.addCookies([{ name: "editor_cookie", value: "secret", url: page.url() }]);
    // The editor's own CSP allows no inline scripts and no eval.
    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
    expect(unsafeInlineDirectives(csp)).toEqual(["style-src-attr"]);
    expect(csp).not.toContain("unsafe-eval");
    await page.locator("#mode-code").click();
    await page.locator("#left-tab-files").click();
    await page.locator('[data-file="js/main.js"] .name').click();
    await page.locator(".CodeMirror-code").click();
    const storageBefore = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Delete");
    await page.keyboard.insertText(ATTACK);
    const result = page.locator(".console-list li", { hasText: 'ATTACK {"parentDoc"' });
    await expect(result).toBeVisible();
    const r = JSON.parse((await result.locator(".msg").textContent()).replace(/^ATTACK /, ""));
    expect(r.parentDoc).toBe("denied:SecurityError");
    expect(r.parentStorage).toBe("denied:SecurityError");
    expect(r.topHref).toBe("denied:SecurityError");
    expect(r.localStorage).toBe("denied:SecurityError");
    expect(r.cookie).toBe("denied:SecurityError");
    expect(r.indexedDB).toBe("denied:SecurityError");
    expect(r.origin).toBe("null"); // opaque origin
    await expect(page.locator(".console-list li", { hasText: "ATTACK fetch:" })).toHaveText(/denied:TypeError/);
    await expect(page.locator(".console-list li", { hasText: "ATTACK topnav:" })).toHaveText(/denied:SecurityError/);
    // CSP violations are reported in the console panel too.
    await expect(page.locator(".console-list li", { hasText: "security policy (connect-src)" })).toBeVisible();
    // Nothing changed in the editor: same page, same storage, no navigation, forged messages ignored.
    expect(page.url()).toContain("/sites/site-editor/");
    await expect(page.locator("#page-select")).toHaveValue("index.html");
    expect(await pageText(page, "index.html")).toContain("<h1>My new site</h1>");
    const storageAfter = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
    expect(storageAfter).toBe(storageBefore);
    expect((await context.cookies()).map((c) => c.name)).toEqual(["editor_cookie"]);
    // The preview iframe is sandboxed with allow-scripts only.
    const sandbox = await page.locator('iframe[name="se-run"]').last().getAttribute("sandbox");
    expect(sandbox).toBe("allow-scripts");
    // 'self' in the sandbox's CSP matches the page URL's origin (vendored Bootstrap loads from
    // this folder), while the document's own origin is opaque.
    const inside = await runFrame(page).locator("body").evaluate(() => ({ origin: window.origin, location: location.origin, bs: getComputedStyle(document.body).getPropertyValue("--bs-blue").trim() }));
    expect(inside.origin).toBe("null");
    expect(inside.location).toBe(new URL(page.url()).origin);
    expect(inside.bs).toBe("#0d6efd");
  });

  test("preview.html refuses to work unless it is sandboxed, so another page cannot use it to run code here", async ({ page }) => {
    // Any page can embed preview.html in a plain iframe and post to it. Without a sandbox it
    // would run on this shared origin, so it must stay inert there.
    await page.goto("/sites/hello-world/");
    const result = await page.evaluate(async () => {
      const token = "0123456789abcdef0123456789abcdef";
      const payload = '<!DOCTYPE html><html><head><title>t</title></head><body><script>localStorage.setItem("sites.site-editor.attack", "1"); document.title = "pwned";<\/script></body></html>';
      const load = (sandboxed) => new Promise((resolve) => {
        const frame = document.createElement("iframe");
        if (sandboxed) frame.setAttribute("sandbox", "allow-scripts");
        frame.src = "/sites/site-editor/preview.html";
        const seen = [];
        window.addEventListener("message", (e) => { if (e.source === frame.contentWindow) seen.push(e.data && e.data.type); });
        frame.addEventListener("load", () => {
          frame.contentWindow.postMessage({ type: "init", token, mode: "run" }, "*");
          frame.contentWindow.postMessage({ type: "render", token, html: payload, files: {}, page: "index.html", seq: 1 }, "*");
          setTimeout(() => resolve({ frame, seen }), 1500);
        });
        document.body.append(frame);
      });
      const plain = await load(false);
      const sandboxed = await load(true);
      return {
        stored: localStorage.getItem("sites.site-editor.attack"),
        plainTitle: plain.frame.contentDocument.title,
        plainText: plain.frame.contentDocument.body.textContent.trim(),
        plainSeen: plain.seen,
        sandboxedSeen: sandboxed.seen,
      };
    });
    expect(result.stored).toBeNull();
    expect(result.plainTitle).not.toBe("pwned");
    expect(result.plainSeen).toEqual([]); // not even a "ready"
    expect(result.plainText).toContain("only works inside the site editor");
    expect(result.sandboxedSeen).toContain("ready"); // the real, sandboxed use still works
  });

  test("a corrupt stored project is backed up with a notice, never dropped silently", async ({ page }) => {
    await openEditor(page, { template: "blank", name: "Good one" });
    await page.evaluate(() => new Promise((resolve, reject) => {
      const r = indexedDB.open("sites.site-editor");
      r.onsuccess = () => {
        const tx = r.result.transaction("projects", "readwrite");
        tx.objectStore("projects").put({ id: "p-deadbeef01", name: "Broken site", files: "not a file map", schema: 2 });
        tx.objectStore("projects").put({ id: "p-cafe0002", name: "Half broken", schema: 2, files: { "index.html": { text: "<h1>ok</h1>" }, "../escape.html": { text: "x" } } });
        tx.oncomplete = () => { r.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      r.onerror = () => reject(r.error);
    }));
    await page.reload();
    await page.waitForSelector("html[data-ready]");
    const notice = page.locator("#notice");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("“Broken site” could not be read");
    await expect(notice).toContainText("moved to Backups");
    await expect(notice).toContainText("“Half broken” had damaged parts that were removed");
    await notice.getByRole("button", { name: "Open Projects" }).click();
    await expect(page.locator('[data-project="p-cafe0002"]')).toBeVisible();
    await expect(page.locator('[data-project="p-deadbeef01"]')).toHaveCount(0);
    await expect(page.locator("[data-backup]")).toHaveCount(2);
    const [download] = await Promise.all([page.waitForEvent("download"), page.locator("[data-backup]").first().getByRole("button", { name: "Download" }).click()]);
    const saved = JSON.parse(await readFile(await download.path(), "utf8"));
    expect(["Broken site", "Half broken"]).toContain(saved.name);
    // The original records are in the backups store, unchanged.
    const backups = await page.evaluate(() => new Promise((resolve) => {
      const r = indexedDB.open("sites.site-editor");
      r.onsuccess = () => { const q = r.result.transaction("backups").objectStore("backups").getAll(); q.onsuccess = () => { resolve(q.result.map((b) => b.record)); r.result.close(); }; };
    }));
    expect(backups.find((b) => b.id === "p-deadbeef01").files).toBe("not a file map");
    expect(Object.keys(backups.find((b) => b.id === "p-cafe0002").files)).toContain("../escape.html");
  });

  test("a full storage quota is reported, and the zip is offered", async ({ page }) => {
    await openEditor(page, { template: "blank" });
    await page.evaluate(() => {
      IDBObjectStore.prototype.put = function put() { throw new DOMException("The quota has been exceeded.", "QuotaExceededError"); };
    });
    await canvas(page).locator("h1").click();
    await expect(page.locator("#overlay .tag")).toContainText("h1");
    await page.keyboard.press("Control+d");
    await expect(page.locator("#save-status")).toHaveText("Storage full");
    await expect(page.locator("#notice")).toContainText("the browser's storage is full");
    await expect(page.locator("#notice").getByRole("button", { name: "Export zip" })).toBeVisible();
  });

  test("inline style attributes in project HTML cause no CSP errors, while the editor CSP stays strict", async ({ page }) => {
    const errors = watchErrors(page);
    await openEditor(page, { template: "shop" }); // its pages use style="max-width: ..."
    await page.locator('[data-block="contact"]').click(); // a block with style="max-width: 640px"
    await expect(canvas(page).locator("#contact")).toBeVisible();
    expect(errors).toEqual([]);
    // Only style attributes are allowed: <style> elements and inline scripts stay blocked.
    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
    expect(unsafeInlineDirectives(csp)).toEqual(["style-src-attr"]);
    expect(directives(csp)["script-src"]).toBeUndefined(); // scripts fall back to default-src 'self'
    const blocked = await page.evaluate(async () => {
      const style = document.createElement("style");
      style.textContent = "html { --se-csp-probe: 1; }";
      document.head.append(style);
      const script = document.createElement("script");
      script.textContent = "window.__seCspProbe = 1;";
      document.head.append(script);
      await new Promise((r) => setTimeout(r, 50));
      const result = { style: getComputedStyle(document.documentElement).getPropertyValue("--se-csp-probe").trim(), script: window.__seCspProbe };
      style.remove();
      script.remove();
      return result;
    });
    expect(blocked).toEqual({ style: "", script: undefined });
  });

  test("a normal editing session logs no console errors", async ({ page }) => {
    const errors = watchErrors(page);
    await openEditor(page, { template: "event" });
    await canvas(page).locator("h1").click();
    for (const tab of ["element", "style", "layout", "motion", "page", "theme", "site", "check"]) {
      await page.locator(`#right-tab-${tab}`).click();
      await expect(page.locator("#right-body")).not.toBeEmpty();
    }
    await expect(page.locator("#right-body")).toContainText(/issue|No problems/);
    for (const tab of ["insert", "pages", "layers", "files", "library"]) await page.locator(`#left-tab-${tab}`).click();
    await page.locator("#page-select").selectOption("schedule.html");
    await expect(canvas(page).locator("h1")).toHaveText("Schedule");
    await page.locator("#mode-code").click();
    await expect(page.locator(".CodeMirror")).toBeVisible();
    await expect(page.locator(".console-list li", { hasText: "started" })).toBeVisible();
    await page.locator("#mode-preview").click();
    await expect(runFrame(page).locator("h1")).toHaveText("Schedule");
    await page.locator("#mode-design").click();
    await page.locator("#btn-help").click();
    await expect(page.locator("#dialog")).toContainText("Keyboard shortcuts");
    await page.keyboard.press("Escape");
    const zip = await downloadZip(page, () => page.locator("#btn-export").click());
    expect(zip.bad).toBeNull();
    expect(errors).toEqual([]);
  });

  test("theme switch: follow the OS, light and dark", async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: "dark" });
    const page = await context.newPage();
    await mockCdn(page);
    await page.goto(EDITOR);
    await page.waitForSelector("html[data-ready]");
    const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(await bg()).toBe("rgb(18, 20, 24)");
    await page.keyboard.press("Escape");
    await page.locator("#btn-theme").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(await bg()).toBe("rgb(238, 240, 243)");
    await page.locator("#btn-theme").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await context.close();
  });
});

export { SITE };

test("embedded like the dashboard preview, a first run opens no dialog and takes no focus", async ({ page }) => {
  // The dashboard shows each site in <iframe sandbox="allow-scripts allow-same-origin">.
  // A modal dialog there tries to move focus without a user action, which Chrome blocks
  // with a console error ("focus-without-user-activation") and which would pull keyboard
  // focus out of the dashboard. The empty canvas offers the same choice instead.
  await mockCdn(page);
  const errors = watchErrors(page);
  const host = `${EDITOR}__embed-host.html`;
  await page.route(`**${host}`, (route) => route.fulfill({
    status: 200,
    contentType: "text/html",
    body: `<!doctype html><title>host</title><button id="host-button">Host</button>
      <iframe src="./" title="Preview" width="1280" height="800" tabindex="-1" aria-hidden="true"
        sandbox="allow-scripts allow-same-origin"></iframe>`,
  }));
  await page.goto(host);
  await page.locator("#host-button").focus();
  const frame = page.frameLocator("iframe");
  await expect(frame.locator("html[data-ready]")).toHaveCount(1);
  await expect(frame.locator("#dialog")).not.toBeVisible();
  await expect(frame.getByRole("button", { name: "Choose or create a project" })).toBeVisible();
  // Give a late dialog or focus call time to show up before checking.
  await page.waitForTimeout(500);
  await expect(page.locator("#host-button")).toBeFocused();
  expect(errors).toEqual([]);

  // As a page of its own, a first run still opens the start dialog with the name field focused.
  await page.goto(EDITOR);
  await page.waitForSelector("html[data-ready]");
  await expect(page.locator("#dialog")).toBeVisible();
  await expect(page.locator("#new-name")).toBeFocused();
});
