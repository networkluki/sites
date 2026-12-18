# Tokenizern

Visar hur språkmodeller delar upp text i tokens.

- **Fem tokenizers:**
  - GPT-4o (o200k)
  - GPT-4 / GPT-3.5 (cl100k)
  - Llama 3
  - BERT flerspråkig (WordPiece)
  - en äldre Claude-tokenizer från 2023, som sidan tydligt anger inte gäller dagens Claude-modeller
- **Visning:** varje token som en färgad ruta med sitt id. Byte-tokens som bara innehåller en del av ett UTF-8-tecken visas som `⟨C3⟩`. Med "råa tokens" syns tokenizerns egen form (till exempel `Ġ` för mellanslag).
- **Svenska kontra engelska:** fyra meningspar. Med GPT-4o blir svenskan cirka 59 % fler tokens.
- **Jämför alla:** räknar texten med alla fem tokenizers.

Tokenizer-filerna (2–10 MB) laddas från Hugging Face av den gemensamma AI-workern (`../_kit/ai.js`). Texten lämnar aldrig webbläsaren.
