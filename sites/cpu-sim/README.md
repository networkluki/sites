# Bygg en dator

En påhittad men komplett 8-bitars processor som körs i webbläsaren.

- **Processorn:** fyra register (A–D), PC, SP och flaggorna Z (noll), C (minnessiffra) och N (negativ).
- **Minnet:** 256 byte. Adress E0–FF är en pixelskärm på 16 × 16 punkter, där varje bit är en pixel.
- **Assembler:** etiketter, kommentarer och tal i decimal, hex (`0x2A`), binär (`0b101`) eller tecken (`'A'`). `db` lägger in data och text direkt i minnet.
- **Instruktioner:** `MOV`, `LOAD`, `STORE` (med adress eller register som pekare), `ADD`, `SUB`, `AND`, `OR`, `XOR`, `CMP`, `INC`, `DEC`, `SHL`, `SHR`, `JMP`, `JZ`, `JNZ`, `JC`, `JNC`, `CALL`, `RET`, `PUSH`, `POP`, `OUT`, `OUTC`, `HLT` och `NOP`.
- **Varje steg förklaras** i tre delar: hämta (vilka byte som läses), avkoda (vilken instruktion det blir) och utför (vad som ändras). Ändrade register och flaggor lyser upp, och minnet visar PC, SP, programmet och nyss skrivna adresser.
- **Exempel:** räkna till 10, Fibonacci, multiplikation med addition, "Hej världen" med en pekare, en smiley på skärmen samt en subrutin med stacken.
- **Loopskydd:** körningen stoppas efter 100 000 instruktioner.
