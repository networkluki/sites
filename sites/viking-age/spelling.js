// How often carvers chose each spelling: our own count of word pairs in the Scandinavian Runic-text
// Database (inscriptions dated to the Viking Age whose transliteration and normalised text have equally
// many words; damaged and uncertain words left out). Renewed by tests/verify-facts.py when the database is at hand.
export const COUNTED = Object.freeze({ inscriptions: 2089, pairs: 14967 });
// How often the rules in runes.js allow the spelling, and how often their first choice is exactly right.
export const TESTED = Object.freeze({ inside: 0.8877, first: 0.5254 });
export const SPELLINGS = Object.freeze([
  {"word": "stæin", "sv": "sten", "en": "stone", "total": 802, "top": [["stain", 328], ["stin", 280], ["sten", 46], ["stein", 45], ["stan", 30], ["stn", 12]]},
  {"word": "ræisa", "sv": "resa", "en": "raise", "total": 326, "top": [["raisa", 192], ["risa", 58], ["reisa", 25], ["resa", 20], ["rasa", 15], ["rasti", 1]]},
  {"word": "broður", "sv": "bror", "en": "brother", "total": 194, "top": [["bruþur", 97], ["broþur", 55], ["buþur", 5], ["brþur", 5], ["buruþur", 4], ["boroþur", 3]]},
  {"word": "æftiR", "sv": "efter", "en": "after, in memory of", "total": 958, "top": [["eftiR", 266], ["iftiR", 229], ["aftiR", 94], ["eftR", 42], ["iftR", 34], ["eftir", 33]]},
  {"word": "faður", "sv": "far", "en": "father", "total": 473, "top": [["faþur", 427], ["foþur", 11], ["fnþur", 6], ["faþu", 5], ["faþr", 4], ["faur", 3]]},
  {"word": "biorn", "sv": "Björn", "en": "Björn", "total": 67, "top": [["biurn", 24], ["biarn", 21], ["biorn", 8], ["burn", 3], ["biaurn", 2], ["byrn", 1]]},
  {"word": "bonda", "sv": "make, bonde", "en": "husband, farmer", "total": 86, "top": [["bonta", 32], ["bunta", 25], ["buta", 19], ["bota", 3], ["boda", 1], ["botn", 1]]},
  {"word": "ok", "sv": "och", "en": "and", "total": 1268, "top": [["auk", 830], ["uk", 263], ["ok", 89], ["ak", 25], ["yk", 12], ["nuk", 10]]},
]);
