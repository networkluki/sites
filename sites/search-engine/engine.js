// The search engine: a crawler, an index, a value for links and a way to rank. Nothing here knows about the page.
import { PAGES, SEEDS, TRUSTED } from "./web.js?v=690a119c93";

export const BY = Object.freeze(Object.fromEntries(PAGES.map((p) => [p.id, p])));

// ---- Fetching -------------------------------------------------------------------------------------

/** extra: links the visitor has added, as { from: [to] }. One call of step fetches one page. */
export function makeCrawler({ extra = {} } = {}) {
  const c = { queue: [...SEEDS], seen: new Set(SEEDS), state: {}, order: [], log: [], now: null };
  c.links = (id) => [...BY[id].links, ...(extra[id] ?? [])];
  c.step = () => {
    const id = c.queue.shift();
    if (!id) return null;
    const page = BY[id];
    const what = page.kind === "closed" ? "closed" : page.kind === "gone" ? "gone" : page.same && c.state[page.same] === "kept" ? "copy" : "kept";
    c.state[id] = what;
    c.now = id;
    const found = what === "kept" || what === "copy" ? c.links(id).filter((n) => !c.seen.has(n)) : [];
    for (const n of found) {
      c.seen.add(n);
      c.queue.push(n);
    }
    if (what === "kept") c.order.push(id);
    const event = { id, what, found };
    c.log.push(event);
    return event;
  };
  return c;
}

// ---- Words ----------------------------------------------------------------------------------------

const COMMON = {
  sv: new Set("att av den det dess de du en ett eller för från finns gärna har hej här hur i in ihop inte är som men med mer mest mot nu när ny och om oss på sin sina ska så till vad vi vet din dig man egen också sist samma alltid lika än".split(" ")),
  en: new Set("a an and are as at be but by do for from has have here how i in is it its more most of on one or our out over own right so take than that the their there this to too up us we what when whether which with you your".split(" ")),
};
const ENDS = {
  sv: ["orna", "arna", "erna", "or", "ar", "er", "en", "et", "na", "a", "e", "n", "t", "s"],
  en: ["ing", "ies", "es", "ed", "s", "e", "y"],
};
export const split = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
/** Cuts endings, so that "moons" and "moon" become the same word. Simple rules, so it is sometimes wrong. */
export function stem(word, lang) {
  let w = word;
  for (let i = 0; i < (lang === "sv" ? 3 : 1); i += 1) {
    const end = ENDS[lang].find((e) => w.endsWith(e) && w.length - e.length >= 3);
    if (!end) break;
    w = w.slice(0, -end.length);
  }
  return w;
}
/** Every word of a text with what became of it: a stem, or null for words that are left out. */
export const words = (text, lang) => split(text).map((raw) => [raw, COMMON[lang].has(raw) ? null : stem(raw, lang)]);

/** Which pages each word is on, and how many times. */
export function makeIndex(ids, lang) {
  const list = new Map();
  const size = {};
  const stuffed = new Set();
  const forms = new Map();
  for (const id of ids) {
    const own = new Set();
    const [title, text] = BY[id][lang];
    size[id] = 0;
    for (const [part, inTitle] of [[title, 1], [text, 0]]) for (const [raw, w] of words(part, lang)) if (w) {
      size[id] += 1;
      own.add(w);
      if (!list.has(w)) list.set(w, new Map());
      if (!forms.has(w)) forms.set(w, new Set());
      forms.get(w).add(raw);
      const row = list.get(w).get(id) ?? { n: 0, title: 0 };
      row.n += 1;
      row.title += inTitle;
      list.get(w).set(id, row);
    }
    // A page that says the same few words over and over is hardly written for people.
    if (size[id] >= 12 && own.size / size[id] < 0.34) stuffed.add(id);
  }
  const mean = ids.length ? Object.values(size).reduce((a, b) => a + b, 0) / ids.length : 0;
  return { list, forms, size, stuffed, mean, pages: [...ids], lang };
}

// ---- Links ----------------------------------------------------------------------------------------

/**
 * How often somebody who clicks at random would be on each page. trust: the bored visitor jumps only to pages that
 * people have checked, instead of to any page.
 */
export function pageRank(ids, links, { follow = 0.85, rounds = 40, trust = false } = {}) {
  const homes = trust ? ids.filter((id) => TRUSTED.includes(id)) : ids;
  const start = homes.length ? homes : ids;
  const inside = new Set(ids);
  let rank = Object.fromEntries(ids.map((id) => [id, 1 / Math.max(1, ids.length)]));
  for (let i = 0; i < rounds; i += 1) {
    const next = Object.fromEntries(ids.map((id) => [id, 0]));
    let loose = 0;
    for (const id of ids) {
      const out = links(id).filter((n) => inside.has(n));
      if (!out.length) loose += rank[id];
      for (const n of out) next[n] += (follow * rank[id]) / out.length;
    }
    for (const id of start) next[id] += (1 - follow + follow * loose) / start.length;
    rank = next;
  }
  return rank;
}

