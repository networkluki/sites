# Komprimeringslabbet

Se hur två klassiska metoder packar en text.

- **Huffman:** frekvenstabell, trädet ritat i SVG, koderna och början av den kodade bitsträngen.
- **LZ77:** gå igenom texten steg för steg med ett fönster på 4 095 tecken och matchningar på 3–34 tecken. Källan för varje hänvisning markeras i texten.
- **Jämförelse:** originalstorlek (UTF-8), Huffman (utan kodtabell), LZ77 (9 bitar per tecken och 18 bitar per hänvisning), riktig gzip via `CompressionStream` och entropigränsen.
- **Exempel:** banan, svensk text, mycket upprepning, DNA och slumptecken.
