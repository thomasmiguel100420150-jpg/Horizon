/** A looping sound someone holds: its volume, pitch and place can change while it plays. */
import * as THREE from 'three';
import type { Bus, Entity, LoopHandle, PlayOptions, SfxDef, Vec3Like } from '../../contracts';
import { distanceGain, type Listener } from './spatial';

export class Loop implements LoopHandle {
  playing = true;
  readonly bus: Bus;
  private volume: number;
  private pitch: number;
  private at: Vec3Like | null = null;
  private own: THREE.Vector3 | null = null;
  private ac: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private panner: StereoPannerNode | null = null;
  private sent = { gain: -1, pan: 0, rate: 1 };

  constructor(readonly def: SfxDef | undefined, private opts: PlayOptions, private dropped: (l: Loop) => void) {
    this.bus = opts.bus ?? def?.bus ?? 'sfx';
    this.volume = opts.volume ?? 1;
    this.pitch = opts.pitch ?? 1;
    const at = opts.at as Vec3Like | Entity | undefined;
    if (at) this.at = 'position' in at ? at.position : (this.own = new THREE.Vector3(at.x, at.y, at.z));
  }

  get attached(): boolean { return this.source !== null; }

  set(p: { volume?: number; pitch?: number; at?: Vec3Like }): void {
    if (p.volume !== undefined) this.volume = p.volume;
    if (p.pitch !== undefined) this.pitch = p.pitch;
    if (p.at) this.at = (this.own ??= new THREE.Vector3()).copy(p.at);
  }

  attach(ac: AudioContext, into: AudioNode, buffer: AudioBuffer, listener: Listener): void {
    this.ac = ac;
    this.source = ac.createBufferSource();
    this.gain = ac.createGain();
    this.source.buffer = buffer;
    this.source.loop = true;
    this.gain.gain.value = 0;
    this.source.connect(this.gain);
    if (this.at) {
      this.panner = ac.createStereoPanner();
      this.gain.connect(this.panner);
      this.panner.connect(into);
    } else this.gain.connect(into);
    this.update(listener);
    this.source.start();
  }

  update(listener: Listener): void {
    if (!this.ac || !this.gain || !this.source) return;
    const now = this.ac.currentTime, sent = this.sent;
    let level = this.volume * (this.def?.volume ?? 1), pan = 0;
    if (this.at) {
      level *= distanceGain(listener.distance(this.at), this.opts.near ?? 6, this.opts.far ?? 80);
      pan = listener.pan(this.at);
    }
    if (Math.abs(level - sent.gain) > 0.002) this.gain.gain.setTargetAtTime((sent.gain = level), now, 0.08);
    if (this.panner && Math.abs(pan - sent.pan) > 0.02) this.panner.pan.setTargetAtTime((sent.pan = pan), now, 0.08);
    if (Math.abs(this.pitch - sent.rate) > 0.003) this.source.playbackRate.setTargetAtTime((sent.rate = this.pitch), now, 0.06);
  }

  stop(fade = 0.1): void {
    if (!this.playing) return;
    this.playing = false;
    this.dropped(this);
    const source = this.source, gain = this.gain, ac = this.ac;
    if (!source || !gain || !ac) return;
    gain.gain.setTargetAtTime(0, ac.currentTime, Math.max(0.005, fade / 4));
    source.onended = () => { source.disconnect(); gain.disconnect(); this.panner?.disconnect(); };
    source.stop(ac.currentTime + fade + 0.02);
  }
}
