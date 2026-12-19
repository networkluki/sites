// Glossary search. The entries (term and definition in both languages, and the section each
// belongs to) are in glossary-data.js. Pure.
import { GLOSSARY } from "./glossary-data.js?v=4fe26551bd";

export const MAX_GLOSSARY_QUERY = 40;

/** Lower case, without diacritics, so that "handelsehorisont" finds "händelsehorisont". */
export function fold(text) {
  return String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/**
 * Entries whose term (in either language) or definition (in the given language) contains every
 * word of the query, sorted by the term in the given language. An empty query returns all.
 */
export function searchGlossary(query, lang = "en") {
  const words = fold(String(query ?? "").slice(0, MAX_GLOSSARY_QUERY)).split(/\s+/).filter(Boolean);
  const collator = new Intl.Collator(lang === "sv" ? "sv" : "en", { sensitivity: "base" });
  return GLOSSARY.filter((entry) => {
    const haystack = fold(`${entry.en.term} ${entry.sv.term} ${entry[lang === "sv" ? "sv" : "en"].def}`);
    return words.every((word) => haystack.includes(word));
  }).sort((a, b) => collator.compare(a[lang === "sv" ? "sv" : "en"].term, b[lang === "sv" ? "sv" : "en"].term));
}
