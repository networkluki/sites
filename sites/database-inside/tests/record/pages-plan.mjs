// Random work for a table, as JSON for pages.py: [["i", bytes] | ["d", page, slot] | ["v"], …].
import { heapWork } from "../heap-work.mjs";

process.stdout.write(JSON.stringify(Array.from({ length: Number(process.argv[2] ?? 600) }, (_, i) => heapWork(i + 1))));
