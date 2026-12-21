# Adding a year to World history, year by year

The page works out the current year from the visitor's clock. When a new year starts it
appears in the year list by itself, marked "not yet added", until someone adds its events.

## Add events

1. Open the decade file in `data/` (for example `data/2020s.js`). For a new decade, copy the
   last file, change `DECADE`, empty `EVENTS` and import the file in `data/index.js`
   (add it to `DECADE_FILES`).
2. Add one array per event:

   ```js
   ["2027a", "2027-03-14", "science", "world", 2, "someSource",
     "Svensk rubrik", "En eller två meningar på svenska.",
     "English title", "One or two sentences in English."],
   ```

   - **id**: the year plus a letter, unique.
   - **date**: `YYYY`, `YYYY-MM` or `YYYY-MM-DD`. Give month or day only when a source confirms it.
   - **category**: `politics`, `war`, `science`, `space`, `health`, `economy`, `environment`,
     `culture` or `sweden`.
   - **region**: `world`, `europe`, `africa`, `asia`, `middle-east`, `americas` or `oceania`.
   - **importance**: 1–3. Use 3 only for the defining event of a year.
   - **source**: an id from `NAMED` in `sources.js` (add the page there: title, publisher, year,
     https URL), or `wp` / `wpse` for the year's Wikipedia overview.
   - Both languages, neutral and factual. Describe wars and disasters soberly; give disputed
     figures as rounded ranges or leave them out. Check every event online before adding it.
3. Every complete year needs at least three events.
4. In `data/index.js`, set `UPDATED` to today's date and `LAST_DATA_YEAR` to the new year.

## Check

```bash
node sites/world-history/tests/version.mjs --write
E2E_PORT=8374 npx playwright test sites/world-history/ --output=test-results/world-history
python3 scripts/sites.py check world-history --strict
```

The unit tests validate every data file (unique ids, dates inside the decade, known
categories and regions, both languages, existing sources, three or more events per complete
year, importance 1–3), so a broken update fails CI.
