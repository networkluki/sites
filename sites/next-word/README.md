# How does an AI pick the next word?

A small language model trained in the browser, to show the step every language model shares: a probability distribution over the next word, which is then shaped and sampled.

## The model

- **Counting:** a word-level trigram model with back-off. It looks at the last two words, then the last word, then plain word frequency.
- **Training:** happens in the page in about 40 ms. It can use one of three public-domain books in `corpus/`, or text you paste yourself:
  - *Hemsöborna* by August Strindberg
  - *Sagor* by Zacharias Topelius, with the old spelling lightly modernised (w→v, ß→ss, af→av)
  - *Alice's Adventures in Wonderland* by Lewis Carroll
- **Names:** words that are almost always written with a capital letter keep it, so names look right.

## What you can try

- **Temperature:** raises each probability to the power 1/T and renormalises. At 0 the top word is always picked.
- **top-k:** keeps only the k most likely words.
- **top-p:** keeps the most likely words until their total probability reaches p.
- **The chart:** shows each candidate's original probability, its probability after shaping, and which word was drawn.

The page also explains how a real model differs: a neural network that reads many tokens back and works in sub-word tokens instead of whole words.
