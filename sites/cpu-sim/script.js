/* Bygg en dator: a made-up 8-bit CPU with assembler, step-by-step execution, memory view and a 16×16 pixel screen. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Bygg en dator", h: "Bygg en dator", back: "← Alla sidor", h1: "Bygg en dator",
    lead: "Det här är en påhittad men komplett 8-bitars processor. Den har fyra register, 256 byte minne och en pixelskärm på 16 × 16 punkter. Skriv ett program i assembler, översätt det till maskinkod och stega igenom det, en instruktion i taget.",
    exL: "Exempel", srcL: "Assemblerkod", asm: "Översätt", step: "Steg", run: "Kör", stop: "Stoppa", reset: "Nollställ", speed: "Fart",
    listH: "Maskinkod", cpuH: "Processorn", screenH: "Skärm", screenA: "Pixelskärm 16 × 16", screenNote: "Adress E0–FF: varje bit är en pixel.", outH: "Utskrift", memH: "Minne", memA: "Minnet, 256 byte",
    lgCode: "program", lgScr: "skärm", lgW: "nyss skrivet", isaH: "Instruktioner",
    isaNote: "Register: A, B, C, D. Tal kan skrivas decimalt (42), hexadecimalt (0x2A), binärt (0b101010) eller som tecken ('A'). Etiketter slutar med kolon. Kommentarer börjar med semikolon. Flaggor: Z (resultatet blev noll), C (minnessiffra/lån), N (bit 7 är satt).",
    ok: "Översatt: {n} byte maskinkod. Tryck Steg eller Kör.", err: "Rad {l}: {m}", halted: "Programmet stannade (HLT) efter {n} instruktioner.", tooMany: "Stoppade efter {n} instruktioner. Fastnade programmet i en loop?",
    crash: "Okänd instruktion {op} på adress {a}. Processorn stannade.", needAsm: "Översätt programmet först.",
    e: { unknown: "okänd instruktion ”{x}”", args: "fel antal argument till {x}", reg: "väntade ett register (A–D), fick ”{x}”", num: "kan inte tolka ”{x}” som tal eller etikett", range: "{x} får inte plats i en byte (0–255)", dup: "etiketten ”{x}” finns redan", full: "programmet får inte plats i minnet (max 224 byte före skärmen)" },
    fetch: "1. Hämta", decode: "2. Avkoda", exec: "3. Utför", ready: "Redo. Tryck Steg för att köra första instruktionen.",
    fetchT: "Läser {n} byte från adress {a}: {b}", decodeT: "Det betyder: {i}",
    x: { HLT: "stanna processorn", NOP: "gör ingenting", MOV: "{d} = {v}", LOAD: "{d} = minnet[{a}] = {v}", STORE: "minnet[{a}] = {v}", ADD: "{d} = {a} + {b} = {v}", SUB: "{d} = {a} − {b} = {v}", AND: "{d} = {a} AND {b} = {v}", OR: "{d} = {a} OR {b} = {v}", XOR: "{d} = {a} XOR {b} = {v}", CMP: "jämför {a} med {b} (räknar {a} − {b} men sparar bara flaggorna)", INC: "{d} = {d} + 1 = {v}", DEC: "{d} = {d} − 1 = {v}", SHL: "skifta {d} ett steg åt vänster = {v}", SHR: "skifta {d} ett steg åt höger = {v}", JMP: "hoppa till {a}", JY: "villkoret är uppfyllt, hoppa till {a}", JN: "villkoret är inte uppfyllt, fortsätt", CALL: "spara returadressen {r} på stacken och hoppa till {a}", RET: "hämta returadressen {a} från stacken och hoppa dit", PUSH: "lägg {v} på stacken (SP = {s})", POP: "{d} = {v} från stacken (SP = {s})", OUT: "skriv ut talet {v}", OUTC: "skriv ut tecknet ”{c}”" },
    reg: "Register", flags: "Flaggor", steps: "Instruktioner körda",
    ex: { count: "Räkna till 10", fib: "Fibonacci", mul: "Multiplikation 6 × 7", hello: "Hej världen", draw: "Rita på skärmen", call: "Subrutin och stack" },
    th: ["Instruktion", "Vad den gör", "Byte"],
    isa: [["MOV r, tal / MOV r, r", "flytta ett värde till ett register"], ["LOAD r, [adr] / LOAD r, [r]", "läs en byte från minnet"], ["STORE [adr], r / STORE [r], r", "skriv en byte till minnet"], ["ADD SUB AND OR XOR r, r/tal", "räkna och sätt flaggorna"], ["CMP r, r/tal", "jämför (subtrahera utan att spara)"], ["INC DEC SHL SHR r", "öka, minska eller skifta ett steg"], ["JMP JZ JNZ JC JNC etikett", "hoppa (alltid eller om flaggan Z/C är satt eller inte)"], ["CALL etikett / RET", "anropa en subrutin och återvänd"], ["PUSH r / POP r", "lägg på eller ta från stacken"], ["OUT r / OUTC r", "skriv ut som tal eller tecken"], ["HLT / NOP", "stanna / gör ingenting"], ["db 1, 2, \"text\"", "lägg data direkt i minnet"]] },
  en: { title: "Build a computer", h: "Build a computer", back: "← All sites", h1: "Build a computer",
    lead: "This is a made-up but complete 8-bit processor. It has four registers, 256 bytes of memory and a 16 × 16 pixel screen. Write a program in assembly, translate it to machine code and step through it, one instruction at a time.",
    exL: "Example", srcL: "Assembly code", asm: "Assemble", step: "Step", run: "Run", stop: "Stop", reset: "Reset", speed: "Speed",
    listH: "Machine code", cpuH: "The processor", screenH: "Screen", screenA: "16 × 16 pixel screen", screenNote: "Address E0–FF: every bit is a pixel.", outH: "Output", memH: "Memory", memA: "Memory, 256 bytes",
    lgCode: "program", lgScr: "screen", lgW: "just written", isaH: "Instructions",
    isaNote: "Registers: A, B, C, D. Numbers can be decimal (42), hexadecimal (0x2A), binary (0b101010) or a character ('A'). Labels end with a colon. Comments start with a semicolon. Flags: Z (result was zero), C (carry/borrow), N (bit 7 is set).",
    ok: "Assembled: {n} bytes of machine code. Press Step or Run.", err: "Line {l}: {m}", halted: "The program stopped (HLT) after {n} instructions.", tooMany: "Stopped after {n} instructions. Is the program stuck in a loop?",
    crash: "Unknown instruction {op} at address {a}. The processor stopped.", needAsm: "Assemble the program first.",
    e: { unknown: "unknown instruction “{x}”", args: "wrong number of arguments for {x}", reg: "expected a register (A–D), got “{x}”", num: "cannot read “{x}” as a number or label", range: "{x} does not fit in a byte (0–255)", dup: "the label “{x}” already exists", full: "the program does not fit in memory (max 224 bytes before the screen)" },
    fetch: "1. Fetch", decode: "2. Decode", exec: "3. Execute", ready: "Ready. Press Step to run the first instruction.",
    fetchT: "Reads {n} bytes from address {a}: {b}", decodeT: "That means: {i}",
    x: { HLT: "stop the processor", NOP: "do nothing", MOV: "{d} = {v}", LOAD: "{d} = memory[{a}] = {v}", STORE: "memory[{a}] = {v}", ADD: "{d} = {a} + {b} = {v}", SUB: "{d} = {a} − {b} = {v}", AND: "{d} = {a} AND {b} = {v}", OR: "{d} = {a} OR {b} = {v}", XOR: "{d} = {a} XOR {b} = {v}", CMP: "compare {a} with {b} (computes {a} − {b} but only keeps the flags)", INC: "{d} = {d} + 1 = {v}", DEC: "{d} = {d} − 1 = {v}", SHL: "shift {d} one step left = {v}", SHR: "shift {d} one step right = {v}", JMP: "jump to {a}", JY: "the condition holds, jump to {a}", JN: "the condition does not hold, continue", CALL: "save the return address {r} on the stack and jump to {a}", RET: "take the return address {a} from the stack and jump there", PUSH: "put {v} on the stack (SP = {s})", POP: "{d} = {v} from the stack (SP = {s})", OUT: "print the number {v}", OUTC: "print the character “{c}”" },
    reg: "Registers", flags: "Flags", steps: "Instructions run",
    ex: { count: "Count to 10", fib: "Fibonacci", mul: "Multiply 6 × 7", hello: "Hello world", draw: "Draw on the screen", call: "Subroutine and stack" },
    th: ["Instruction", "What it does", "Bytes"],
    isa: [["MOV r, num / MOV r, r", "move a value into a register"], ["LOAD r, [addr] / LOAD r, [r]", "read a byte from memory"], ["STORE [addr], r / STORE [r], r", "write a byte to memory"], ["ADD SUB AND OR XOR r, r/num", "calculate and set the flags"], ["CMP r, r/num", "compare (subtract without storing)"], ["INC DEC SHL SHR r", "increase, decrease or shift one step"], ["JMP JZ JNZ JC JNC label", "jump (always, or if flag Z/C is or is not set)"], ["CALL label / RET", "call a subroutine and return"], ["PUSH r / POP r", "push to or pop from the stack"], ["OUT r / OUTC r", "print as a number or a character"], ["HLT / NOP", "stop / do nothing"], ["db 1, 2, \"text\"", "put data straight into memory"]] }
};
const ISA_BYTES = ["2", "2", "2", "2 / 3", "2 / 3", "1", "2", "2 / 1", "1", "1", "1", "–"];

/* ---------- examples (comments follow the language) ---------- */
const EX = {
  count: { sv: "; Räkna från 1 till 10 och skriv ut talen\n        MOV A, 1\nloop:   OUT A\n        INC A\n        CMP A, 11     ; är A 11?\n        JNZ loop      ; om inte: ett varv till\n        HLT\n",
           en: "; Count from 1 to 10 and print the numbers\n        MOV A, 1\nloop:   OUT A\n        INC A\n        CMP A, 11     ; is A 11?\n        JNZ loop      ; if not: one more lap\n        HLT\n" },
  fib: { sv: "; Fibonacci: varje tal är summan av de två förra\n        MOV A, 0\n        MOV B, 1\nloop:   OUT A\n        MOV C, A\n        ADD C, B      ; C = A + B\n        JC done       ; sluta när summan inte får plats i 8 bitar\n        MOV A, B\n        MOV B, C\n        JMP loop\ndone:   OUT B\n        HLT\n",
         en: "; Fibonacci: every number is the sum of the two before\n        MOV A, 0\n        MOV B, 1\nloop:   OUT A\n        MOV C, A\n        ADD C, B      ; C = A + B\n        JC done       ; stop when the sum no longer fits in 8 bits\n        MOV A, B\n        MOV B, C\n        JMP loop\ndone:   OUT B\n        HLT\n" },
  mul: { sv: "; Processorn kan inte multiplicera, så vi adderar 6 sju gånger\n        MOV A, 0      ; resultatet\n        MOV B, 6\n        MOV C, 7      ; räknare\nloop:   ADD A, B\n        DEC C\n        JNZ loop\n        OUT A         ; 42\n        HLT\n",
         en: "; The processor cannot multiply, so we add 6 seven times\n        MOV A, 0      ; the result\n        MOV B, 6\n        MOV C, 7      ; counter\nloop:   ADD A, B\n        DEC C\n        JNZ loop\n        OUT A         ; 42\n        HLT\n" },
  hello: { sv: "; Skriv ut en text tecken för tecken tills vi når en nolla\n        MOV B, text   ; B pekar på första tecknet\nnext:   LOAD A, [B]\n        CMP A, 0\n        JZ done\n        OUTC A\n        INC B\n        JMP next\ndone:   HLT\ntext:   db \"Hej världen!\", 0\n",
           en: "; Print a text character by character until we reach a zero\n        MOV B, text   ; B points at the first character\nnext:   LOAD A, [B]\n        CMP A, 0\n        JZ done\n        OUTC A\n        INC B\n        JMP next\ndone:   HLT\ntext:   db \"Hello world!\", 0\n" },
  draw: { sv: "; Kopiera en bild till skärmminnet (adress E0–FF)\n        MOV B, 0xE0   ; skärmens första byte\n        MOV C, bild\nloop:   LOAD A, [C]\n        STORE [B], A\n        INC B\n        INC C\n        CMP B, 0      ; B blir 0 efter 0xFF\n        JNZ loop\n        HLT\n; 16 rader × 2 byte, 1 = tänd pixel\nbild:   db 0x07,0xE0, 0x18,0x18, 0x20,0x04, 0x40,0x02\n        db 0x4C,0x32, 0x8C,0x31, 0x80,0x01, 0x80,0x01\n        db 0x90,0x09, 0x88,0x11, 0x47,0xE2, 0x40,0x02\n        db 0x20,0x04, 0x18,0x18, 0x07,0xE0, 0x00,0x00\n",
          en: "; Copy a picture into screen memory (address E0–FF)\n        MOV B, 0xE0   ; first byte of the screen\n        MOV C, pic\nloop:   LOAD A, [C]\n        STORE [B], A\n        INC B\n        INC C\n        CMP B, 0      ; B becomes 0 after 0xFF\n        JNZ loop\n        HLT\n; 16 rows × 2 bytes, 1 = pixel on\npic:    db 0x07,0xE0, 0x18,0x18, 0x20,0x04, 0x40,0x02\n        db 0x4C,0x32, 0x8C,0x31, 0x80,0x01, 0x80,0x01\n        db 0x90,0x09, 0x88,0x11, 0x47,0xE2, 0x40,0x02\n        db 0x20,0x04, 0x18,0x18, 0x07,0xE0, 0x00,0x00\n" },
  call: { sv: "; En subrutin som räknar kvadraten av A\n        MOV A, 5\n        CALL square\n        OUT A         ; 25\n        MOV A, 12\n        CALL square\n        OUT A         ; 144\n        HLT\n; square: A = A × A. B och C sparas på stacken\nsquare: PUSH B\n        PUSH C\n        MOV B, A\n        MOV C, A\n        MOV A, 0\nsq:     ADD A, B\n        DEC C\n        JNZ sq\n        POP C\n        POP B\n        RET\n",
          en: "; A subroutine that squares A\n        MOV A, 5\n        CALL square\n        OUT A         ; 25\n        MOV A, 12\n        CALL square\n        OUT A         ; 144\n        HLT\n; square: A = A × A. B and C are saved on the stack\nsquare: PUSH B\n        PUSH C\n        MOV B, A\n        MOV C, A\n        MOV A, 0\nsq:     ADD A, B\n        DEC C\n        JNZ sq\n        POP C\n        POP B\n        RET\n" }
};

