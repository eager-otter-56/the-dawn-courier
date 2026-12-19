// WebAudio: rotary-engine putter tied to RPM, wind rush tied to airspeed,
// ring chime, touchdown thud. Everything starts on the first user gesture.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws + a square sub through a growling lowpass,
    // amplitude-chopped at firing rate for the rotary putter.
    this.engGain = ctx.createGain(); this.engGain.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 620; lp.Q.value = 2.2;
    this.chop = ctx.createGain(); this.chop.gain.value = 0.75;
    this.osc1 = ctx.createOscillator(); this.osc1.type = 'sawtooth';
    this.osc2 = ctx.createOscillator(); this.osc2.type = 'square';
    const g2 = ctx.createGain(); g2.gain.value = 0.45;
    this.osc1.connect(lp); this.osc2.connect(g2); g2.connect(lp);
    lp.connect(this.chop); this.chop.connect(this.engGain); this.engGain.connect(this.master);
    this.lfo = ctx.createOscillator(); this.lfo.type = 'square';
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.34;
    this.lfo.connect(lfoG); lfoG.connect(this.chop.gain);
    this.osc1.start(); this.osc2.start(); this.lfo.start();
    this.engLp = lp;

    // Wind: filtered noise, opens up with airspeed.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; data[i] = last * 3.2; }
    this.noiseBuf = buf;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    this.windFilter = ctx.createBiquadFilter(); this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 500; this.windFilter.Q.value = 0.55;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    src.connect(this.windFilter); this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    src.start();
  }

  // rpm 0..1, speed m/s, running = engine on and airborne scene active.
  update(rpm, speed, running) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 42 + rpm * 96;
    this.osc1.frequency.setTargetAtTime(f, t, 0.06);
    this.osc2.frequency.setTargetAtTime(f * 0.5 + 1.5, t, 0.06);
    this.lfo.frequency.setTargetAtTime(9 + rpm * 30, t, 0.06);
    this.engLp.frequency.setTargetAtTime(420 + rpm * 900, t, 0.1);
    this.engGain.gain.setTargetAtTime(running ? 0.05 + rpm * 0.13 : 0, t, 0.12);
    const w = Math.max(0, (speed - 14) / 46);
    this.windGain.gain.setTargetAtTime(running ? w * w * 0.34 : 0, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(380 + speed * 22, t, 0.15);
  }

  bell(freq, when, dur, vol) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    for (const [mult, g] of [[1, 1], [2.76, 0.35], [5.4, 0.12]]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq * mult;
      const gn = ctx.createGain();
      gn.gain.setValueAtTime(vol * g, t);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(gn); gn.connect(this.master);
      o.start(t); o.stop(t + dur + 0.05);
    }
  }

  chime() { this.bell(1174.7, 0, 1.1, 0.22); this.bell(1760, 0.09, 1.3, 0.18); }
  fanfare() { [880, 1108.7, 1318.5, 1760].forEach((f, i) => this.bell(f, i * 0.13, 1.4, 0.2)); }

  thud(hard) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = hard ? 320 : 190;
    const g = ctx.createGain();
    g.gain.setValueAtTime(hard ? 0.65 : 0.4, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (hard ? 0.7 : 0.4));
    src.connect(lp); lp.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + 0.8);
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(74, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.35);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.5, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o.connect(og); og.connect(this.master);
    o.start(t); o.stop(t + 0.45);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
    return this.muted;
  }
}
