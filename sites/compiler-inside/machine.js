// The machine: reads one instruction at a time from the bytes. It knows nothing about the text or the tree.
import { NAMES, OP_SIGN, OPS, reckon } from "./compiler.js?v=b046eee09f";

export const DEEP = 120; // calls inside calls
export const LINES = 200; // of output
export function makeMachine({ bytes, texts }) {
  const m = { at: 0, stack: [], frames: [{ back: null, start: 0, slots: [] }], out: [], steps: 0, over: null, last: null, deepest: 1, jumps: 0 };
  const { stack } = m;
  m.step = () => {
    if (m.over) return false;
    const start = m.at;
    const op = NAMES[bytes[start]];
    const word = (n) => bytes.slice(start + 1, start + 1 + n).reduce((s, b) => (s << 8) | b, 0);
    m.last = start;
    m.at = start + 1 + (OPS[op]?.size ?? 0);
    m.steps += 1;
    const frame = m.frames.at(-1);
    const stop = (why) => {
      m.over = why;
      if (why !== "done") m.at = start;
    };
    switch (op) {
      case "HALT": stop("done"); break;
      case "PUSH": stack.push(word(4)); break;
      case "LOAD": stack.push(frame.slots[word(1)]); break;
      case "STORE": frame.slots[word(1)] = stack.pop(); break;
      case "POP": stack.pop(); break;
      case "NOT": stack.push(stack.pop() ? 0 : 1); break;
      case "NEG": stack.push(-stack.pop() | 0); break;
      case "JMP":
        if (word(2) < start) m.jumps += 1;
        m.at = word(2);
        break;
      case "JZ": if (!stack.pop()) m.at = word(2); break;
      case "PRINT":
      case "SAY":
        m.out.push(op === "SAY" ? texts[word(1)] : String(stack.pop()));
        if (m.out.length >= LINES) stop("lines");
        break;
      case "CALL":
        if (m.frames.length >= DEEP) stop("deep");
        else m.frames.push({ back: m.at, start: word(2), slots: [] });
        m.deepest = Math.max(m.deepest, m.frames.length);
        if (!m.over) m.at = word(2);
        break;
      case "ENTER": {
        const [args, all] = [bytes[start + 1], bytes[start + 2]];
        const given = args ? stack.splice(-args) : [];
        frame.slots = [...given, ...new Array(all - args).fill(0)];
        break;
      }
      case "RET": m.at = m.frames.pop().back; break;
      default: {
        const b = stack.pop();
        const a = stack.pop();
        const answer = reckon(OP_SIGN[op], a, b);
        if (answer === null) {
          stack.push(a, b);
          stop("zero");
        } else stack.push(answer);
      }
    }
    return !m.over;
  };
  return m;
}
/** Runs to the end, or until the limit. */
export function finish(code, most = 200000) {
  const m = makeMachine(code);
  while (m.steps < most && m.step());
  return m;
}
