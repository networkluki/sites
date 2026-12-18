# Bildtvätten

Visar och tar bort dold metadata i bilder. Allt körs lokalt.

- **JPEG:**
  - Sidan läser EXIF (kamera, objektiv, serienummer, unikt bild-id, ägare, tider, program, fotograf, upphovsrätt och tillverkarens egna data), GPS (position med länk till OpenStreetMap, höjd, riktning och tid) samt XMP, IPTC och kommentarer.
  - Tvätten tar bort APP1, APP13 och COM direkt i filens byte, så bilden kodas inte om och pixlarna blir identiska. JFIF, ICC-profil och Adobe-blocket behålls.
  - Om bilden ska vändas skrivs en minimal EXIF med bara orienteringen.
- **PNG:** textfälten (tEXt, iTXt, zTXt) visas och tas bort, liksom eXIf och tIME. Prompter från AI-bildverktyg (till exempel fältet `parameters`) märks som AI-generering.
- **WebP:** blocken EXIF och XMP tas bort, och flaggorna i VP8X och RIFF-storleken uppdateras.
- **HEIC:** stöds inte, och sidan säger det.
- **Exempelbild:** skapas i webbläsaren med påhittad metadata (kamera, serienummer och GPS i Stockholm).

Kontrollerat med Pillow:
- Tvättade filer saknar EXIF, GPS och text.
- En JPEG med orientering 6 behåller bara orienteringen.
- Pixlarna är identiska före och efter tvätten, i både JPEG och PNG.