/* ---------- instruction set ---------- */
const REGS = ["A", "B", "C", "D"], SCREEN = 0xE0, SP0 = 0xDF;
const ALU = ["ADD", "SUB", "AND", "OR", "XOR", "CMP"];
const JUMPS = { JMP: 0x60, JZ: 0x61, JNZ: 0x62, JC: 0x63, JNC: 0x64, CALL: 0x66 };
const hex = (n, w = 2) => n.toString(16).toUpperCase().padStart(w, "0");

function parseNum(s, labels, pass2) {
  s = s.trim();
  let m;
  if ((m = /^'(.)'$/u.exec(s))) return m[1].charCodeAt(0);
  if (/^0x[0-9a-f]+$/i.test(s)) return parseInt(s.slice(2), 16);
  if (/^0b[01]+$/i.test(s)) return parseInt(s.slice(2), 2);
  if (/^-?\d+$/.test(s)) return parseInt(s, 10);
  if (/^[a-z_][\w]*$/i.test(s)) { const k = s.toLowerCase(); if (k in labels) return labels[k]; if (!pass2) return 0; }
  throw ["num", s];
}
const regOf = s => { const i = REGS.indexOf(s.trim().toUpperCase()); if (i < 0) throw ["reg", s.trim()]; return i; };
const isReg = s => REGS.includes(s.trim().toUpperCase());
function splitArgs(s) { const out = []; let cur = "", q = false; for (const c of s) { if (c === '"') q = !q; if (c === "," && !q) { out.push(cur); cur = ""; } else cur += c; } if (cur.trim()) out.push(cur); return out.map(x => x.trim()); }
function byte(v, s) { if (v < -128 || v > 255) throw ["range", s]; return v & 255; }

