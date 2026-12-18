# JPEG inifrån

En riktig JPEG-kedja i JavaScript, steg för steg.

1. **Färg:** RGB görs om till YCbCr, och färgkanalerna får valfritt halv upplösning (4:2:0).
2. **DCT:** varje 8 × 8-block omvandlas med en ortonormal tvådimensionell DCT.
3. **Kvantisering:** standardtabellerna från JPEG-standarden (Annex K) skalas efter kvaliteten på samma sätt som i libjpeg.
4. **Sicksack:** koefficienterna läses i sicksackordning. Storleken uppskattas med samma kategorier som JPEG:s Huffman-kodning använder.

Sidan visar originalet, resultatet och skillnaden (förstärkt ×5), uppskattad storlek jämfört med webbläsarens riktiga JPEG (`canvas.toBlob`) och PSNR. Klicka på ett block för att se pixlar, DCT-koefficienter, kvantiseringstabell, avrundat resultat och de 64 DCT-mönstren.

Du kan använda en egen bild. Den läses bara lokalt och laddas aldrig upp.
