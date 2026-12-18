# Översättaren

Översätter mellan svenska och engelska helt i webbläsaren.

- **Modeller:** OPUS-MT från Helsingfors universitet (Helsinki-NLP, Apache 2.0), konverterade för transformers.js: `Xenova/opus-mt-sv-en` och `Xenova/opus-mt-en-sv`, i 8-bitarsversion (cirka 75 MB per riktning).
  - De körs i sajtens gemensamma AI-worker (`_kit/ai-worker.js`), som fått uppgiften `translation`.
  - Modellfilerna hämtas från huggingface.co och WebAssembly-motorn från cdn.jsdelivr.net. Webbläsaren sparar dem efter första gången.
- **Översättningen:** texten delas i stycken och meningar som översätts en i taget, med förlopp. Styckeindelningen behålls.
- **Funktioner:**
  - Byt riktning med ⇄. Översättningen flyttas då till vänster.
  - ”Översätt tillbaka” översätter resultatet tillbaka och visar en tur och retur.
  - Kopiera resultatet. Ctrl+Enter översätter.
  - Tre exempel på varje språk.
- **Integritet:** sidans CSP tillåter bara anrop till sajten själv. Nedladdningen av modellen sker i workern, och texten skickas aldrig någonstans.

Testat i Chromium:
- Svenska till engelska, inklusive nedladdning av modellen, tog 4,9 s för exemplet.
- Tur och retur gav ”Hallå! Mitt namn är Kim. Jag bor i Umeå. På helgerna gillar jag att åka skidor och fika med vänner.”
- Ordspråk översätts ordagrant, vilket sidan beskriver som en begränsning.
