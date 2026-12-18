# Krypterad fildelning

Låser filer och meddelanden med ett lösenord i webbläsaren, med Web Crypto.

- **Nyckel:** PBKDF2-SHA256 med 600 000 varv och 16 byte slumpat salt.
- **Kryptering:** AES-256-GCM med 12 byte slumpad IV. GCM märker om filen har ändrats.
- **Filformat (`.nqe`):** `NQE1` | antal varv (u32, big endian) | salt | IV | AES-GCM( u32 metalängd | meta-JSON {namn, typ, storlek} | innehåll ). Filnamn och typ krypteras alltså också.
- **Meddelanden:** blir `nqe1.<base64url>`. De kan även delas som en länk där det låsta meddelandet ligger efter `#`, en del som aldrig skickas till servern. Lösenordet finns aldrig i länken.
- **Lösenord:** en generator ger 20 slumptecken (cirka 115 bitar). Sidan visar också en grov styrkemätning av det lösenord man själv skriver.

Kontrollerat:
- Node.js egen `crypto` (`pbkdf2Sync` och `aes-256-gcm`) dekrypterar filer från sidan till exakt samma innehåll.
- Fel lösenord och en ändrad byte i filen ger felmeddelande.
- Länken för meddelanden fungerar, även med emoji och å/ä/ö.
