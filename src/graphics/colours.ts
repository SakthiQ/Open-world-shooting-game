import { Color } from 'three';
import { noise, smoothstep } from '../rules/maths';
import { dugAt, grassAt, lawnAt, needlesAt } from '../rules/meadow';

const fresh = new Color('#6f8146');
const dry = new Color('#a59a57');
const straw = new Color('#b5a364');
const mud = new Color('#5f5340');
const dug = new Color('#6b553d');
const needles = new Color('#7d6041');

/** The colour of the grass here. The ground uses it too, so far grass fades into the hills. */
export function meadowColour(x: number, z: number, into: Color): Color {
  const height = grassAt(x, z);
  const patch = noise(x / 40 + 3, z / 40 + 60) * 0.65 + noise(x / 7, z / 7 + 20) * 0.35;
  into.copy(fresh).lerp(dry, smoothstep(0.3, 0.7, patch));
  into.lerp(straw, smoothstep(0.55, 1.05, height) * 0.65);
  return into;
}

export function groundColour(x: number, z: number, into: Color): Color {
  meadowColour(x, z, into);
  // Bare earth where little grows, but a rabbit's lawn is still green.
  return into.lerp(mud, (1 - smoothstep(0.02, 0.3, grassAt(x, z))) * (1 - lawnAt(x, z) * 0.7)).lerp(needles, needlesAt(x, z) * 0.85).lerp(dug, dugAt(x, z) * (0.55 + 0.45 * noise(x * 1.3, z * 1.3)));
}
