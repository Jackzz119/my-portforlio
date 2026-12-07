// Procedural music, one generative piece per hall (WebAudio only, nothing recorded).
// Silent until the visitor turns sound on; the AudioContext is created on that click.
// Each hall has its own bus; buses cross-fade by distance as you walk the ring.
import { stations, zoneWeights } from './layout.js';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const SC = { lyd: [0, 2, 4, 6, 7, 9, 11], maj: [0, 2, 4, 5, 7, 9, 11], pent: [0, 2, 4, 7, 9], dor: [0, 2, 3, 5, 7, 9, 10], min: [0, 2, 3, 5, 7, 8, 10], mix: [0, 2, 4, 5, 7, 9, 10] };
const deg = (root, sc, d) => root + sc[((d % sc.length) + sc.length) % sc.length] + 12 * Math.floor(d / sc.length);
const rnd = (() => { let a = 12345; return () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296); })();

function env(g, t, a, peak, d) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}
function osc(ctx, type, f, t, stop) { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(stop); return o; }

function makeInstruments(ctx, noise) {
  return {
    bell(out, t, f, v, d = 1.8) {
      for (const [m, a, k] of [[1, 1, 1], [2.76, 0.32, 0.42], [5.4, 0.1, 0.2]]) {
        const g = ctx.createGain(); env(g, t, 0.004, v * a, d * k);
        osc(ctx, 'sine', f * m, t, t + d * k + 0.1).connect(g).connect(out);
      }
    },
    marimba(out, t, f, v, d = 0.7) {
      const g = ctx.createGain(); env(g, t, 0.003, v, d); osc(ctx, 'sine', f, t, t + d + 0.1).connect(g).connect(out);
      const g2 = ctx.createGain(); env(g2, t, 0.002, v * 0.25, d * 0.18); osc(ctx, 'sine', f * 4, t, t + d * 0.2 + 0.1).connect(g2).connect(out);
    },
    pluck(out, t, f, v, d = 0.45, type = 'triangle', cut = 2600) {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
      lp.frequency.setValueAtTime(cut, t); lp.frequency.exponentialRampToValueAtTime(Math.max(200, cut * 0.15), t + d);
      const g = ctx.createGain(); env(g, t, 0.004, v, d);
      osc(ctx, type, f, t, t + d + 0.1).connect(lp).connect(g).connect(out);
    },
    epiano(out, t, f, v, d = 1.6) {
      const car = osc(ctx, 'sine', f, t, t + d + 0.2);
      const mod = osc(ctx, 'sine', f, t, t + d + 0.2);
      const mg = ctx.createGain(); mg.gain.setValueAtTime(f * 1.6, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + d * 0.6);
      mod.connect(mg).connect(car.frequency);
      const g = ctx.createGain(); env(g, t, 0.006, v, d); car.connect(g).connect(out);
    },
    pad(out, t, f, v, d = 4) {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + d * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + d);
      for (const c of [-7, 7]) { const o = osc(ctx, 'sawtooth', f, t, t + d + 0.1); o.detune.value = c; o.connect(lp); }
      lp.connect(g).connect(out);
    },
    sine(out, t, f, v, d = 3, a = 0.8) {
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      osc(ctx, 'sine', f, t, t + d + 0.1).connect(g).connect(out);
    },
    bass(out, t, f, v, d = 0.5) {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      const g = ctx.createGain(); env(g, t, 0.01, v, d);
      osc(ctx, 'triangle', f, t, t + d + 0.1).connect(lp).connect(g).connect(out);
    },
    kick(out, t, v) {
      const o = osc(ctx, 'sine', 140, t, t + 0.4); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      const g = ctx.createGain(); env(g, t, 0.002, v, 0.32); o.connect(g).connect(out);
    },
    noiseHit(out, t, v, d = 0.05, hp = 7000, type = 'highpass') {
      const s = ctx.createBufferSource(); s.buffer = noise; s.playbackRate.value = 0.8 + rnd() * 0.4;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hp;
      const g = ctx.createGain(); env(g, t, 0.002, v, d);
      s.connect(f).connect(g).connect(out); s.start(t, rnd() * 1.5); s.stop(t + d + 0.05);
    },
    ping(out, t, f, v) {
      const o = osc(ctx, 'sine', f, t, t + 1.6); o.frequency.exponentialRampToValueAtTime(f * 0.94, t + 1.4);
      const g = ctx.createGain(); env(g, t, 0.003, v, 1.4); o.connect(g).connect(out);
    },
  };
}

