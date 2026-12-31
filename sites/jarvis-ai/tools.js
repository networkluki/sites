// Tools that only work something out: dates, money, text, chance and a little server knowledge.
import { daysUntil } from "./words.js?v=ec0497fc50";

export const HTTP = [200, 201, 204, 301, 302, 304, 400, 401, 403, 404, 405, 408, 413, 418, 429, 500, 502, 503, 504];
export const PORTS = { ftp: 21, ssh: 22, smtp: 25, dns: 53, dhcp: 67, http: 80, ntp: 123, imap: 143, https: 443, submission: 587, imaps: 993, mysql: 3306, rdp: 3389, postgresql: 5432, wireguard: 51820, redis: 6379 };
const ALIAS = { postgres: "postgresql", mariadb: "mysql" };
const MORSE = { a: ".-", b: "-...", c: "-.-.", d: "-..", e: ".", f: "..-.", g: "--.", h: "....", i: "..", j: ".---", k: "-.-", l: ".-..", m: "--", n: "-.", o: "---", p: ".--.", q: "--.-", r: ".-.", s: "...", t: "-", u: "..-", v: "...-", w: ".--", x: "-..-", y: "-.--", z: "--..", å: ".--.-", ä: ".-.-", ö: "---.", 0: "-----", 1: ".----", 2: "..---", 3: "...--", 4: "....-", 5: ".....", 6: "-....", 7: "--...", 8: "---..", 9: "----." };
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789-_!%+"; // no 0/O or 1/l/I
const PASSWORD = { least: 12, most: 64, usual: 20 };

