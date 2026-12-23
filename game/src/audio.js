// Synthesized WebAudio sound: engine hum, pickup chimes, boost whoosh, countdown beeps,
// a finish fanfare and a gentle pentatonic market melody. No audio files, no network.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let melodyTimer = 0;
  let melodyStep = 0;
  let muted = false;

  const MELODY = [523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33,
    523.25, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25, 587.33];

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);
    // Engine: a sawtooth through a low-pass, pitch follows the player's speed.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 70;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(master);
    engineOsc.start();
    return true;
  }

  function tone(freq, dur, type = 'sine', vol = 0.22, when = 0, slideTo = null) {
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol = 0.2, freq = 900, when = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(master);
    src.start(t0);
  }

  return {
    /** Call from any user gesture; safe to call repeatedly. */
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.55;
      return muted;
    },
    /** Per-frame: engine pitch/volume and the background melody scheduler. */
    update(dt, speedRatio, racing) {
      if (!ctx) return;
      const target = racing ? 0.045 + speedRatio * 0.05 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(64 + speedRatio * 210, ctx.currentTime, 0.05);
      engineFilter.frequency.setTargetAtTime(380 + speedRatio * 900, ctx.currentTime, 0.05);
      if (racing && !muted) {
        melodyTimer -= dt;
        if (melodyTimer <= 0) {
          melodyTimer = 0.34;
          const note = MELODY[melodyStep % MELODY.length];
          melodyStep += 1;
          tone(note, 0.5, 'triangle', 0.055);
          if (melodyStep % 4 === 0) tone(note / 2, 0.9, 'sine', 0.05);
        }
      }
    },
    countBeep() { tone(440, 0.16, 'square', 0.14); },
    goBeep() { tone(880, 0.42, 'square', 0.18); tone(1318, 0.42, 'triangle', 0.12, 0.02); },
    pickup() { tone(784, 0.12, 'triangle', 0.2); tone(1046, 0.16, 'triangle', 0.2, 0.08); tone(1568, 0.22, 'sine', 0.16, 0.16); },
    boost() { noise(0.55, 0.22, 1400); tone(320, 0.5, 'sawtooth', 0.07, 0, 920); },
    pad() { tone(660, 0.2, 'triangle', 0.16, 0, 1180); },
    shield() { tone(520, 0.3, 'sine', 0.16, 0, 780); },
    drop() { tone(300, 0.14, 'square', 0.1, 0, 180); },
    spin() { tone(700, 0.5, 'square', 0.13, 0, 160); noise(0.3, 0.16, 500); },
    syrup() { tone(240, 0.4, 'sine', 0.18, 0, 110); },
    bump() { noise(0.12, 0.2, 240); tone(90, 0.14, 'sine', 0.22, 0, 55); },
    scrape() { noise(0.16, 0.1, 2600); },
    blocked() { tone(980, 0.18, 'triangle', 0.16, 0, 1240); },
    lap() { tone(659, 0.16, 'triangle', 0.18); tone(988, 0.26, 'triangle', 0.18, 0.12); },
    finish(win) {
      const notes = win ? [523, 659, 784, 1046, 784, 1046, 1318] : [392, 440, 523, 659];
      notes.forEach((n, i) => tone(n, 0.42, 'triangle', 0.2, i * 0.16));
      if (win) noise(0.8, 0.08, 3200, 0.2);
    },
  };
}
