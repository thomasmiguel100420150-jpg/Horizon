/** A WebAudio stand-in for tests: it records what would sound, and time is moved by hand. */
class Param {
  constructor(public value: number) {}
  setTargetAtTime(v: number): void { this.value = v; }
  setValueAtTime(v: number): void { this.value = v; }
  linearRampToValueAtTime(v: number): void { this.value = v; }
}
export class Node {
  outputs: Node[] = [];
  /** Everything it was ever connected to: finished notes unplug themselves. */
  readonly wired: Node[] = [];
  connect(to: Node): Node {
    this.outputs.push(to);
    this.wired.push(to);
    return to;
  }
  disconnect(): void { this.outputs = []; }
}
export class Gain extends Node { gain = new Param(1); }
class Panner extends Node { pan = new Param(0); }
class Filter extends Node { type = 'lowpass'; frequency = new Param(350); Q = new Param(1); gain = new Param(0); }
class Shaper extends Node { curve: Float32Array | null = null; }
export interface Buffer { duration: number; length: number; sampleRate: number; getChannelData(): Float32Array }

export class Source extends Node {
  buffer: Buffer | null = null;
  loop = false;
  playbackRate = new Param(1);
  onended: ((e: unknown) => void) | null = null;
  startedAt = Infinity;
  stoppedAt = Infinity;
  private told = false;
  constructor(private readonly ac: FakeAudioContext) { super(); }
  start(when = 0): void {
    this.startedAt = Math.max(when, this.ac.currentTime);
    this.ac.sources.push(this);
  }
  stop(when = 0): void { this.stoppedAt = Math.max(when, this.ac.currentTime); }
  get endsAt(): number {
    const natural = this.loop || !this.buffer ? Infinity : this.startedAt + this.buffer.duration / this.playbackRate.value;
    return Math.min(natural, this.stoppedAt);
  }
  /** The gain right after the source. */
  get level(): number { return (this.outputs[0] as Gain | undefined)?.gain.value ?? 0; }
  finish(): void {
    if (this.told || this.endsAt > this.ac.currentTime) return;
    this.told = true;
    this.onended?.({});
  }
}

export class FakeAudioContext {
  currentTime = 0;
  state: 'suspended' | 'running' | 'closed' = 'suspended';
  sampleRate = 48000;
  destination = new Node();
  /** Every source ever started. */
  sources: Source[] = [];
  createGain(): Gain { return new Gain(); }
  createBufferSource(): Source { return new Source(this); }
  createStereoPanner(): Panner { return new Panner(); }
  createBiquadFilter(): Filter { return new Filter(); }
  createWaveShaper(): Shaper { return new Shaper(); }
  createBuffer(_channels: number, length: number, sampleRate: number): Buffer {
    const data = new Float32Array(length);
    return { length, sampleRate, duration: length / sampleRate, getChannelData: () => data };
  }
  resume(): Promise<void> { this.state = 'running'; return Promise.resolve(); }
  suspend(): Promise<void> { this.state = 'suspended'; return Promise.resolve(); }
  close(): Promise<void> { this.state = 'closed'; return Promise.resolve(); }

  elapse(seconds: number): void {
    this.currentTime += seconds;
    for (const s of this.sources) s.finish();
  }
  /** Sources sounding now. */
  playing(): Source[] { return this.sources.filter((s) => s.startedAt <= this.currentTime && s.endsAt > this.currentTime); }
  asContext(): AudioContext { return this as unknown as AudioContext; }
}
