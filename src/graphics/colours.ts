import { Color } from 'three';
import { noise, smoothstep } from '../rules/maths';
import { brushAt, gladeAt, toTrail, underTrees } from '../rules/forest';
import { dugAt, grassAt, lawnAt, needlesAt } from '../rules/meadow';

const fresh = new Color('#6f8146');
const dry = new Color('#a59a57');
const straw = new Color('#b5a364');
const mud = new Color('#5f5340');
const dug = new Color('#6b553d');
const needles = new Color('#7d6041');
const fern = new Color('#55743b');
const moss = new Color('#6c7a40');
const floor = new Color('#574a3b');
const brush = new Color('#7f6a4c');
const worn = new Color('#90805f');
const among = new Color();

/** The colour of the grass here. The ground uses it too, so far grass fades into the hills. */
export function meadowColour(x: number, z: number, into: Color, height = grassAt(x, z)): Color {
  const patch = noise(x / 40 + 3, z / 40 + 60) * 0.65 + noise(x / 7, z / 7 + 20) * 0.35;
  into.copy(fresh).lerp(dry, smoothstep(0.3, 0.7, patch));
  into.lerp(straw, smoothstep(0.55, 1.05, height) * 0.65);
  const under = underTrees(x, z);
  // Ferns and moss under the trees, and meadow grass in the glades.
  return under > 0 ? into.lerp(among.copy(fern).lerp(moss, patch), under * (1 - gladeAt(x, z) * 0.6)) : into;
}

export function groundColour(x: number, z: number, into: Color): Color {
  const height = grassAt(x, z);
  meadowColour(x, z, into, height);
  const under = underTrees(x, z);
  if (under > 0) {
    // Dark needles, with dry brush standing out, so you can see where not to step.
    into.lerp(floor, under * (1 - gladeAt(x, z)) * (1 - smoothstep(0.3, 0.7, height) * 0.6));
    into.lerp(brush, brushAt(x, z) * 0.85).lerp(worn, under * (1 - smoothstep(0.9, 2.2, toTrail(x, z))) * 0.9);
    return into.lerp(needles, needlesAt(x, z) * 0.6).lerp(dug, dugAt(x, z) * 0.8);
  }
  // Bare earth where little grows, but a rabbit's lawn is still green.
  return into.lerp(mud, (1 - smoothstep(0.02, 0.3, height)) * (1 - lawnAt(x, z) * 0.7)).lerp(needles, needlesAt(x, z) * 0.85).lerp(dug, dugAt(x, z) * (0.55 + 0.45 * noise(x * 1.3, z * 1.3)));
}
