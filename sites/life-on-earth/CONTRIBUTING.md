# Adding to Life on Earth

All ages live in `data/`, once each. The clock, the pitch, the quiz, the myths, the tree and the
scenes read them from there, so a changed age changes everywhere.

## A new entry on the timeline

1. Find a source you have read. Add it to `sources.js` with the right `check`: `data`, `full`,
   `abstract`, `excerpt` or `memory`. Never write a higher level than what you did.
2. Add a row to the file for its time in `data/`:

   | File | Millions of years ago |
   | --- | --- |
   | `hadean-archean.js` | 4,600 to 2,500 |
   | `proterozoic.js` | 2,500 to 538.8 |
   | `paleozoic.js` | 538.8 to 251.902 |
   | `mesozoic.js` | 251.902 to 66 |
   | `cenozoic.js` | 66 to 2.58 |
   | `quaternary.js` | 2.58 to today |

   ```js
   ["my-id", 100, 102, 98, "u", "animals", "established", 2, ["source-id"],
     ["Svensk titel", "Svensk text."],
     ["English title", "English text."]],
   ```

   In order: id, best age, older limit, younger limit (all in millions of years), `"u"` when the
   limits are uncertainty or `"d"` when the thing lasted that long, subject, certainty
   (`established`, `debated`, `hypothesis`), importance 1 to 3, sources, Swedish, English.
   Write `null` as best age when the source only gives limits; the page then uses the middle and
   says so. If you rounded a limit or set it yourself, say it in the text.
3. Other prose (quiz, myths, scenes) must not repeat an age. Use a mark such as `{age:my-id}`; the
   list is in `facts.js`.

Dinosaurs are in `data/dinosaurs.js`, scenes in `data/scenes.js`, the tree in `data/tree.js`. The
geological units in `data/units.js` follow the ICS chart; when a new version comes, change the
numbers and `CHART_VERSION` together.

## Before you commit

```sh
node sites/life-on-earth/tests/version.mjs --write
npx playwright test sites/life-on-earth/
python3 scripts/sites.py check life-on-earth --strict
```

The first command renews the version in the file links. The tests find missing sources, entries in
the wrong file, ages that disagree and texts that exist in only one language.
