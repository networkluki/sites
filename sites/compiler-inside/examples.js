// Programs to begin with. The words of the language are English in both languages of the page, like most real ones.
export const EXAMPLES = Object.freeze({
  sum: "let a = 2 + 3 * 4;\nprint a;\n",
  loop: "let n = 5;\nwhile (n > 0) {\n  print n;\n  n = n - 1;\n}\nprint \"Go!\";\n",
  fizz: "let i = 1;\nwhile (i <= 15) {\n  if (i % 15 == 0) { print \"FizzBuzz\"; }\n  else if (i % 3 == 0) { print \"Fizz\"; }\n  else if (i % 5 == 0) { print \"Buzz\"; }\n  else { print i; }\n  i = i + 1;\n}\n",
  fact: "fn fact(n) {\n  if (n < 2) { return 1; }\n  return n * fact(n - 1);\n}\nprint fact(10);\n",
  primes: "fn prime(n) {\n  let d = 2;\n  while (d * d <= n) {\n    if (n % d == 0) { return 0; }\n    d = d + 1;\n  }\n  return n > 1;\n}\nlet i = 1;\nwhile (i < 50) {\n  if (prime(i)) { print i; }\n  i = i + 1;\n}\n",
  waste: "let day = 60 * 60 * 24;\nlet week = day * 7 + 0;\nif (1 > 2) {\n  print \"never\";\n}\nprint week * 1;\n",
  wrong: "let price = 20;\nlet amount = 3;\nprint prise * amount;\n",
});
