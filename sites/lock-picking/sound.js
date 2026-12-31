// Short clicks made on the spot. Nothing is loaded, and nothing sounds before the first press.
const KINDS = Object.freeze({
  set: [[1900, 0.035, 0.5], [900, 0.05, 0.25]], tick: [[2600, 0.015, 0.2]], hang: [[420, 0.09, 0.5]], jam: [[150, 0.12, 0.6]],
  drop: [[700, 0.03, 0.18]], open: [[500, 0.06, 0.6], [1500, 0.16, 0.4, 0.07], [320, 0.12, 0.5, 0.12]],
});
export function makeSound() {
  let audio = null;
  return {
    /** Browsers only allow sound after something the visitor does. */
    wake() {
      try {
        audio ??= new AudioContext();
        if (audio.state === "suspended") audio.resume().catch(() => {});
      } catch {
        audio = null; // no sound here; everything is also shown
      }
    },
    play(kind) {
      if (audio?.state !== "running") return;
      for (const [pitch, length, strength, wait = 0] of KINDS[kind] ?? []) {
        const at = audio.currentTime + wait;
        const tone = audio.createOscillator();
        const level = audio.createGain();
        tone.type = "triangle";
        tone.frequency.setValueAtTime(pitch, at);
        tone.frequency.exponentialRampToValueAtTime(pitch * 0.5, at + length);
        level.gain.setValueAtTime(strength * 0.35, at);
        level.gain.exponentialRampToValueAtTime(0.001, at + length);
        tone.connect(level).connect(audio.destination);
        tone.start(at);
        tone.stop(at + length + 0.02);
      }
    },
  };
}
