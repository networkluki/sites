// DOM wiring for the password strength page. The password is only ever held
// in the input element and in local variables: it is not stored, logged or
// sent anywhere. The optional breach check sends 5 hex characters of its
// SHA-1 hash, and only when the button is clicked.

import { COMMON_ENGLISH_WORDS } from "./common-words.js";
import { analysePassword, createDictionary, naiveClassLog10 } from "./estimator.js";
import {
  CHARACTER_SETS,
  generatePassphrase,
  generatePassword,
  passphraseEntropyBits,
  passwordEntropyBits,
  validatePassphraseOptions,
  validatePasswordOptions,
} from "./generator.js";
import { PwnedCheckError, checkPwnedPassword } from "./hibp.js";
import {
  COMMON_PASSWORDS_URL,
  EFF_WORDS_URL,
  FALLBACK_COMMON_PASSWORDS,
  loadText,
  parseCommonPasswords,
  parseEffWordList,
} from "./lists.js";

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString("en-US");
const STATUS_MS = 4000;

const englishDictionary = createDictionary("english", COMMON_ENGLISH_WORDS, {
  flatRank: COMMON_ENGLISH_WORDS.length,
  label: "list of common English words",
});
const state = {
  dictionaries: [
    createDictionary("passwords", FALLBACK_COMMON_PASSWORDS, { label: "common passwords" }),
    englishDictionary,
  ],
  effWords: null,
  hibpController: null,
};
const hasSubtle = Boolean(window.isSecureContext && globalThis.crypto?.subtle);

const els = {
  pw: $("pw"),
  show: $("pw-show"),
  clear: $("pw-clear"),
  meter: $("meter-fill"),
  summary: $("summary"),
  length: $("stat-length"),
  guesses: $("stat-guesses"),
  classes: $("stat-classes"),
  naive: $("stat-naive"),
  truncated: $("truncated"),
  times: $("times"),
  patterns: $("patterns"),
  patternsEmpty: $("patterns-empty"),
  patternsMasked: $("patterns-masked"),
  warnings: $("warnings"),
  suggestions: $("suggestions"),
  listsStatus: $("lists-status"),
  hibpRun: $("hibp-run"),
  hibpResult: $("hibp-result"),
};

// --- small DOM helpers (text only, never innerHTML with data) --------------

function el(tag, { text, className } = {}, children = []) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  for (const child of children) node.append(child);
  return node;
}

function powerOfTen(log10) {
  const span = el("span", { className: "pow" });
  span.append("10", el("sup", { text: (Math.round(log10 * 10) / 10).toFixed(1) }));
  return span;
}

function isShown() {
  return els.show.getAttribute("aria-pressed") === "true";
}

// --- analysis rendering -----------------------------------------------------

const CLASS_NAMES = [
  ["lowercase", "lower-case"],
  ["uppercase", "upper-case"],
  ["digits", "digits"],
  ["symbols", "symbols or spaces"],
  ["other", "other characters"],
];

function describeMatch(m, shown) {
  const range = m.i === m.j ? `character ${m.i + 1}` : `characters ${m.i + 1}–${m.j + 1}`;
  const details = [];
  let title;
  switch (m.pattern) {
    case "dictionary":
      title = m.dictionary === "passwords" ? "Common password" : `Word from the ${m.dictionaryLabel}`;
      if (shown && m.dictionary === "passwords") details.push(`number ${fmt(m.rank)} in the list`);
      if (m.l33t) {
        details.push(shown
          ? `substitutions ${Object.entries(m.sub).map(([from, to]) => `${from}→${to}`).join(", ")}`
          : "with letter substitutions");
      }
      if (m.uppercaseVariations > 1) details.push("with capital letters");
      if (m.reversed) details.push("reversed");
      break;
    case "spatial":
      title = `Keyboard pattern (${m.keyboardLabel})`;
      details.push(m.turns === 1 ? "straight line" : `changes direction ${m.turns - 1} ${m.turns === 2 ? "time" : "times"}`);
      if (m.shiftedCount) details.push("with Shift");
      break;
    case "repeat":
      title = "Repeat";
      details.push(shown ? `“${m.baseToken}” × ${m.repeatCount}` : `a part repeated ${m.repeatCount} times`);
      break;
    case "sequence":
      title = "Sequence";
      details.push(`${m.ascending ? "ascending" : "descending"} ${m.sequenceName}`);
      break;
    case "year":
      title = "Year";
      break;
    case "date":
      title = "Date";
      if (shown) details.push(`day ${m.day}, month ${m.month}, year ${m.year}`);
      break;
    default:
      title = "No pattern: counted as random characters";
  }
  return { title, details, range };
}

