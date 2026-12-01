// audio.js — synthesised WebAudio blips, no files. Everything is best
// effort: if audio is unavailable the game keeps playing in silence.

export class AudioSys {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  // Create or resume the context. Call from a user gesture (start / click).
  ensure() {
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  // One oscillator tone, optionally sliding to another frequency.
  tone(freq, dur, type, gain, slideTo, delay) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime + (delay || 0);
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
      amp.gain.setValueAtTime(gain, t0);
      amp.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(amp);
      amp.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // Audio failure never stops the game.
    }
  }

  // A short burst of filtered noise.
  noise(dur, gain) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const amp = this.ctx.createGain();
      amp.gain.setValueAtTime(gain, t0);
      amp.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(amp);
      amp.connect(this.ctx.destination);
      src.start(t0);
    } catch {
      // Audio failure never stops the game.
    }
  }

  kill() {
    this.noise(0.12, 0.22);
    this.tone(520, 0.18, 'sawtooth', 0.16, 90);
  }

  hit() {
    this.tone(140, 0.3, 'sawtooth', 0.28, 50);
    this.noise(0.2, 0.28);
  }

  powerup() {
    this.tone(660, 0.1, 'sine', 0.2);
    this.tone(990, 0.14, 'sine', 0.2, null, 0.1);
  }

  wave() {
    this.tone(440, 0.12, 'sine', 0.2);
    this.tone(660, 0.16, 'sine', 0.2, null, 0.12);
  }

  over() {
    this.tone(330, 0.4, 'triangle', 0.24, 180);
    this.tone(220, 0.55, 'triangle', 0.24, 110, 0.25);
  }
}
