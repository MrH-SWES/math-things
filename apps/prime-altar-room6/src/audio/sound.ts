import type { MotionEvent } from '../animation/director';

function seededNoise(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    return (value >>> 0) / 0xffffffff * 2 - 1;
  };
}

/** Silent until a host calls unlock from an actual pointer/key gesture. */
export class RoomSound {
  private context?: AudioContext;
  private output?: GainNode;
  private dry?: GainNode;
  private room?: ConvolverNode;
  private noise?: AudioBuffer;
  private isMuted: boolean;
  private disposed = false;

  constructor(options: { muted?: boolean } = {}) { this.isMuted = options.muted ?? false; }

  get muted(): boolean { return this.isMuted; }

  async unlock(): Promise<void> {
    if (this.disposed) return;
    try {
      if (!this.context) {
        const Context = globalThis.AudioContext
          ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Context) return;
        const context = this.context = new Context();
        const output = this.output = context.createGain();
        output.gain.value = this.isMuted ? 0 : 0.42;
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -12;
        limiter.knee.value = 10;
        limiter.ratio.value = 5;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.15;
        output.connect(limiter);
        limiter.connect(context.destination);
        this.dry = context.createGain();
        this.dry.connect(output);
        const room = this.room = context.createConvolver();
        const tail = context.createBuffer(2, Math.ceil(context.sampleRate * 0.75), context.sampleRate);
        const random = seededNoise(0x6a17a);
        for (let channel = 0; channel < 2; channel += 1) {
          const samples = tail.getChannelData(channel);
          for (let i = 0; i < samples.length; i += 1) {
            samples[i] = random() * Math.pow(1 - i / samples.length, 3.8) * 0.25;
          }
        }
        room.buffer = tail;
        const wet = context.createGain();
        wet.gain.value = 0.13;
        room.connect(wet);
        wet.connect(output);
        const noise = this.noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.8), context.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i += 1) samples[i] = random();
      }
      if (this.context.state === 'suspended') await this.context.resume();
    } catch { /* Unsupported/blocked audio never interrupts the mechanism. */ }
  }

  setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (this.output && this.context) {
      this.output.gain.setTargetAtTime(muted ? 0 : 0.42, this.context.currentTime, 0.025);
    }
  }

  play(event: MotionEvent): void {
    if (this.disposed || this.isMuted || this.context?.state !== 'running') return;
    const time = this.context.currentTime;
    switch (event.name) {
      case 'hinge.engage':
        this.tone(620, 0.045, 0.16, time, 'sine');
        this.scrape(1250, 0.045, 0.06, time);
        break;
      case 'fold.segment':
      case 'unspool.segment':
        this.tone(83 + event.factor * 7, 0.62, 0.09, time, 'triangle');
        this.scrape(event.name === 'unspool.segment' ? 380 : 290, 0.65, 0.11, time);
        break;
      case 'fold.settle':
        this.tone(69, 0.55, 0.28, time, 'sine');
        this.tone(174, 0.2, 0.055, time + 0.012, 'triangle');
        this.scrape(480, 0.095, 0.2, time);
        break;
      case 'factor.capture':
        this.tone(710, 0.32, 0.1, time, 'sine');
        this.tone(1094, 0.18, 0.032, time + 0.006, 'sine');
        this.tone(128, 0.2, 0.12, time, 'triangle');
        this.scrape(1900, 0.04, 0.065, time);
        break;
      case 'unspool.settle':
        this.tone(91, 0.4, 0.17, time, 'sine');
        this.scrape(700, 0.065, 0.1, time);
        break;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.output?.disconnect();
    void this.context?.close().catch(() => {});
    this.context = undefined;
    this.noise = undefined;
  }

  private envelope(duration: number, amplitude: number, at: number): GainNode {
    const gain = this.context!.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(amplitude, at + Math.min(0.025, duration * 0.12));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    gain.gain.setValueAtTime(0, at + duration + 0.005);
    gain.connect(this.dry!);
    gain.connect(this.room!);
    return gain;
  }

  private tone(frequency: number, duration: number, amplitude: number, at: number, type: OscillatorType): void {
    const tone = this.context!.createOscillator();
    const gain = this.envelope(duration, amplitude, at);
    tone.type = type;
    tone.frequency.setValueAtTime(frequency, at);
    tone.frequency.exponentialRampToValueAtTime(frequency * 0.94, at + duration);
    tone.connect(gain);
    tone.start(at);
    tone.stop(at + duration + 0.01);
    tone.onended = () => { tone.disconnect(); gain.disconnect(); };
  }

  private scrape(frequency: number, duration: number, amplitude: number, at: number): void {
    const source = this.context!.createBufferSource();
    const filter = this.context!.createBiquadFilter();
    const gain = this.envelope(duration, amplitude, at);
    source.buffer = this.noise!;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(frequency, at);
    filter.Q.value = 1.8;
    source.connect(filter);
    filter.connect(gain);
    source.start(at);
    source.stop(at + duration + 0.01);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
  }
}
