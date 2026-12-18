# Clauder

A search engine built in plain JavaScript, with its own name and design. It runs entirely in the browser and has no server: each search goes straight from the browser to open sources that allow cross-origin requests (CORS), and Clauder combines and shows the answers.

## Tabs and sources

| Tab | Source |
|---|---|
| All | Wikipedia (REST search + summary for the fact panel) and Clauder's own index of the sites in this repository |
| Images | Openverse (openly licensed, `mature=false`); Wikimedia Commons as a fallback |
| News | Hacker News (Algolia API) and Wikinews |
| Code | Stack Overflow and GitHub |
| Books | Open Library |
| Research | Crossref |

## Instant answers

Calculator (own parser, no `eval`), units, currency (Frankfurter / ECB), weather (Open-Meteo), time in a city, definitions (Wiktionary), countdowns, colours, coin, dice, random numbers, passwords and UUIDs (made locally with `crypto.getRandomValues`).

## Own ranking

`engine.js` builds a BM25 index from the site list in `../manifest.json` (title weighted 4×, description 2×, folder name and tags 1×). Each query word is expanded with prefixes, Swedish compound words and one-letter typos. An exact phrase doubles the score. The same index gives "Did you mean" when nothing matches.

## AI suggestions (semantic search)

When the word search finds nothing on the site, Clauder looks up `semantic.json`. For each of about 10,000 words, this table lists the pages closest in meaning.

- **How it was made:** `scripts/semantic/build.mjs` runs the multilingual sentence model `multilingual-e5-small` once, on clean page descriptions. The results are "distilled" into the table, so visitors download about 90 kB instead of the 135 MB model.
- **How it is used:** words are matched exactly, or after removing common Swedish endings.
- **How it is shown:** results are labelled as experimental AI suggestions, and the feature can be turned off in Settings.
- **Keeping it current:** rebuild the table after adding pages with `cd scripts/semantic && npm install && node build.mjs`.

## Voice search

The microphone button recognises speech in Swedish or English (following the page language) and runs the search. Under Settings → Voice search you choose how:

- **Local AI model** (default where the browser has no built-in speech recognition, for example Firefox): Whisper runs in a Web Worker on your computer through `../_kit/voice.js`. Swedish uses KB-Whisper tiny from the National Library of Sweden (about 120 MB the first time). English uses Whisper tiny (about 41 MB). The model is cached by the browser, the recording stops by itself when you go quiet, and the audio never leaves the computer. The page asks before the first download.
- **The browser's speech recognition** (Web Speech API, where available): faster to start, but the browser sends the audio to its cloud service. The tooltip says so.

## Other features

- Suggestions while typing (history, Wikipedia titles, sites here).
- `!shortcuts` such as `!gh`, `!w`, `!so`, `!osm` and `!mdn`.
- Shareable URLs (`?q=…&t=images`) and working back/forward.
- `opensearch.xml`, so browsers can add Clauder as a search engine.
- SV/EN and light/dark mode.

## Privacy and security

- No cookies or tracking. History is kept only in `localStorage`, and can be turned off or cleared.
- `referrer` is off.
- A Content-Security-Policy limits scripts to the site itself and network calls to the listed APIs.
- All external text is escaped or stripped before it is shown.
- Links are allowed only over http(s).

Clauder is a personal hobby project.
