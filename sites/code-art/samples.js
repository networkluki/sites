// Short sample snippets, one per language, written for this page. They are only ever shown as
// text and tokenized; nothing here is run.

export const SAMPLES = Object.freeze([
  {
    id: "javascript",
    code: `// Count the words in a sentence and draw a tiny bar chart
const text = "the quick brown fox jumps over the lazy dog the end";
const counts = new Map();

for (const word of text.split(" ")) {
  counts.set(word, (counts.get(word) ?? 0) + 1);
}

const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3);
for (const [word, n] of top) {
  console.log(\`\${word.padEnd(6)} \${"#".repeat(n)}\`);
}
`,
  },
  {
    id: "python",
    code: `from dataclasses import dataclass


@dataclass
class Spider:
    name: str
    legs: int = 8

    def spin(self, turns: int) -> list[float]:
        """Radius of each turn of the capture spiral."""
        return [round(1.5 * t ** 1.1, 2) for t in range(1, turns + 1)]


garden = Spider("Araneus")
for i, radius in enumerate(garden.spin(5)):
    if radius > 4:
        print(f"turn {i}: {radius} cm")
    elif i == 0:
        print("starting at the hub")
`,
  },
  {
    id: "go",
    code: `package main

import (
	"fmt"
	"strings"
)

type Thread struct {
	From, To int
	Silk     float64
}

func main() {
	threads := []Thread{{0, 1, 0.4}, {1, 2, 0.7}, {2, 0, 1.1}}
	total := 0.0
	for _, t := range threads {
		total += t.Silk
	}
	fmt.Println(strings.Repeat("~", len(threads)), total)
}
`,
  },
  {
    id: "rust",
    code: `use std::collections::HashMap;

#[derive(Debug)]
struct Knot<'a> {
    name: &'a str,
    weight: u32,
}

fn heaviest<'a>(knots: &[Knot<'a>]) -> Option<&'a str> {
    knots.iter().max_by_key(|k| k.weight).map(|k| k.name)
}

fn main() {
    let mut seen: HashMap<char, usize> = HashMap::new();
    for c in "silk and dew".chars().filter(|c| c.is_alphabetic()) {
        *seen.entry(c).or_insert(0) += 1;
    }
    let knots = vec![Knot { name: "hub", weight: 7 }, Knot { name: "rim", weight: 3 }];
    println!("{:?} {:?}", heaviest(&knots), seen.get(&'s'));
}
`,
  },
  {
    id: "c",
    code: `#include <stdio.h>
#include <math.h>

#define RADIALS 12
#define TAU 6.283185307179586

/* Print the end points of the radial threads of a small web. */
int main(void) {
    const double radius = 10.0;
    for (int i = 0; i < RADIALS; i++) {
        double angle = TAU * i / RADIALS;
        printf("%2d: %6.2f %6.2f\\n", i, radius * cos(angle), radius * sin(angle));
    }
    return 0;
}
`,
  },
  {
    id: "bash",
    code: `#!/usr/bin/env bash
# Back up every .txt file in a folder, with today's date in the name.
set -euo pipefail

src="\${1:-.}"
stamp="$(date +%Y-%m-%d)"
count=0

for file in "$src"/*.txt; do
  [[ -e "$file" ]] || continue
  cp -- "$file" "\${file%.txt}-$stamp.bak"
  count=$((count + 1))
done

if [ "$count" -eq 0 ]; then
  echo "No text files found in $src"
else
  echo "Backed up $count file(s)"
fi
`,
  },
  {
    id: "html",
    code: `<!DOCTYPE html>
<html lang="en">
<head>
  <style>
    .web { display: grid; place-items: center; min-height: 100vh; }
    .web circle { fill: none; stroke: #c9d4ff; stroke-width: 0.5; }
    @media (prefers-color-scheme: light) {
      body { background: #fffaf0; }
    }
  </style>
</head>
<body>
  <!-- A tiny web drawn with three rings -->
  <svg class="web" viewBox="0 0 100 100" role="img" aria-label="Three rings">
    <circle cx="50" cy="50" r="10"/>
    <circle cx="50" cy="50" r="25"/>
    <circle cx="50" cy="50" r="40"/>
  </svg>
</body>
</html>
`,
  },
  {
    id: "sql",
    code: `-- Which spiders built the most webs last month?
CREATE TABLE webs (
  id INTEGER PRIMARY KEY,
  spider TEXT NOT NULL,
  radials INTEGER CHECK (radials > 0),
  built_on DATE
);

SELECT spider, COUNT(*) AS webs, AVG(radials) AS avg_radials
FROM webs
WHERE built_on >= '2026-11-01' AND built_on < '2026-12-01'
GROUP BY spider
HAVING COUNT(*) > 2
ORDER BY webs DESC
LIMIT 5;
`,
  },
]);

export const DEFAULT_SAMPLE = "javascript";
