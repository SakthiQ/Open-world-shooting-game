import { clamp, directionTo, distance, turn } from '../rules/maths';
import { camp } from '../rules/meadow';
import type { Animal } from '../rules/animal';
import { tuning } from '../settings/tuning';
import type { Kind } from '../rules/species';
import type { World } from '../rules/world';

/** How each kind of animal sounds: how far it carries, in metres, and its voice as bursts of [loudness, tone, length]. */
const voices: Record<Kind, { carries: number; snort: [number, number, number][]; stamp: [number, number, number][]; falls: number; scold?: [number, number, number][]; spray?: [number, number, number][] }> = {
  deer: { carries: 170, snort: [[0.6, 900, 0.32], [0.35, 2100, 0.2]], stamp: [[0.55, 110, 0.12]], falls: 0.9 },
  // A rustle and a tiny squeak as it bolts, and one dull thump of a back foot.
  rabbit: { carries: 45, snort: [[0.3, 3400, 0.16], [0.14, 5200, 0.07]], stamp: [[0.5, 150, 0.09]], falls: 0.25 },
  squirrel: { carries: 75, snort: [[0.3, 2900, 0.06]], stamp: [[0.25, 2500, 0.05]], falls: 0.18, scold: [[0.5, 2600, 0.05], [0.5, 2700, 0.05], [0.45, 2500, 0.05], [0.4, 2900, 0.05], [0.35, 3300, 0.24]] },
  skunk: { carries: 40, snort: [[0.3, 1300, 0.2]], stamp: [[0.4, 210, 0.07], [0.12, 1800, 0.05]], falls: 0.4, spray: [[0.7, 3800, 0.55], [0.4, 6200, 0.4]] },
  // A deep huff, and paws slapping the ground.
  bear: { carries: 150, snort: [[0.8, 420, 0.4], [0.4, 900, 0.3]], stamp: [[0.8, 80, 0.2], [0.3, 500, 0.1]], falls: 1.2 },
};

/** Simple made-up sounds: wind, your footsteps, and the animals' warnings. No sound files yet. */
export class Sound {
  private context: AudioContext | undefined;
  private master!: GainNode;
  private hiss!: AudioBuffer;
  private wind!: { gain: GainNode; tone: BiquadFilterNode };
  private rain!: GainNode;
  private walked = 0;
  private nextBird = 3;
  private nextCrackle = 0;
  /** Birds stay silent for a while after a shot. */
  private hush = 0;
  private muted = false;

  /** Browsers only allow sound after a click, so this runs when play starts. */
  start(): void {
    if (this.context) { void this.context.resume(); return; }
    const context = new AudioContext();
    this.context = context;
    this.master = context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(context.destination);

    this.hiss = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
    const data = this.hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const source = context.createBufferSource();
    source.buffer = this.hiss;
    source.loop = true;
    const tone = context.createBiquadFilter();
    tone.type = 'bandpass';
    tone.Q.value = 0.6;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(tone).connect(gain).connect(this.master);
    source.start();
    this.wind = { gain, tone };

    // Rain is the same hiss, higher and steadier.
    const falling = context.createBufferSource();
    falling.buffer = this.hiss;
    falling.loop = true;
    falling.playbackRate.value = 0.83;
    const patter = context.createBiquadFilter();
    patter.type = 'highpass';
    patter.frequency.value = 1100;
    const soft = context.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 5200;
    this.rain = context.createGain();
    this.rain.gain.value = 0;
    falling.connect(patter).connect(soft).connect(this.rain).connect(this.master);
    falling.start();
  }

  pause(): void { void this.context?.suspend(); }

  mute(on: boolean): void {
    this.muted = on;
    if (this.context) this.master.gain.setTargetAtTime(on ? 0 : 0.8, this.context.currentTime, 0.05);
  }

