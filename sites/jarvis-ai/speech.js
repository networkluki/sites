// Voice in and voice out, with what the browser already has. Both are off until the person asks for them.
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

export function speak(text, locale, end) {
  hush();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = locale;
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
