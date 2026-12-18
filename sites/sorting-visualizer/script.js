const $ = s => document.querySelector(s), E = KIT.esc;
// Each algorithm: generator over array a; yields ["c",i,j,line] compare, ["s",i,j,line] swap, ["w",i,v,line] write, ["l",line] line only
const ALG = {
  bubble:{ n:"Bubble sort", cx:["O(n²)","O(n²)","O(1)","✔"], code:["for i = 0 … n−1","  for j = 0 … n−i−2","    if a[j] > a[j+1]","      swap(a[j], a[j+1])"],
    *run(a){ const n = a.length; for (let i = 0; i < n; i++) { let sw = false; for (let j = 0; j < n - i - 1; j++) { yield ["c", j, j + 1, 2]; if (a[j] > a[j + 1]) { yield ["s", j, j + 1, 3]; sw = true; } } if (!sw) break; } } },
  insertion:{ n:"Insertion sort", cx:["O(n²)","O(n)","O(1)","✔"], code:["for i = 1 … n−1","  j = i","  while j > 0 and a[j−1] > a[j]","    swap(a[j−1], a[j]); j−−"],
    *run(a){ for (let i = 1; i < a.length; i++) { let j = i; yield ["l", 1]; while (j > 0) { yield ["c", j - 1, j, 2]; if (a[j - 1] > a[j]) { yield ["s", j - 1, j, 3]; j--; } else break; } } } },
  selection:{ n:"Selection sort", cx:["O(n²)","O(n²)","O(1)","✘"], code:["for i = 0 … n−2","  min = i","  for j = i+1 … n−1","    if a[j] < a[min]: min = j","  swap(a[i], a[min])"],
    *run(a){ for (let i = 0; i < a.length - 1; i++) { let m = i; yield ["l", 1]; for (let j = i + 1; j < a.length; j++) { yield ["c", j, m, 3]; if (a[j] < a[m]) m = j; } if (m !== i) yield ["s", i, m, 4]; } } },
  shell:{ n:"Shell sort", cx:["O(n^1.3)","O(n log n)","O(1)","✘"], code:["gap = n/2","while gap > 0","  for i = gap … n−1","    j = i","    while j ≥ gap and a[j−gap] > a[j]","      swap(a[j−gap], a[j]); j −= gap","  gap = gap/2"],
    *run(a){ for (let g = a.length >> 1; g > 0; g >>= 1) { yield ["l", 1]; for (let i = g; i < a.length; i++) { let j = i; while (j >= g) { yield ["c", j - g, j, 4]; if (a[j - g] > a[j]) { yield ["s", j - g, j, 5]; j -= g; } else break; } } } } },
  merge:{ n:"Merge sort", cx:["O(n log n)","O(n log n)","O(n)","✔"], code:["mergeSort(lo, hi):","  if hi − lo < 2: return","  mid = (lo+hi)/2","  mergeSort(lo, mid); mergeSort(mid, hi)","  merge the two halves:","    take the smaller front item","    write it back into a"],
    *run(a){ function* ms(lo, hi){ if (hi - lo < 2) return; const mid = (lo + hi) >> 1; yield ["l", 2]; yield* ms(lo, mid); yield* ms(mid, hi); const L = a.slice(lo, mid), R = a.slice(mid, hi); let i = 0, j = 0, k = lo; yield ["l", 4]; while (i < L.length && j < R.length) { yield ["c", lo + i, mid + j, 5]; yield ["w", k++, L[i] <= R[j] ? L[i++] : R[j++], 6]; } while (i < L.length) yield ["w", k++, L[i++], 6]; while (j < R.length) yield ["w", k++, R[j++], 6]; } yield* ms(0, a.length); } },
  quick:{ n:"Quicksort", cx:["O(n log n)","O(n²) worst","O(log n)","✘"], code:["quick(lo, hi):","  if lo ≥ hi: return","  pivot = a[hi]; i = lo","  for j = lo … hi−1","    if a[j] < pivot: swap(a[i], a[j]); i++","  swap(a[i], a[hi])","  quick(lo, i−1); quick(i+1, hi)"],
    *run(a){ function* q(lo, hi){ if (lo >= hi) return; const mid = (lo + hi) >> 1; if (mid !== hi) yield ["s", mid, hi, 2]; const p = a[hi]; let i = lo; for (let j = lo; j < hi; j++) { yield ["c", j, hi, 4]; if (a[j] < p) { if (i !== j) yield ["s", i, j, 4]; i++; } } if (i !== hi) yield ["s", i, hi, 5]; yield ["l", 6]; yield* q(lo, i - 1); yield* q(i + 1, hi); } yield* q(0, a.length - 1); } },
  heap:{ n:"Heapsort", cx:["O(n log n)","O(n log n)","O(1)","✘"], code:["build max-heap","for end = n−1 … 1","  swap(a[0], a[end])","  siftDown(0, end):","    pick larger child","    if child > parent: swap, continue"],
    *run(a){ const n = a.length; function* sift(i, end){ for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < end) { yield ["c", l, m, 4]; if (a[l] > a[m]) m = l; } if (r < end) { yield ["c", r, m, 4]; if (a[r] > a[m]) m = r; } if (m === i) return; yield ["s", i, m, 5]; i = m; } } yield ["l", 0]; for (let i = (n >> 1) - 1; i >= 0; i--) yield* sift(i, n); for (let e = n - 1; e > 0; e--) { yield ["s", 0, e, 2]; yield* sift(0, e); } } }
};
const D = {
  sv:{title:"Sorteringsalgoritmer",h:"Sorteringsalgoritmer",back:"← Alla sidor",pR:"Slumpad",pV:"Omvänd",pN:"Nästan sorterad",pF:"Få unika värden",size:"Antal",speed:"Fart",sound:"Ljud",play:"▶ Starta",pause:"⏸ Paus",stepB:"Steg",shuffle:"🔀 Blanda",race:"🏁 Kapplöpning",raceH:"Kapplöpning – samma data, alla algoritmer",
    cmp:"Jämförelser {n}",sw:"Byten/skrivningar {n}",done:"Klar ✔",avg:"Medel",best:"Bäst",mem:"Minne",stable:"Stabil",
    desc:{bubble:"Går igenom listan om och om igen och byter plats på grannar som står i fel ordning. De största värdena ”bubblar” upp till slutet. Enkel men långsam.",insertion:"Bygger upp en sorterad del från vänster: varje nytt värde flyttas bakåt tills det hamnar rätt. Mycket snabb på nästan sorterad data.",selection:"Letar upp det minsta värdet i den osorterade delen och lägger det först. Gör få byten men alltid lika många jämförelser.",shell:"En förbättrad insertion sort som först sorterar element långt ifrån varandra (gap) och sedan minskar avståndet.",merge:"Dela listan i halvor tills varje del har ett element, och slå sedan ihop delarna i rätt ordning. Alltid O(n log n) men behöver extra minne.",quick:"Väljer ett pivotelement och delar upp listan i mindre och större värden, sedan sorteras varje del rekursivt. Oftast snabbast i praktiken.",heap:"Bygger en max-heap (ett träd där föräldern alltid är störst) och plockar ut det största värdet ett i taget."}},
  en:{title:"Sorting algorithms",h:"Sorting algorithms",back:"← All sites",pR:"Random",pV:"Reversed",pN:"Nearly sorted",pF:"Few unique",size:"Count",speed:"Speed",sound:"Sound",play:"▶ Start",pause:"⏸ Pause",stepB:"Step",shuffle:"🔀 Shuffle",race:"🏁 Race",raceH:"Race – same data, every algorithm",
    cmp:"Comparisons {n}",sw:"Swaps/writes {n}",done:"Done ✔",avg:"Average",best:"Best",mem:"Memory",stable:"Stable",
    desc:{bubble:"Walks the list again and again, swapping neighbours that are out of order. The largest values “bubble” to the end. Simple but slow.",insertion:"Builds a sorted part from the left: each new value moves back until it is in place. Very fast on nearly sorted data.",selection:"Finds the smallest value in the unsorted part and puts it first. Few swaps but always the same number of comparisons.",shell:"An improved insertion sort that first sorts elements far apart (gap) and then shrinks the distance.",merge:"Split the list in halves until each part has one element, then merge the parts in order. Always O(n log n) but needs extra memory.",quick:"Picks a pivot and splits the list into smaller and larger values, then sorts each part recursively. Usually the fastest in practice.",heap:"Builds a max-heap (a tree where the parent is always largest) and takes out the largest value one at a time."}}
};
const t = (k, v) => KIT.t(k, v);
let algo = KIT.store.get("sv-algo", "quick"), arr = [], gen = null, playing = false, hl = {}, line = -1, cmp = 0, sw = 0, done = false, sorted = new Set();
const cv = $("#cv"), g = cv.getContext("2d");
function makeData(n, pat){ let a = Array.from({ length:n }, (_, i) => i + 1); if (pat === "few") a = a.map(() => 1 + Math.floor(Math.random() * 5) * (n / 5)); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } if (pat === "rev") a.sort((x, y) => y - x); if (pat === "near") { a.sort((x, y) => x - y); for (let k = 0; k < n / 10; k++) { const i = Math.floor(Math.random() * (n - 3)); [a[i], a[i + 2]] = [a[i + 2], a[i]]; } } return a; }
function reset(){ playing = false; arr = makeData(+$("#n").value, $("#pattern").value); gen = ALG[algo].run(arr); hl = {}; line = -1; cmp = sw = 0; done = false; sorted.clear(); ui(); draw(); }
function draw(){
  const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(r.width * d)) { cv.width = r.width * d; cv.height = r.height * d; }
  g.setTransform(d, 0, 0, d, 0, 0); const W = r.width, H = r.height; g.clearRect(0, 0, W, H);
  const n = arr.length, bw = W / n, mx = Math.max(...arr);
  arr.forEach((v, i) => { g.fillStyle = done ? "#46e0a0" : hl[i] === "s" ? "#ff5b6b" : hl[i] === "c" ? "#ffb35a" : hl[i] === "w" ? "#c78bff" : "#5ab0ff"; const h = v / mx * (H - 8); g.fillRect(i * bw + (bw > 4 ? 1 : 0), H - h, Math.max(1, bw - (bw > 4 ? 2 : 0)), h); });
}
let ac = null;
function beep(v){ if (!$("#sound").checked) return; try { ac = ac || new AudioContext(); const o = ac.createOscillator(), gn = ac.createGain(); o.frequency.value = 200 + v / arr.length * 900; o.type = "triangle"; gn.gain.setValueAtTime(.06, ac.currentTime); gn.gain.exponentialRampToValueAtTime(.001, ac.currentTime + .08); o.connect(gn).connect(ac.destination); o.start(); o.stop(ac.currentTime + .09); } catch (e) {} }
function stepOnce(){
  if (done) return false;
  const r = gen.next(); hl = {};
  if (r.done) { done = true; playing = false; line = -1; ui(); draw(); return false; }
  const [op, i, j, l] = r.value;
  if (op === "c") { cmp++; hl[i] = hl[j] = "c"; line = l; beep(arr[i]); }
  else if (op === "s") { sw++; [arr[i], arr[j]] = [arr[j], arr[i]]; hl[i] = hl[j] = "s"; line = l; beep(arr[j]); }
  else if (op === "w") { sw++; arr[i] = j; hl[i] = "w"; line = l; beep(j); }
  else line = i;
  return true;
}
function loop(){
  if (!playing) return;
  const sp = +$("#speed").value, per = sp < 30 ? 1 : Math.ceil(Math.pow(sp - 28, 1.6) / 6);
  for (let k = 0; k < per; k++) if (!stepOnce()) break;
  draw(); codeHl(); stats();
  if (playing) sp < 30 ? setTimeout(() => requestAnimationFrame(loop), (30 - sp) * 12) : requestAnimationFrame(loop);
}
function stats(){ $("#stats").innerHTML = `<span>${E(t("cmp", { n:cmp.toLocaleString(KIT.lang) }))}</span><span>${E(t("sw", { n:sw.toLocaleString(KIT.lang) }))}</span>${done ? `<span class="ok">${E(t("done"))}</span>` : ""}`; }
function codeHl(){ $$(".code span").forEach((s, i) => s.classList.toggle("on", i === line)); }
const $$ = s => document.querySelectorAll(s);
function ui(){
  const A = ALG[algo];
  $("#algo").innerHTML = Object.entries(ALG).map(([k, v]) => `<option value="${k}">${v.n}</option>`).join(""); $("#algo").value = algo;
  $("#aName").textContent = A.n; $("#aDesc").textContent = t("desc")[algo];
  $("#cx").innerHTML = [t("avg"), t("best"), t("mem"), t("stable")].map((l, i) => `<span class="tag">${E(l)}: ${E(A.cx[i === 0 ? 0 : i])}</span>`).join("");
  $("#code").innerHTML = A.code.map(c => `<span>${E(c)}</span>`).join("");
  $("#play").textContent = playing ? t("pause") : t("play");
  codeHl(); stats();
}
$("#play").addEventListener("click", () => { if (done) reset(); playing = !playing; ui(); if (playing) loop(); });
$("#step").addEventListener("click", () => { playing = false; if (done) reset(); stepOnce(); draw(); ui(); });
$("#shuffle").addEventListener("click", reset);
$("#algo").addEventListener("change", () => { algo = $("#algo").value; KIT.store.set("sv-algo", algo); reset(); });
$("#n").addEventListener("change", reset); $("#pattern").addEventListener("change", reset);
addEventListener("resize", draw);

