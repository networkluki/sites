# Sveriges väder förr

Över 250 år av temperaturmätningar från SMHI: årsmedeltemperatur, klimatrandar, varje månad genom åren och hur dagens datum har varit i Stockholm sedan 1859.

- **Data** (`data.js`, 350 kB, byggd med `scripts/sverige/build_sverige.py`):
  - Månadsmedeltemperatur (SMHI parameter 22) för fem långa mätserier:
    - Lund (53430), sedan 1753
    - Stockholm (98210, fortsätter som 98230), sedan 1756
    - Härnösand (127380), sedan 1787
    - Vinga utanför Göteborg (71380), sedan 1849
    - Piteå (161790), sedan 1859
  - Dygnsmedeltemperatur för Stockholm (parameter 2) sedan 1859, lagrad som 366 platser per år så att 29 februari får en egen plats.
  - Både den kvalitetskontrollerade arkivperioden och de senaste månaderna hämtas.
  - Byggskriptet läser bara rader vars datumkolumn har rätt form. Raderna överst i SMHI:s CSV-filer beskriver stationens position och räknas inte som mätvärden.
- **Vyer:**
  - **År för år:** staplar färgade efter skillnaden mot 1961–1990 och ett glidande medelvärde över 10 år. Ett år räknas bara om alla tolv månader finns.
  - **Klimatrandar:** ett streck per år, blått för kallare och rött för varmare än 1961–1990. Idén kommer från Ed Hawkins.
  - **Månad för månad:** en vald månad genom alla år med ett glidande medelvärde över 30 år.
  - **Idag förr:** samma datum i Stockholm varje år sedan 1859. Vyn startar på dagens datum.
- **Nyckeltal:** normalperioderna 1961–1990 och 1991–2020, skillnaden mellan dem, varmaste och kallaste året samt de senaste 12 månaderna jämfört med 1991–2020.
- Allt räknas i webbläsaren från den statiska filen. Sidan gör inga anrop till andra servrar.

Kontroller:
- Stockholm: medel 6,6 °C för 1961–1990 och 7,9 °C för 1991–2020.
- Varmaste året är 2020 för alla fem stationerna, till exempel 9,8 °C i Stockholm och 10,5 °C i Lund.
- Kallaste januari i Stockholm var 1814 med −14,3 °C.
- Den varmaste 15 juli i Stockholm sedan 1859 var 2021 med 26,4 °C i dygnsmedel.

Källa: SMHI, öppna data, licens CC BY 4.0.
