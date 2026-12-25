import { Group, Mesh, type Object3D } from 'three';
import type { Animal } from '../rules/animal';
import { rabbitAnatomy, type Pose } from '../rules/body';
import { clamp, turn } from '../rules/maths';
import { groundAt } from '../rules/meadow';
import type { AnimalModel } from './herd';

/** What each pose asks for: how far it sits up, and how far its ears lie back. */
interface Acting { up: number; ears: number }
const acting: Record<Pose, Acting> = {
  walk: { up: 0, ears: 0.35 },
  graze: { up: -0.06, ears: 0.3 },
  drink: { up: -0.06, ears: 0.3 },
  rest: { up: 0, ears: 1.6 },
  watch: { up: 0.62, ears: -0.12 },
  check: { up: 0.3, ears: 0 },
  stamp: { up: 0, ears: 0.2 },
  run: { up: 0, ears: 1.75 },
  hide: { up: 0, ears: 2 },
  down: { up: 0, ears: 1.2 },
  dead: { up: 0, ears: 1 },
};
/** The neck already leans this far forward in the model, and the hips are this high. */
const builtTilt = 0.6;
const hips = 0.12;
/** Metres covered by one hop, at an easy pace and flat out. */
const easy = 0.35;
const flatOut = 1.5;

/** Moves the rabbit's skeleton to match what the rules say it is doing. */
export class RabbitModel implements AnimalModel {
  readonly group = new Group();
  private readonly bones: Record<string, Object3D> = {};
  private readonly now = { low: 0, neck: 0.75, roll: 0, going: 0, ...acting.walk };
  private hop = 0;
  private sway = 0;
  private thumpFor = 0;
  private time = Math.random() * 20;

  constructor(model: Object3D) {
    this.group.add(model);
    model.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      part.castShadow = true;
      part.frustumCulled = false;
    });
    for (const name of ['body', 'head', 'tail', 'earL', 'earR', 'frontL', 'frontR', 'backL', 'backR', 'footL', 'footR']) {
      const found = model.getObjectByName(name);
      if (!found) throw new Error(`rabbit.glb has no bone called ${name}`);
      this.bones[name] = found;
    }
  }

  stamp(): void { this.thumpFor = 0.3; }

  update(seconds: number, rabbit: Animal): void {
    this.time += seconds;
    const { pose } = rabbit;
    const alive = rabbit.life !== 'dead';
    const running = pose === 'run';
    const going = rabbit.speed > 0.05 ? 1 : 0;
    const target = {
      ...acting[pose], ...rabbitAnatomy.stance[pose], going,
      roll: pose === 'dead' ? 1.5 : pose === 'down' ? 0.5 : 0,
    };
    // A rabbit does everything quickly.
    const ease = 1 - Math.exp(-seconds * (pose === 'rest' ? 4 : 12));
    for (const key of Object.keys(target) as (keyof typeof target)[]) this.now[key] += (target[key] - this.now[key]) * ease;
    const { low, neck, roll, up, ears } = this.now;

    const sin = Math.sin(rabbit.heading);
    const cos = Math.cos(rabbit.heading);
    const slope = Math.atan2(
      groundAt(rabbit.x - sin * 0.2, rabbit.z - cos * 0.2) - groundAt(rabbit.x + sin * 0.2, rabbit.z + cos * 0.2), 0.4);
    this.group.position.set(rabbit.x, groundAt(rabbit.x, rabbit.z), rabbit.z);
    this.group.rotation.set(slope, rabbit.heading, 0, 'YXZ');
    this.group.scale.setScalar(rabbit.size);

    // Each hop starts from the ground, however short the last one was.
    this.hop = going ? this.hop + (rabbit.speed * seconds * Math.PI * 2) / (running ? flatOut : easy) : 0;
    const lift = (1 - Math.cos(this.hop)) / 2 * this.now.going;
    const push = Math.sin(this.hop) * this.now.going;
    const { body, head, tail } = this.bones as Record<'body' | 'head' | 'tail', Object3D>;
    // Lying on its side, its middle rests half its width above the ground.
    const down = clamp(roll / 1.5, 0, 1);
    body.position.y = hips - Math.max(0, low) * (1 - down) - down * 0.045 + lift * (running ? 0.2 : 0.055);
    const pitch = -up - push * (running ? 0.4 : 0.22);
    const breath = alive ? Math.sin(this.time * (rabbit.life === 'well' ? 5 : 11)) * 0.012 : 0;
    body.rotation.set(pitch + breath, 0, roll);

    const look = alive ? clamp(turn(rabbit.heading, rabbit.facing), -1.3, 1.3) : 0;
    this.sway += (look - this.sway) * (1 - Math.exp(-seconds * 10));
    const nibble = pose === 'graze' && !going ? Math.sin(this.time * 17) * 0.05 : 0;
    // The head stays level while the body tips.
    head.rotation.set((neck - builtTilt) * 0.85 - pitch * 0.8 + nibble, this.sway, 0, 'YXZ');
    for (const [name, side] of [['earL', 1], ['earR', -1]] as const) {
      const flick = alive && Math.sin(this.time * 1.9 + side * 2) > 0.97 ? 0.35 : 0;
      this.bones[name]!.rotation.set(-ears + flick - (running ? push * 0.2 : 0), side * 0.15, 0);
    }
    tail.rotation.x = running ? 0.5 : 0;

    this.thumpFor = Math.max(0, this.thumpFor - seconds);
    const thump = Math.sin((1 - this.thumpFor / 0.3) * Math.PI) * Number(this.thumpFor > 0);
    const reach = running ? 1.15 : 0.6;
    for (const side of ['L', 'R']) {
      const front = this.bones[`front${side}`]!;
      const back = this.bones[`back${side}`]!;
      const foot = this.bones[`foot${side}`]!;
      const apart = side === 'L' ? 1 : -1;
      // Front feet reach out as the back feet push off, then they cross over.
      front.rotation.x = -push * reach + lift * 0.25 - pitch * 0.35 + clamp(up, 0, 1) * 0.55 + down * (-0.5 + apart * 0.12);
      back.rotation.x = push * reach - pitch * (1 - this.now.going) + down * 0.45 + thump * -0.3;
      foot.rotation.x = Math.max(0, push) * reach * 0.7 + down * (0.5 + apart * 0.1) + thump * 0.6;
    }
  }
}
