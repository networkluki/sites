// Writes email.html and email.txt from email-template.js.
// Run after changing the template: node sites/html-email/build-email.mjs
// The unit tests fail when the committed files are out of date.
import { writeFile } from "node:fs/promises";
import { buildEmail, buildPlainText } from "./email-template.js";

const html = buildEmail();
const text = buildPlainText();
await writeFile(new URL("./email.html", import.meta.url), html, "utf8");
await writeFile(new URL("./email.txt", import.meta.url), text, "utf8");
console.log(`email.html: ${Buffer.byteLength(html)} bytes, email.txt: ${Buffer.byteLength(text)} bytes`);