// --- the pieces -----------------------------------------------------------------------
// play(step, time, out, I) — one step on the piece's own grid
const PIECES = [
  { name: 'lobby · lydian welcome', bpm: 60, sub: 2, gain: 0.8, verb: 0.55, play(s, t, o, I) {
    const root = 53; // F3
    if (s % 16 === 0) { const c = (s / 16) % 2 ? [2, 4, 6, 8] : [0, 2, 4, 6]; c.forEach((d) => I.pad(o, t, mtof(deg(root, SC.lyd, d)), 0.05, 8.5)); }
    if (rnd() < 0.3) I.bell(o, t, mtof(deg(root + 24, SC.lyd, Math.floor(rnd() * 8))), 0.07, 2.4);
  } },
  { name: 'sugar spire · music-box waltz', bpm: 92, sub: 2, gain: 0.9, verb: 0.35, play(s, t, o, I) {
    const root = 60, bar = Math.floor(s / 6) % 4, b = s % 6;
    const motif = [[4, -1, 2, -1, 0, 2], [5, -1, 4, 2, -1, 1], [4, 6, 5, 4, 2, -1], [1, 2, 4, -1, 0, -1]][bar];
    if (motif[b] >= 0) I.bell(o, t, mtof(deg(root + 12, SC.pent, motif[b] + (s % 48 > 23 ? 2 : 0))), 0.11, 1.6);
    if (b === 0) I.pluck(o, t, mtof(deg(root - 12, SC.maj, [0, 3, 5, 4][bar])), 0.12, 0.9, 'sine', 900);
    if (b === 2 || b === 4) I.marimba(o, t, mtof(deg(root, SC.maj, [2, 5, 7, 6][bar])), 0.035, 0.4);
  } },
  { name: 'night shift · rainy lo-fi', bpm: 72, sub: 4, gain: 0.85, verb: 0.3, bed: 'rain', play(s, t, o, I) {
    const root = 50, b = s % 16, bar = Math.floor(s / 16) % 4;
    const chords = [[0, 2, 4, 6, 8], [3, 5, 7, 9, 11], [-1, 1, 3, 5, 7], [4, 6, 8, 10]];
    const sw = b % 2 ? 0.045 : 0; // swing
    if (b === 0 || b === 10) chords[bar].forEach((d, i) => I.epiano(o, t + i * 0.012, mtof(deg(root + 12, SC.dor, d)), 0.035, 2.2));
    if (b === 0 || b === 9) I.kick(o, t, 0.35);
    if (b === 4 || b === 12) I.noiseHit(o, t, 0.08, 0.16, 1800, 'bandpass');
    if (b % 2 === 0 || rnd() < 0.3) I.noiseHit(o, t + sw, 0.03, 0.04);
    if (b === 0) I.bass(o, t, mtof(deg(root - 12, SC.dor, chords[bar][0])), 0.18, 1.2);
    if (rnd() < 0.05) I.noiseHit(o, t, 0.02, 0.012, 3000); // vinyl crackle
  } },
  { name: 'real-time platform · signal', bpm: 118, sub: 4, gain: 0.7, verb: 0.25, play(s, t, o, I) {
    const root = 57, arp = [0, 7, 12, 15, 19, 15, 12, 7], b = s % 16;
    I.pluck(o, t, mtof(root + arp[s % 8] + (Math.floor(s / 32) % 2 ? -2 : 0)), 0.045, 0.22, 'square', 1400 + 900 * Math.sin(s * 0.2));
    if (b % 4 === 0) I.bass(o, t, mtof(root - 24), 0.16, 0.3);
    if (b % 2 === 0) I.noiseHit(o, t, 0.012, 0.02, 9000);
    if (s % 32 === 0) I.ping(o, t, mtof(root + 31), 0.09);
  } },
  { name: 'operations · modules in 3 over 4', bpm: 100, sub: 4, gain: 0.75, verb: 0.28, play(s, t, o, I) {
    const root = 55;
    if (s % 3 === 0) I.marimba(o, t, mtof(deg(root + 12, SC.mix, [0, 2, 4, 2, 5, 4][Math.floor(s / 3) % 6])), 0.07, 0.5);
    if (s % 4 === 0) I.marimba(o, t, mtof(deg(root, SC.mix, [0, 4, 3, 1][Math.floor(s / 4) % 4])), 0.08, 0.6);
    if (s % 8 === 0) I.bass(o, t, mtof(root - 12), 0.15, 0.5);
    if (rnd() < 0.1) I.pluck(o, t, mtof(deg(root + 31, SC.mix, Math.floor(rnd() * 5))), 0.03, 0.06, 'square', 3000);
  } },
  { name: 'orbital · spectral lines', bpm: 50, sub: 1, gain: 0.9, verb: 0.6, play(s, t, o, I) {
    // Balmer lines 1/4 - 1/n² (n = 3..8) mapped into a hearing range: hydrogen as a chord
    const lines = [3, 4, 5, 6, 7, 8].map((n) => 0.25 - 1 / (n * n));
    const base = 330 / lines[0];
    if (s % 8 === 0) lines.slice(0, 4).forEach((r, i) => I.sine(o, t + i * 0.4, (base * r) / 2, 0.028, 9, 2.5));
    if (rnd() < 0.55) I.bell(o, t, base * lines[Math.floor(rnd() * 6)] * (rnd() < 0.3 ? 2 : 1), 0.06, 3.5);
    if (s % 16 === 0) I.sine(o, t, 55, 0.08, 14, 4);
  } },
  { name: 'double shot lab · espresso bossa', bpm: 104, sub: 2, gain: 0.8, verb: 0.22, play(s, t, o, I) {
    const root = 53, b = s % 16, bar = Math.floor(s / 16) % 2;
    const chord = bar ? [1, 3, 5, 7] : [0, 2, 4, 6];
    if ([0, 3, 6, 10, 13].includes(b)) chord.forEach((d, i) => I.pluck(o, t + i * 0.008, mtof(deg(root + 12, SC.maj, d)), 0.03, 0.35, 'triangle', 2000));
    if (b === 0 || b === 8) I.bass(o, t, mtof(deg(root - 12, SC.maj, chord[0])), 0.18, 0.6);
    if (b === 6 || b === 14) I.bass(o, t, mtof(deg(root - 12, SC.maj, chord[0] + 4)), 0.14, 0.4);
    if (s % 32 === 30) { I.marimba(o, t, mtof(root + 31), 0.07, 0.25); I.marimba(o, t + 0.11, mtof(root + 31), 0.07, 0.25); } // the double shot
    I.noiseHit(o, t, b % 2 ? 0.012 : 0.02, 0.05, 6000);
  } },
];

