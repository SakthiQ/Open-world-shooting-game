type Note = readonly [from: number, to: number, length: number, gap: number];

/** Each bird is a few notes: the pitch it slides from and to, how long it lasts, and the pause after it. All made up here. */
const birds: Record<'meadow' | 'forest', readonly (() => readonly Note[])[]> = {
  meadow: [
    // A lark: clear notes that tumble downwards.
    () => { const k = 0.92 + Math.random() * 0.16; return [[3100, 3250, 0.16, 0.05], [2500, 2450, 0.18, 0.04], [2900, 2700, 0.09, 0.03], [2300, 2050, 0.1, 0.02], [2600, 1900, 0.26, 0]].map(([a, b, l, g]) => [a! * k, b! * k, l!, g!] as const); },
    // A sparrow: two long notes, then a trill.
    () => { const p = 3300 + Math.random() * 500; return [[p, p, 0.17, 0.06], [p, p, 0.17, 0.06], ...Array.from({ length: 9 }, () => [p * 1.18, p * 0.92, 0.035, 0.018] as const)]; },
    () => { const p = 2400 + Math.random() * 1700; return Array.from({ length: 2 + Math.floor(Math.random() * 4) }, (_, i) => [p, p * (i % 2 ? 0.8 : 1.22), 0.085, 0.045] as const); },
  ],
  forest: [
    // A chickadee: one high note, then two lower ones.
    () => { const p = 3700 + Math.random() * 250; return [[p, p * 0.99, 0.36, 0.09], [p * 0.84, p * 0.84, 0.2, 0.04], [p * 0.84, p * 0.82, 0.24, 0]]; },
    // A thrush: slow, and spiralling upwards.
    () => { const p = 1750 + Math.random() * 350; return [[p, p, 0.3, 0.03], ...Array.from({ length: 7 }, (_, i) => [p * (1.15 + i * 0.09), p * (1.42 + i * 0.1), 0.07, 0.02] as const)]; },
    // A nuthatch: short, flat and nasal.
    () => Array.from({ length: 3 + Math.floor(Math.random() * 3) }, () => [1150, 1080, 0.1, 0.12] as const),
  ],
};

/** The living sounds of the valley, all made from simple tones. */
export class Voices {
  constructor(private readonly c: AudioContext, private readonly out: AudioNode) {}

  sing(where: 'meadow' | 'forest'): void {
    if (where === 'forest' && Math.random() < 0.16) { this.woodpecker(); return; }
    const kinds = birds[where];
    // Far more often distant than near.
    this.tune(kinds[Math.floor(Math.random() * kinds.length)]!(), 0.013 + Math.random() ** 2 * 0.034, this.place(0.85));
  }

  private place(wide: number): StereoPannerNode {
    const pan = this.c.createStereoPanner();
    pan.pan.value = (Math.random() * 2 - 1) * wide;
    pan.connect(this.out);
    return pan;
  }

  private tune(notes: readonly Note[], loud: number, to: AudioNode, type: OscillatorType = 'sine'): void {
    let at = this.c.currentTime + 0.02;
    for (const [from, end, length, gap] of notes) {
      const voice = this.c.createOscillator();
      voice.type = type;
      voice.frequency.setValueAtTime(from, at);
      voice.frequency.exponentialRampToValueAtTime(end, at + length);
      const gain = this.c.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(loud, at + Math.min(0.025, length * 0.3));
      gain.gain.setValueAtTime(loud, at + length * 0.6);
      gain.gain.linearRampToValueAtTime(0, at + length);
      voice.connect(gain).connect(to);
      voice.start(at);
      voice.stop(at + length + 0.02);
      at += length + gap;
    }
  }

  /** Fast knocks on a hollow trunk. */
  private woodpecker(): void {
    const to = this.place(0.9);
    const loud = 0.03 + Math.random() * 0.035;
    this.tune(Array.from({ length: 13 }, (_, i) => [900, 420, 0.022, 0.034 + i * 0.0008] as const), loud, to, 'triangle');
  }

  owl(): void {
    const p = 330 + Math.random() * 60;
    this.tune([[p, p * 1.03, 0.2, 0.22], [p, p * 1.02, 0.13, 0.1], [p * 1.04, p * 0.97, 0.42, 0.3], [p, p * 0.94, 0.5, 0]], 0.028 + Math.random() * 0.02, this.place(0.9));
  }

  frogs(near: number): void {
    const to = this.place(0.6);
    const p = 480 + Math.random() * 260;
    this.tune(Array.from({ length: 3 + Math.floor(Math.random() * 4) }, () => [p, p * 1.3, 0.1, 0.17] as const), 0.02 * near, to, 'triangle');
  }

  /** One steady chirring, turned up at night. Returns its volume. */
  crickets(): GainNode {
    const volume = this.c.createGain();
    volume.gain.value = 0;
    volume.connect(this.out);
    for (const [pitch, beat, side] of [[4300, 15.5, -0.6], [4680, 13.2, 0.55], [3950, 17.1, 0.1]] as const) {
      const voice = this.c.createOscillator();
      voice.frequency.value = pitch;
      const pulse = this.c.createGain();
      pulse.gain.value = 0.5;
      const wobble = this.c.createOscillator();
      wobble.type = 'square';
      wobble.frequency.value = beat;
      const depth = this.c.createGain();
      depth.gain.value = 0.5;
      wobble.connect(depth).connect(pulse.gain);
      const pan = this.c.createStereoPanner();
      pan.pan.value = side;
      voice.connect(pulse).connect(pan).connect(volume);
      voice.start();
      wobble.start();
    }
    return volume;
  }

  /** Far away, rolling for a few seconds. */
  thunder(hiss: AudioBuffer): void {
    const at = this.c.currentTime;
    const source = this.c.createBufferSource();
    source.buffer = hiss;
    source.loop = true;
    source.playbackRate.value = 0.35;
    const low = this.c.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.setValueAtTime(190, at);
    low.frequency.exponentialRampToValueAtTime(55, at + 5);
    const gain = this.c.createGain();
    gain.gain.setValueAtTime(0, at);
    const loud = 0.35 + Math.random() * 0.4;
    for (const [when, share] of [[0.25, 1], [0.9, 0.45], [1.5, 0.8], [2.6, 0.35], [3.3, 0.5], [5.4, 0.001]] as const) gain.gain.linearRampToValueAtTime(loud * share, at + when);
    source.connect(low).connect(gain).connect(this.place(0.7));
    source.start(at);
    source.stop(at + 5.6);
  }
}
