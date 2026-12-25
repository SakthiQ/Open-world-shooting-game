import { Group, Mesh, type Object3D } from 'three';
import type { Animal } from '../rules/animal';
import { Bear } from '../rules/bear';
import { bearAnatomy, type Pose } from '../rules/body';
import { clamp, turn } from '../rules/maths';
import { groundAt } from '../rules/meadow';
import { tuning } from '../settings/tuning';
import type { AnimalModel } from './herd';

/** The neck already leans this far forward in the model, and the hips are this high. */
const builtTilt = 1.3;
const { hips, tip } = bearAnatomy.rears!;
const slowStride = 1.25;
const bound = 2.6;
/** How far the mouth opens at rest, when warning, and in a charge. */
const mouths = { none: 0, warning: 0.18, bluff: 0.3, faceOff: 0.35, charge: 0.55 };
const lying = new Set<Pose>(['rest', 'down']);

/** Moves the bear's skeleton to match what the rules say it is doing. A cub is the same bear, smaller. */
export class BearModel implements AnimalModel {
  readonly group = new Group();
  private readonly bones: Record<string, Object3D> = {};
  private readonly now = { low: 0, neck: 1.3, roll: 0, going: 0, up: 0, mouth: 0, lie: 0, run: 0 };
  private stride = 0;
  private sway = 0;
  private stampFor = 0;
  private time = Math.random() * 20;

  constructor(model: Object3D) {
    this.group.add(model);
    model.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      part.castShadow = true;
      part.frustumCulled = false;
    });
    for (const name of ['body', 'head', 'jaw', 'frontL', 'frontR', 'pawL', 'pawR', 'backL', 'backR', 'footL', 'footR']) {
      const found = model.getObjectByName(name);
      if (!found) throw new Error(`bear.glb has no bone called ${name}`);
      this.bones[name] = found;
    }
  }

  stamp(): void { this.stampFor = 0.5; }

  update(seconds: number, animal: Animal): void {
    this.time += seconds;
    const { pose, size } = animal;
    const bear = animal instanceof Bear ? animal : undefined;
    const young = size < 0.6;
    const alive = animal.life !== 'dead';
    const target = {
      ...bearAnatomy.stance[pose], going: animal.speed > 0.05 ? 1 : 0, run: pose === 'run' ? 1 : 0,
      roll: pose === 'dead' ? 1.45 : pose === 'down' ? 0.35 : 0,
      up: pose === 'watch' ? 1 : 0, lie: lying.has(pose) ? 1 : 0, mouth: bear ? mouths[bear.stand] : 0,
    };
    const ease = 1 - Math.exp(-seconds * (pose === 'dead' ? 6 : pose === 'run' || bear?.stand === 'charge' ? 9 : 4));
    for (const key of Object.keys(target) as (keyof typeof target)[]) this.now[key] += (target[key] - this.now[key]) * ease;
    const { low, neck, roll, going, up, mouth, lie, run } = this.now;

    const sin = Math.sin(animal.heading);
    const cos = Math.cos(animal.heading);
    const slope = Math.atan2(groundAt(animal.x - sin * 0.5, animal.z - cos * 0.5) - groundAt(animal.x + sin * 0.5, animal.z + cos * 0.5), 1);
    this.group.position.set(animal.x, groundAt(animal.x, animal.z), animal.z);
    this.group.rotation.set(slope * (1 - up), animal.heading, 0, 'YXZ');
    this.group.scale.setScalar(size);

    this.stride += (animal.speed * seconds * Math.PI * 2) / (pose === 'run' ? bound : slowStride) / Math.sqrt(size);
    const beat = Math.sin(this.stride);
    this.stampFor = Math.max(0, this.stampFor - seconds);
    const slap = Math.sin((1 - this.stampFor / 0.5) * Math.PI) * Number(this.stampFor > 0);
    const down = clamp(roll / 1.45, 0, 1);
    const { body, head, jaw } = this.bones as Record<'body' | 'head' | 'jaw', Object3D>;

    // A swipe winds up, then comes round fast.
    const swing = bear && bear.swinging >= 0 ? clamp(bear.swinging / tuning.bear.swipeSeconds, 0, 1) : 0;
    const raise = swing > 0 ? Math.sin(Math.min(1, swing / 0.6) * Math.PI * 0.5) : 0;
    const strike = swing > 0.6 ? (swing - 0.6) / 0.4 : 0;

    const rock = beat * 0.13 * run * going;
    const breath = alive ? Math.sin(this.time * (animal.life === 'well' ? 1.7 : 4)) * 0.008 : 0;
    body.position.y = hips.y - Math.max(0, low) * (1 - down) - down * 0.24 + (1 + Math.cos(this.stride)) * 0.05 * run * going + up * 0.06;
    body.rotation.set(-tip * up - rock + breath + slap * 0.06 - raise * 0.16, raise * 0.22 - strike * 0.5, roll + beat * 0.04 * going * (1 - run));

    const look = alive ? clamp(turn(animal.heading, animal.facing), -1.2, 1.2) : 0;
    this.sway += (look - this.sway) * (1 - Math.exp(-seconds * 5));
    // Its head swings low as it walks, and stays level when it stands up.
    head.rotation.set((neck - builtTilt) * 0.9 + up * 0.62 + rock * 0.8 + beat * 0.05 * going, this.sway + beat * 0.07 * going * (1 - run), 0, 'YXZ');
    head.scale.setScalar(young ? 1.28 : 1);
    const huff = bear && bear.stand !== 'none' ? Math.sin(this.time * 7) * 0.05 : 0;
    jaw.rotation.x = mouth + huff + (pose === 'graze' ? Math.abs(Math.sin(this.time * 5)) * 0.15 : 0);

    for (const [side, phase] of [['L', 0], ['R', Math.PI]] as const) {
      const out = side === 'L' ? 1 : -1;
      // Walking, opposite legs move together. Running, the front pair and the back pair take turns.
      const front = Math.sin(this.stride + phase * (1 - run) + (side === 'L' ? 0.35 * run : 0));
      const back = Math.sin(this.stride + phase * (1 - run) + Math.PI * (0.75 + 0.25 * run) + (side === 'L' ? 0.35 * run : 0));
      const reach = (0.42 + 0.4 * run) * going;
      const arm = side === 'R' ? raise * -1.5 + strike * 2.1 : 0;
      const pat = side === 'L' ? slap * -0.7 : 0;
      this.bones[`front${side}`]!.rotation.set(
        front * reach + up * (0.55 + Math.sin(this.time * 2 + out) * 0.05) - lie * 1.25 + arm + pat + down * out * 0.2, 0,
        out * up * 0.12 + (side === 'R' ? -raise * 0.5 + strike * 0.7 : 0));
      this.bones[`paw${side}`]!.rotation.set(Math.max(0, Math.cos(this.stride + phase * (1 - run))) * (0.5 + 0.3 * run) * going + up * 0.35 + lie * 0.1 - pat * 0.5, 0, 0);
      this.bones[`back${side}`]!.rotation.set(back * reach + up * tip * 0.96 - lie * 1.0 + down * out * 0.2, 0, 0);
      this.bones[`foot${side}`]!.rotation.set(Math.max(0, Math.cos(this.stride + phase * (1 - run) + Math.PI)) * 0.5 * going + lie * 0.85, 0, 0);
    }
  }
}