export function createAudio() {
  let ctx = null, master = null, on = false, timer = 0, ambient = null, analyser = null;
  const voices = [];
  const w = new Array(stations.length).fill(0);

  function impulse(sec, decay) {
    const len = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return buf;
  }
  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const I = makeInstruments(ctx, noise);
    master = ctx.createGain(); master.gain.value = 0.0001;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
    analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
    master.connect(comp).connect(ctx.destination);
    comp.connect(analyser);
    const verb = ctx.createConvolver(); verb.buffer = impulse(3.4, 2.4);
    const wet = ctx.createGain(); wet.gain.value = 0.5; verb.connect(wet).connect(master);
    PIECES.forEach((piece) => {
      const bus = ctx.createGain(); bus.gain.value = 0;
      const dry = ctx.createGain(); dry.gain.value = piece.gain;
      const send = ctx.createGain(); send.gain.value = piece.verb;
      bus.connect(dry).connect(master); bus.connect(send).connect(verb);
      if (piece.bed === 'rain') loopNoise(noise, bus, 1400, 0.07, 'bandpass');
      voices.push({ piece, bus, next: ctx.currentTime + 0.1, step: 0, target: 0 });
    });
    ambient = ctx.createGain(); ambient.gain.value = 0; ambient.connect(master);
    loopNoise(noise, ambient, 500, 0.05, 'lowpass', true);
    timer = setInterval(schedule, 40);
    function schedule() {
      const now = ctx.currentTime;
      for (const v of voices) {
        const dt = 60 / v.piece.bpm / v.piece.sub;
        const audible = v.target > 0.003 || v.bus.gain.value > 0.003;
        if (v.next < now - 0.5) { const skip = Math.ceil((now - v.next) / dt); v.next += skip * dt; v.step += skip; }
        while (v.next < now + 0.18) { if (audible) v.piece.play(v.step, v.next, v.bus, I); v.next += dt; v.step++; }
      }
    }
  }
  function loopNoise(buf, out, freq, gain, type, wind = false) {
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.value = gain;
    if (wind) { const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 260; lfo.connect(lg).connect(f.frequency); lfo.start(); }
    s.connect(f).connect(g).connect(out); s.start();
  }

  return {
    get on() { return on; },
    get state() { return ctx ? ctx.state : 'none'; },
    async toggle() {
      if (!ctx) init();
      on = !on;
      const t = ctx.currentTime;
      if (on) { if (ctx.state !== 'running') await ctx.resume(); master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(0.85, t, 0.5); }
      else { master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(0.0001, t, 0.15); setTimeout(() => { if (!on) ctx.suspend(); }, 700); }
      return on;
    },
    update(x, z) {
      if (!ctx || !on) return;
      zoneWeights(x, z, w);
      const t = ctx.currentTime;
      let sum = 0;
      voices.forEach((v, i) => { v.target = w[i]; sum += w[i]; v.bus.gain.setTargetAtTime(w[i], t, 0.6); });
      ambient.gain.setTargetAtTime(0.25 + 0.75 * Math.max(0, 1 - sum), t, 0.8);
    },
    chime(f = 880) {
      if (!ctx || !on) return;
      const t = ctx.currentTime;
      [0, 4, 7, 12].forEach((iv, i) => { const g = ctx.createGain(); env(g, t + i * 0.07, 0.004, 0.06, 1.4); osc(ctx, 'sine', f * Math.pow(2, iv / 12), t + i * 0.07, t + 1.6).connect(g).connect(master); });
    },
    weights: w,
    pieceNames: PIECES.map((p) => p.name),
    // probes for automated checks: per-hall bus gains and output loudness (RMS)
    gains: () => voices.map((v) => +v.bus.gain.value.toFixed(3)),
    level() {
      if (!analyser) return 0;
      const b = new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(b);
      let s = 0; for (const x of b) s += x * x;
      return +Math.sqrt(s / b.length).toFixed(4);
    },
  };
}
