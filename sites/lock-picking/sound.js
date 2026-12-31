// One short click made on the spot, for when the lock opens. Nothing is loaded.
const PARTS = Object.freeze([[2400, 0.03, 0.35], [1100, 0.07, 0.28]]); // pitch in Hz, length in seconds, strength
/** Puts the click into an audio context, from now on. */
export function sing(audio) {
  const at = audio.currentTime;
  for (const [pitch, length, strength] of PARTS) {
    const tone = audio.createOscillator();
    const level = audio.createGain();
    tone.type = "triangle";
    tone.frequency.setValueAtTime(pitch, at);
    tone.frequency.exponentialRampToValueAtTime(pitch * 0.5, at + length);
    level.gain.setValueAtTime(strength, at);
    level.gain.exponentialRampToValueAtTime(0.001, at + length);
    tone.connect(level).connect(audio.destination);
    tone.start(at);
    tone.stop(at + length + 0.02);
  }
}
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
    click() {
      if (audio?.state === "running") sing(audio);
    },
  };
}
