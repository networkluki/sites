// Splits an nftables file into tokens, the way nft's own scanner does (longest match first). Pure.
// A token: { t: kind, v: text or number, s, e: offsets, line, col, space: was there a gap before it }.

export const MAX_INPUT = 200000; // characters
export const MAX_TOKENS = 120000;

const V4 = /\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/y;
const HEX = "[0-9a-fA-F]{1,4}";
// The form with an IPv4 address at the end is tried first: a regular expression takes the first way that fits.
const V6 = new RegExp(`(?:${HEX}(?::${HEX}){0,5})?::(?:${HEX}:){0,5}\\d{1,3}(?:\\.\\d{1,3}){3}|(?:${HEX}:){6}\\d{1,3}(?:\\.\\d{1,3}){3}|(?:${HEX}(?::${HEX}){0,6})?::(?:${HEX}(?::${HEX}){0,6})?|${HEX}(?::${HEX}){7}`, "y");
const BOXED = new RegExp(`\\[(?:${V6.source})\\]`, "y");
const MAC = /[0-9a-fA-F]{1,2}(?::[0-9a-fA-F]{1,2}){5}/y;
// No word boundary: "23drop" is the time "23d" and the word "rop", also for nft.
const TIME = /(?=\d)(?:\d+d)?(?:\d+h)?(?:\d+m(?!s))?(?:\d+s)?(?:\d+ms)?/y;
const CLASS = /[0-9a-fA-F]{1,4}:[0-9a-fA-F]{1,4}(?=[ \t\n:\-},])/y; // 1:20, and also "22:80" without a space
const NUM = /0[xX][0-9a-fA-F]+|\d+/y;
const WORD = /[A-Za-z_.][A-Za-z0-9/\-_.]*|8021(?:q|ad)(?![A-Za-z0-9])/y;
const QUOTED = /"[^"]*"/y;
const ESCAPED = /(?:[A-Za-z_.][A-Za-z0-9/\-_.]*)?\\\*(?:[A-Za-z_.][A-Za-z0-9/\-_.]*)?/y; // eth\* is a name with a star in it, no pattern
const TWO = ["==", "!=", "<=", ">=", "<<", ">>"];
const ONE = "{}();,:.=!<>&|^-+/*@$[]";

const at = (re, text, i) => {
  re.lastIndex = i;
  const m = re.exec(text);
  return m ? m[0] : "";
};

/** Returns { tokens, tooLong }. Never throws; what nft cannot read becomes a token of kind "junk". */
export function tokenize(source) {
  const text = String(source);
  const tokens = [];
  let line = 1;
  let start = 0; // offset of the line
  let space = true;
  let i = 0;
  const escapes = text.includes("\\*");
  const push = (t, v, length) => {
    tokens.push({ t, v, s: i, e: i + length, line, col: i - start + 1, space });
    space = false;
    i += length;
  };
  while (i < text.length && tokens.length < MAX_TOKENS && i < MAX_INPUT) {
    const c = text[i];
    if (c === "\n") {
      push("nl", "\n", 1);
      line += 1;
      start = i;
      space = true;
    } else if (c === " " || c === "\t") {
      i += 1;
      space = true;
    } else if (c === "\\" && text[i + 1] === "\n") {
      i += 2;
      line += 1;
      start = i;
      space = true;
    } else if (c === "#") {
      const end = text.indexOf("\n", i);
      const alone = text.slice(start, i).trim() === "";
      i = end < 0 ? text.length : end;
      // A line that holds only a comment does not count as a line break (this matters inside sets).
      if (alone && end >= 0) {
        i += 1;
        line += 1;
        start = i;
      }
      space = true;
    } else if (c === '"') {
      const quoted = at(QUOTED, text, i);
      if (!quoted) push("junk", c, 1);
      else {
        push("quoted", quoted.slice(1, -1), quoted.length);
        for (let k = quoted.indexOf("\n"); k >= 0; k = quoted.indexOf("\n", k + 1)) {
          line += 1;
          start = i - quoted.length + k + 1;
        }
      }
    } else {
      // The longest piece wins, and the first in this order if two are as long.
      const string = at(WORD, text, i);
      const kls = at(CLASS, text, i);
      let best = ["", "", 0, 0];
      const offer = (kind, found, length = found.length, more = 0) => {
        if (found && length + more > best[2] + best[3]) best = [kind, found, length, more];
      };
      offer("mac", at(MAC, text, i));
      offer("ip6", at(V6, text, i));
      offer("ip4", at(V4, text, i));
      if (c === "[") offer("ip6", at(BOXED, text, i).slice(1, -1), at(BOXED, text, i).length);
      offer("word", at(TIME, text, i));
      offer("num", at(NUM, text, i));
      offer("word", kls, kls.length, 1); // the sign that must follow a class counts too
      if (escapes) offer("quoted", at(ESCAPED, text, i));
      if (string && text[i + string.length] === "*") offer("wild", string, string.length + 1);
      offer("word", string);
      const [kind, found, length] = best;
      if (kind === "word" && found === ".") push(".", ".", 1);
      else if (kind) push(kind, found, length);
      else if (TWO.includes(text.slice(i, i + 2))) push(text.slice(i, i + 2), text.slice(i, i + 2), 2);
      else if (ONE.includes(c)) push(c, c, 1);
      else push("junk", text.codePointAt(i) > 0xffff ? text.slice(i, i + 2) : c, text.codePointAt(i) > 0xffff ? 2 : 1);
    }
  }
  const tooLong = i < text.length;
  tokens.push({ t: "end", v: "", s: i, e: i, line, col: i - start + 1, space: true });
  return { tokens, tooLong };
}
