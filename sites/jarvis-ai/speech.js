// Voice in and voice out, with what the browser already has. Both are off until the person asks for them.
import { afterName } from "./words.js?v=ec0497fc50";

const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
export const canListen = Boolean(Recognition);
export const canSpeak = "speechSynthesis" in window;

let ear = null;
/** Listens to one sentence. on: { text, error, end }. */
export function listen(locale, on) {
  stopListening();
  const mine = new Recognition();
  ear = mine;
  Object.assign(mine, { lang: locale, interimResults: false, maxAlternatives: 1 });
  mine.onresult = (e) => {
    const heard = e.results[0]?.[0]?.transcript?.trim();
    if (heard) on.text(heard);
  };
  mine.onerror = (e) => e.error !== "aborted" && on.error(e.error);
  mine.onend = () => {
    if (ear !== mine) return;
    ear = null;
    on.end();
  };
  try {
    mine.start();
  } catch {
    ear = null;
    on.error("other");
    on.end();
  }
}
export function stopListening() {
  const mine = ear;
  mine?.abort();
}

let always = null; // the running "listen for Jarvis", if any
/** Listens until stopAlways(), and passes on only what follows the name. on: { text, stopped }. */
export function listenAlways(locale, on) {
  stopAlways();
  stopListening();
  const mine = { quick: 0, ear: null };
  always = mine;
  const start = () => {
    if (always !== mine) return;
    const began = Date.now();
    const r = new Recognition();
    mine.ear = r;
    Object.assign(r, { lang: locale, continuous: true, interimResults: false, maxAlternatives: 1 });
    r.onresult = (e) => {
      if (always !== mine || (canSpeak && speechSynthesis.speaking)) return; // it must not answer itself
      for (let i = e.resultIndex ?? 0; i < e.results.length; i += 1) {
        const order = e.results[i].isFinal === false ? null : afterName(e.results[i][0]?.transcript ?? "");
        if (order !== null) on.text(order || "Jarvis");
      }
    };
    r.onerror = (e) => {
      if (["not-allowed", "service-not-allowed", "audio-capture", "network"].includes(e.error)) mine.failed = e.error;
    };
    r.onend = () => {
      if (always !== mine) return;
      mine.quick = Date.now() - began < 1000 ? mine.quick + 1 : 0; // browsers end after a silence; that is fine
      if (mine.failed || mine.quick > 4) {
        always = null;
        on.stopped(mine.failed);
      } else setTimeout(start, 300);
    };
    try {
      r.start();
    } catch {
      always = null;
      on.stopped("other");
    }
  };
  start();
}
export function stopAlways() {
  const mine = always;
  always = null;
  mine?.ear?.abort();
}

export function speak(text, locale, end, rate = 1) {
  hush();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = locale;
  u.rate = rate;
  const voice = speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-").toLowerCase().startsWith(locale.slice(0, 2)));
  if (voice) u.voice = voice;
  u.onend = end;
  u.onerror = end;
  speechSynthesis.speak(u);
}
export const hush = () => canSpeak && speechSynthesis.cancel();

let sound = null;
/** Two short tones. The browser only allows sound after a click, so wake() is called from one. */
export function wake() {
  sound ??= new AudioContext();
  sound.resume().catch(() => {}); // still not allowed: the timer is then only shown
}
export function beep() {
  if (sound?.state !== "running") return;
  for (const [at, hz] of [[0, 880], [0.25, 1175]]) {
    const [tone, volume] = [sound.createOscillator(), sound.createGain()];
    tone.frequency.value = hz;
    const t = sound.currentTime + at;
    volume.gain.setValueAtTime(0.0001, t);
    volume.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    tone.connect(volume).connect(sound.destination);
    tone.start(t);
    tone.stop(t + 0.22);
  }
}
