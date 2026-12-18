# Kvantdatorn

En exakt simulator av en kvantdator med upp till fyra qubits (tillståndsvektor med 2ⁿ komplexa amplituder).

- **Kretsredigerare:** grindarna H, X, Y, Z, S, T, CNOT och CZ i 12 steg. Välj grind och klicka i kretsen. För CNOT och CZ klickar du först på kontrollen och sedan på målet.
- **Sannolikheter:** en stapel per resultat, där färgen visar amplitudens fas. "Mät 1 000 gånger" drar slumptal med `crypto.getRandomValues`.
- **Bloch-sfärer:** en per qubit, räknad från den reducerade täthetsmatrisen. En kortare pil betyder att qubiten är sammanflätad, och vid ett Bell-par är pilens längd 0.
- **Visa tillståndet efter steg k:** stega igenom kretsen och se hur tillståndet växer fram.
- **Exempel:** superposition, Bell-par, GHZ, Grovers sökning efter |11⟩ (100 % efter ett steg), interferens med två H och H Z H = X.
