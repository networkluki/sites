// Optional ambient hum made with the Web Audio API. Nothing is created until
// the user switches the sound on, so the page never plays audio by itself.

const LEVEL = 0.05;

export function createHum() {
  let ctx = null;
  let master = null;
  let on = false;

  function build() {
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) throw new Error("Web Audio is not available in this browser.");
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    // Low electrical drone: a buzzy sawtooth softened by a low-pass filter.
    const drone = ctx.createOscillator();
    drone.type = "sawtooth";
    drone.frequency.value = 120;
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = "lowpass";
    droneFilter.frequency.value = 420;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.55;
    drone.connect(droneFilter).connect(droneGain).connect(master);

    const overtone = ctx.createOscillator();
    overtone.type = "sine";
    overtone.frequency.value = 240;
    const overtoneGain = ctx.createGain();
    overtoneGain.gain.value = 0.18;
    overtone.connect(overtoneGain).connect(master);

    // Faint high hiss, like a tired ballast.
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) samples[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 5200;
    band.Q.value = 0.8;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.05;
    noise.connect(band).connect(noiseGain).connect(master);

    // Slow swell so the hum is not perfectly static.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.15;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.12;
    lfo.connect(lfoGain).connect(droneGain.gain);

    for (const node of [drone, overtone, noise, lfo]) node.start();
  }

  async function setOn(value) {
    on = Boolean(value);
    if (on && !ctx) build();
    if (!ctx) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(on ? LEVEL : 0, now, 0.15);
    if (on) {
      await ctx.resume();
    } else {
      // Let the fade finish, then stop processing audio entirely.
      setTimeout(() => {
        if (!on) ctx.suspend().catch(() => {});
      }, 800);
    }
  }

  // Pausing the page silences the hum without forgetting the setting.
  async function setPaused(paused) {
    if (!ctx) return;
    if (paused || !on) await ctx.suspend();
    else await ctx.resume();
  }

  return { setOn, setPaused, isOn: () => on };
}
