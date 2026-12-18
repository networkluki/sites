# Livet i siffror

Skriv in din födelsedag (och gärna klockslaget). Sidan visar:

- **Hur länge du har levt:** antal dagar och sekunder, där sekunderna tickar live. Du ser också åldern i år, månader och dagar, när nästa födelsedag är och vilken veckodag du föddes.
- **Åldern i olika enheter:** år, månader, veckor, dagar, timmar, minuter och sekunder.
- **Åldern på andra planeter:** Merkurius till Neptunus och Pluto, beräknat från deras siderisk omloppstid. Sidan visar också när du fyller nästa gång på varje planet och en stapel för hur långt det är kvar.
- **Jämna dagar framåt:** de 14 närmaste jämna talen, till exempel dag 10 000 och 11 111, vecka 1 500, månad 400, timme 250 000, minut 15 000 000, sekund 1 000 000 000 och födelsedagar på Mars, Venus, Jupiter och Saturnus. Varje datum kan laddas ner som en kalenderfil (`.ics`). Du ser även de senaste jämna talen du redan har passerat.
- **Kroppen (ungefär):** hjärtslag, andetag, år av sömn och blinkningar. Siffrorna räknas från typiska genomsnitt per ålder, och sidan visar tabellen den använder.
- **Resan genom rymden:** hur långt du har färdats runt solen och runt Vintergatans mitt, hur många varv runt solen du har gjort, fullmånar och hur många varv jorden har snurrat.
- **Världen sedan du föddes:** jordens befolkning då och nu enligt FN:s uppskattningar, avrundat och interpolerat.

## Integritet

Datumet lämnar aldrig webbläsaren. Sidans Content-Security-Policy har `connect-src 'none'`, så sidan kan inte göra några nätverksanrop. Datumet sparas i `localStorage` bara om rutan "Kom ihåg" är ikryssad, och tas bort om du kryssar ur den.