function encode(op, args, labels, pass2) {
  const n = args.length, need = k => { if (n !== k) throw ["args", op]; };
  const num = s => byte(parseNum(s, labels, pass2), s);
  const mem = s => /^\[.*\]$/.test(s) ? s.slice(1, -1).trim() : null;
  switch (op) {
    case "HLT": need(0); return [0x00];
    case "NOP": need(0); return [0x01];
    case "RET": need(0); return [0x67];
    case "MOV": need(2); return isReg(args[1]) ? [0x14, regOf(args[0]) << 4 | regOf(args[1])] : [0x10 + regOf(args[0]), num(args[1])];
    case "LOAD": { need(2); const a = mem(args[1]); if (a == null) throw ["num", args[1]]; return isReg(a) ? [0x20, regOf(args[0]) << 4 | regOf(a)] : [0x18 + regOf(args[0]), num(a)]; }
    case "STORE": { need(2); const a = mem(args[0]); if (a == null) throw ["num", args[0]]; return isReg(a) ? [0x21, regOf(a) << 4 | regOf(args[1])] : [0x1C + regOf(args[1]), num(a)]; }
    case "INC": need(1); return [0x50 + regOf(args[0])];
    case "DEC": need(1); return [0x54 + regOf(args[0])];
    case "SHL": need(1); return [0x58 + regOf(args[0])];
    case "SHR": need(1); return [0x5C + regOf(args[0])];
    case "PUSH": need(1); return [0x70 + regOf(args[0])];
    case "POP": need(1); return [0x74 + regOf(args[0])];
    case "OUT": need(1); return [0x80 + regOf(args[0])];
    case "OUTC": need(1); return [0x84 + regOf(args[0])];
  }
  if (ALU.includes(op)) { need(2); const k = ALU.indexOf(op); return isReg(args[1]) ? [0x30 + k, regOf(args[0]) << 4 | regOf(args[1])] : [0x40 + k, regOf(args[0]), num(args[1])]; }
  if (op in JUMPS) { need(1); return [JUMPS[op], num(args[0])]; }
  throw ["unknown", op];
}
function stripComment(l) { let q = false; for (let i = 0; i < l.length; i++) { if (l[i] === '"') q = !q; else if (l[i] === ";" && !q) return l.slice(0, i); } return l; }
function assemble(src) {
  const lines = src.split("\n"), labels = {};
  let out = [];
  for (const pass2 of [false, true]) {
    let addr = 0; out = [];
    for (let i = 0; i < lines.length; i++) {
      let line = stripComment(lines[i]);
      const code = [];
      let m = /^\s*([a-z_]\w*)\s*:(.*)$/i.exec(line);
      if (m) { const k = m[1].toLowerCase(); if (!pass2) { if (k in labels) return { error: { line: i + 1, e: ["dup", m[1]] } }; labels[k] = addr; } line = m[2]; }
      line = line.trim();
      if (!line) { out.push({ line: i + 1, addr, bytes: [] }); continue; }
      try {
        const sp = line.search(/\s/), op = (sp < 0 ? line : line.slice(0, sp)).toUpperCase(), rest = sp < 0 ? "" : line.slice(sp + 1);
        if (op === "DB") {
          for (const a of splitArgs(rest)) {
            if (/^".*"$/.test(a)) for (const ch of a.slice(1, -1)) { const c = ch.codePointAt(0); if (c > 255) throw ["range", ch]; code.push(c); }
            else code.push(byte(parseNum(a, labels, pass2), a));
          }
        } else code.push(...encode(op, splitArgs(rest), labels, pass2));
      } catch (e) { if (Array.isArray(e)) return { error: { line: i + 1, e } }; throw e; }
      out.push({ line: i + 1, addr, bytes: code });
      addr += code.length;
      if (addr > SCREEN) return { error: { line: i + 1, e: ["full", ""] } };
    }
  }
  const mem = new Uint8Array(256); out.forEach(r => r.bytes.forEach((b, k) => { mem[r.addr + k] = b; }));
  return { rows: out, mem, size: out.reduce((a, r) => a + r.bytes.length, 0), labels };
}

