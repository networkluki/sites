# Tal till text lokalt

Taligenkänning med Whisper som körs helt i webbläsaren. Ljudet lämnar aldrig datorn.

- **Modeller:**
  - KB-Whisper tiny (`KBLab/kb-whisper-tiny`, Kungliga biblioteket, Apache-2.0, cirka 120 MB) är bäst på svenska.
  - Whisper tiny (`Xenova/whisper-tiny`, 41 MB) och Whisper base (77 MB) är flerspråkiga.
- **Inspelning:** spela in med mikrofonen (med nivåmätare) eller välj en ljud- eller videofil. Ljudet görs om till 16 kHz mono med `AudioContext`.
- **Teknik:** modellen körs med transformers.js 3.8.1 (finns i `../_kit/vendor/transformers/`) i en Web Worker (`../_kit/ai-worker.js` via `../_kit/ai.js`), så sidan fryser inte.
- **Nedladdning:** första gången hämtas modellen från huggingface.co och WebAssembly-motorn (21 MB) från jsdelivr. Sedan ligger de i webbläsarens cache.
- **Säkerhet:** sidans CSP tillåter bara anrop till sajten själv. Nedladdningarna görs av workern.

Testat i Chromium:

| Ljud | Modell | Tid | Resultat |
|---|---|---|---|
| JFK-klipp på engelska, 11 s | Whisper tiny | 2,7 s | ordagrant |
| Syntetisk svensk mening (espeak), 6 s | KB-Whisper tiny | 2,2 s | "Jag heter Jakob och jag bor i Stockholm. I dag är det kallt." |

Den syntetiska rösten sa "Anna" och inte "Jakob". Korta enstaka ord med syntetisk röst blir ofta fel.
