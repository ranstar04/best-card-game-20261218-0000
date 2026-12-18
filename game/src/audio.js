// Tiny WebAudio synth: every sound in Emberfall is generated, nothing loads.
// A soft two-oscillator pad underlies the duel; card plays, hits, chains and
// fanfares are short envelopes shaped per suit.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.padNodes = null;
  }

  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    try {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch { this.ctx = null; }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur = 0.18, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur = 0.16, gain = 0.12, freq = 900, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }

  startPad() {
    this.ensure();
    if (!this.ctx || this.padNodes) return;
    const g = this.ctx.createGain();
    g.gain.value = 0.035;
    g.connect(this.master);
    const oscs = [110, 164.81, 220].map((f, i) => {
      const o = this.ctx.createOscillator();
      o.type = i === 2 ? 'triangle' : 'sine';
      o.frequency.value = f;
      const og = this.ctx.createGain();
      og.gain.value = i === 2 ? 0.35 : 1;
      o.connect(og).connect(g);
      o.start();
      return o;
    });
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.015;
    lfo.connect(lfoGain).connect(g.gain);
    lfo.start();
    this.padNodes = { oscs, g, lfo };
  }

  hover() { this.tone(660, 0.05, 'sine', 0.03); }
  draw() { this.noise(0.1, 0.05, 1800); }
  playCard(suit) {
    this.noise(0.14, 0.1, 1200);
    const base = { ember: 392, thorn: 330, tide: 440, star: 587 }[suit] || 392;
    this.tone(base, 0.16, 'triangle', 0.12, base * 1.5);
  }
  hit(big = false) {
    this.noise(big ? 0.3 : 0.18, big ? 0.22 : 0.14, 300);
    this.tone(big ? 90 : 120, 0.25, 'sine', 0.22, 45);
  }
  guard() { this.tone(262, 0.2, 'triangle', 0.12); this.tone(392, 0.24, 'triangle', 0.1, null, 0.06); }
  heal() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.22, 'sine', 0.1, null, i * 0.07)); }
  chain(level) {
    const scale = [523, 587, 659, 784, 880, 1047];
    const n = Math.min(level + 1, scale.length);
    for (let i = 0; i < n; i++) this.tone(scale[i], 0.16, 'triangle', 0.11, null, i * 0.055);
  }
  hurt() { this.tone(196, 0.28, 'sawtooth', 0.08, 98); this.noise(0.2, 0.1, 500); }
  turn() { this.tone(349, 0.14, 'triangle', 0.09); this.tone(466, 0.16, 'triangle', 0.09, null, 0.08); }
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.42, 'triangle', 0.14, null, i * 0.13)); }
  lose() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.14, f * 0.94, i * 0.2)); }
  click() { this.tone(740, 0.06, 'triangle', 0.07); }
  denied() { this.tone(160, 0.16, 'square', 0.05, 120); }
}
