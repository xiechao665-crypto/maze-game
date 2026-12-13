// audio.js — every Lanternfall sound is synthesised with WebAudio:
// soft steps, a wall bump you can feel, pickups, the key turning, wisps.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, { type = 'sine', dur = 0.15, gain = 0.2, slideTo = null, delay = 0 } = {}) {
    if (this.muted || !this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    amp.gain.setValueAtTime(0, t0);
    amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise({ dur = 0.08, gain = 0.12, freq = 800, delay = 0 } = {}) {
    if (this.muted || !this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const amp = this.ctx.createGain();
    amp.gain.value = gain;
    src.connect(filter).connect(amp).connect(this.master);
    src.start(t0);
  }

  step() { this.noise({ dur: 0.05, gain: 0.05, freq: 500 }); }
  bump() { this.tone(90, { type: 'triangle', dur: 0.12, gain: 0.22, slideTo: 55 }); this.noise({ dur: 0.06, gain: 0.08, freq: 300 }); }
  shard() { this.tone(1320, { dur: 0.18, gain: 0.16 }); this.tone(1980, { dur: 0.24, gain: 0.12, delay: 0.07 }); }
  oil() { this.tone(420, { type: 'triangle', dur: 0.2, gain: 0.16, slideTo: 760 }); }
  key() {
    this.tone(880, { type: 'triangle', dur: 0.14, gain: 0.18 });
    this.tone(1174, { type: 'triangle', dur: 0.2, gain: 0.18, delay: 0.1 });
    this.noise({ dur: 0.05, gain: 0.06, freq: 4000, delay: 0.16 });
  }
  locked() { this.tone(196, { type: 'square', dur: 0.14, gain: 0.08 }); this.tone(185, { type: 'square', dur: 0.18, gain: 0.08, delay: 0.13 }); }
  hint() { this.tone(1046, { dur: 0.3, gain: 0.12, slideTo: 1568 }); }
  wisp() { this.tone(620, { type: 'sawtooth', dur: 0.35, gain: 0.07, slideTo: 180 }); }
  click() { this.tone(660, { type: 'triangle', dur: 0.07, gain: 0.1 }); }
  win() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, { type: 'triangle', dur: 0.34, gain: 0.18, delay: i * 0.11 }));
    this.tone(1318, { dur: 0.5, gain: 0.14, delay: 0.46 });
  }
}
