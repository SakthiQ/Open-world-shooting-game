import { clamp, directionTo, distance, turn } from '../rules/maths';
import { brookAt, gladeAt, toBrook, underTrees } from '../rules/forest';
import { byWater, camp, creekAt, inWater } from '../rules/meadow';
import { Voices } from './voices';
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

/** The volume of everything together. */
const full = 1.35;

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
  private nextChew = 0.35;
  private nextNight = 4;
  private nextThunder = 12;
  private water!: { gain: GainNode; pan: StereoPannerNode };
  private crickets!: GainNode;
  private life!: Voices;
  private muted = false;

  /** Browsers only allow sound after a click, so this runs when play starts. */
  start(): void {
    if (this.context) { void this.context.resume(); return; }
    const context = new AudioContext();
    this.context = context;
    this.master = context.createGain();
    this.master.gain.value = this.muted ? 0 : full;
    // Keeps a gunshot beside a roaring bear from crackling.
    const limit = context.createDynamicsCompressor();
    limit.threshold.value = -10;
    limit.ratio.value = 12;
    limit.attack.value = 0.002;
    limit.release.value = 0.18;
    this.master.connect(limit).connect(context.destination);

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

    // Running water, somewhere to one side.
    const running = context.createBufferSource();
    running.buffer = this.hiss;
    running.loop = true;
    running.playbackRate.value = 0.61;
    const babble = context.createBiquadFilter();
    babble.type = 'bandpass';
    babble.frequency.value = 780;
    babble.Q.value = 0.9;
    // The tone wavers, which is what makes it sound like water and not wind.
    const waver = context.createOscillator();
    waver.frequency.value = 3.3;
    const depth = context.createGain();
    depth.gain.value = 210;
    waver.connect(depth).connect(babble.frequency);
    waver.start();
    this.water = { gain: context.createGain(), pan: context.createStereoPanner() };
    this.water.gain.gain.value = 0;
    running.connect(babble).connect(this.water.gain).connect(this.water.pan).connect(this.master);
    running.start();

    this.life = new Voices(context, this.master);
    this.crickets = this.life.crickets();
  }

  pause(): void { void this.context?.suspend(); }

  mute(on: boolean): void {
    this.muted = on;
    if (this.context) this.master.gain.setTargetAtTime(on ? 0 : full, this.context.currentTime, 0.05);
  }

  update(seconds: number, world: World, yaw: number): void {
    if (!this.context || this.context.state !== 'running') return;
    const { hunter, wind, clock } = world;
    const now = this.context.currentTime;
    const under = underTrees(hunter.x, hunter.z);
    // Wind sighs lower and louder up in the pines.
    this.wind.gain.gain.setTargetAtTime((0.013 + wind.speed * 0.01) * (1 + under * 0.5), now, 0.6);
    this.rain.gain.setTargetAtTime(world.weather.rain * 0.06, now, 0.8);
    this.wind.tone.frequency.setTargetAtTime((260 + wind.speed * 70) * (1 + under * 0.7), now, 0.6);

    this.walked += hunter.speed * seconds;
    if (this.walked > (hunter.running ? 1.5 : hunter.crouched ? 0.6 : 0.8)) {
      this.walked = 0;
      const loud = hunter.running ? 0.55 : hunter.crouched ? 0.11 : 0.27;
      // What is underfoot: water, mud, needles or meadow.
      if (inWater(hunter.x, hunter.z)) { this.burst(loud * 1.5, 900, 0.16); this.burst(loud * 1.1, 2600, 0.22, 0, 0.05); }
      else if (byWater(hunter.x, hunter.z)) { this.burst(loud * 1.1, 260, 0.12); this.burst(loud * 0.4, 1100, 0.06, 0, 0.08); }
      else if (under > 0.5) this.burst(loud * 0.8, 230, 0.11);
      else this.burst(loud, 420, 0.09);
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

    for (const { what, to, at } of world.happenings) {
      const { near, side } = to ? from(to) : { near: 0, side: 0 };
      if (what === 'cracked') { this.burst(0.5, 1400, 0.05); this.burst(0.3, 3000, 0.09, 0, 0.012); }
      else if (what === 'fired') this.shot();
      else if (what === 'empty') this.burst(0.2, 2800, 0.03);
      else if (what === 'loaded') { this.burst(0.18, 2200, 0.04); this.burst(0.14, 1300, 0.05, 0, 0.07); }
      else if (what === 'loose') { this.burst(0.35, 240, 0.1); this.burst(0.16, 1800, 0.22); }
      else if (what === 'hit') this.burst(0.25 + near * 0.6, 150, 0.16, side);
      else if (what === 'landed' && at) {
        const loud = (at.bullet ? 2.2 : 1) * clamp(1 - distance(hunter, at) / 180, 0.15, 1);
        const way = Math.sin(turn(directionTo(hunter, at), facing));
        if (at.on === 'rock') { this.burst(loud * 0.2, 3100, 0.05, way, 0, 6); this.burst(loud * 0.12, 5200, 0.16, way, 0.02, 4); }
        else if (at.on === 'wood') { this.burst(loud * 0.26, 330, 0.09, way, 0, 3); this.burst(loud * 0.1, 1500, 0.04, way); }
        else if (at.on === 'water') { this.burst(loud * 0.2, 1000, 0.16, way); this.burst(loud * 0.14, 2800, 0.24, way, 0.05); }
        else this.burst(loud * 0.13, 620, 0.08, way);
      }
      else if (what === 'held') this.burst(0.07, 1500, 0.28);
      else if (what === 'gasped') { this.burst(0.2, 1100, 0.32); this.burst(0.16, 800, 0.4, 0, 0.45); this.burst(0.11, 1100, 0.32, 0, 1.1); }
      else if (what === 'fell') this.burst(near * (to ? voices[to.species.kind].falls : 0), 90, 0.4, side);
      else if (what === 'pickedUp') this.burst(0.1, 2600, 0.06);
      else if (what === 'bone') this.burst(near * 0.6, 1500, 0.05, side);
      else if (what === 'bandaged') this.burst(0.14, 1900, 0.3);
      else if (what === 'hung') for (let i = 0; i < 5; i++) this.burst(0.16 - i * 0.02, 4200 + i * 500, 0.22, 0, i * 0.11);
      else if (what === 'cooked') { this.burst(0.14, 3600, 0.18); this.burst(0.12, 700, 0.07, 0, 0.12); }
      else if (what === 'hungry' || what === 'starving') this.rumble();
    }

    // Two soft crunches for every bite.
    this.nextChew = world.food.eating > 0 ? this.nextChew - seconds : 0.35;
    if (this.nextChew <= 0) { this.nextChew = 0.4; this.burst(0.13, 620, 0.07); this.burst(0.08, 1700, 0.05, 0, 0.05); }

    this.nextCrackle -= seconds;
    const warm = clamp(1 - distance(hunter, camp.fire) / 25, 0, 1) ** 2;
    if (this.nextCrackle <= 0) {
      this.nextCrackle = 0.04 + Math.random() ** 2 * 0.5;
      // Fat spits as it drips into the fire.
      if (warm > 0.3 && world.food.fire) this.burst(warm * 0.07, 5200, 0.16 + Math.random() * 0.2, Math.sin(turn(directionTo(hunter, camp.fire), facing)));
      if (warm > 0) this.burst(warm * (0.05 + Math.random() * 0.12), 1500 + Math.random() * 2500, 0.03, Math.sin(turn(directionTo(hunter, camp.fire), facing)));
    }

    // The nearer stream, louder as you come to it.
    const stream = hunter.z > 230 ? { x: hunter.x, z: brookAt(hunter.x) } : { x: hunter.x, z: creekAt(hunter.x) };
    const flow = clamp(1 - (hunter.z > 230 ? toBrook(hunter.x, hunter.z) : distance(hunter, stream)) / 45, 0, 1) ** 2;
    this.water.gain.gain.setTargetAtTime(flow * 0.11, now, 0.3);
    this.water.pan.pan.setTargetAtTime(Math.sin(turn(directionTo(hunter, stream), facing)) * 0.7 * (1 - flow * 0.6), now, 0.2);

    const { singing } = world.quiet;
    const { rain } = world.weather;
    const night = clock.hour > 20.3 || clock.hour < 4.7;
    this.crickets.gain.setTargetAtTime(night && singing && rain < 0.2 ? 0.011 * (1 - under * 0.5) : 0, now, singing ? 2.5 : 0.25);

    // Birds stop at once when something is wrong. That silence is worth listening for.
    if (!singing) { this.nextBird = Math.max(this.nextBird, 1.5); this.nextNight = Math.max(this.nextNight, 4); }
    this.nextBird -= singing && !night ? seconds : 0;
    if (this.nextBird <= 0) {
      const chorus = clock.hour < 8.5 ? 0.4 : clock.hour > 18 ? 0.65 : 1;
      this.nextBird = (1.2 + Math.random() * 6) * chorus;
      this.life.sing(under * (1 - gladeAt(hunter.x, hunter.z) * 0.4) > 0.4 ? 'forest' : 'meadow');
    }
    this.nextNight -= singing && night && rain < 0.2 ? seconds : 0;
    if (this.nextNight <= 0) {
      this.nextNight = 9 + Math.random() * 20;
      if (flow > 0.05 && Math.random() < 0.65) this.life.frogs(0.4 + flow);
      else this.life.owl();
    }
    this.nextThunder -= rain > 0.7 ? seconds : 0;
    if (this.nextThunder <= 0) { this.nextThunder = 25 + Math.random() * 55; this.life.thunder(this.hiss); }
  }

  private burst(loud: number, tone: number, length: number, side = 0, after = 0, narrow = 1): void {
    const c = this.context!;
    // A moment ahead, so the sharp start is never cut off.
    const at = c.currentTime + 0.012 + after;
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

  /** An empty stomach: a low note that wobbles up and down. */
  private rumble(): void {
    const c = this.context!;
    const at = c.currentTime + 0.012;
    const belly = c.createOscillator();
    belly.type = 'triangle';
    belly.frequency.setValueAtTime(92, at);
    for (const [after, tone] of [[0.2, 128], [0.45, 84], [0.7, 118], [1.05, 70]] as const) belly.frequency.linearRampToValueAtTime(tone, at + after);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, at);
    for (const [after, loud] of [[0.1, 0.17], [0.42, 0.05], [0.65, 0.14], [1.1, 0]] as const) gain.gain.linearRampToValueAtTime(loud, at + after);
    belly.connect(gain).connect(this.master);
    belly.start(at);
    belly.stop(at + 1.15);
  }

  /** A crack, a boom that rolls back off the hills, and then the bolt being worked. */
  private shot(): void {
    this.burst(2.2, 1500, 0.09);
    this.burst(5.5, 130, 0.6);
    for (const [after, loud, side] of [[0.35, 0.35, -0.7], [0.62, 0.24, 0.6], [1.05, 0.14, -0.2]] as const) this.burst(loud, 150, 0.7, side, after);
    const { boltSeconds } = tuning.rifle;
    for (const [at, tone] of [[0.25, 2400], [0.42, 1700], [0.7, 1500], [0.88, 2600]] as const) this.burst(0.16, tone, 0.04, 0.2, at * boltSeconds);
  }
}
