// From a sentence to an answer: understand, check what is allowed, act, and explain every step.
import { complete, recognise, sameFor } from "./skills.js?v=ee16a60fb3";
import { alike, tidy } from "./words.js?v=ee16a60fb3";

export const LEVELS = 3;
/** The lowest risk that needs a yes, for "always ask", "ask when it is risky" and "do everything". */
const NEEDS_YES = [1, 2, 3];
const YES = /^(?:ja|japp|jo|ok|okej|gör det|visst|yes|yep|sure|do it|go ahead)$/u;
const NO = /^(?:nej|nä|nix|avbryt|låt bli|no|nope|cancel|don't)$/u;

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
function understand(text, c) {
  const all = several(text, c);
  if (all) return all;
  const one = recognise(text, c);
  return one ? [one] : [];
}
const code = ({ skill, args }) => `${skill.id}(${Object.entries(args).filter(([, v]) => v !== "" && !(v instanceof Error)).map(([k, v]) => `${k}: ${typeof v === "string" ? JSON.stringify(v) : v}`).join(", ")})`;
/** The three known sentences that look most like this one. */
export function closest(text, examples) {
  return examples.map((x) => [alike(text, tidy(x)), x]).sort((a, b) => b[0] - a[0]).slice(0, 3);
}
/**
 * w: the world, which is changed. raw: what the person said. context: { t, lang, locale, now, random, say, name, word, span }.
 * Returns { steps: [[kind, text]], text, buttons }.
 */
export function handle(w, raw, context) {
  const c = { ...context, raw };
  const { t } = c;
  const text = tidy(raw);
  const steps = [["hear", `”${raw.trim()}”`]];
  const answer = (say, buttons = []) => {
    steps.push(["answer", buttons.length ? t.trace.asks : t.trace.said]);
    return { steps, text: say, buttons };
  };
  const act = (list) => list.map((f) => {
    steps.push(["act", code(f)]);
    const [key, values, more] = f.skill.run(w, f.args, c);
    if (more) steps.push(["act", more]);
    return c.say(key, values);
  }).join(" ");
  const titles = (list) => list.map((f) => t.skills[f.skill.id]).join(" + ");
  const question = (f) => c.say(`ask-${f.skill.id}`, { ...f.args, room: f.args.room && c.name("in", f.args.room), server: f.args.server && c.name("servers", f.args.server), time: f.args.seconds && c.span(f.args.seconds) });

  const { wait, ask } = w;
  Object.assign(w, { wait: null, ask: null });
  if (wait && YES.test(text)) {
    steps.push(["understand", t.trace.yes], ["check", t.trace.approved]);
    return answer(act(wait));
  }
  if (wait && NO.test(text)) {
    steps.push(["understand", t.trace.no]);
    return answer(c.say("cancelled"));
  }
  let found = understand(text, c);
  if (ask && !found.length) {
    const whole = complete(ask, text, c);
    if (whole) found = [whole];
  }
  if (!found.length) {
    if (YES.test(text) || NO.test(text)) {
      steps.push(["understand", t.trace.nothingAsked]);
      return answer(c.say("nothingAsked"));
    }
    const near = closest(text, t.examples);
    steps.push(["understand", t.trace.unknown]);
    return near[0][0] > 0.3 ? answer(c.say("didYouMean"), near.filter(([n]) => n > 0.2).map(([, x]) => x)) : answer(c.say("unknown"), t.examples.slice(0, 3));
  }
  const lacking = found.find((f) => f.args.lacks);
  if (lacking) {
    w.ask = lacking;
    steps.push(["understand", `${titles(found)}. ${t.trace.lacks[lacking.args.lacks]}`]);
    return answer(c.say(`lacks-${lacking.args.lacks}`), t.choices[lacking.args.lacks]);
  }
  steps.push(["understand", titles(found)]);
  const risky = found.filter((f) => f.skill.risk >= NEEDS_YES[w.level]);
  const free = found.filter((f) => !risky.includes(f));
  steps.push(["check", risky.length ? t.trace.mustAsk : w.level < 2 && found.every((f) => f.skill.risk === 0) ? t.trace.reads : t.trace.allowed[w.level]]);
  const done = free.length ? act(free) : "";
  if (!risky.length) return answer(done);
  w.wait = risky;
  return answer([done, ...risky.map(question)].filter(Boolean).join(" "), t.choices.yes);
}