/** A random password. Every sign is as likely as the others: values that would favour the first ones are thrown away. */
export function password(length) {
  const limit = 256 - (256 % ALPHABET.length);
  let out = "";
  while (out.length < length) for (const v of crypto.getRandomValues(new Uint8Array(length))) if (v < limit && out.length < length) out += ALPHABET[v % ALPHABET.length];
  return out;
}
/** An IPv4 network written like 192.168.1.0/24, or null. */
export function network(text) {
  const m = text.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/);
  const [bytes, prefix] = m ? [m.slice(1, 5).map(Number), Number(m[5])] : [[], 0];
  if (!m || bytes.some((b) => b > 255) || prefix > 32) return null;
  const size = 2 ** (32 - prefix);
  const start = Math.floor(bytes.reduce((n, b) => n * 256 + b, 0) / size) * size;
  const dots = (n) => [24, 16, 8, 0].map((by) => Math.floor(n / 2 ** by) % 256).join(".");
  const edge = size > 2 ? 1 : 0; // /31 and /32 have no separate network and broadcast address
  return { net: `${dots(start)}/${prefix}`, first: dots(start + edge), last: dots(start + size - 1 - edge), mask: dots(2 ** 32 - size), n: size - 2 * edge };
}
/** 640 -> rw-r----- */
export const rights = (mode) => [...mode].map((d) => ["r", "w", "x"].map((x, i) => (d & (4 >> i) ? x : "-")).join("")).join("");
export function roman(n) {
  let left = n;
  return [["M", 1000], ["CM", 900], ["D", 500], ["CD", 400], ["C", 100], ["XC", 90], ["L", 50], ["XL", 40], ["X", 10], ["IX", 9], ["V", 5], ["IV", 4], ["I", 1]].map(([s, v]) => {
    const times = Math.floor(left / v);
    left -= times * v;
    return s.repeat(times);
  }).join("");
}
const num = (text) => Number(text.replace(/ /g, "").replace(",", "."));
const money = (x, c) => (Math.round(x * 100) / 100).toLocaleString(c.locale, { maximumFractionDigits: 2 });
const day = ({ y, m, d }, c) => new Intl.DateTimeFormat(c.locale, { dateStyle: "full", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
const BASES = { bin: 2, okt: 8, oct: 8, hex: 16, dec: 10 };

export const TOOLS = [
  { id: "dateIn", risk: 0, find: { sv: ["vil(?:ket datum|ken dag) (?:är|blir) det om (?<n>\\d{1,5}) (?<unit>dag|veck)\\p{L}*"], en: ["what (?:date|day) (?:is it|will it be) in (?<n>\\d{1,5}) (?<unit>day|week)s?"] }, take: ({ m }) => ({ days: Number(m.n) * (/^(?:veck|week)/u.test(m.unit) ? 7 : 1) }), run(w, { days }, c) {
    const at = new Date(Date.UTC(c.now.getFullYear(), c.now.getMonth(), c.now.getDate() + days));
    return ["thatDay", { date: day({ y: at.getUTCFullYear(), m: at.getUTCMonth() + 1, d: at.getUTCDate() }, c) }];
  } },
  { id: "weekday", risk: 0, find: { sv: ["vilken veckodag (?:är|var|blir) (?<day>.+)"], en: ["what (?:day of the week|weekday) (?:is|was|will be) (?<day>.+)"] }, take: ({ m, c }) => daysUntil(m.day, c.lang, c.now), run: (w, a, c) => ["thatDay", { date: day(a, c) }] },
  { id: "bill", risk: 0, find: { sv: ["(?:dela|splitta) (?:notan )?(?:på )?(?<sum>\\d[\\d ]*(?:[.,]\\d+)?)(?: ?kr(?:onor)?)? (?:på|mellan) (?<n>\\d{1,3})(?: personer)?(?: med (?<tip>\\d{1,2}) ?(?:%|procent) dricks)?"], en: ["split (?:a bill of )?(?<sum>\\d+(?:\\.\\d+)?)(?: ?\\p{L}+)? (?:between|by|among) (?<n>\\d{1,3})(?: people)?(?: with (?<tip>\\d{1,2}) ?(?:%|per ?cent) tip)?"] }, take: ({ m }) => (Number(m.n) ? { sum: num(m.sum), people: Number(m.n), tip: Number(m.tip ?? 0) } : null), run: (w, { sum, people, tip }, c) => ["bill", { each: money((sum * (1 + tip / 100)) / people, c), total: money(sum * (1 + tip / 100), c) }] },
  { id: "sale", risk: 0, find: { sv: ["(?:vad (?:kostar|blir) )?(?<sum>\\d[\\d ]*(?:[.,]\\d+)?)(?: ?kr(?:onor)?)? med (?<off>\\d{1,2}) ?(?:%|procent)(?:s)? rabatt"], en: ["(?:how much is )?(?<sum>\\d+(?:\\.\\d+)?)(?: ?\\p{L}+)? with (?:a )?(?<off>\\d{1,2}) ?(?:%|per ?cent) (?:off|discount)"] }, take: ({ m }) => ({ price: num(m.sum), off: Number(m.off) }), run: (w, { price, off }, c) => ["sale", { price: money(price * (1 - off / 100), c), saved: money((price * off) / 100, c) }] },
  { id: "base", risk: 0, find: { sv: ["(?:vad är |skriv )?(?<n>0x[\\da-f]{1,12}|0b[01]{1,48}|\\d{1,15}) (?:i|som|till) (?<to>bin|okt|hex|dec)\\p{L}*"], en: ["(?:what(?:'s| is) |write )?(?<n>0x[\\da-f]{1,12}|0b[01]{1,48}|\\d{1,15}) (?:in|as|to) (?<to>bin|oct|hex|dec)\\p{L}*"] }, take: ({ m }) => ({ n: Number(m.n), to: BASES[m.to] }), run: (w, { n, to }) => ["base", { text: ({ 2: "0b", 8: "0o", 16: "0x" }[to] ?? "") + n.toString(to) }] },
  { id: "roman", risk: 0, find: { sv: ["(?:skriv )?(?<n>\\d{1,4}) (?:med|i|som) romerska siffror"], en: ["(?:write )?(?<n>\\d{1,4}) (?:in|as) roman numerals"] }, take: ({ m }) => (Number(m.n) > 0 && Number(m.n) < 4000 ? { n: Number(m.n) } : null), run: (w, { n }) => ["base", { text: roman(n) }] },
  { id: "morse", risk: 0, find: { sv: ["(?:skriv |säg )?(?<text>.{1,40}) (?:i|på|som|med) morse(?:kod)?"], en: ["(?:write |say )?(?<text>.{1,40}) in morse(?: code)?"] }, take: ({ m }) => (/^[\p{L}\d ]+$/u.test(m.text) && [...m.text].every((x) => x === " " || x in MORSE) ? { text: m.text } : null), run: (w, { text }) => ["base", { text: text.split(" ").map((word) => [...word].map((x) => MORSE[x]).join(" ")).join(" / ") }] },
  { id: "number", risk: 0, find: { sv: ["(?:slumpa|dra|ge mig) (?:fram )?(?:ett )?(?:slump)?tal(?: mellan (?<from>\\d{1,9}) och (?<to>\\d{1,9}))?"], en: ["(?:give me |pick )?a random number(?: between (?<from>\\d{1,9}) and (?<to>\\d{1,9}))?"] }, take({ m }) {
    const [a, b] = [Number(m.from ?? 1), Number(m.to ?? 100)];
    return { from: Math.min(a, b), to: Math.max(a, b) };
  }, run: (w, { from, to }, c) => ["dice", { n: from + Math.floor(c.random() * (to - from + 1)) }] },
  { id: "choose", risk: 0, find: { sv: ["välj (?:mellan|en av|ett av)?(?<list>.+)"], en: ["(?:choose|pick) (?:between|one of|from)?(?<list>.+)"] }, take({ m, c }) {
    const list = m.list.split(c.lang === "sv" ? /,| eller | och /u : /,| or | and /u).map((x) => x.trim()).filter(Boolean);
    return list.length > 1 && list.length <= 10 ? { list: list.join(" / ") } : null;
  }, run(w, { list }, c) {
    const all = list.split(" / ");
    return ["chosen", { text: all[Math.floor(c.random() * all.length)] }];
  } },
  // The password is shown once. It is not saved, not written in the log and not read aloud.
  { id: "password", risk: 0, secret: true, find: { sv: ["(?:skapa|gör|ge mig|hitta på) (?:ett )?(?:nytt )?(?:starkt )?lösenord(?: (?:med|på) (?<n>\\d{1,3}) tecken)?"], en: ["(?:create|make|give me) (?:a )?(?:new )?(?:strong )?password(?: (?:with|of) (?<n>\\d{1,3}) (?:characters|signs))?"] }, take: ({ m }) => ({ length: Number(m.n ?? PASSWORD.usual) }), run: (w, { length }) => (length < PASSWORD.least || length > PASSWORD.most ? ["badPassword", PASSWORD] : ["password", { text: password(length) }]) },
  { id: "subnet", risk: 0, find: { sv: ["(?:vad är |räkna ut |hur stort är )?(?:nätet |subnätet )?(?<net>[\\d.]+\\/\\d+)"], en: ["(?:what(?:'s| is) |work out |how big is )?(?:the )?(?:network |subnet )?(?<net>[\\d.]+\\/\\d+)"] }, take: ({ m }) => network(m.net) && { net: network(m.net).net }, run: (w, { net }, c) => {
    const x = network(net);
    return ["subnet", { ...x, n: x.n.toLocaleString(c.locale) }];
  } },
  { id: "http", risk: 0, find: { sv: ["(?:vad (?:betyder|är) )?(?:http|statuskod|felkod)(?:-kod)? (?<n>\\d{3})"], en: ["(?:what (?:does|is) )?(?:http|status code|error)(?: code)? (?<n>\\d{3})(?: mean)?"] }, take: ({ m }) => ({ code: Number(m.n) }), run: (w, { code }) => (HTTP.includes(code) ? [`http-${code}`, { code }] : ["noHttp", { code }]) },
  { id: "port", risk: 0, find: { sv: ["(?:vilken port (?:har|använder) |port för )(?<name>\\p{L}+)", "(?:vad är |vad använder )?port (?<n>\\d{1,5})"], en: ["(?:which|what) port (?:does |is )?(?<name>\\p{L}+)(?: use| on)?", "(?:what(?:'s| is| uses) )?port (?<n>\\d{1,5})"] }, take({ m }) {
    const name = m.name ? ALIAS[m.name] ?? m.name : Object.keys(PORTS).find((k) => PORTS[k] === Number(m.n));
    return Object.hasOwn(PORTS, name ?? "") ? { name, port: PORTS[name] } : { unknown: m.name ?? m.n };
  }, run: (w, { name, port, unknown }) => (port ? ["port", { name: name.toUpperCase(), port }] : ["noPort", { name: unknown }]) },
  { id: "chmod", risk: 0, find: { sv: ["(?:vad (?:betyder|är) )?chmod (?<mode>[0-7]{3})"], en: ["(?:what (?:does|is) )?chmod (?<mode>[0-7]{3})(?: mean)?"] }, take: ({ m }) => ({ mode: m.mode }), run: (w, { mode }, c) => {
    const text = rights(mode);
    const who = [0, 3, 6].map((i) => ["r", "w", "x"].filter((_, j) => text[i + j] !== "-").map((x) => c.word(x)).join(" + ") || c.word("nothing"));
    return ["chmod", { text, owner: who[0], group: who[1], others: who[2] }, null, mode[2] === "7" || mode[2] === "6" || mode[2] === "2" ? "chmodOpen" : null];
  } },
  { id: "watch", risk: 0, find: { sv: ["(?:(?<start>starta)|(?<stop>stoppa|stanna)|visa|läs av) (?:stoppuret|tidtagningen)"], en: ["(?:(?<start>start)|(?<stop>stop)|show|read) the stopwatch"] }, take: ({ m }) => ({ do: m.start ? "start" : m.stop ? "stop" : "read" }), run(w, args, c) {
    const now = c.now.getTime();
    if (args.do === "start") {
      w.watch = now;
      return ["watchStart"];
    }
    if (w.watch === null) return ["noWatch"];
    const time = c.span(Math.round((now - w.watch) / 1000));
    if (args.do === "stop") w.watch = null;
    return [args.do === "stop" ? "watchStop" : "watchRead", { time }];
  } },
  { id: "game", risk: 0, find: { sv: ["(?:spela |starta )?gissa tal(?:et)?|vi spelar gissa talet"], en: ["(?:play |start )?guess the number|let's play guess the number"] }, run(w, a, c) {
    w.game = { n: 1 + Math.floor(c.random() * 100), tries: 0 };
    return ["gameStart"];
  } },
  { id: "guess", risk: 0, find: { sv: ["(?:är det |jag gissar(?: på)? )?(?<n>\\d{1,3})"], en: ["(?:is it |i guess )?(?<n>\\d{1,3})"] }, take: ({ m, c }) => (c.game ? { n: Number(m.n) } : null), run(w, { n }) {
    w.game.tries += 1;
    if (n !== w.game.n) return [n < w.game.n ? "higher" : "lower", { n }];
    const { tries } = w.game;
    w.game = null;
    return ["guessed", { n, tries }];
  } },
  { id: "endGame", risk: 0, find: { sv: ["(?:jag )?ger upp|sluta spela|avsluta spelet"], en: ["i give up|stop playing|end the game"] }, take: ({ c }) => (c.game ? {} : null), run(w) {
    const { n } = w.game;
    w.game = null;
    return ["gaveUp", { n }];
  } },
];
