// A tiny language model. It counts which word follows the last one or two words in the texts it has read.
// Large language models use neural networks and far more text, but the task is the same: guess what comes next.
import { dice } from "./dice.js?v=44e151c688";

export const END = ".";
const split = (sentence) => [...sentence.split(" "), END];
/** The same mixed order every time. */
export function shuffled(list, seed = 8) {
  const random = dice(seed);
  return list.map((x) => [random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}
const add = (map, key, word) => {
  const row = map.get(key) ?? new Map();
  row.set(word, (row.get(word) ?? 0) + 1);
  map.set(key, row);
};
export function train(sentences) {
  const model = { one: new Map(), two: new Map(), words: new Map(), total: 0 };
  for (const sentence of sentences) {
    const words = split(sentence);
    words.forEach((word, i) => {
      model.words.set(word, (model.words.get(word) ?? 0) + 1);
      model.total += 1;
      if (i > 0) add(model.one, words[i - 1], word);
      if (i > 1) add(model.two, `${words[i - 2]} ${words[i - 1]}`, word);
    });
  }
  return model;
}
const share = (row, word) => {
  if (!row?.size) return 0;
  let sum = 0;
  for (const n of row.values()) sum += n;
  return (row.get(word) ?? 0) / sum;
};
/**
 * The chance of every word in the vocabulary, given the words so far. The less it has read, the more
 * of an even guess is mixed in. */
export function chances(model, vocabulary, before) {
  const two = model.two.get(before.slice(-2).join(" "));
  const one = model.one.get(before.at(-1));
  const weights = [two ? 0.7 : 0, one ? 0.25 : 0, model.total ? 0.04 : 0, 2 / (2 + model.total)];
  const all = weights.reduce((a, b) => a + b);
  return vocabulary.map((word) => (weights[0] * share(two, word) + weights[1] * share(one, word) + weights[2] * share(model.words, word) + weights[3] / vocabulary.length) / all);
}
/** The same when the model writes, but a sentence may not end before its third word. */
export function choices(model, vocabulary, before) {
  const p = chances(model, vocabulary, before);
  if (before.length > 2) return p;
  const end = p[vocabulary.indexOf(END)];
  return p.map((v, i) => (vocabulary[i] === END ? 0 : v / (1 - end)));
}
/** Low temperature: almost always the best guess. High: the guesses become more alike. */
export function heat(list, temperature) {
  if (temperature < 0.05) {
    const best = list.indexOf(Math.max(...list));
    return list.map((_, i) => (i === best ? 1 : 0));
  }
  const powers = list.map((p) => p ** (1 / temperature));
  const sum = powers.reduce((a, b) => a + b);
  return powers.map((p) => p / sum);
}
export function write(model, vocabulary, start, temperature, random, most = 9) {
  const words = [start];
  while (words.length < most) {
    const p = heat(choices(model, vocabulary, words), temperature);
    let left = random();
    let i = 0;
    while (i < p.length - 1 && left >= p[i]) {
      left -= p[i];
      i += 1;
    }
    if (vocabulary[i] === END) break;
    words.push(vocabulary[i]);
  }
  return words;
}
/** The average chance (geometric mean) that the model gives the right next word in sentences it has not read. */
export function quality(model, vocabulary, sentences) {
  let [sum, n] = [0, 0];
  for (const sentence of sentences) {
    const words = split(sentence);
    for (let i = 1; i < words.length; i += 1, n += 1) sum += Math.log(chances(model, vocabulary, words.slice(0, i))[vocabulary.indexOf(words[i])]);
  }
  return Math.exp(sum / n);
}
export const vocabularyOf = (sentences) => [...new Set(sentences.flatMap(split))].sort();
