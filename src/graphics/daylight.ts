import { Color, Vector3 } from 'three';
import { tuning } from '../settings/tuning';
import { mix, smoothstep } from '../rules/maths';

interface Look {
  hour: number;
  zenith: string; horizon: string;
  /** Sun by day, moon by night. */
  light: string; strength: number;
  sky: string; ground: string; fill: number;
  fog: number;
}

const night: Omit<Look, 'hour'> = {
  zenith: '#0b1428', horizon: '#27384f', light: '#9db8e8', strength: 0.95,
  sky: '#54709c', ground: '#1c2430', fill: 0.85, fog: 0.0036,
};

/** The day in keyframes. Everything between them is blended. */
const looks: readonly Look[] = [
  { hour: 0, ...night },
  { hour: 4.6, ...night },
  { hour: 5.5, zenith: '#33466b', horizon: '#c98a6b', light: '#ffb27a', strength: 0.7, sky: '#8391ac', ground: '#4b423c', fill: 1.05, fog: 0.0062 },
  { hour: 6.6, zenith: '#5f86b4', horizon: '#f0c79a', light: '#ffc98c', strength: 2.1, sky: '#a9bccd', ground: '#6b6146', fill: 1.15, fog: 0.0052 },
  { hour: 9, zenith: '#4c84bd', horizon: '#cfdbdd', light: '#fff0d2', strength: 2.7, sky: '#bcd0de', ground: '#76744f', fill: 1.2, fog: 0.003 },
  { hour: 15.5, zenith: '#4a80b8', horizon: '#d3dad4', light: '#fff0cf', strength: 2.7, sky: '#bccedb', ground: '#77724c', fill: 1.2, fog: 0.0028 },
  { hour: 18.4, zenith: '#4f6f9c', horizon: '#f1be85', light: '#ffbd72', strength: 2.3, sky: '#a9adb6', ground: '#6d5a3f', fill: 1.1, fog: 0.0036 },
  { hour: 19.7, zenith: '#2f3b62', horizon: '#c9765f', light: '#ff9768', strength: 0.8, sky: '#7b7c9b', ground: '#40363a', fill: 1, fog: 0.0042 },
  { hour: 20.9, ...night },
  { hour: 24, ...night },
];

const moon = new Vector3(-0.45, 0.62, 0.5).normalize();

/** The colour and direction of light at any hour. */
export class Daylight {
  readonly zenith = new Color();
  readonly horizon = new Color();
  readonly light = new Color();
  readonly sky = new Color();
  readonly ground = new Color();
  strength = 1;
  fill = 1;
  fog = 0.003;
  /** 0 by day, 1 in full night. */
  darkness = 0;
  /** Where the light comes from. */
  readonly from = new Vector3();
  readonly sun = new Vector3();
  readonly moon = moon;
  private readonly other = new Color();

  /** How overcast it is, for the sun, the stars and the shadows. */
  cloud = 0;

  /** Shade is 1 under thick trees. Cloud and rain turn everything grey and soft. */
  update(hour: number, shade = 0, cloud = 0, rain = 0): void {
    const next = Math.max(1, looks.findIndex((l) => l.hour > hour));
    const a = looks[next - 1]!;
    const b = looks[next]!;
    const t = smoothstep(0, 1, (hour - a.hour) / (b.hour - a.hour));
    for (const key of ['zenith', 'horizon', 'light', 'sky', 'ground'] as const) {
      this[key].set(a[key]).lerp(this.other.set(b[key]), t);
    }
    this.strength = mix(a.strength, b.strength, t);
    this.fill = mix(a.fill, b.fill, t);
    this.fog = mix(a.fog, b.fog, t) * (1 + shade * 1.5) * (1 + rain * 0.9);

    const { nightEnds, nightStarts } = tuning.clock;
    const along = (hour - nightEnds + 0.4) / (nightStarts - nightEnds + 0.4);
    const arc = along * Math.PI;
    this.sun.set(Math.cos(arc), Math.sin(arc) * 0.85, -0.45).normalize();
    this.darkness = 1 - smoothstep(4.6, 5.6, hour) * (1 - smoothstep(19.9, 20.9, hour));
    // Trees shade the day, but moonlight is dim enough already.
    this.strength *= 1 - shade * 0.3 * (1 - this.darkness);
    this.fill *= 1 + shade * (this.darkness * 0.25 - 0.12);
    this.cloud = cloud;
    this.strength *= 1 - cloud * 0.68;
    this.fill *= 1 + cloud * 0.06;
    for (const key of ['zenith', 'horizon', 'light', 'sky'] as const) {
      const c = this[key];
      const grey = (c.r * 0.3 + c.g * 0.55 + c.b * 0.15) * (key === 'horizon' ? 0.72 : key === 'zenith' ? 1.25 : 0.9);
      c.lerp(this.other.setRGB(grey * 0.94, grey, grey * 1.05), cloud * 0.82);
    }
    // The sun hands over to the moon while both are faint.
    if (hour > 4.9 && hour < 20.4) this.from.copy(this.sun).setY(Math.max(0.09, this.sun.y)).normalize();
    else this.from.copy(moon);
  }
}
