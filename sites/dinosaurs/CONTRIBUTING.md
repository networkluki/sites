# Adding to Dinosaurs to Scale

Every size, mass and age of an animal is written once, in its row in `animals.js`. The picture, the
table, the timeline, the games and the texts about overlap read it from there.

## A new animal

1. Find a source you have read. Add it to `sources.js` with the right `how`: `full`, `abstract`,
   `excerpt` or `memory`. Never write a higher level than what you did.
2. Add a row to `animals.js`. The comment at the top explains the fields. Give the range that covers
   the sources, never a single figure that hides a disagreement, and `null` when no figure was found.
3. Add its build to `plans.js`. A drawing is a line through the middle of the body with a width at
   each point; the page scales it so that this line is as long as the animal. If a height at the hip or
   at the top has been published, put it in the row (`hip` or `high`) with the length of that skeleton.
   A test compares it with the drawing, within 10 percent.
4. `skin` is `feathers` only when feathers were found with that kind of animal. `inferred` means that
   relatives had them.
5. Put it on a branch in `tree.js` and at a place in `finds.js`.

Texts are in pairs, English and Swedish. A test checks that both have the same keys.

## Before you commit

```sh
python3 -I sites/dinosaurs/tests/verify-math.py --write   # the sums a second time, in Python
node sites/dinosaurs/tests/version.mjs --write            # new cache tokens after any change
npx playwright test sites/dinosaurs/
python3 scripts/sites.py check dinosaurs --strict
```