/* race: run every algorithm on a copy of the same data, a fixed number of operations per frame */
let raceRun = 0;
$("#race").addEventListener("click", () => {
  const my = ++raceRun, base = makeData(Math.min(+$("#n").value, 120), $("#pattern").value);
  $("#raceBox").hidden = false; $("#raceBox").scrollIntoView({ behavior:"smooth", block:"nearest" });
  const R = Object.entries(ALG).map(([k, A]) => { const a = base.slice(); return { k, A, a, it:A.run(a), ops:0, done:false }; });
  $("#raceGrid").innerHTML = R.map(r => `<figure><canvas id="rc-${r.k}"></canvas><figcaption><b>${r.A.n}</b><span id="rs-${r.k}"></span></figcaption></figure>`).join("");
  let place = 0;
  (function frame(){
    if (my !== raceRun) return;
    let live = 0;
    for (const r of R) {
      if (!r.done) { for (let k = 0; k < 6; k++) { const s = r.it.next(); if (s.done) { r.done = true; r.place = ++place; break; } r.ops++; const [op, i, j] = s.value; if (op === "s") [r.a[i], r.a[j]] = [r.a[j], r.a[i]]; else if (op === "w") r.a[i] = j; } live += !r.done; }
      const c = document.getElementById("rc-" + r.k), x = c.getContext("2d"), b = c.getBoundingClientRect(); if (c.width !== Math.round(b.width)) { c.width = b.width; c.height = b.height; }
      x.clearRect(0, 0, c.width, c.height); const bw = c.width / r.a.length, mx = Math.max(...r.a); x.fillStyle = r.done ? "#46e0a0" : "#5ab0ff"; r.a.forEach((v, i) => x.fillRect(i * bw, c.height - v / mx * c.height, Math.max(1, bw - .5), v / mx * c.height));
      document.getElementById("rs-" + r.k).innerHTML = r.done ? `<span class="done">#${r.place} · ${r.ops.toLocaleString(KIT.lang)}</span>` : r.ops.toLocaleString(KIT.lang);
    }
    if (live) requestAnimationFrame(frame);
  })();
});
KIT.i18n(D, () => ui());
reset();