/* ---------- CPU ---------- */
let prog = null, cpu = null, running = 0, lastWrite = -1, info = null, prevRegs = null;
function resetCpu() {
  cpu = { r: [0, 0, 0, 0], pc: 0, sp: SP0, z: 0, c: 0, n: 0, mem: prog ? prog.mem.slice() : new Uint8Array(256), halted: false, steps: 0, out: "" };
  lastWrite = -1; info = null; prevRegs = null;
}
const nameOf = r => REGS[r];
function setZN(v) { cpu.z = v === 0 ? 1 : 0; cpu.n = v & 0x80 ? 1 : 0; }
function step() {
  if (!cpu || cpu.halted) return false;
  const m = cpu.mem, pc = cpu.pc, op = m[pc], a1 = m[(pc + 1) & 255], a2 = m[(pc + 2) & 255];
  const X = t("x");
  let len = 1, txt = "", decoded = "";
  prevRegs = { r: cpu.r.slice(), pc, sp: cpu.sp, z: cpu.z, c: cpu.c, n: cpu.n };
  lastWrite = -1;
  const fmt = (s, o) => s.replace(/\{(\w)\}/g, (_, k) => o[k] ?? "");
  const hi = a1 >> 4 & 3, lo = a1 & 3;
  const alu = (k, d, b, imm) => {
    const a = cpu.r[d]; let v;
    switch (k) {
      case 0: v = a + b; cpu.c = v > 255 ? 1 : 0; v &= 255; break;
      case 1: case 5: v = a - b; cpu.c = v < 0 ? 1 : 0; v &= 255; break;
      case 2: v = a & b; cpu.c = 0; break;
      case 3: v = a | b; cpu.c = 0; break;
      case 4: v = a ^ b; cpu.c = 0; break;
    }
    setZN(v);
    if (k !== 5) cpu.r[d] = v;
    decoded = `${ALU[k]} ${nameOf(d)}, ${imm ? b : nameOf(hi === d ? lo : lo)}`;
    txt = fmt(X[ALU[k]], { d: nameOf(d), a, b, v });
  };
  let next = null;
  if (op === 0x00) { cpu.halted = true; decoded = "HLT"; txt = X.HLT; }
  else if (op === 0x01) { decoded = "NOP"; txt = X.NOP; }
  else if (op >= 0x10 && op <= 0x13) { len = 2; cpu.r[op - 0x10] = a1; decoded = `MOV ${nameOf(op - 0x10)}, ${a1}`; txt = fmt(X.MOV, { d: nameOf(op - 0x10), v: a1 }); }
  else if (op === 0x14) { len = 2; cpu.r[hi] = cpu.r[lo]; decoded = `MOV ${nameOf(hi)}, ${nameOf(lo)}`; txt = fmt(X.MOV, { d: nameOf(hi), v: cpu.r[lo] }); }
  else if (op >= 0x18 && op <= 0x1B) { len = 2; const d = op - 0x18; cpu.r[d] = m[a1]; decoded = `LOAD ${nameOf(d)}, [${hex(a1)}]`; txt = fmt(X.LOAD, { d: nameOf(d), a: hex(a1), v: m[a1] }); }
  else if (op >= 0x1C && op <= 0x1F) { len = 2; const s = op - 0x1C; m[a1] = cpu.r[s]; lastWrite = a1; decoded = `STORE [${hex(a1)}], ${nameOf(s)}`; txt = fmt(X.STORE, { a: hex(a1), v: cpu.r[s] }); }
  else if (op === 0x20) { len = 2; const ad = cpu.r[lo]; cpu.r[hi] = m[ad]; decoded = `LOAD ${nameOf(hi)}, [${nameOf(lo)}]`; txt = fmt(X.LOAD, { d: nameOf(hi), a: hex(ad), v: m[ad] }); }
  else if (op === 0x21) { len = 2; const ad = cpu.r[hi]; m[ad] = cpu.r[lo]; lastWrite = ad; decoded = `STORE [${nameOf(hi)}], ${nameOf(lo)}`; txt = fmt(X.STORE, { a: hex(ad), v: cpu.r[lo] }); }
  else if (op >= 0x30 && op <= 0x35) { len = 2; alu(op - 0x30, hi, cpu.r[lo], false); decoded = `${ALU[op - 0x30]} ${nameOf(hi)}, ${nameOf(lo)}`; }
  else if (op >= 0x40 && op <= 0x45) { len = 3; alu(op - 0x40, a1 & 3, a2, true); }
  else if (op >= 0x50 && op <= 0x5F) {
    const d = op & 3, kind = (op >> 2) & 3, names = ["INC", "DEC", "SHL", "SHR"];
    let v = cpu.r[d];
    if (kind === 0) v = (v + 1) & 255; else if (kind === 1) v = (v - 1) & 255; else if (kind === 2) { cpu.c = v >> 7 & 1; v = (v << 1) & 255; } else { cpu.c = v & 1; v >>= 1; }
    cpu.r[d] = v; setZN(v); decoded = `${names[kind]} ${nameOf(d)}`; txt = fmt(X[names[kind]], { d: nameOf(d), v });
  }
  else if (op >= 0x60 && op <= 0x66) {
    len = 2;
    const nm = Object.keys(JUMPS).find(k => JUMPS[k] === op) || "?";
    decoded = `${nm} ${hex(a1)}`;
    if (op === 0x66) { m[cpu.sp] = (pc + 2) & 255; lastWrite = cpu.sp; cpu.sp = (cpu.sp - 1) & 255; next = a1; txt = fmt(X.CALL, { r: hex((pc + 2) & 255), a: hex(a1) }); }
    else {
      const yes = op === 0x60 || (op === 0x61 && cpu.z) || (op === 0x62 && !cpu.z) || (op === 0x63 && cpu.c) || (op === 0x64 && !cpu.c);
      if (yes) next = a1;
      txt = op === 0x60 ? fmt(X.JMP, { a: hex(a1) }) : fmt(yes ? X.JY : X.JN, { a: hex(a1) });
    }
  }
  else if (op === 0x67) { cpu.sp = (cpu.sp + 1) & 255; next = m[cpu.sp]; decoded = "RET"; txt = fmt(X.RET, { a: hex(next) }); }
  else if (op >= 0x70 && op <= 0x73) { const s = op - 0x70; m[cpu.sp] = cpu.r[s]; lastWrite = cpu.sp; cpu.sp = (cpu.sp - 1) & 255; decoded = `PUSH ${nameOf(s)}`; txt = fmt(X.PUSH, { v: cpu.r[s], s: hex(cpu.sp) }); }
  else if (op >= 0x74 && op <= 0x77) { const d = op - 0x74; cpu.sp = (cpu.sp + 1) & 255; cpu.r[d] = m[cpu.sp]; decoded = `POP ${nameOf(d)}`; txt = fmt(X.POP, { d: nameOf(d), v: cpu.r[d], s: hex(cpu.sp) }); }
  else if (op >= 0x80 && op <= 0x83) { const v = cpu.r[op - 0x80]; cpu.out += v + "\n"; decoded = `OUT ${nameOf(op - 0x80)}`; txt = fmt(X.OUT, { v }); }
  else if (op >= 0x84 && op <= 0x87) { const v = cpu.r[op - 0x84]; const ch = String.fromCharCode(v); cpu.out += ch; decoded = `OUTC ${nameOf(op - 0x84)}`; txt = fmt(X.OUTC, { c: ch }); }
  else { cpu.halted = true; msg("crash", { op: hex(op), a: hex(pc) }, true); info = null; return false; }
  const bytes = []; for (let k = 0; k < len; k++) bytes.push(hex(m[(pc + k) & 255]));
  cpu.pc = next != null ? next : (pc + len) & 255;
  cpu.steps++;
  info = { pc, bytes, decoded, txt };
  return !cpu.halted;
}

