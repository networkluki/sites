# Vad ser kameran?

Objektigenkänning med YOLOS tiny (`Xenova/yolos-tiny`, cirka 10 MB, de 80 klasserna i COCO, med svenska namn) helt i webbläsaren.

- **Kamera:** bilden skalas ned till 480 px och modellen körs med kortaste sidan 288 px för fart. Den nya bilden analyseras när den förra är klar. Rutorna ritas i SVG och en lista visar vad som syns.
- **Egen bild:** analyseras noggrannare, med kortaste sidan 512 px.
- **Säkerhetsgräns:** ett reglage för hur säker modellen måste vara.
- **Integritet:** modellen körs i `../_kit/ai-worker.js` och kamerabilden lämnar aldrig datorn. Sidans CSP tillåter bara anrop till sajten själv.

I testmiljön (Chromium utan grafikkort, en tråd) tog en kamerabild cirka 0,8 s och en bild i hög upplösning cirka 6 s. På en vanlig dator går det snabbare. Testbilden med två katter på en soffa gav "katt × 2" och "fjärrkontroll × 3".
