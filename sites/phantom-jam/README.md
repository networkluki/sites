# Fantomköer

Bilar kör i ring på en 300 meter lång väg, som i Sugiyamas experiment 2008, och köer uppstår utan någon yttre orsak.

- **Modell:**
  - Intelligent Driver Model (Treiber, Hennecke och Helbing, 2000) med önskad fart 15 m/s, acceleration 0,8 m/s², bekväm inbromsning 1,5 m/s², minsta avstånd 2 m och billängd 4,5 m.
  - Tidssteget är 0,1 s. Varje bil får ett slumpmässigt tillskott i accelerationen var halva sekund (normalfördelat, standardavvikelse 0,4 m/s² × ojämnheten).
- **Den självkörande bilen:**
  - Den följer samma modell men har minst 1,8 s tidslucka och mjukare acceleration.
  - Dess önskade fart är 105 % av sin egen snittfart under den senaste minuten, utan slumpryck. Den håller alltså en jämn fart och låter avståndet framför variera, i samma anda som fältförsöken i Arizona (Stern med flera, 2018).
- **Visning:**
  - ringen med bilarna färgade efter fart (en skala i plasma-stil från mörkblått till gult)
  - ett diagram över läge och tid för de senaste 180 sekunderna
  - snittfart, långsammaste bil, flöde (täthet × snittfart), antal bilar som står still och tid
  - hur fort kön rör sig bakåt, räknad med minsta kvadratmetoden på var den långsammaste bilen befinner sig de senaste 25 sekunderna
- **Inställningar:** antal bilar (12–34), avstånd i sekunder (0,8–2,4), ojämn körning, simuleringstakt (1–16×), självkörande bil, tvärbromsning, paus och omstart.

Kontrollerat i en körning utan gränssnitt: med 22 bilar bildas vågor där bilar stannar helt, och kön rör sig bakåt med ungefär 14 km/h. En självkörande bil löser upp vågorna, så att den långsammaste bilen håller cirka 16 km/h och snittfarten är densamma eller högre. Med 2 sekunders avstånd flyter trafiken jämnt men långsammare (cirka 13 km/h).