  update(seconds: number, world: World, yaw: number): void {
    if (!this.context || this.context.state !== 'running') return;
    const { hunter, animals, wind, clock } = world;
    const now = this.context.currentTime;
    this.wind.gain.gain.setTargetAtTime(0.015 + wind.speed * 0.011, now, 0.6);
    this.rain.gain.setTargetAtTime(world.weather.rain * 0.1, now, 0.8);
    this.wind.tone.frequency.setTargetAtTime(260 + wind.speed * 70, now, 0.6);

    this.walked += hunter.speed * seconds;
    if (this.walked > (hunter.running ? 1.5 : hunter.crouched ? 0.6 : 0.8)) {
      this.walked = 0;
      const loud = hunter.running ? 0.3 : hunter.crouched ? 0.045 : 0.13;
      this.burst(loud, 420, 0.09);
      if (hunter.inTallGrass) this.burst(loud * 0.6, 3200, 0.16);
      if (hunter.onBrush) for (let i = 0; i < 3; i++) this.burst(loud * 0.9, 1800 + i * 900, 0.03, 0, i * 0.035);
    }

    const facing = yaw + Math.PI;
    /** How loud an animal is from here, and on which side. */
    const from = (animal: Animal): { near: number; side: number } => ({
      near: clamp(1 - distance(hunter, animal) / voices[animal.species.kind].carries, 0, 1) ** 1.6,
      side: Math.sin(turn(directionTo(hunter, animal), facing)),
    });
    for (const { from: animal, sound: s } of world.calls) {
      const { near, side } = from(animal);
      if (near <= 0) continue;
      const voice = voices[animal.species.kind];
      if (s === 'roar') { this.growl(near, 1.5, side); continue; }
      if (s === 'swing' || s === 'swipe') { this.burst(near * 0.5, 800, 0.22, side); if (s === 'swipe') this.burst(0.9, 120, 0.25, side, 0.05); continue; }
      // Quick chucks one after another, ending in a rasp.
      if (s === 'scold') { voice.scold?.forEach(([loud, tone, length], i) => this.burst(near * loud, tone, length, side, i * 0.13, 5)); continue; }
      for (const [loud, tone, length] of s === 'spray' ? voice.spray ?? [] : s === 'snort' ? voice.snort : voice.stamp) this.burst(near * loud, tone, length, side);
    }

    for (const { what, to } of world.happenings) {
      const { near, side } = to ? from(to) : { near: 0, side: 0 };
      if (what === 'cracked') { this.burst(0.5, 1400, 0.05); this.burst(0.3, 3000, 0.09, 0, 0.012); }
      else if (what === 'fired') this.shot();
      else if (what === 'empty') this.burst(0.2, 2800, 0.03);
      else if (what === 'loaded') { this.burst(0.18, 2200, 0.04); this.burst(0.14, 1300, 0.05, 0, 0.07); }
      else if (what === 'loose') { this.burst(0.35, 240, 0.1); this.burst(0.16, 1800, 0.22); }
      else if (what === 'hit') this.burst(0.25 + near * 0.6, 150, 0.16, side);
      else if (what === 'landed') this.burst(0.12, 700, 0.07);
      else if (what === 'fell') this.burst(near * (to ? voices[to.species.kind].falls : 0), 90, 0.4, side);
      else if (what === 'pickedUp') this.burst(0.1, 2600, 0.06);
      else if (what === 'bone') this.burst(near * 0.6, 1500, 0.05, side);
      else if (what === 'bandaged') this.burst(0.14, 1900, 0.3);
    }

    this.nextCrackle -= seconds;
    const warm = clamp(1 - distance(hunter, camp.fire) / 25, 0, 1) ** 2;
    if (this.nextCrackle <= 0) {
      this.nextCrackle = 0.04 + Math.random() ** 2 * 0.5;
      if (warm > 0) this.burst(warm * (0.05 + Math.random() * 0.12), 1500 + Math.random() * 2500, 0.03, Math.sin(turn(directionTo(hunter, camp.fire), facing)));
    }

    this.hush = Math.max(0, this.hush - seconds);
    this.nextBird -= this.hush > 0 || world.weather.rain > 0.3 ? 0 : seconds;
    if (this.nextBird <= 0) {
      this.nextBird = 2 + Math.random() * 7;
      // Birds go quiet at night, and while something is running.
      if (!clock.isNight && !animals.some((a) => a.mood === 'fleeing' && distance(hunter, a) < voices[a.species.kind].carries * 2)) this.bird();
    }
  }

  private burst(loud: number, tone: number, length: number, side = 0, after = 0, narrow = 1): void {
    const c = this.context!;
    const at = c.currentTime + after;
    const source = c.createBufferSource();
    source.buffer = this.hiss;
    const filter = c.createBiquadFilter();
    filter.type = tone < 200 ? 'lowpass' : 'bandpass';
    filter.Q.value = narrow;
    filter.frequency.value = tone * (0.9 + Math.random() * 0.2);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    const pan = c.createStereoPanner();
    pan.pan.value = clamp(side, -0.9, 0.9);
    source.connect(filter).connect(gain).connect(pan).connect(this.master);
    source.start(at, Math.random() * 2, length + 0.05);
  }

  /** A long, rough roar: a low buzzing note that shakes as it falls. */
  private growl(loud: number, length: number, side: number): void {
    const c = this.context!;
    const at = c.currentTime;
    const voice = c.createOscillator();
    voice.type = 'sawtooth';
    voice.frequency.setValueAtTime(95, at);
    voice.frequency.linearRampToValueAtTime(130, at + length * 0.25);
    voice.frequency.exponentialRampToValueAtTime(58, at + length);
    const shake = c.createOscillator();
    shake.frequency.value = 27;
    const depth = c.createGain();
    depth.gain.value = 22;
    shake.connect(depth).connect(voice.frequency);
    const throat = c.createBiquadFilter();
    throat.type = 'lowpass';
    throat.frequency.value = 620;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud * 0.5, at + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    const pan = c.createStereoPanner();
    pan.pan.value = clamp(side, -0.9, 0.9);
    voice.connect(throat).connect(gain).connect(pan).connect(this.master);
    for (const part of [voice, shake]) { part.start(at); part.stop(at + length + 0.05); }
    this.burst(loud * 0.5, 480, length * 0.8, side);
  }

  /** A crack, a boom that rolls back off the hills, and then the bolt being worked. */
  private shot(): void {
    this.hush = 40;
    this.burst(1.6, 1500, 0.09);
    this.burst(1.8, 110, 0.55);
    for (const [after, loud, side] of [[0.35, 0.35, -0.7], [0.62, 0.24, 0.6], [1.05, 0.14, -0.2]] as const) this.burst(loud, 150, 0.7, side, after);
    const { boltSeconds } = tuning.rifle;
    for (const [at, tone] of [[0.25, 2400], [0.42, 1700], [0.7, 1500], [0.88, 2600]] as const) this.burst(0.16, tone, 0.04, 0.2, at * boltSeconds);
  }

  private bird(): void {
    const c = this.context!;
    const high = 2300 + Math.random() * 1900;
    const pan = c.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    pan.connect(this.master);
    for (let i = 0, n = 2 + Math.floor(Math.random() * 4); i < n; i++) {
      const at = c.currentTime + i * 0.13;
      const voice = c.createOscillator();
      voice.frequency.setValueAtTime(high, at);
      voice.frequency.exponentialRampToValueAtTime(high * (i % 2 ? 0.8 : 1.22), at + 0.08);
      const gain = c.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.018 + Math.random() * 0.015, at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.1);
      voice.connect(gain).connect(pan);
      voice.start(at);
      voice.stop(at + 0.12);
    }
  }
}
