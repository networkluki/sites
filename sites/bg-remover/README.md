# Bakgrundsborttagaren

Tar bort bakgrunden från ett foto med en AI-modell som körs i webbläsaren. Bilden laddas aldrig upp.

- **Modell:** `onnx-community/ormbg-ONNX` (Open Remove Background Model, Apache 2.0), i 8-bitarsversion på 44 MB.
  - Den körs i sajtens gemensamma AI-worker (`_kit/ai-worker.js`), som fått uppgiften `background-removal` och ett val av datatyp.
  - Modellen är bäst på människor.
  - BiRefNet lite (MIT) provades också som ett noggrannare alternativ, men tog slut på minne i WebAssembly-motorn och togs bort.
- **Gång:**
  - Bilden ritas i högst 2 048 bildpunkter och skickas till modellen i högst 1 024.
  - Masken (genomskinlighet 0–255) skalas upp med utjämning, och kantskärpan är en kurva på genomskinligheten.
- **Källor:** fil, dra och släpp, eller kameran (ta en bild).
- **Bakgrund:** genomskinlig, vit, svart, egen färg, suddig (originalet suddat bakom motivet), eller visa bara masken.
- **Spara:** som PNG med genomskinlighet eller som JPG. En genomskinlig bakgrund blir vit i JPG.

Testat i Chromium med NASA:s bild iss054e022823 (allmän egendom, används bara i testet och ligger inte på sajten):
- Den första körningen tog 12,5–14 s inklusive nedladdning av modellen.
- 35,6 % av bildpunkterna blev genomskinliga (rymden och jorden), och astronauten och stationen blev kvar.
- PNG-nedladdningen fungerar.

En ritad testbild med ett hus på gräs mot blå himmel ger en ren utskärning av huset. Den bilden används som miniatyr, så att ingen verklig person syns där.
