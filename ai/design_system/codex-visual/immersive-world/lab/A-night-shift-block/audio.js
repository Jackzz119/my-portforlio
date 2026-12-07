// All sound is synthesised with WebAudio: rain bed, a lo-fi loop (FM electric piano, soft drums,
// bass, vinyl), a chiptune layer that fades in near the arcade, and small UI sounds.
// Nothing plays until the visitor turns sound on; the AudioContext is created on that click.

const BPM = 74;
const STEP = 60 / BPM / 4; // 16th note
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ii – V – I – vi in C, voiced rootless: 02:00 AM chords
const CHORDS = [
  { root: 38, notes: [65, 69, 72, 76] }, // Dm9
  { root: 31, notes: [65, 69, 71, 76] }, // G13
  { root: 36, notes: [64, 67, 71, 74] }, // Cmaj9
  { root: 33, notes: [60, 64, 67, 72] }, // Am7
];
const PENTA = [69, 72, 74, 76, 79, 81];

export class Sound {
  constructor() {
    this.ctx = null;
    this.on = false;
    this.state = { arcade: 0, zoom: 0.5, card: 0, dawn: 0 };
    this.timer = null;
  }

  get contextState() {
    return this.ctx ? this.ctx.state : 'none';
  }

  async enable() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this._build();
    }
    try { await this.ctx.resume(); } catch (e) { /* ignore */ }
    this.on = true;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(0.85, t, 0.5);
    this._start();
    return true;
  }

  disable() {
    if (!this.ctx) return;
    this.on = false;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(0, t, 0.06);
    this._stop();
    setTimeout(() => { if (!this.on && this.ctx) this.ctx.suspend(); }, 450);
  }

  // ------------------------------------------------------------------ graph

  _build() {
    const ctx = this.ctx;
    const g = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.master = g(0);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    comp.attack.value = 0.01;
    comp.release.value = 0.25;
    this.master.connect(comp).connect(ctx.destination);

    // reverb (generated impulse response)
    this.verb = ctx.createConvolver();
    this.verb.buffer = this._impulse(2.4, 2.8);
    this.verbSend = g(0.28);
    this.verbSend.connect(this.verb).connect(this.master);

    // noise source buffer
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // --- rain bed
    this.rainBus = g(0.0);
    this.rainBus.connect(this.master);
    const r1 = this._loopNoise(0);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 320;
    this.rainBody = g(0.38);
    r1.connect(lp).connect(hp).connect(this.rainBody).connect(this.rainBus);
    const r2 = this._loopNoise(0.7);
    const hp2 = ctx.createBiquadFilter();
    hp2.type = 'highpass';
    hp2.frequency.value = 5200;
    this.rainSizzle = g(0.07);
    r2.connect(hp2).connect(this.rainSizzle).connect(this.rainBus);
    this.rainBus.gain.setTargetAtTime(0.45, ctx.currentTime, 1.2);

    // --- music
    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 1900;
    this.musicFilter.Q.value = 0.6;
    this.musicBus = g(0.5);
    this.musicBus.connect(this.musicFilter).connect(this.master);
    this.musicFilter.connect(this.verbSend);
    // tremolo for the electric piano
    this.epBus = g(0.9);
    const trem = ctx.createOscillator();
    trem.frequency.value = 4.3;
    const tremDepth = g(0.18);
    trem.connect(tremDepth).connect(this.epBus.gain);
    trem.start();
    this.epBus.connect(this.musicBus);
    // tape wow shared by every note
    const wow = ctx.createOscillator();
    wow.frequency.value = 0.37;
    this.wow = g(7);
    wow.connect(this.wow);
    wow.start();
    // vinyl hiss
    const hiss = this._loopNoise(1.3);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 6500;
    bp.Q.value = 0.7;
    const hissG = g(0.012);
    hiss.connect(bp).connect(hissG).connect(this.musicBus);
    // echo for the sparse melody
    this.echo = ctx.createDelay(1.0);
    this.echo.delayTime.value = STEP * 3;
    const fb = g(0.32);
    const echoLp = ctx.createBiquadFilter();
    echoLp.type = 'lowpass';
    echoLp.frequency.value = 2200;
    this.echo.connect(echoLp).connect(fb).connect(this.echo);
    this.echoOut = g(0.5);
    echoLp.connect(this.echoOut).connect(this.musicBus);

    // --- chiptune layer (arcade)
    this.chipFilter = ctx.createBiquadFilter();
    this.chipFilter.type = 'lowpass';
    this.chipFilter.frequency.value = 4200;
    this.chipBus = g(0);
    this.chipBus.connect(this.chipFilter).connect(this.master);

    // --- sfx
    this.sfxBus = g(0.55);
    this.sfxBus.connect(this.master);
    this.sfxBus.connect(this.verbSend);

    this.step = 0;
    this.bar = 0;
    this.nextTime = ctx.currentTime + 0.1;
  }

  _impulse(seconds, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = buf.getChannelData(c);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  _loopNoise(offset) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.start(0, offset);
    return src;
  }

  _burst(time, dur, freq, q, gain, dest, type = 'bandpass') {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const a = ctx.createGain();
    a.gain.setValueAtTime(0.0001, time);
    a.gain.exponentialRampToValueAtTime(gain, time + 0.003);
    a.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(f).connect(a).connect(dest);
    src.start(time, Math.random() * 1.5, dur + 0.05);
  }

  // ------------------------------------------------------------------ scheduler

  _start() {
    if (this.timer) return;
    this.nextTime = Math.max(this.nextTime, this.ctx.currentTime + 0.05);
    this.timer = setInterval(() => this._schedule(), 25);
  }

  _stop() {
    clearInterval(this.timer);
    this.timer = null;
  }

  _schedule() {
    const ctx = this.ctx;
    while (this.nextTime < ctx.currentTime + 0.14) {
      this._playStep(this.step, this.nextTime);
      this.nextTime += STEP;
      this.step = (this.step + 1) % 16;
      if (this.step === 0) this.bar++;
    }
  }

  _playStep(s, t) {
    const chord = CHORDS[this.bar % CHORDS.length];
    const swing = s % 4 === 2 ? STEP * 0.28 : 0;
    const tt = t + swing;
    // drums
    if (s === 0 || s === 10 || (s === 7 && this.bar % 2 === 1)) this._kick(t, s === 0 ? 0.8 : 0.55);
    if (s === 4 || s === 12) this._snare(t);
    if (s % 2 === 0) this._hat(tt, s % 4 === 0 ? 0.05 : 0.035);
    // chords
    if (s === 0) chord.notes.forEach((n, i) => this._ep(mtof(n), t + i * 0.012, STEP * 15, 0.55 + Math.random() * 0.15));
    if (s === 10 && this.bar % 2 === 0) chord.notes.slice(1).forEach((n, i) => this._ep(mtof(n), t + i * 0.01, STEP * 5, 0.32));
    // bass
    if (s === 0) this._bass(mtof(chord.root), t, STEP * 9);
    if (s === 10) this._bass(mtof(chord.root + 7), t, STEP * 5);
    // sparse melody
    if ((s === 6 || s === 14) && Math.random() < 0.32) this._vibe(mtof(PENTA[Math.floor(Math.random() * PENTA.length)]), tt);
    // vinyl crackle
    if (Math.random() < 0.35) this._burst(t + Math.random() * STEP, 0.004 + Math.random() * 0.006, 2500 + Math.random() * 4000, 1.2, 0.05 * Math.random(), this.musicBus);
    // rain droplets on the awning (density follows the weather)
    const drops = (1 - this.state.dawn * 0.75) * (2 + Math.random() * 3);
    for (let k = 0; k < drops; k++) this._burst(t + Math.random() * STEP, 0.012 + Math.random() * 0.02, 1400 + Math.random() * 4200, 2.5, 0.02 + Math.random() * 0.05, this.rainBus);
    // arcade chiptune (always scheduled, gain set by proximity)
    if (this.state.arcade > 0.01) this._chipStep(s, t, chord);
    // dawn birds
    if (this.state.dawn > 0.5 && s === 0 && Math.random() < 0.45) this._bird(t + Math.random() * 1.5);
    // distant thunder now and then (rain only)
    if (this.state.dawn < 0.5 && s === 0 && this.bar % 9 === 8 && Math.random() < 0.5) this._thunder(t + 0.3);
  }

  _kick(t, v) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(115, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.13);
    const a = ctx.createGain();
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(v, t + 0.006);
    a.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    o.connect(a).connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.42);
  }

  _snare(t) {
    this._burst(t, 0.16, 1900, 0.8, 0.22, this.musicBus);
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(190, t);
    const a = ctx.createGain();
    a.gain.setValueAtTime(0.12, t);
    a.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(a).connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.1);
  }

  _hat(t, v) {
    this._burst(t, 0.035, 8000, 0.9, v, this.musicBus, 'highpass');
  }

  _ep(freq, t, dur, vel) {
    const ctx = this.ctx;
    const car = ctx.createOscillator();
    car.frequency.value = freq;
    const mod = ctx.createOscillator();
    mod.frequency.value = freq;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(freq * 1.4 * vel, t);
    mg.gain.exponentialRampToValueAtTime(freq * 0.12, t + 0.9);
    mod.connect(mg).connect(car.frequency);
    const tine = ctx.createOscillator();
    tine.frequency.value = freq * 4.0;
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.05 * vel, t);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    const a = ctx.createGain();
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(0.11 * vel, t + 0.01);
    a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    this.wow.connect(car.detune);
    car.connect(a);
    tine.connect(tg).connect(a);
    a.connect(this.epBus);
    for (const o of [car, mod, tine]) {
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  _bass(freq, t, dur) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = freq;
    const sub = ctx.createOscillator();
    sub.frequency.value = freq / 2;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 320;
    const a = ctx.createGain();
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
    a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f);
    sub.connect(f);
    f.connect(a).connect(this.musicBus);
    for (const x of [o, sub]) {
      x.start(t);
      x.stop(t + dur + 0.05);
    }
  }

  _vibe(freq, t) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.frequency.value = freq;
    const m = ctx.createOscillator();
    m.frequency.value = freq * 3.5;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(freq * 0.6, t);
    mg.gain.exponentialRampToValueAtTime(1, t + 0.6);
    m.connect(mg).connect(o.frequency);
    const a = ctx.createGain();
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(0.07, t + 0.01);
    a.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    o.connect(a);
    a.connect(this.musicBus);
    a.connect(this.echo);
    for (const x of [o, m]) {
      x.start(t);
      x.stop(t + 1.9);
    }
  }

  _chipStep(s, t, chord) {
    const ctx = this.ctx;
    const tones = chord.notes.map((n) => n + 12);
    const n = tones[(s + Math.floor(s / 4)) % tones.length];
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = mtof(n);
    const a = ctx.createGain();
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(0.05, t + 0.004);
    a.gain.exponentialRampToValueAtTime(0.0001, t + STEP * 0.85);
    o.connect(a).connect(this.chipBus);
    o.start(t);
    o.stop(t + STEP);
    if (s % 4 === 0) {
      const b = ctx.createOscillator();
      b.type = 'triangle';
      b.frequency.value = mtof(chord.root + 12);
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.09, t);
      bg.gain.exponentialRampToValueAtTime(0.0001, t + STEP * 3);
      b.connect(bg).connect(this.chipBus);
      b.start(t);
      b.stop(t + STEP * 3.2);
    }
  }

  _bird(t) {
    const ctx = this.ctx;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const s = t + i * 0.11;
      const o = ctx.createOscillator();
      const base = 2600 + Math.random() * 900;
      o.frequency.setValueAtTime(base, s);
      o.frequency.exponentialRampToValueAtTime(base * 1.5, s + 0.05);
      o.frequency.exponentialRampToValueAtTime(base * 0.9, s + 0.09);
      const a = ctx.createGain();
      a.gain.setValueAtTime(0.0001, s);
      a.gain.exponentialRampToValueAtTime(0.025, s + 0.01);
      a.gain.exponentialRampToValueAtTime(0.0001, s + 0.09);
      o.connect(a).connect(this.sfxBus);
      o.start(s);
      o.stop(s + 0.1);
    }
  }

  _thunder(t) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 140;
    const a = ctx.createGain();
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(0.35, t + 0.6);
    a.gain.exponentialRampToValueAtTime(0.0001, t + 4.5);
    src.connect(f).connect(a).connect(this.rainBus);
    src.start(t);
    src.stop(t + 4.6);
  }

  // ------------------------------------------------------------------ mix (called every frame)

  update(state) {
    Object.assign(this.state, state);
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    const { arcade, zoom, card, dawn } = this.state;
    const rain = (0.26 + zoom * 0.28) * (1 - dawn * 0.65) * (1 - card * 0.7);
    this.rainBus.gain.setTargetAtTime(rain, t, 0.25);
    this.rainSizzle.gain.setTargetAtTime(0.04 + zoom * 0.07, t, 0.3);
    this.chipBus.gain.setTargetAtTime(arcade * 0.55 * (1 - card * 0.6), t, 0.25);
    this.musicBus.gain.setTargetAtTime(0.5 * (1 - arcade * 0.45), t, 0.3);
    this.musicFilter.frequency.setTargetAtTime(card > 0.5 ? 5200 : 1500 + dawn * 1600 + (1 - arcade) * 400, t, 0.35);
  }

  // ------------------------------------------------------------------ UI sounds

  sfx(name) {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.005;
    const tone = (f0, f1, dur, gain, type = 'sine', at = 0) => {
      const s = t + at;
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, s);
      o.frequency.exponentialRampToValueAtTime(f1, s + dur);
      const a = ctx.createGain();
      a.gain.setValueAtTime(0.0001, s);
      a.gain.exponentialRampToValueAtTime(gain, s + 0.006);
      a.gain.exponentialRampToValueAtTime(0.0001, s + dur);
      o.connect(a).connect(this.sfxBus);
      o.start(s);
      o.stop(s + dur + 0.02);
    };
    switch (name) {
      case 'hover': tone(1500, 1800, 0.05, 0.035); break;
      case 'tick': tone(900, 900, 0.03, 0.04, 'triangle'); break;
      case 'tune':
        this._burst(t, 0.32, 2200, 0.6, 0.18, this.sfxBus);
        tone(70, 140, 0.25, 0.3);
        tone(7800, 6200, 0.5, 0.012);
        break;
      case 'off':
        tone(900, 70, 0.32, 0.12);
        this._burst(t, 0.12, 3000, 0.8, 0.08, this.sfxBus);
        break;
      case 'zap': this._burst(t, 0.18, 2600, 0.5, 0.16, this.sfxBus); tone(400, 1200, 0.08, 0.05, 'square'); break;
      case 'monster': tone(260, 520, 0.18, 0.12, 'triangle'); tone(500, 330, 0.22, 0.1, 'triangle', 0.15); break;
      case 'meow': tone(650, 1050, 0.18, 0.06); tone(1000, 560, 0.25, 0.05, 'sine', 0.17); break;
      case 'coin': [0, 4, 7, 12].forEach((n, i) => tone(mtof(76 + n), mtof(76 + n), 0.09, 0.06, 'square', i * 0.07)); break;
      case 'post': tone(110, 60, 0.18, 0.35); this._burst(t, 0.05, 1200, 1.0, 0.1, this.sfxBus); break;
      case 'toggle': tone(1200, 800, 0.04, 0.05, 'triangle'); break;
      default: break;
    }
  }
}
