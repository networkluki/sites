# Fourier-ritaren

Rita en sluten figur, eller välj hjärta, stjärna, fyrkant, oändlighetstecken eller blomma, och se snurrande cirklar (epicykler) rita om den.

- **Från figur till cirklar:**
  - Figuren samplas om till 256 punkter som ligger jämnt utspridda längs kurvan, och centreras och skalas.
  - Punkterna blir komplexa tal, x + iy. En diskret Fouriertransform för frekvenserna −128 till 127 ger varje cirkels radie, startvinkel och varvtal.
  - Mittpunkten (frekvens 0) placeras först. Övriga cirklar sorteras efter radie, störst först.
- **Inställningar:**
  - 1–200 cirklar, hastighet, visa eller dölj cirklarna och originalet.
  - Paus.
  - Automatisk genomgång från 1 till 200 cirklar.
- **Statistik:**
  - avvikelsen mellan approximationen och originalet (RMS i procent av figurens storlek)
  - hur stor andel av formens ”energi” (summan av radierna i kvadrat) som är med
  - storleken på den största cirkeln
- **Spektrum:** staplar för frekvenserna −40 till 40 i kvadratrotsskala, där de cirklar som används är markerade.
- **Rita själv:** fungerar med mus, penna och finger (pekhändelser). För korta streck avvisas med en uppmaning att rita längre.

Exempel på avvikelse för hjärtat: 1 cirkel ger 9,9 %, 5 cirklar 3,8 %, 20 cirklar 0,4 % och 100 cirklar 0,0 %.
