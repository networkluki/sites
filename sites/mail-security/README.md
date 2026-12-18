# E-postsäkerhetskollen

Skriv en domän (eller en e-postadress) och se hur väl domänen skyddar sig mot förfalskade mejl och avlyssning. Sidan läser offentliga DNS-poster via Cloudflares DNS-över-HTTPS (`cloudflare-dns.com`, JSON-API). Det är den enda värden sidans säkerhetsregler tillåter.

**Kontroller:**

- **MX:** var mejl till domänen tar vägen. Null-MX (`0 .`) och saknade MX-poster känns igen.
- **SPF:**
  - finns det exakt en post, och hur slutar den (`-all`, `~all`, `?all` eller `+all`)
  - `ptr` som är förlegat
  - antal DNS-uppslag, där sidan följer `include` och `redirect` rekursivt och varnar över gränsen 10 (RFC 7208)
- **DMARC:**
  - `p`, `sp`, `pct`, `rua`, `adkim` och `aspf`
  - Saknar en underdomän egen post används huvuddomänen, räknad förenklat som de två sista leden.
- **DKIM:**
  - 29 vanliga selektorer provas, och nycklarnas typ och ungefärliga längd visas (varning under 2048 bitar för RSA).
  - Först frågas ett slumpat selektornamn. Svarar domänen på det är det ett jokertecken, och en tom `p=` betyder att alla nycklar är återkallade.
- **MTA-STS och TLS-RPT:** TXT-posterna `_mta-sts` och `_smtp._tls`. Policyfilen kan inte läsas från webbläsaren, och sidan säger det.
- **DNSSEC:** AD-flaggan i svaret från den validerande resolvern.
- **BIMI:** `default._bimi`, bara som information.

**Betyget** är en förenkling på 0–100: SPF 25, DMARC 35, DNSSEC 15, MTA-STS 10, DKIM 10 och TLS-RPT 5. Domäner som inte tar emot mejl får MTA-STS- och TLS-poängen ändå. Domäner som säger att de inte skickar mejl (`v=spf1 -all`, `p=reject` och återkallade nycklar) får toppbetyg. Varje kontroll har förslag på rättning och exempel på DNS-post.

Testat mot example.com (A, 100/100, med jokertecken för DKIM), gmail.com (C, DMARC `p=none`), github.com (C, några DKIM-nycklar på 1024 bitar och ingen DNSSEC) och en domän som inte finns.

Länkar till [Mejldetektiven](../mail-detective/) för att granska rubrikerna i ett enskilt mejl.
