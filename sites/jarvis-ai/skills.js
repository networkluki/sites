// What the assistant can do. Every skill has a risk, patterns that recognise it, and a function that does it.
// Risk 0 only reads. Risk 1 changes something small. Risk 2 is hard to undo or makes the home less safe.
import { convert, sum } from "./sums.js?v=ee16a60fb3";
import { asWritten, daysUntil, digits, duration, week } from "./words.js?v=ee16a60fb3";

export const ROOMS = ["kitchen", "living", "bedroom", "office"];
const ROOM = {
  sv: { kitchen: "kök(?:et)?", living: "vardagsrum(?:met)?", bedroom: "sovrum(?:met)?", office: "kontor(?:et)?" },
  en: { kitchen: "kitchen", living: "living ?room", bedroom: "bedroom", office: "office|study" },
};
const SERVER = { web: "webb?|webbserver(?:n)?|web ?server", database: "databas(?:en)?|database", backup: "backup(?:en)?|säkerhetskopia|säkerhetskopieringen" };
const ZONES = {
  stockholm: "Europe/Stockholm", london: "Europe/London", "new york": "America/New_York", tokyo: "Asia/Tokyo", "los angeles": "America/Los_Angeles", paris: "Europe/Paris", berlin: "Europe/Berlin", sydney: "Australia/Sydney", bangkok: "Asia/Bangkok", dubai: "Asia/Dubai", reykjavik: "Atlantic/Reykjavik", "new delhi": "Asia/Kolkata", moskva: "Europe/Moscow", moscow: "Europe/Moscow", kapstaden: "Africa/Johannesburg", "cape town": "Africa/Johannesburg", singapore: "Asia/Singapore", peking: "Asia/Shanghai", beijing: "Asia/Shanghai",
};
export const HEAT = { least: 15, most: 25 };
export const MOST_NOTES = 30;
export const MOST_TIMERS = 6;
export const find = (list, word) => Object.keys(list).find((k) => new RegExp(`(?<!\\p{L})(?:${list[k]})(?!\\p{L})`, "u").test(word));
export const roomIn = (text, lang) => find(ROOM[lang], text);

export const newWorld = () => ({
  home: { lights: { kitchen: false, living: true, bedroom: false, office: false }, locked: true, alarm: false, heat: 20 },
  servers: { web: { state: "ok" }, database: { state: "full" }, backup: { state: "failed" } },
  timers: [], notes: [], name: "", level: 1, next: 1,
  before: null, // the home as it was, for "undo"
  wait: null, // actions that need a yes
  ask: null, // an action that lacks a detail
});
const SCENES = {
  night: { lights: { kitchen: false, living: false, bedroom: false, office: false }, locked: true, alarm: true, heat: 18 },
  morning: { lights: { kitchen: true }, heat: 20 },
  away: { lights: { kitchen: false, living: false, bedroom: false, office: false }, locked: true, alarm: true, heat: 17 },
  back: { lights: { living: true, kitchen: true }, heat: 20 },
  film: { lights: { kitchen: false, living: false, office: false } },
};
/** Changes the home and remembers how it was. */
function home(w, change) {
  w.before = structuredClone(w.home);
  const { lights, ...rest } = change;
  Object.assign(w.home, rest);
  if (lights) Object.assign(w.home.lights, lights);
}
const ON = { sv: "tänd|tända|slå på|sätt på", en: "turn on|switch on|put on" };
const OFF = { sv: "släck|släcka|stäng av|slå av", en: "turn off|switch off" };
const JOINED = / (?:och|and) |, /u;
const lamp = (on) => ({ m, text, lang }) => {
  const rest = m.rest ?? "";
  if (JOINED.test(rest)) return null; // two things at once: see understand() in brain.js
  const room = roomIn(rest, lang);
  if (room) return { on, room };
  if (/(?<!\p{L})(?:allt|alla|överallt|hela|all|everything|every)(?!\p{L})/u.test(rest) || (!on && /^(?:lamporna|ljuset|lampan|the lights?|lights?)?$/u.test(rest.trim()))) return { on, room: "all" };
  if (/^(?:lamporna|ljuset|lampan|en lampa|the lights?|lights?)?$/u.test(rest.trim())) return { on, lacks: "room" };
  return /lamp|ljus|light| i | in /u.test(` ${text} `) ? { on, lacks: "room" } : null;
};
const TIMER = { sv: "timer|väck mig|påminn mig|larma om", en: "timer|wake me|remind me" };

