// All sound is synthesized with WebAudio: no audio files, nothing fetched.
// Wind blows through the whole game, the fire crackles when you are near it,
// and every action has its own short sound. AudioContext is created on the
// first user gesture (the browser requires it) and stays muted until then.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let wind = null;
  let windGain = null;
  let windFilter = null;
  let padOsc = null;
  let padGain = null;
  let crackleTimer = null;
  let lastCrackle = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
      startWind();
      return true;
    } catch {
      return false;
    }
  }

  function noiseBuffer(seconds) {
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function startWind() {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(4);
    src.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 320;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0.05;
    src.connect(windFilter).connect(windGain).connect(master);
    src.start();
    wind = src;
    // A slow swell so the wind breathes instead of sitting flat.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain).connect(windGain.gain);
    lfo.start();
  }

  function tone(freq, dur, type, vol, slideTo, delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, vol, filterFreq, type = 'bandpass', delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(dur + 0.05);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  function startPad() {
    if (!ctx || padOsc) return;
    padOsc = ctx.createOscillator();
    padOsc.type = 'sine';
    padOsc.frequency.value = 55;
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = 82.4;
    padGain = ctx.createGain();
    padGain.gain.value = 0;
    padGain.gain.linearRampToValueAtTime(0.035, ctx.currentTime + 2);
    padOsc.connect(padGain);
    osc2.connect(padGain);
    padGain.connect(master);
    padOsc.start();
    osc2.start();
    padOsc._second = osc2;
  }

  function stopPad() {
    if (!padOsc) return;
    const g = padGain;
    const o1 = padOsc;
    const o2 = padOsc._second;
    g.gain.linearRampToValueAtTime(0, ctx.currentTime + 1);
    setTimeout(() => { try { o1.stop(); o2.stop(); } catch { /* already stopped */ } }, 1100);
    padOsc = null;
    padGain = null;
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.9;
      return muted;
    },
    get muted() { return muted; },

    /** Called every frame with the world state: wind strength, fire nearness, night. */
    ambience({ storm, nearFire, night, now }) {
      if (!ctx) return;
      if (windGain) windGain.gain.value = 0.05 + (storm ? 0.09 : 0) + (night ? 0.02 : 0);
      if (windFilter) windFilter.frequency.value = storm ? 640 : 320;
      if (night) startPad();
      else stopPad();
      // Fire crackle: a soft random pop every now and then when close.
      if (nearFire && now - lastCrackle > 0.12 + Math.random() * 0.3) {
        lastCrackle = now;
        noiseBurst(0.05, 0.05 + Math.random() * 0.08, 1400 + Math.random() * 2200);
      }
      void crackleTimer;
    },

    swing() { noiseBurst(0.14, 0.16, 900, 'bandpass'); },
    chop() { noiseBurst(0.08, 0.3, 700, 'lowpass'); tone(140, 0.09, 'triangle', 0.2, 70); },
    chopDone() { noiseBurst(0.12, 0.25, 500, 'lowpass'); tone(220, 0.12, 'triangle', 0.18, 110); tone(330, 0.1, 'sine', 0.12, 0, 0.05); },
    hitFlesh() { noiseBurst(0.1, 0.28, 400, 'lowpass'); tone(180, 0.12, 'sawtooth', 0.12, 90); },
    hurt() { tone(220, 0.18, 'sawtooth', 0.2, 110); noiseBurst(0.12, 0.18, 300, 'lowpass'); },
    pickup() { tone(660, 0.09, 'sine', 0.16); tone(990, 0.12, 'sine', 0.14, 0, 0.07); },
    eat() { tone(300, 0.08, 'triangle', 0.16, 240); tone(260, 0.08, 'triangle', 0.14, 200, 0.09); },
    cook() { noiseBurst(0.3, 0.12, 2400, 'highpass'); tone(520, 0.15, 'sine', 0.12, 780); },
    feed() { noiseBurst(0.25, 0.2, 900, 'bandpass'); tone(180, 0.2, 'triangle', 0.12, 320); },
    upgrade() { tone(392, 0.12, 'triangle', 0.16); tone(523, 0.12, 'triangle', 0.16, 0, 0.1); tone(659, 0.2, 'triangle', 0.16, 0, 0.2); },
    denied() { tone(160, 0.12, 'square', 0.1, 120); },
    howl() {
      // A wolf's howl: a sine that rises, wavers and falls away.
      if (!ctx) return;
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, t0);
      osc.frequency.linearRampToValueAtTime(640, t0 + 0.5);
      osc.frequency.linearRampToValueAtTime(520, t0 + 1.4);
      const vib = ctx.createOscillator();
      vib.frequency.value = 5.5;
      const vibGain = ctx.createGain();
      vibGain.gain.value = 14;
      vib.connect(vibGain).connect(osc.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.12, t0 + 0.3);
      g.gain.linearRampToValueAtTime(0.0001, t0 + 1.6);
      osc.connect(g).connect(master);
      osc.start(t0);
      vib.start(t0);
      osc.stop(t0 + 1.7);
      vib.stop(t0 + 1.7);
    },
    dayChime() { tone(523, 0.4, 'sine', 0.14); tone(659, 0.4, 'sine', 0.12, 0, 0.12); tone(784, 0.6, 'sine', 0.12, 0, 0.24); },
    nightDrone() { tone(110, 1.2, 'sine', 0.16, 82); tone(165, 1.2, 'sine', 0.08, 123); },
    gameOver() {
      tone(392, 0.5, 'triangle', 0.16, 370);
      tone(311, 0.7, 'triangle', 0.16, 294, 0.4);
      tone(233, 1.4, 'triangle', 0.18, 220, 0.9);
    },
    click() { tone(700, 0.05, 'sine', 0.12); },
  };
}