function renderPatterns(analysis) {
  const shown = isShown();
  els.patterns.replaceChildren();
  for (const m of analysis.sequence) {
    const { title, details, range } = describeMatch(m, shown);
    const head = el("span", { className: "pattern-title", text: title });
    const token = shown ? el("code", { text: m.token }) : el("span", { className: "muted", text: range });
    const guesses = el("span", { className: "muted" }, ["≈ ", powerOfTen(m.guessesLog10), " guesses"]);
    const item = el("li", { className: m.pattern === "bruteforce" ? "bruteforce" : "" }, [head, " ", token]);
    if (details.length) item.append(el("span", { className: "pattern-details", text: details.join(", ") }));
    item.append(guesses);
    els.patterns.append(item);
  }
  els.patternsEmpty.hidden = analysis.sequence.length > 0;
  els.patternsMasked.hidden = shown || analysis.sequence.length === 0;
}

function renderList(list, items, className) {
  list.replaceChildren(...items.map((text) => el("li", { text, className })));
}

function render() {
  const password = els.pw.value;
  const analysis = analysePassword(password, { dictionaries: state.dictionaries });
  const empty = password.length === 0;

  els.meter.className = `meter-fill ${empty ? "" : `score-${analysis.score}`}`;
  if (empty) {
    els.summary.textContent = "Type a password to see an estimate.";
  } else {
    els.summary.replaceChildren(
      el("strong", { text: `${analysis.label}` }),
      ` · score ${analysis.score} of 4 · about `,
      powerOfTen(analysis.guessesLog10),
      " guesses (estimate)",
    );
  }

  els.length.textContent = `${fmt(analysis.length)} ${analysis.length === 1 ? "character" : "characters"}`;
  els.guesses.replaceChildren(...(empty ? ["–"] : ["about ", powerOfTen(analysis.guessesLog10)]));
  const classes = CLASS_NAMES.filter(([key]) => analysis.classes[key] > 0).map(([key, name]) => `${name} ${analysis.classes[key]}`);
  els.classes.textContent = classes.length ? classes.join(", ") : "–";
  const naive = naiveClassLog10(analysis.classes);
  els.naive.replaceChildren(...(naive === null ? ["–"] : ["about ", powerOfTen(naive), " guesses"]));
  els.truncated.hidden = !analysis.truncated;

  els.times.replaceChildren(...analysis.crackTimes.map((t) => el("tr", {}, [
    el("th", { className: "scenario" }, [el("span", { text: t.label }), el("span", { className: "rate", text: t.rateText })]),
    el("td", { text: empty ? "–" : t.display }),
  ])));
  els.times.querySelectorAll("th").forEach((th) => th.setAttribute("scope", "row"));

  renderPatterns(analysis);
  renderList(els.warnings, analysis.feedback.warnings, "warning");
  renderList(els.suggestions, analysis.feedback.suggestions);
}

// --- password field ----------------------------------------------------------

function cancelBreachCheck() {
  if (state.hibpController) {
    state.hibpController.abort();
    state.hibpController = null;
  }
  els.hibpResult.textContent = "";
  els.hibpResult.className = "hibp-result";
  els.hibpRun.disabled = !hasSubtle;
}

els.pw.addEventListener("input", () => {
  cancelBreachCheck();
  render();
});

els.show.addEventListener("click", () => {
  const show = !isShown();
  els.show.setAttribute("aria-pressed", String(show));
  els.pw.type = show ? "text" : "password";
  render();
});

els.clear.addEventListener("click", () => {
  els.pw.value = "";
  cancelBreachCheck();
  render();
  els.pw.focus();
});

// --- breach check ----------------------------------------------------------

if (!hasSubtle) {
  els.hibpRun.disabled = true;
  $("hibp-privacy").append(" This check needs the Web Crypto API, which browsers only offer on secure (https://) pages, so it is turned off here.");
}

els.hibpRun.addEventListener("click", async () => {
  const password = els.pw.value;
  if (!password) {
    els.hibpResult.textContent = "Type a password first.";
    els.hibpResult.className = "hibp-result";
    els.pw.focus();
    return;
  }
  cancelBreachCheck();
  const controller = new AbortController();
  state.hibpController = controller;
  els.hibpRun.disabled = true;
  els.hibpResult.textContent = "Checking…";
  try {
    const { count } = await checkPwnedPassword(password, { signal: controller.signal });
    if (state.hibpController !== controller) return;
    if (count > 0) {
      els.hibpResult.textContent = `Found: this password appears ${fmt(count)} ${count === 1 ? "time" : "times"} in Have I Been Pwned's breach data. Do not use it.`;
      els.hibpResult.className = "hibp-result found";
    } else {
      els.hibpResult.textContent = "Not found in Have I Been Pwned's breach data. That alone does not make it strong; see the estimate above.";
      els.hibpResult.className = "hibp-result not-found";
    }
  } catch (error) {
    if (state.hibpController !== controller) return; // cancelled by typing
    els.hibpResult.textContent = error instanceof PwnedCheckError ? error.message : "The breach check failed unexpectedly.";
    els.hibpResult.className = "hibp-result failed";
  } finally {
    if (state.hibpController === controller) {
      state.hibpController = null;
      els.hibpRun.disabled = false;
    }
  }
});

// --- word lists -------------------------------------------------------------

