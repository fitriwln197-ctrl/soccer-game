// Every sound in Senja Cup is synthesized live with the Web Audio API —
// no audio files, no network. The crowd is filtered noise, the whistle is
// a two-tone square wave, the kick is a pitch-dropping sine thump.
export class SoundEngine {
  constructor() {
    this.context = null;
    this.master = null;
    this.muted = false;
    this.cheerNodes = null;
  }

  // Browsers only allow audio after a gesture; call this from the first input.
  unlock() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.context.destination);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.55;
  }

  // A short burst of white noise through a band-pass filter.
  noiseBurst({ duration = 0.15, frequency = 1200, gain = 0.5, type = 'bandpass' }) {
    if (!this.context) return;
    const ctx = this.context;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    source.connect(filter).connect(amp).connect(this.master);
    source.start();
    source.stop(ctx.currentTime + duration);
  }

  // An oscillator that slides from one frequency to another.
  tone({ frequency = 440, endFrequency = null, duration = 0.2, type = 'sine', gain = 0.4, delay = 0 }) {
    if (!this.context) return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (endFrequency !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), start + duration);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(amp).connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  playKick(power = 0.5) {
    this.tone({ frequency: 190, endFrequency: 55, duration: 0.12, type: 'sine', gain: 0.35 + 0.4 * power });
    this.noiseBurst({ duration: 0.06, frequency: 900, gain: 0.25 * power });
  }

  playPass() {
    this.tone({ frequency: 320, endFrequency: 180, duration: 0.09, type: 'triangle', gain: 0.25 });
  }

  playBounce() {
    this.tone({ frequency: 140, endFrequency: 90, duration: 0.07, type: 'sine', gain: 0.18 });
  }

  playWhistle(times = 1) {
    for (let i = 0; i < times; i += 1) {
      this.tone({ frequency: 2350, duration: 0.28, type: 'square', gain: 0.12, delay: i * 0.38 });
      this.tone({ frequency: 2480, duration: 0.28, type: 'square', gain: 0.08, delay: i * 0.38 });
    }
  }

  playClick() {
    this.tone({ frequency: 660, endFrequency: 880, duration: 0.07, type: 'triangle', gain: 0.22 });
  }

  // The crowd: a swell of noise that rises, holds, then fades, with a low
  // horn underneath for a goal.
  playCrowdCheer(big = true) {
    if (!this.context) return;
    const ctx = this.context;
    const duration = big ? 2.4 : 1.1;
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 950;
    filter.Q.value = 0.6;
    const amp = ctx.createGain();
    const now = ctx.currentTime;
    amp.gain.setValueAtTime(0.001, now);
    amp.gain.exponentialRampToValueAtTime(big ? 0.5 : 0.25, now + 0.18);
    amp.gain.setValueAtTime(big ? 0.5 : 0.25, now + duration * 0.45);
    amp.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter).connect(amp).connect(this.master);
    source.start(now);
    source.stop(now + duration);
    if (big) {
      this.tone({ frequency: 220, duration: 0.9, type: 'sawtooth', gain: 0.1, delay: 0.05 });
      this.tone({ frequency: 277, duration: 0.9, type: 'sawtooth', gain: 0.08, delay: 0.05 });
      this.tone({ frequency: 330, duration: 0.9, type: 'sawtooth', gain: 0.08, delay: 0.05 });
    }
  }

  // A soft looped murmur under play, built from two detuned noise voices.
  startCrowdBed() {
    if (!this.context || this.cheerNodes) return;
    const ctx = this.context;
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const amp = ctx.createGain();
    amp.gain.value = 0.035;
    source.connect(filter).connect(amp).connect(this.master);
    source.start();
    this.cheerNodes = { source, amp };
  }
}
