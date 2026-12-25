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
  zenith: '#0b1428', horizon: '#27384f', light: '#9db8e8', strength: 0.78,
  sky: '#4d6a9a', ground: '#171f2d', fill: 0.74, fog: 0.0036,
};

/** The day in keyframes. Everything between them is blended. */
const looks: readonly Look[] = [
  { hour: 0, ...night },
  { hour: 4.6, ...night },
  { hour: 5.3, zenith: '#33466f', horizon: '#c08a78', light: '#ffab74', strength: 0.75, sky: '#8391b0', ground: '#4b423f', fill: 1.05, fog: 0.0048 },
  { hour: 6.2, zenith: '#557cb0', horizon: '#f3bf87', light: '#ffb667', strength: 2.2, sky: '#a4b3cc', ground: '#6d5c40', fill: 1.02, fog: 0.0044 },
  { hour: 7.6, zenith: '#5589bd', horizon: '#f0d5a8', light: '#ffd08c', strength: 2.75, sky: '#b3c6da', ground: '#746a48', fill: 1.1, fog: 0.0036 },
  { hour: 9.6, zenith: '#4c84bd', horizon: '#cfdbdd', light: '#fff0d2', strength: 2.7, sky: '#bcd0de', ground: '#76744f', fill: 1.2, fog: 0.003 },
  { hour: 15.5, zenith: '#4a80b8', horizon: '#d3dad4', light: '#fff0cf', strength: 2.7, sky: '#bccedb', ground: '#77724c', fill: 1.2, fog: 0.0028 },
  { hour: 17.8, zenith: '#4c76ab', horizon: '#f0cb94', light: '#ffc983', strength: 2.65, sky: '#afb8c8', ground: '#705f41', fill: 1.1, fog: 0.0032 },
  { hour: 19.2, zenith: '#435a8e', horizon: '#ee9d68', light: '#ff9d5c', strength: 1.7, sky: '#969bb8', ground: '#55453e', fill: 1.02, fog: 0.0038 },
  { hour: 20, zenith: '#28386a', horizon: '#6d6f9f', light: '#a9a0c4', strength: 0.6, sky: '#6b7db0', ground: '#33334a', fill: 0.98, fog: 0.0042 },
  { hour: 21, ...night },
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

  /** What far things fade into. Warmer when you look towards a low sun. */
  readonly haze = new Color();
  /** How overcast it is, for the sun, the stars and the shadows. */
  cloud = 0;

  /** Shade is 1 under thick trees. Cloud and rain turn everything grey and soft. */
  update(hour: number, shade = 0, cloud = 0, rain = 0, mist = 0): void {
    const next = Math.max(1, looks.findIndex((l) => l.hour > hour));
    const a = looks[next - 1]!;
    const b = looks[next]!;
    const t = smoothstep(0, 1, (hour - a.hour) / (b.hour - a.hour));
    for (const key of ['zenith', 'horizon', 'light', 'sky', 'ground'] as const) {
      this[key].set(a[key]).lerp(this.other.set(b[key]), t);
    }
    this.strength = mix(a.strength, b.strength, t);
    this.fill = mix(a.fill, b.fill, t);
    this.fog = mix(a.fog, b.fog, t) * (1 + shade * 1.5) * (1 + rain * 0.9) * (1 + mist * (1 - rain) * 1.15);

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

  /** Warms the haze where you are looking, which costs nothing to draw. */
  lookTowards(yaw: number): void {
    const flat = Math.hypot(this.from.x, this.from.z);
    const facing = flat > 0 ? (-Math.sin(yaw) * this.from.x - Math.cos(yaw) * this.from.z) / flat : 0;
    const low = (1 - smoothstep(0.12, 0.6, this.from.y)) * (1 - this.darkness) * (1 - this.cloud);
    this.haze.copy(this.horizon).lerp(this.other.copy(this.light).multiplyScalar(1.12), Math.max(0, facing) ** 3 * low * 0.55);
  }
}