async function loadLists() {
  const [common, eff] = await Promise.allSettled([
    loadText(COMMON_PASSWORDS_URL).then(parseCommonPasswords),
    loadText(EFF_WORDS_URL).then(parseEffWordList),
  ]);
  const notes = [];
  const dictionaries = [];
  let warn = false;
  if (common.status === "fulfilled") {
    const dict = createDictionary("passwords", common.value, { label: "common passwords" });
    dictionaries.push(dict);
    notes.push(`${fmt(dict.size)} common passwords`);
  } else {
    dictionaries.push(state.dictionaries[0]);
    warn = true;
  }
  if (eff.status === "fulfilled") {
    state.effWords = eff.value;
    dictionaries.push(createDictionary("words", eff.value, { flatRank: eff.value.length, label: "EFF word list" }));
    notes.push(`${fmt(eff.value.length)} words from the EFF list`);
  } else {
    warn = true;
  }
  dictionaries.push(englishDictionary);
  notes.push(`${fmt(englishDictionary.size)} common English words`);
  state.dictionaries = dictionaries;

  let text = `Compared with ${notes.join(", ")}.`;
  if (common.status === "rejected") {
    text += ` The common-password list could not be loaded (${common.reason?.message ?? "error"}), so only ${FALLBACK_COMMON_PASSWORDS.length} of the most common passwords are checked and estimates may be too optimistic.`;
  }
  if (eff.status === "rejected") {
    text += ` The EFF word list could not be loaded (${eff.reason?.message ?? "error"}): fewer words are recognised and passphrase generation is unavailable.`;
    $("gen-kind-passphrase").disabled = true;
  }
  els.listsStatus.textContent = text;
  els.listsStatus.classList.toggle("warn", warn);
  render();
}

// --- generator -------------------------------------------------------------

const gen = {
  kinds: document.querySelectorAll('input[name="gen-kind"]'),
  passwordOptions: $("gen-password-options"),
  passphraseOptions: $("gen-passphrase-options"),
  length: $("gen-length"),
  words: $("gen-words"),
  separator: $("gen-separator"),
  capitalize: $("gen-capitalize"),
  run: $("gen-run"),
  error: $("gen-error"),
  out: $("gen-out"),
  entropy: $("gen-entropy"),
  copy: $("gen-copy"),
  use: $("gen-use"),
  status: $("gen-status"),
};
let genStatusTimer = 0;

function genKind() {
  const checked = document.querySelector('input[name="gen-kind"]:checked');
  return checked ? checked.value : "password";
}

function parseWhole(text) {
  return /^\s*\d{1,4}\s*$/.test(text) ? Number(text) : Number.NaN;
}

function passwordOptions() {
  const options = { length: parseWhole(gen.length.value) };
  for (const name of Object.keys(CHARACTER_SETS)) options[name] = $(`gen-${name}`).checked;
  return options;
}

function passphraseOptions() {
  return { words: parseWhole(gen.words.value), separator: gen.separator.value, capitalize: gen.capitalize.checked };
}

function showGenError(message) {
  gen.error.textContent = message;
  gen.error.hidden = !message;
}

for (const radio of gen.kinds) {
  radio.addEventListener("change", () => {
    const passphrase = genKind() === "passphrase";
    gen.passwordOptions.hidden = passphrase;
    gen.passphraseOptions.hidden = !passphrase;
    showGenError("");
  });
}

gen.run.addEventListener("click", () => {
  showGenError("");
  try {
    let value;
    let bits;
    if (genKind() === "passphrase") {
      const options = passphraseOptions();
      const error = validatePassphraseOptions(options, state.effWords);
      if (error) return showGenError(error);
      value = generatePassphrase(options, state.effWords);
      bits = passphraseEntropyBits(options, state.effWords);
      gen.entropy.textContent = `${options.words} words from ${fmt(state.effWords.length)}: about ${bits.toFixed(1)} bits of entropy (exact for this generator, because every word is picked at random). Capital letters and separators add nothing.`;
    } else {
      const options = passwordOptions();
      const error = validatePasswordOptions(options);
      if (error) return showGenError(error);
      value = generatePassword(options);
      bits = passwordEntropyBits(options);
      gen.entropy.textContent = `About ${bits.toFixed(1)} bits of entropy (exact for this generator, because every character is picked at random).`;
    }
    gen.out.value = value;
    gen.copy.disabled = false;
    gen.use.disabled = false;
  } catch {
    showGenError("Could not generate a password. This browser's random number generator may be unavailable.");
  }
  return undefined;
});

gen.copy.addEventListener("click", async () => {
  clearTimeout(genStatusTimer);
  try {
    await navigator.clipboard.writeText(gen.out.value);
    gen.status.textContent = "Copied to the clipboard.";
  } catch {
    gen.status.textContent = "Copying failed. Select the text and copy it manually.";
  }
  genStatusTimer = setTimeout(() => { gen.status.textContent = ""; }, STATUS_MS);
});

gen.use.addEventListener("click", () => {
  els.pw.value = gen.out.value;
  cancelBreachCheck();
  render();
  els.pw.focus();
});

render();
loadLists();