// ---- Searching ------------------------------------------------------------------------------------

/** How many letters have to be changed, added or removed to get from a to b. */
export function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
/** The nearest word in the index, if the word is not there and something is close. */
export function correct(word, index) {
  if (index.list.has(stem(word, index.lang))) return word;
  let best = null;
  for (const [w, forms] of index.forms) for (const f of forms) {
    const d = distance(word, f);
    const pages = index.list.get(w).size;
    if (d <= (word.length < 5 ? 1 : 2) && (!best || d < best.d || (d === best.d && pages > best.pages))) best = { d, pages, f };
  }
  return best?.f ?? word;
}
/**
 * Ranks the pages. mix: how much weight the text, the title and the links have. fair: repeating a word gives less and
 * less (BM25). Otherwise the words are simply counted. clean: pages that only repeat themselves are pushed down.
 */
export function search(query, index, rank, { mix, fair = true, clean = false }) {
  const asked = [...new Set(split(query))].slice(0, 12);
  const used = asked.map((w) => correct(w, index));
  const terms = [...new Set(words(used.join(" "), index.lang).map(([, w]) => w).filter(Boolean))];
  const rows = new Map();
  const N = index.pages.length;
  for (const w of terms) {
    const pages = index.list.get(w);
    if (!pages) continue;
    const rare = Math.log(1 + (N - pages.size + 0.5) / (pages.size + 0.5));
    for (const [id, { n, title }] of pages) {
      const row = rows.get(id) ?? { id, text: 0, title: 0, hits: [] };
      row.text += rare * (fair ? (n * 2.2) / (n + 1.2 * (0.25 + (0.75 * index.size[id]) / index.mean)) : n);
      row.title += title ? rare : 0;
      row.hits.push(w);
      rows.set(id, row);
    }
  }
  const list = [...rows.values()];
  const top = (key) => Math.max(1e-9, ...list.map((r) => r[key]));
  const [text, title] = [top("text"), top("title")];
  const strongest = Math.max(1e-9, ...Object.values(rank));
  for (const r of list) {
    // Pages with all the words come before pages with only some of them.
    const share = r.hits.length / terms.length;
    r.parts = { text: (mix.text * r.text * share) / text, title: (mix.title * r.title * share) / title, links: (mix.links * (rank[r.id] ?? 0)) / strongest };
    if (clean && index.stuffed.has(r.id)) for (const k of Object.keys(r.parts)) r.parts[k] *= 0.15;
    r.score = r.parts.text + r.parts.title + r.parts.links;
  }
  list.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return { list, terms, asked, used };
}
/** Pieces of the text with the found words marked, as [text, marked]. */
export function snippet(id, terms, lang) {
  const text = BY[id][lang][1];
  const out = [];
  let from = 0;
  for (const m of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    const raw = m[0].toLowerCase();
    if (COMMON[lang].has(raw) || !terms.includes(stem(raw, lang))) continue;
    if (m.index > from) out.push([text.slice(from, m.index), false]);
    out.push([m[0], true]);
    from = m.index + m[0].length;
  }
  if (from < text.length) out.push([text.slice(from), false]);
  return out;
}
/** Three ways to rank, roughly in the order they were thought of. */
export const WAYS = Object.freeze({
  words: { text: 1, title: 0, links: 0, fair: false, trust: false, clean: false },
  links: { text: 1, title: 0.5, links: 1, fair: true, trust: false, clean: false },
  careful: { text: 1, title: 0.5, links: 0.6, fair: true, trust: true, clean: true },
});
/** Things to try. shown: the last search, made: what the crawler has. */
export const GOALS = Object.freeze([
  { id: "crawl", test: ({ crawler }) => crawler.queue.length === 0 },
  { id: "spam", test: ({ shown }) => shown?.list[0]?.id === "spam" },
  { id: "clean", test: ({ shown, crawler }) => crawler.state.spam === "kept" && shown?.terms.length > 0 && shown.list.length > 3 && shown.list.some((r) => r.id === "spam") && shown.list.findIndex((r) => r.id === "spam") >= 3 },
  { id: "hidden", test: ({ shown }) => shown?.list[0]?.id === "hidden" },
  { id: "typo", test: ({ shown }) => shown?.list.length > 0 && shown.asked.some((w, i) => w !== shown.used[i]) },
]);
