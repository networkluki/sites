# Rita en siffra

Rita en siffra och se ett litet neuralt nät gissa vilken det är. Du kan också träna ett eget nät i webbläsaren.

- **Nätet:**
  - 784 indata, 64 dolda neuroner (ReLU) och 10 utdata (softmax).
  - Det förtränade nätet tränades med `scripts/digits/build_digits.py` (numpy, Adam, 12 epoker, slumpvisa förskjutningar på ±2 bildpunkter) på MNIST:s 60 000 träningssiffror.
  - Vikterna sparas som 8-bitarstal med en skala per lager (`model.json`, 68 kB). Det får 97,0 % rätt på de 10 000 testsiffrorna, även efter avrundningen till 8 bitar.
- **Förbehandling som i MNIST:**
  - Teckningen beskärs, den längsta sidan skalas till 20 bildpunkter, och siffran centreras efter tyngdpunkten i en ruta på 28 × 28.
  - Sidan visar bilden nätet ser och aktiveringen i de dolda neuronerna.
- **Träna själv:**
  - `train.js` (en Web Worker) tränar ett nytt nät med 16, 32 eller 64 dolda neuroner i 3, 6 eller 10 epoker. Det tränas på 5 000 siffror och testas på 1 000.
  - Siffrorna ligger i `digits.png` (1 MB, 100 per rad) och `digits.json`: 500 och 100 per siffra, slumpvis valda.
  - Sidan ritar ett diagram över träffsäkerheten per epok och vikterna för varje dold neuron som bilder (rött och blått).
- **Riktiga siffror:** knappen visar en slumpvis testsiffra i ritytan, vilket också går att använda utan mus.

**Data:** MNIST (Yann LeCun, Corinna Cortes och Christopher Burges), CC BY-SA 3.0. `digits.png` och `digits.json` är ett urval av MNIST och delas under samma licens. Vikterna är tränade på MNIST.

Testat i Chromium:
- Ritade 1, 0 och 7 kändes igen med 99–100 % säkerhet.
- 29 av 30 slumpvisa testsiffror blev rätt.
- Ett eget nät med 64 neuroner och 3 epoker tränades på 2,3 s och fick 92,6 % rätt.
