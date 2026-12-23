// Inputs for the security corner, as JSON for facts.py: the examples of the page and random
// mixtures of the pieces that matter (quotes, keywords, comments, brackets).
import { EXAMPLES, MAX_INPUT } from "../../inject.js";
import { below, makeRandom } from "../../prng.js";

const PIECES = ["'", "''", "anna", "bo", "O'Brien", " OR ", " AND ", " or not ", "1=1", "'1'='1", "id=2", "id<>1", "name='bo'", "--", " -- ", "/* x */", "(", ")", ";", " ", "x", "%", "\\", '"', "å", "1", "=", "<>", "' OR name='bo", "' OR '1'='1", "' AND id=1 --", "') OR ('1'='1"];
const random = makeRandom(99);
// Two quotes inside a string mean one: said right, one too many, and in a name of its own.
const DOUBLED = ["O''Brien", "O''''Brien", "an''na", "x' OR name='O''Brien", "O''Brien' AND id='3"];
const inputs = new Set(["", ...EXAMPLES, ...DOUBLED]);
while (inputs.size < 1200) {
  const text = Array.from({ length: 1 + below(random, 5) }, () => PIECES[below(random, PIECES.length)]).join("");
  if (text.length <= MAX_INPUT) inputs.add(text);
}
process.stdout.write(JSON.stringify([...inputs]));
