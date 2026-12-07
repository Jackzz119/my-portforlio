// WebAudio score, all synthesised: underwater ambience + a slow pad, and one motif per biome
// whose level follows how close you are. Nothing is created until the visitor turns sound on.
const SCALE = [0, 2, 3, 5, 7, 9, 10]; // D dorian
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const deg = (root, d) => root + SCALE[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
const CHORDS = [[50, 57, 60, 64, 69], [46, 53, 57, 62, 65], [53, 57, 60, 64, 67], [48, 55, 59, 62, 67]]; // Dm9 Bbmaj7 F C

export function createAudio() {
  let ctx = null, master, music, sfx, lowpass, reverb, started = false, muted = true;
  const voices = [];
  let step = 0, nextTime = 0, timer = 0, chordIx = 0, nextChord = 0;
  const pads = [];
  const levels = new Float32Array(6);
  const BPM = 84, SIX = 60 / BPM / 4;

  function impulse(seconds = 3.5) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    return buf;
  }
  function noiseBuffer(seconds = 2, brown = true) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return buf;
  }

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3;
    master.connect(comp).connect(ctx.destination);
    lowpass = ctx.createBiquadFilter(); lowpass.type = 'lowpass'; lowpass.frequency.value = 2400; lowpass.Q.value = 0.4;
    lowpass.connect(master);
    reverb = ctx.createConvolver(); reverb.buffer = impulse();
    const wet = ctx.createGain(); wet.gain.value = 0.55;
    reverb.connect(wet).connect(lowpass);
    music = ctx.createGain(); music.gain.value = 0.9;
    music.connect(lowpass); music.connect(reverb);
    sfx = ctx.createGain(); sfx.gain.value = 0.8;
    sfx.connect(master); sfx.connect(reverb);

    // underwater ambience: brown noise through a breathing lowpass + a low drone
    const amb = ctx.createBufferSource(); amb.buffer = noiseBuffer(4); amb.loop = true;
    const af = ctx.createBiquadFilter(); af.type = 'lowpass'; af.frequency.value = 320;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoG = ctx.createGain(); lfoG.gain.value = 140;
    lfo.connect(lfoG).connect(af.frequency); lfo.start();
    const ag = ctx.createGain(); ag.gain.value = 0.22;
    amb.connect(af).connect(ag).connect(master); amb.start();
    const drone = ctx.createOscillator(); drone.type = 'sine'; drone.frequency.value = midi(38);
    const dg = ctx.createGain(); dg.gain.value = 0.06;
    drone.connect(dg).connect(lowpass); drone.start();

    // pad: five detuned triangle pairs, slow chord changes
    const padBus = ctx.createGain(); padBus.gain.value = 0.05;
    const pf = ctx.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 900;
    padBus.connect(pf).connect(music);
    for (let i = 0; i < 5; i++) {
      const g = ctx.createGain(); g.gain.value = 0.2; g.connect(padBus);
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
      o1.type = o2.type = 'triangle'; o2.detune.value = 7;
      o1.connect(g); o2.connect(g); o1.start(); o2.start();
      pads.push([o1, o2]);
    }
    setChord(0, ctx.currentTime);

    // one bus per biome motif
    for (let i = 0; i < 6; i++) {
      const g = ctx.createGain(); g.gain.value = 0;
      const pan = ctx.createStereoPanner();
      g.connect(pan).connect(music);
      voices.push({ gain: g, pan });
    }
    nextTime = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 25);
  }

  function setChord(ix, t) {
    CHORDS[ix].forEach((n, i) => {
      pads[i][0].frequency.setTargetAtTime(midi(n), t, 1.2);
      pads[i][1].frequency.setTargetAtTime(midi(n), t, 1.2);
    });
  }

  // ---- tiny instruments ----
  function env(node, t, a, peak, dec) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.linearRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  function tone(dest, t, f, { type = 'sine', a = 0.005, peak = 0.3, dec = 0.6, detune = 0, glide = 0 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    if (glide) o.frequency.exponentialRampToValueAtTime(f * glide, t + a + dec);
    env(g, t, a, peak, dec);
    o.connect(g).connect(dest); o.start(t); o.stop(t + a + dec + 0.05);
  }
  function fm(dest, t, f, { ratio = 2, index = 2, peak = 0.25, dec = 1.2 } = {}) {
    const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    c.frequency.value = f; m.frequency.value = f * ratio;
    mg.gain.setValueAtTime(f * index, t); mg.gain.exponentialRampToValueAtTime(f * 0.1 + 0.01, t + dec);
    m.connect(mg).connect(c.frequency);
    env(g, t, 0.004, peak, dec);
    c.connect(g).connect(dest); c.start(t); m.start(t); c.stop(t + dec + 0.1); m.stop(t + dec + 0.1);
  }

  // Motifs: Sugar Spire music box · Night Shift lo-fi keys · Platform sonar + whale ·
  // Ops status blips · Orbital glass bells · Lab bubbly plucks.
  const MOTIFS = [
    (t, s, dst) => { if (s % 2 === 0) { const d = [0, 2, 4, 7, 9, 7, 4, 2][(s / 2) % 8]; tone(dst, t, midi(deg(74, d)), { type: 'sine', peak: 0.16, dec: 0.9 }); tone(dst, t, midi(deg(74, d)) * 4, { peak: 0.03, dec: 0.3 }); } },
    (t, s, dst) => { const sw = s % 2 ? SIX * 0.33 : 0; if (s % 8 === 2 || s % 8 === 7) { for (const n of CHORDS[chordIx].slice(1, 4)) fm(dst, t + sw, midi(n + 12), { ratio: 1, index: 1.2, peak: 0.06, dec: 0.9 }); } if (s % 16 === 0) tone(dst, t, midi(CHORDS[chordIx][0] - 12), { type: 'triangle', peak: 0.18, dec: 1.2 }); },
    (t, s, dst) => { if (s % 32 === 0) tone(dst, t, midi(81), { peak: 0.2, dec: 2.8, glide: 0.5 }); if (s % 64 === 16) tone(dst, t, midi(45), { type: 'sawtooth', a: 1.2, peak: 0.05, dec: 3.5, glide: 1.5 }); },
    (t, s, dst) => { if ([0, 3, 6, 10, 12].includes(s % 16) && Math.random() < 0.8) tone(dst, t, midi(deg(86, [0, 4, 2, 5, 3][s % 5])), { type: 'square', peak: 0.035, dec: 0.08 }); },
    (t, s, dst) => { if (s % 6 === 0 && Math.random() < 0.7) fm(dst, t, midi(deg(79, Math.floor(Math.random() * 7))), { ratio: 3.5, index: 3, peak: 0.08, dec: 2.4 }); },
    (t, s, dst) => { if (s % 4 === 0 || (s % 8 === 3 && Math.random() < 0.6)) tone(dst, t, midi(deg(62, [0, 3, 4, 7][Math.floor(Math.random() * 4)])), { type: 'triangle', peak: 0.12, dec: 0.25, glide: 1.9 }); if (s % 16 === 8) tone(dst, t, midi(38), { peak: 0.2, dec: 0.5 }); },
  ];

  function schedule() {
    if (!ctx || muted) return;
    while (nextTime < ctx.currentTime + 0.12) {
      if (nextTime >= nextChord) { chordIx = (chordIx + 1) % CHORDS.length; setChord(chordIx, nextTime); nextChord = nextTime + SIX * 32; }
      for (let i = 0; i < 6; i++) if (levels[i] > 0.02) MOTIFS[i](nextTime, step, voices[i].gain);
      step++;
      nextTime += SIX;
    }
  }

  return {
    get enabled() { return started && !muted; },
    get state() { return ctx ? ctx.state : 'none'; },
    get levels() { return Array.from(levels, (v) => Math.round(v * 100) / 100); },
    async toggle() {
      if (!ctx) build();
      started = true;
      muted = !muted;
      if (!muted && ctx.state !== 'running') await ctx.resume();
      master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.4);
      return !muted;
    },
    // distances: metres from the player to each biome; depth: player y; underwater: 0..1
    update(distances, wake, pan, underwater) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      for (let i = 0; i < 6; i++) {
        const near = Math.max(0, 1 - distances[i] / 60);
        levels[i] = near * near * (0.45 + 0.55 * wake[i]);
        voices[i].gain.gain.setTargetAtTime(levels[i] * 1.3, t, 0.3);
        voices[i].pan.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, pan[i])), t, 0.3);
      }
      lowpass.frequency.setTargetAtTime(underwater > 0.5 ? 2200 : 9000, t, 0.4);
    },
    sfx(kind) {
      if (!ctx || muted) return;
      const t = ctx.currentTime + 0.01;
      if (kind === 'dash') {
        const src = ctx.createBufferSource(); src.buffer = noiseBuffer(0.6, false);
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
        f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1800, t + 0.35);
        const g = ctx.createGain(); env(g, t, 0.03, 0.25, 0.45);
        src.connect(f).connect(g).connect(sfx); src.start(t);
      } else if (kind === 'wake') {
        [0, 4, 7, 11].forEach((d, i) => fm(sfx, t + i * 0.09, midi(deg(74, d)), { ratio: 3, index: 1.5, peak: 0.07, dec: 1.6 }));
      } else if (kind === 'open') {
        tone(sfx, t, 380, { peak: 0.14, dec: 0.25, glide: 2.2 });
      } else if (kind === 'close') {
        tone(sfx, t, 700, { peak: 0.1, dec: 0.2, glide: 0.45 });
      } else if (kind === 'discover') {
        [0, 2, 4, 7, 9].forEach((d, i) => tone(sfx, t + i * 0.07, midi(deg(81, d)), { peak: 0.08, dec: 0.7 }));
      } else if (kind === 'splash') {
        const src = ctx.createBufferSource(); src.buffer = noiseBuffer(1.5, false);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass';
        f.frequency.setValueAtTime(5000, t); f.frequency.exponentialRampToValueAtTime(300, t + 1.2);
        const g = ctx.createGain(); env(g, t, 0.01, 0.35, 1.3);
        src.connect(f).connect(g).connect(sfx); src.start(t);
      }
    },
    dispose() { clearInterval(timer); ctx?.close(); },
  };
}
