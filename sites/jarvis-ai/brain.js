// From a sentence to an answer: understand, plan, check what is allowed, act, and explain every step.
import { happen, planFor } from "./agent.js?v=ec0497fc50";
import { remembering } from "./house.js?v=ec0497fc50";
import { complete, recognise, sameFor, SKILLS } from "./skills.js?v=ec0497fc50";
import { alike, asWritten, atClock, exactDuration, respell, tidy } from "./words.js?v=ec0497fc50";

/** The lowest risk that needs a yes, for "always ask", "ask when it is risky" and "do everything". */
const NEEDS_YES = [1, 2, 3];
const YES = /^(?:ja|japp|jo|ok|okej|gör det|visst|yes|yep|sure|do it|go ahead)$/u;
const NO = /^(?:nej|nä|nix|avbryt|låt bli|no|nope|cancel|don't)$/u;
const MOST_LOG = 50;
const LATER = SKILLS.find((s) => s.id === "later");
const riskOf = (f) => f.risk ?? f.skill.risk;

// ---- Understanding ------------------------------------------------------------------------------

const JOINS = / (?:och sedan|och|and then|and) |, /gu;
/**
 * Splits "do this and do that", but only when every part makes sense on its own.
 * A note takes the rest of the sentence with it, so that "remember bread and milk" stays one note.
 */
function several(text, c) {
  const joins = [...text.matchAll(JOINS)];
  if (!joins.length || joins.length > 5) return null;
  const starts = [0, ...joins.map((j) => j.index + j[0].length)];
  const found = [];
  for (const [i, from] of starts.entries()) {
    const part = text.slice(from, joins[i]?.index);
    const f = recognise(part, c) ?? (found.length ? sameFor(found.at(-1), part, c) : null);
    if (f?.skill.alone) return [...found, recognise(text.slice(from), c)];
    if (!f || f.args.lacks) return null;
    found.push(f);
  }
  return found;
}
/** The orders in a text, or an empty list. */
function orders(text, c) {
  const all = several(text, c);
  if (all) return all;
  const one = recognise(text, c);
  return one ? [one] : [];
}
/** "turn off everything in 5 minutes", "in 5 minutes, turn …" or "… at 22:30": one order that waits. */
function later(text, c) {
  const word = c.lang === "sv" ? "om" : "in";
  const words = text.split(" ");
  const tries = [];
  const clock = atClock(text, c.lang, c.now);
  if (clock !== null) tries.push([text.replace(c.lang === "sv" ? / (?:klockan|kl) [\d:.]+$/u : / at [\d:.]+(?: ?(?:am|pm|o'clock))?$/u, ""), clock]);
  for (const [i, w] of words.entries()) if (w === word && i > 0) tries.push([words.slice(0, i).join(" "), exactDuration(words.slice(i + 1).join(" "), c.lang)]);
  if (words[0] === word) for (let i = 2; i < Math.min(8, words.length); i += 1) tries.push([words.slice(i).join(" "), exactDuration(words.slice(1, i).join(" ").replace(/,$/, ""), c.lang)]);
  for (const [what, when] of tries) {
    if (when === null) continue;
    const list = orders(what, c);
    if (!list.length || !list.every((f) => f.skill.later && !f.args.lacks)) continue;
    const at = when === clock ? clock : c.now.getTime() + when * 1000;
    return { skill: LATER, risk: Math.max(...list.map(riskOf)), args: { at, time: c.at(at), text: asWritten(what, c.raw) } };
  }
  return null;
}
/** "again", "and the bedroom too", "a bit more": only makes sense after something else. */
function followUp(text, w, c) {
  if (!w.last?.list.length) return [];
  const { list } = w.last;
  if (/^(?:igen|en gång till|gör det igen|again|once more|do (?:it|that) again)$/u.test(text)) return list;
  const newest = list.at(-1);
  if (/^(?:lite till|lite mer|mer|a bit more|more)$/u.test(text)) return newest.args.by ? [newest] : [];
  const m = text.match(/^(?:och|and|what about|samma sak|same)? ?(.+?)(?: (?:också|med|då|too|as well|also))?$/u);
  const also = m && m[1] !== text ? sameFor(newest, m[1], c) : null;
  return also ? [also] : [];
}
const vocabulary = new Map();
/** Every word in the examples: what a misspelt word is compared with. */
function known(t) {
  if (!vocabulary.has(t)) vocabulary.set(t, new Set(t.examples.flatMap((x) => tidy(x).match(/\p{L}+/gu) ?? [])));
  return vocabulary.get(t);
}
/** Everything the assistant tries, in order. Gives { list, notes }: the orders, and what to tell about how they were found. */
function understand(text, w, c) {
  const { t } = c;
  const routine = w.routines.find((r) => r.say === text);
  if (routine) {
    const own = { ...c, lang: routine.lang, raw: routine.text };
    return { list: orders(tidy(routine.text), own), notes: [["understand", c.fill(t.trace.routine, routine)]] };
  }
  const direct = (x) => {
    const wait = later(x, c);
    return wait ? [wait] : orders(x, c);
  };
  let list = direct(text);
  if (list.length) return { list, notes: [] };
  if (w.ask) {
    const whole = complete(w.ask, text, c);
    if (whole) return { list: [whole], notes: [] };
  }
  list = followUp(text, w, c);
  if (list.length) return { list, notes: [["understand", c.fill(t.trace.follow, { raw: w.last.raw })]] };
  const { fixed, fixes } = respell(text, known(t));
  list = fixes.length ? direct(fixed) : [];
  return { list, notes: list.length ? [["understand", fixes.map(([from, to]) => c.fill(t.trace.spelling, { from, to })).join(" ")]] : [] };
}
/** The three known sentences that look most like this one. */
export function closest(text, examples) {
  return examples.map((x) => [alike(text, tidy(x)), x]).sort((a, b) => b[0] - a[0]).slice(0, 3);
}

// ---- Acting -------------------------------------------------------------------------------------

const code = ({ skill, args }) => `${skill.id}(${Object.entries(args).filter(([k, v]) => !["at", "your"].includes(k) && v !== "" && !(v instanceof Error)).map(([k, v]) => `${k}: ${typeof v === "string" ? JSON.stringify(v) : v}`).join(", ")})`;
const titles = (list, t) => list.map((f) => t.skills[f.skill.id]).join(" + ");

/** One conversation turn: collects the steps, and knows how to act and to answer. */
function turn(w, raw, context) {
  const { t } = context;
  const c = {
    ...context, raw, spot: w.spot, game: w.game, facts: w.facts,
    known: (say) => YES.test(say) || NO.test(say) || recognise(say, c) !== null || later(say, c) !== null,
    orders: (text) => orders(tidy(text), { ...c, raw: text }).filter((f) => !f.skill.alone && !f.args.lacks && f.skill.id !== "mission"),
  };
  const steps = [];
  const out = { steps, text: "", buttons: [], show: null, secret: false };
  const finish = (text, buttons = []) => {
    steps.push(["answer", buttons.length ? t.trace.asks : t.trace.said]);
    return Object.assign(out, { text, buttons });
  };
  /** Does the orders, one after the other. why: the reason it was allowed, for the log and for "why?". */
  const act = (list, why, source = raw) => {
    const texts = recording(w, list, () => list.flatMap((f) => {
      steps.push(["act", code(f)]);
      const [key, values, also, extra] = f.skill.run(w, f.args, c);
      if (also) steps.push(["act", also]);
      if (f.skill.show) out.show = f.skill.show;
      if (f.skill.secret) out.secret = true;
      if (f.args.room && f.args.room !== "all") w.spot = f.args.room;
      w.log = [{ at: c.now.getTime(), code: also ? `${code(f)} → ${also}` : code(f), what: t.skills[f.skill.id], why }, ...w.log].slice(0, MOST_LOG);
      return [c.say(key, values), extra && c.say(extra)].filter(Boolean);
    }));
    if (!list.every((f) => ["why", "log"].includes(f.skill.id))) w.last = { raw: source, list, what: titles(list, t), why };
    const tone = !c.unasked && list.some((f) => riskOf(f) > 0 && f.skill.id !== "style") ? c.fill(c.pick(t.tones[w.style]), { name: w.name && `, ${w.name}` }) : "";
    return `${tone}${texts.join(" ")}`;
  };
  const question = (f) => c.say(`ask-${f.skill.id}`, { ...f.args, room: f.args.room && c.name("in", f.args.room), server: f.args.server && c.name("the", f.args.server), ...(f.skill.id === "timer" && { time: c.span(f.args.seconds) }) });
  /** The check that every order goes through, whoever or whatever asked for it. */
  const proceed = (list, lead = "") => {
    const risky = list.filter((f) => riskOf(f) >= NEEDS_YES[w.level]);
    const free = list.filter((f) => !risky.includes(f));
    const why = w.level < 2 && list.every((f) => riskOf(f) === 0) ? t.trace.reads : t.trace.allowed[w.level];
    steps.push(["check", risky.length ? t.trace.mustAsk : why]);
    const done = free.length ? act(free, risky.length ? t.trace.allowed[1] : why) : "";
    if (!risky.length) return finish([lead, done].filter(Boolean).join(" "));
    Object.assign(w, { wait: risky, asked: raw });
    return finish([lead, done, ...risky.map(question)].filter(Boolean).join(" "), t.choices.yes);
  };
  return { c, steps, finish, act, proceed };
}
/** Undoing must not itself be remembered as a change. */
const recording = (w, list, f) => (list.some((x) => x.skill.undoes) ? f() : remembering(w, f));

/**
 * w: the world, which is changed. raw: what the person said.
 * context: { t, lang, locale, now, random, say, fill, pick, name, word, span, at }.
 * Returns { steps: [[kind, text]], text, buttons, show: which panel it concerns, secret: not for reading aloud }.
 */
export function handle(w, raw, context) {
  const { t } = context;
  const { c, steps, finish, act, proceed } = turn(w, raw.trim(), context);
  const text = tidy(raw);
  steps.push(["hear", `”${raw.trim()}”`]);

  const { wait } = w;
  w.wait = null;
  if (wait && YES.test(text)) {
    steps.push(["understand", t.trace.yes], ["check", t.trace.approved]);
    return finish(act(wait, t.trace.approved, w.asked));
  }
  if (wait && NO.test(text)) {
    steps.push(["understand", t.trace.no]);
    return finish(c.say("cancelled"));
  }
  const { list, notes } = understand(text, w, c);
  w.ask = null;
  steps.push(...notes);
  if (!list.length) {
    if (YES.test(text) || NO.test(text)) {
      steps.push(["understand", t.trace.nothingAsked]);
      return finish(c.say("nothingAsked"));
    }
    const near = closest(text, t.examples);
    steps.push(["understand", t.trace.unknown]);
    return near[0][0] > 0.3 ? finish(c.say("didYouMean"), near.filter(([n]) => n > 0.2).map(([, x]) => x)) : finish(c.say("unknown"), t.examples.slice(0, 3));
  }
  const lacking = list.find((f) => f.args.lacks);
  if (lacking) {
    w.ask = lacking;
    steps.push(["understand", `${titles(list, t)}. ${t.trace.lacks[lacking.args.lacks]}`]);
    return finish(c.say(`lacks-${lacking.args.lacks}`), t.choices[lacking.args.lacks]);
  }
  steps.push(["understand", titles(list, t)]);
  const [first] = list;
  if (first.skill.id !== "mission") return proceed(list);
  const plan = planFor(first.args.goal, w, c.lang);
  if (!plan.length) return proceed(list);
  steps.push(["plan", plan.map((x, i) => `${i + 1}. ${x}`).join("\n")]);
  return proceed(plan.flatMap((x) => orders(tidy(x), { ...c, raw: x })), c.say(`mission-${first.args.goal}`, { n: plan.length }));
}

/** Something happens that nobody asked for. */
export function notice(w, event, context) {
  const { t } = context;
  const { c, steps, proceed } = turn(w, t.events[event][0], { ...context, unasked: true });
  Object.assign(w, { wait: null, ask: null });
  const { text, orders: plan } = happen(event, w, c.lang);
  steps.push(["hear", c.fill(t.trace.event, { text: t.events[event][0] })], ["understand", t.events[event][1]]);
  if (plan.length) steps.push(["plan", plan.map((x, i) => `${i + 1}. ${x}`).join("\n")]);
  return proceed(plan.flatMap((x) => orders(tidy(x), { ...c, raw: x })), c.say(text));
}

/** The time has come for an order that was given, and approved, earlier. */
export function runJob(w, job, context) {
  const { t } = context;
  const { c, steps, finish, act } = turn(w, job.text, { ...context, unasked: true });
  steps.push(["hear", c.fill(t.trace.job, { text: job.text })]);
  const list = orders(tidy(job.text), { ...c, lang: job.lang }).filter((f) => f.skill.later && !f.args.lacks);
  if (!list.length) return finish(c.say("jobFailed", { text: job.text }));
  steps.push(["understand", titles(list, t)], ["check", t.trace.approvedBefore]);
  return finish(`${c.say("jobNow", { text: job.text })} ${act(list, t.trace.approvedBefore)}`);
}