/* ---------- rendering ---------- */
function msg(k, v, bad) { const el = $("#msg"); el.textContent = k ? t(k, v) : ""; el.className = "msg" + (bad ? " bad" : ""); }
function renderListing() {
  if (!prog) { $("#listing").innerHTML = ""; return; }
  const lines = $("#src").value.split("\n");
  $("#listing").innerHTML = prog.rows.map(r => `<div class="ln${r.bytes.length ? "" : " empty"}" data-a="${r.bytes.length ? r.addr : ""}"><span class="ad">${r.bytes.length ? hex(r.addr) : ""}</span><span class="by">${r.bytes.slice(0, 6).map(b => hex(b)).join(" ")}${r.bytes.length > 6 ? " …" : ""}</span><span class="sl">${E(lines[r.line - 1] || "")}</span></div>`).join("");
}
function renderCpu() {
  const c = cpu, p = prevRegs || {};
  const reg = (name, v, old, w = 2) => `<div class="reg${old != null && old !== v ? " chg" : ""}"><span>${name}</span><b>${hex(v, w)}</b><small>${v}</small></div>`;
  $("#regs").innerHTML = `<div class="rg">${REGS.map((n, i) => reg(n, c.r[i], p.r && p.r[i])).join("")}${reg("PC", c.pc, p.pc)}${reg("SP", c.sp, p.sp)}</div>
    <div class="fl"><span class="muted small">${E(t("flags"))}</span>${["z", "c", "n"].map(f => `<span class="flag${c[f] ? " on" : ""}${p[f] != null && p[f] !== c[f] ? " chg" : ""}">${f.toUpperCase()}</span>`).join("")}<span class="muted small steps">${E(t("steps"))}: <b>${c.steps}</b></span></div>`;
  $("#phase").innerHTML = info ? `<p><b>${E(t("fetch"))}</b> ${E(t("fetchT", { n: info.bytes.length, a: hex(info.pc), b: info.bytes.join(" ") }))}</p><p><b>${E(t("decode"))}</b> <code>${E(info.decoded)}</code></p><p><b>${E(t("exec"))}</b> ${E(info.txt)}</p>` : `<p class="muted">${E(t("ready"))}</p>`;
  // memory
  const codeEnd = prog ? prog.size : 0;
  let html = '<div class="mh"></div>' + Array.from({ length: 16 }, (_, i) => `<div class="mh">${hex(i, 1)}</div>`).join("");
  for (let r = 0; r < 16; r++) {
    html += `<div class="mh">${hex(r, 1)}0</div>`;
    for (let k = 0; k < 16; k++) {
      const a = r * 16 + k, cls = [a === c.pc ? "m-pc" : "", a === c.sp ? "m-sp" : "", a >= SCREEN ? "m-scr" : "", a < codeEnd ? "m-code" : "", a === lastWrite ? "m-w" : ""].filter(Boolean).join(" ");
      html += `<div class="mc ${cls}" title="${hex(a)} = ${c.mem[a]}">${hex(c.mem[a])}</div>`;
    }
  }
  $("#mem").innerHTML = html;
  // listing highlight
  document.querySelectorAll("#listing .ln.cur").forEach(x => x.classList.remove("cur"));
  const cur = document.querySelector(`#listing .ln[data-a="${c.pc}"]`);
  if (cur) { cur.classList.add("cur"); const L = $("#listing"); if (cur.offsetTop < L.scrollTop || cur.offsetTop > L.scrollTop + L.clientHeight - 30) L.scrollTop = cur.offsetTop - 40; }
  $("#out").textContent = c.out;
  drawScreen();
}
function drawScreen() {
  const cv = $("#screen"), g = cv.getContext("2d"), s = cv.width / 16;
  const light = document.documentElement.dataset.theme === "light";
  g.fillStyle = light ? "#dfe6f1" : "#06101c"; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = light ? "#1d6fd6" : "#46e0a0";
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const b = cpu.mem[SCREEN + y * 2 + (x >> 3)]; if (b >> (7 - (x & 7)) & 1) g.fillRect(x * s + 1, y * s + 1, s - 2, s - 2); }
}
function renderIsa() {
  const th = t("th"), rows = t("isa");
  $("#isa").innerHTML = `<thead><tr>${th.map(x => `<th scope="col">${E(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r, i) => `<tr><td><code>${E(r[0])}</code></td><td>${E(r[1])}</td><td>${ISA_BYTES[i]}</td></tr>`).join("")}</tbody>`;
}

/* ---------- controls ---------- */
const SPEEDS = [1, 3, 8, 20, 60, 300, 60000];
function doAssemble() {
  stopRun();
  const r = assemble($("#src").value);
  if (r.error) { prog = null; resetCpu(); renderListing(); renderCpu(); const [k, x] = r.error.e; msg("err", { l: r.error.line, m: t("e")[k].replace("{x}", x) }, true); return false; }
  prog = r; resetCpu(); renderListing(); renderCpu(); msg("ok", { n: r.size });
  return true;
}
function stopRun() { if (running) { clearInterval(running); running = 0; } $("#run").textContent = t("run"); }
function doStep() {
  if (!prog && !doAssemble()) return;
  if (cpu.halted) return;
  step(); renderCpu();
  if (cpu.halted && info) msg("halted", { n: cpu.steps });
}
function doRun() {
  if (running) { stopRun(); return; }
  if (!prog && !doAssemble()) return;
  if (cpu.halted) { resetCpu(); }
  $("#run").textContent = t("stop");
  const tick = () => {
    const sp = SPEEDS[+$("#speed").value], per = Math.max(1, Math.round(sp / 30));
    for (let i = 0; i < per; i++) {
      if (!step()) { stopRun(); renderCpu(); if (info) msg("halted", { n: cpu.steps }); return; }
      if (cpu.steps >= 100000) { stopRun(); renderCpu(); msg("tooMany", { n: cpu.steps }, true); return; }
    }
    renderCpu();
  };
  const sp = SPEEDS[+$("#speed").value];
  running = setInterval(tick, sp >= 30 ? 33 : 1000 / sp);
}
$("#asm").addEventListener("click", doAssemble);
$("#step").addEventListener("click", doStep);
$("#run").addEventListener("click", doRun);
$("#reset").addEventListener("click", () => { stopRun(); if (prog) { resetCpu(); renderCpu(); msg("ok", { n: prog.size }); } });
$("#speed").addEventListener("input", () => { if (running) { stopRun(); doRun(); } });
$("#src").addEventListener("input", () => { if (prog) { prog = null; stopRun(); } });
$("#src").addEventListener("keydown", e => { if (e.key === "Tab") { e.preventDefault(); const ta = e.target, s = ta.selectionStart; ta.setRangeText("        ", s, ta.selectionEnd, "end"); } });
let exKey = "count";
$("#ex").addEventListener("change", e => { exKey = e.target.value; $("#src").value = EX[exKey][KIT.lang] || EX[exKey].sv; doAssemble(); });
new MutationObserver(() => cpu && drawScreen()).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

KIT.i18n(D, lang => {
  const ex = t("ex"); $("#ex").innerHTML = Object.keys(EX).map(k => `<option value="${k}">${E(ex[k])}</option>`).join(""); $("#ex").value = exKey;
  const isExample = Object.values(EX).some(x => x.sv === $("#src").value || x.en === $("#src").value);
  if (!$("#src").value || isExample) { $("#src").value = EX[exKey][lang] || EX[exKey].sv; doAssemble(); }
  else { renderCpu(); }
  renderIsa(); $("#run").textContent = t(running ? "stop" : "run");
});
if (!cpu) { $("#src").value = EX.count[KIT.lang] || EX.count.sv; doAssemble(); }