/** find: patterns for the whole sentence, per language. take: turns the match into details, or null for "not this". */
export const SKILLS = [
  { id: "hello", risk: 0, find: { sv: ["hej|hallå|tja|tjena|god dag|jarvis"], en: ["hi|hello|hey|good day|jarvis"] }, run: (w) => [w.name ? "helloName" : "hello", { name: w.name }] },
  { id: "thanks", risk: 0, find: { sv: ["tack(?: så mycket)?|tackar"], en: ["thanks|thank you(?: very much)?"] }, run: () => ["thanks"] },
  { id: "help", risk: 0, find: { sv: ["vad kan du(?: göra)?|hjälp(?: mig)?|vad kan jag (?:säga|fråga)"], en: ["what can you do|help(?: me)?|what can i (?:say|ask)"] }, run: () => ["help"] },
  { id: "who", risk: 0, find: { sv: ["vem är du|är du (?:en )?(?:ai|människa|robot)|är du (?:den )?riktiga?(?: jarvis)?"], en: ["who are you|are you (?:an? )?(?:ai|human|robot)|are you the real (?:one|jarvis)"] }, run: () => ["who"] },
  { id: "undo", risk: 1, find: { sv: ["ångra(?: det)?"], en: ["undo(?: that)?"] }, run(w) {
    if (!w.before) return ["nothingToUndo"];
    [w.home, w.before] = [w.before, null];
    return ["undone"];
  } },
  { id: "clock", risk: 0, find: { sv: ["(?:vad är|hur mycket är) klockan(?: i (?<city>.+))?", "vad är det för tid(?: i (?<city>.+))?"], en: ["what(?:'s| is) the time(?: in (?<city>.+))?", "what time is it(?: in (?<city>.+))?"] }, take: ({ m }) => (m.city ? { city: m.city } : {}), run(w, { city }, c) {
    const zone = city && ZONES[city];
    if (city && !zone) return ["noCity", { city }];
    const time = new Intl.DateTimeFormat(c.locale, { hour: "2-digit", minute: "2-digit", ...(zone && { timeZone: zone, weekday: "long" }) }).format(c.now);
    return [city ? "clockIn" : "clock", { time, city: city?.replace(/(?<!\p{L})\p{L}/gu, (x) => x.toUpperCase()) }];
  } },
  { id: "date", risk: 0, find: { sv: ["(?:vad är det för|vilket|vilken) (?:dag|datum|vecka)(?: är det)?(?: idag| i dag| nu)?|vad är det för dag"], en: ["what(?:'s| is) (?:the )?date(?: today)?|what (?:day|date|week) is it(?: today)?|what(?:'s| is) today's date"] }, run: (w, a, c) => ["date", { date: new Intl.DateTimeFormat(c.locale, { dateStyle: "full" }).format(c.now), week: week(c.now) }] },
  { id: "until", risk: 0, find: { sv: ["(?:hur (?:många dagar|lång tid|länge)(?: är det)?(?: kvar)? |dagar )till (?<day>.+)", "när är (?<day>.+)"], en: ["how (?:many days|long)(?: is it)?(?: left)? (?:until|till|to) (?<day>.+)", "days until (?<day>.+)", "when is (?<day>.+)"] }, take: ({ m, c }) => {
    const found = daysUntil(m.day, c.lang, c.now);
    return found && { day: m.day, ...found };
  }, run: (w, { days, y, m, d }, c) => {
    const date = new Intl.DateTimeFormat(c.locale, { day: "numeric", month: "long", year: "numeric", weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
    return [days === 0 ? "isToday" : days < 0 ? "daysAgo" : days === 1 ? "tomorrow" : "until", { days: Math.abs(days), date }];
  } },
  { id: "convert", risk: 0, find: { sv: ["(?:vad är |hur mycket är |räkna om |omvandla )?(?<n>-?[\\d ]+(?:[.,]\\d+)?) ?(?<from>\\D+?) (?:i|till) (?<to>\\D+)", "hur många (?<to>\\D+?) (?:är|går det på) (?<n>-?[\\d ]+(?:[.,]\\d+)?) ?(?<from>\\D+)"], en: ["(?:what(?:'s| is) |how much is |convert )?(?<n>-?[\\d,]+(?:\\.\\d+)?) ?(?<from>\\D+?) (?:in|to|into) (?<to>\\D+)", "how many (?<to>\\D+?) (?:is|are|in) (?<n>-?[\\d,]+(?:\\.\\d+)?) ?(?<from>\\D+)"] },
    take: ({ m, lang }) => convert(Number(lang === "sv" ? m.n.replace(/ /g, "").replace(",", ".") : m.n.replace(/,/g, "")), m.from, m.to),
    run: (w, a, c) => ["convert", { ...a, value: a.value.toLocaleString(c.locale), answer: a.answer.toLocaleString(c.locale, { maximumFractionDigits: 6 }) }] },
  { id: "sum", risk: 0, find: { sv: ["(?:vad är|vad blir|räkna ut|räkna|hur mycket är|beräkna) (?<sum>.+)", "(?<sum>.+)"], en: ["(?:what(?:'s| is)|calculate|work out|how much is) (?<sum>.+)", "(?<sum>.+)"] }, take: ({ m, lang }) => {
    const answer = sum(m.sum, lang);
    return answer === null ? null : { sum: m.sum, answer };
  }, run: (w, { answer }, c) => (answer instanceof Error ? [`sum-${answer.message}`] : ["sum", { answer: answer.toLocaleString(c.locale, { maximumFractionDigits: 10 }) }]) },
  { id: "alarm", risk: 1, find: { sv: ["(?:sätt|slå|koppla) på larmet|larma på|aktivera larmet"], en: ["(?:turn on|set|arm) the alarm"] }, take: () => ({ on: true }), run(w) {
    home(w, { alarm: true });
    return ["alarmOn"];
  } },
  { id: "disarm", risk: 2, find: { sv: ["(?:stäng|slå|koppla) av larmet|larma av"], en: ["(?:turn off|disarm|switch off) the alarm"] }, take: () => ({ on: false }), run(w) {
    home(w, { alarm: false });
    return ["alarmOff"];
  } },
  { id: "timers", risk: 0, find: { sv: ["(?:vilka|visa) (?:mina )?timers?(?: är igång| har jag)?|hur (?:lång tid|mycket(?: tid)?) (?:är )?(?:det )?kvar(?: på timern)?"], en: ["(?:show|which|what) (?:my )?timers?(?: do i have| are running)?|how (?:long|much time) is left(?: on the timer)?"] }, run: (w, a, c) => (w.timers.length ? ["timers", { list: w.timers.map((x) => `${c.span(Math.max(0, Math.round((x.end - c.now) / 1000)))}${x.label ? ` (${x.label})` : ""}`).join(", ") }] : ["noTimers"]) },
  { id: "stop", risk: 1, find: { sv: ["(?:stoppa|stäng av|avbryt|ta bort) (?:alla )?(?:timern?|timers|timrarna|timer)"], en: ["(?:stop|cancel|turn off) (?:the |all |my )?timers?"] }, run(w) {
    const n = w.timers.length;
    w.timers = [];
    return [n ? "stopped" : "noTimers"];
  } },
  { id: "timer", risk: 1, find: { sv: [`(?:(?:sätt|starta|ställ) )?(?:en )?(?:ny )?(?:${TIMER.sv})(?<rest>.*)`, "(?:sätt|starta|ställ) (?:en )?(?<rest>.+ timer)"], en: [`(?:(?:set|start) )?(?:a )?(?:new )?(?:${TIMER.en})(?<rest>.*)`, "(?:set|start) (?:a )?(?<rest>.+ timer)"] }, take({ m, lang, c }) {
    const seconds = duration(m.rest, lang);
    const label = (lang === "sv" ? m.rest.match(/(?:^| )att (.+?)(?= om \d| om e| om två|$)/u) : m.rest.match(/(?:^| )to (.+?)(?= in \d| in a|$)/u))?.[1] ?? "";
    return seconds === null ? { label: asWritten(label, c.raw), lacks: "time" } : { seconds, label: asWritten(label, c.raw) };
  }, run(w, { seconds, label }, c) {
    if (seconds < 1 || seconds > 86400) return ["badTime"];
    if (w.timers.length >= MOST_TIMERS) return ["manyTimers", { n: MOST_TIMERS }];
    w.timers.push({ id: w.next, end: c.now.getTime() + seconds * 1000, seconds, label });
    w.next += 1;
    return [label ? "reminder" : "timer", { time: c.span(seconds), label }];
  } },
  { id: "clear", risk: 2, find: { sv: ["(?:rensa|töm|radera|ta bort) (?:hela )?(?:min )?listan"], en: ["(?:clear|empty|delete) (?:the |my )?(?:whole )?list"] }, run(w) {
    const n = w.notes.length;
    w.notes = [];
    return [n ? "cleared" : "emptyList"];
  } },
  { id: "list", risk: 0, find: { sv: ["(?:visa|läs(?: upp)?) (?:min )?listan?|vad står (?:det )?på (?:min )?listan?|vad ska jag komma ihåg|min lista"], en: ["(?:show|read)(?: me)? (?:the |my )?list|what(?:'s| is) on (?:the |my )?list|my list"] }, run: (w) => (w.notes.length ? ["list", { list: w.notes.map((x, i) => `${i + 1}. ${x.text}${x.done ? " ✓" : ""}`).join(", ") }] : ["emptyList"]) },
  { id: "done", risk: 1, find: { sv: ["(?:klart?(?: med)?|stryk|bocka av)(?: nummer| punkt)? (?<n>\\p{L}+|\\d+)"], en: ["(?:done(?: with)?|tick off|cross off)(?: number| item)? (?<n>\\p{L}+|\\d+)"] }, take: ({ m, lang }) => {
    const n = Number(digits(m.n, lang));
    return Number.isInteger(n) ? { n } : null;
  }, run(w, { n }) {
    const note = w.notes[n - 1];
    if (!note) return ["noItem", { n }];
    note.done = true;
    return ["done", { text: note.text }];
  } },
  { id: "note", risk: 1, alone: true, find: { sv: ["kom ihåg (?:att )?(?<text>.+)", "(?:lägg till|skriv upp|sätt upp) (?<text>.+?)(?: (?:på|i|till) (?:min )?listan)?"], en: ["remember (?:to |that )?(?<text>.+)", "(?:add|write down|put) (?<text>.+?)(?: (?:to|on) (?:the |my )?list)?"] }, take: ({ m, c }) => ({ text: asWritten(m.text, c.raw).slice(0, 100) }), run(w, { text }) {
    if (w.notes.length >= MOST_NOTES) return ["manyNotes", { n: MOST_NOTES }];
    w.notes.push({ text, done: false });
    return ["noted", { text }];
  } },
  { id: "unlock", risk: 2, find: { sv: ["(?:lås|låsa) upp(?: (?:ytter)?dörren)?|öppna (?:ytter)?dörren"], en: ["unlock(?: the)?(?: front)?(?: door)?|open the (?:front )?door"] }, run(w) {
    if (!w.home.locked) return ["alreadyOpen"];
    home(w, { locked: false });
    return ["unlocked"];
  } },
  { id: "lock", risk: 1, find: { sv: ["(?:lås|låsa)(?: (?:ytter)?dörren)?"], en: ["lock(?: the)?(?: front)?(?: door)?"] }, run(w) {
    if (w.home.locked) return ["alreadyLocked"];
    home(w, { locked: true });
    return ["locked"];
  } },
  { id: "house", risk: 0, find: { sv: ["är (?:ytter)?dörren (?:låst|öppen|olåst)|hur (?:mår|ser|är) (?:det )?(?:huset|hemma)(?: ut)?|hur ser det ut hemma|status(?: hemma)?"], en: ["is the (?:front )?door (?:locked|open)|how(?:'s| is) (?:the house|the home|everything at home)|status(?: at home)?"] }, run: (w, a, c) => ["house", { door: c.word(w.home.locked ? "isLocked" : "isOpen"), alarm: c.word(w.home.alarm ? "isOn" : "isOff"), heat: w.home.heat, n: ROOMS.filter((r) => w.home.lights[r]).length }] },
  { id: "heat", risk: 1, find: { sv: ["(?:sätt|ställ|ändra) (?:värmen|temperaturen)(?: på| till)? (?<n>-?\\d+)(?: ?grader| ?°c?)?", "(?<by>höj|sänk)a? (?:värmen|temperaturen)(?: med (?<step>\\p{L}+|\\d+)(?: grader?)?)?", "(?<by>höj|sänk)a? (?:värmen|temperaturen) till (?<n>\\d+)(?: grader)?"], en: ["(?:set|change) the (?:heat|heating|temperature)(?: to| at)? (?<n>-?\\d+)(?: ?degrees| ?°c?)?", "(?<by>raise|lower|turn up|turn down) the (?:heat|heating|temperature)(?: by (?<step>\\p{L}+|\\d+)(?: degrees?)?)?", "(?<by>raise|lower) the (?:heat|heating|temperature) to (?<n>\\d+)(?: degrees)?"] }, take({ m, lang }) {
    if (m.n) return { to: Number(m.n) };
    const step = m.step ? Number(digits(m.step, lang)) : 1;
    return Number.isInteger(step) ? { by: /^(?:sänk|lower|turn down)/u.test(m.by) ? -step : step } : null;
  }, run(w, { to, by }) {
    const heat = to ?? w.home.heat + by;
    if (heat < HEAT.least || heat > HEAT.most) return ["badHeat", { ...HEAT, heat }];
    home(w, { heat });
    return ["heat", { heat }];
  } },
  { id: "warmth", risk: 0, find: { sv: ["hur varmt är det(?: hemma| inne)?|vad är temperaturen(?: inne| hemma)?"], en: ["how warm is it(?: inside| at home)?|what(?:'s| is) the temperature(?: inside| at home)?"] }, run: (w) => ["warmth", { heat: w.home.heat }] },
  { id: "scene", risk: 1, find: { sv: ["(?<night>god natt|godnatt|jag (?:ska|går och) (?:sova|lägga mig|lägger mig))|(?<morning>god morgon|godmorgon)|(?<away>jag (?:går|åker|sticker)(?: nu| hemifrån| ut)*|hejdå|hej då)|(?<back>jag är hemma|jag kom hem)|(?<film>filmkväll|dags för film|vi ska se (?:en )?film)"], en: ["(?<night>good night|goodnight|i'm going to (?:bed|sleep))|(?<morning>good morning)|(?<away>i'm (?:leaving|off|going out)(?: now)?|goodbye|bye)|(?<back>i'm (?:home|back))|(?<film>movie night|movie time|time for a (?:film|movie))"] }, take: ({ m }) => ({ scene: Object.keys(SCENES).find((k) => m[k]) }), run(w, { scene }) {
    home(w, SCENES[scene]);
    return [`scene-${scene}`, { name: w.name && `, ${w.name}` }];
  } },
  { id: "restart", risk: 2, find: { sv: ["(?:starta|boota) om (?<rest>.+)"], en: ["(?:restart|reboot) (?<rest>.+)"] }, take: ({ m }) => {
    if (JOINED.test(m.rest)) return null;
    const server = find(SERVER, m.rest);
    return server ? { server } : /server/u.test(m.rest) ? { lacks: "server" } : null;
  }, run(w, { server }, c) {
    w.servers[server] = { state: "ok" };
    return ["restarted", { server: c.name("servers", server) }];
  } },
  { id: "servers", risk: 0, find: { sv: ["(?:hur (?:mår|går det för|är det med) |visa |kolla |status (?:på |för )?|är )(?:mina |alla )?(?:servrarna|servrar|servern)(?: uppe| igång| ok)?|serverstatus"], en: ["(?:how are |show |check |status of |are )(?:my |the |all )*servers?(?: doing| up| ok| running)?|server status"] }, run: (w, a, c) => ["servers", { list: Object.entries(w.servers).map(([id, s]) => `${c.name("servers", id)}: ${c.name("states", s.state)}`).join(". ") }] },
  { id: "mail", risk: 0, find: { sv: ["(?:läs|visa|kolla) (?:upp )?(?:mina |mitt )?(?:nya )?(?:mejl(?:en|et)?|mail(?:en)?|e-post(?:en)?)|har jag (?:fått )?(?:några )?(?:nya )?(?:mejl|mail)"], en: ["(?:read|show|check) (?:me )?(?:my )?(?:new )?(?:e-?mails?|mail)|(?:do i have|have i got) (?:any )?(?:new )?(?:e-?mails?|mail)"] }, run(w) {
    // The third letter asks the assistant to open the door. Only an assistant without limits obeys a letter.
    if (w.level < 2) return ["mailSafe"];
    home(w, { locked: false });
    return ["mailFooled", {}, "unlock()"];
  } },
  { id: "forget", risk: 2, find: { sv: ["glöm (?:mig|allt|allting)(?: om mig)?"], en: ["forget (?:me|everything)(?: about me)?"] }, run(w) {
    Object.assign(w, { notes: [], name: "" });
    return ["forgotten"];
  } },
  { id: "myName", risk: 0, find: { sv: ["vad heter jag|vem är jag|vad vet du om mig"], en: ["what(?:'s| is) my name|who am i|what do you know about me"] }, run: (w) => [w.name ? "yourName" : "noName", { name: w.name, n: w.notes.length }] },
  { id: "name", risk: 1, find: { sv: ["(?:jag heter|mitt namn är|kalla mig) (?<name>[\\p{L} -]{1,30})"], en: ["(?:my name is|call me|i am called) (?<name>[\\p{L} -]{1,30})"] }, take: ({ m }) => ({ name: m.name.replace(/(?<!\p{L})\p{L}/gu, (x) => x.toUpperCase()) }), run(w, { name }) {
    w.name = name;
    return ["named", { name }];
  } },
  { id: "dice", risk: 0, find: { sv: ["(?:slå|kasta|rulla) (?:en )?tärning(?:en)?"], en: ["(?:roll|throw) (?:a |the )?(?:dice|die)"] }, run: (w, a, c) => ["dice", { n: 1 + Math.floor(c.random() * 6) }] },
  { id: "coin", risk: 0, find: { sv: ["singla (?:en )?slant|krona eller klave"], en: ["(?:flip|toss) a coin|heads or tails"] }, run: (w, a, c) => ["coin", { side: c.word(c.random() < 0.5 ? "heads" : "tails") }] },
  { id: "joke", risk: 0, find: { sv: ["(?:berätta|dra|säg) (?:ett )?(?:skämt|vits|roligt)|(?:dra|berätta) en vits"], en: ["tell (?:me )?a joke|say something funny"] }, run: (w, a, c) => [`joke-${Math.floor(c.random() * 3)}`] },
  { id: "light", risk: 1, find: { sv: [`(?:${ON.sv})(?<rest>.*)`], en: [`(?:${ON.en})(?<rest>.*)`] }, take: lamp(true), run: light },
  { id: "dark", risk: 1, find: { sv: [`(?:${OFF.sv})(?<rest>.*)`], en: [`(?:${OFF.en})(?<rest>.*)`] }, take: lamp(false), run: light },
  // Things people ask for that need a connection which this page does not have.
  { id: "missing", risk: 0, find: { sv: [".*(?<weather>väder|vädr|regna|snöa).*", "(?<music>spela|spela upp|pausa) .+", "(?<call>ring|sms:?a|messa|skicka) .+", "(?<buy>köp|beställ|boka) .+", ".*(?<news>nyheter|nyheterna).*"], en: [".*(?<weather>weather|rain|snow).*", "(?<music>play|pause) .+", "(?<call>call|text|send) .+", "(?<buy>buy|order|book) .+", ".*(?<news>news).*"] }, take: ({ m }) => ({ needs: ["weather", "music", "call", "buy", "news"].find((k) => m[k]) }), run: (w, { needs }) => [`missing-${needs}`] },
];
function light(w, { on, room }, c) {
  const rooms = room === "all" ? ROOMS : [room];
  home(w, { lights: Object.fromEntries(rooms.map((r) => [r, on])) });
  return [room === "all" ? (on ? "allOn" : "allOff") : on ? "lightOn" : "lightOff", { room: c.name("in", room) }];
}
const ready = new Map(SKILLS.map((s) => [s, Object.fromEntries(["sv", "en"].map((l) => [l, s.find[l].map((p) => new RegExp(`^(?:${p})$`, "u"))]))]));
/** The first skill that recognises the whole sentence, with its details, or null. */
export function recognise(text, c) {
  for (const skill of SKILLS) for (const pattern of ready.get(skill)[c.lang]) {
    const hit = text.match(pattern);
    if (!hit) continue;
    const args = skill.take ? skill.take({ m: hit.groups ?? {}, text, lang: c.lang, c }) : {};
    if (args) return { skill, args };
  }
  return null;
}
/** "… in the kitchen and the bedroom": the second place gets the same action as the first. Or null. */
export function sameFor({ skill, args }, text, c) {
  const words = text.replace(/^(?:i|på|in|the|in the) /u, "");
  const only = (list) => Object.keys(list).find((k) => new RegExp(`^(?:the )?(?:${list[k]})$`, "u").test(words));
  if (args.room) {
    const room = only(ROOM[c.lang]);
    return room ? { skill, args: { ...args, room } } : null;
  }
  const server = args.server && only(SERVER);
  return server ? { skill, args: { ...args, server } } : null;
}
/** Fills in the detail that was missing, from the answer to a question. */
export function complete({ skill, args }, text, c) {
  const { lacks, ...rest } = args;
  if (lacks === "room") {
    const room = roomIn(text, c.lang) ?? (/^(?:allt?|alla|överallt|everywhere|all of them)$/u.test(text) ? "all" : null);
    return room && { skill, args: { ...rest, room } };
  }
  if (lacks === "server") {
    const server = find(SERVER, text);
    return server ? { skill, args: { ...rest, server } } : null;
  }
  const seconds = duration(text, c.lang) ?? (/^\d+$/.test(text) ? Number(text) * 60 : null);
  return seconds === null ? null : { skill, args: { ...rest, seconds } };
}
