import { Euler, Group, Mesh, Quaternion, type Object3D } from 'three';
import type { Animal } from '../rules/animal';
import { squirrelAnatomy, type Pose } from '../rules/body';
import { clamp, turn } from '../rules/maths';
import { groundAt } from '../rules/meadow';
import type { AnimalModel } from './herd';

/** What each pose asks for: how far it sits up, and how far its tail curls back from upright. */
interface Acting { up: number; curl: number }
const acting: Record<Pose, Acting> = {
  walk: { up: 0, curl: 0.75 },
  graze: { up: 0.85, curl: 0 },
  drink: { up: 0, curl: 0.3 },
  rest: { up: 0.1, curl: -0.35 },
  watch: { up: 1, curl: 0.1 },
  check: { up: 0.4, curl: 0.1 },
  stamp: { up: 0, curl: 0.1 },
  run: { up: 0, curl: 1.15 },
  hide: { up: 0, curl: 1.1 },
  down: { up: 0, curl: 1 },
  dead: { up: 0, curl: 1.3 },
};
/** The neck already leans this far forward in the model, and the hips are this high. */
const builtTilt = 0.7;
const hips = 0.065;
const easy = 0.3;
const flatOut = 0.75;

/** Moves the squirrel's skeleton to match what the rules say it is doing, on the ground or on a trunk. */
export class SquirrelModel implements AnimalModel {
  readonly group = new Group();
  private readonly bones: Record<string, Object3D> = {};
  private readonly now = { low: 0, neck: 0.9, roll: 0, going: 0, wall: 0, ...acting.walk };
  /** How far it has turned on the trunk, from nose up to nose down. */
  private spin = 0;
  private bound = 0;
  private sway = 0;
  private flick = 0;
  private time = Math.random() * 20;
  private readonly tilt = new Quaternion();
  private readonly angles = new Euler(0, 0, 0, 'YXZ');

  constructor(model: Object3D) {
    this.group.add(model);
    model.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      part.castShadow = true;
      part.frustumCulled = false;
    });
    for (const name of ['body', 'head', 'tail', 'brush', 'frontL', 'frontR', 'backL', 'backR']) {
      const found = model.getObjectByName(name);
      if (!found) throw new Error(`squirrel.glb has no bone called ${name}`);
      this.bones[name] = found;
    }
  }

  stamp(): void { this.flick = 0.75; }

  update(seconds: number, squirrel: Animal): void {
    this.time += seconds;
    const { pose, cling } = squirrel;
    const alive = squirrel.life !== 'dead';
    const running = pose === 'run';
    const going = squirrel.speed > 0.05 ? 1 : 0;
    const target = {
      ...acting[pose], ...squirrelAnatomy.stance[pose], going, wall: cling ? 1 : 0,
      roll: pose === 'dead' && squirrel.up === 0 ? 1.5 : pose === 'down' ? 0.5 : 0,
    };
    // It sits up to eat, but not while it hops or holds on to a tree.
    if (going || cling) target.up = 0;
    const ease = 1 - Math.exp(-seconds * (pose === 'rest' ? 5 : 14));
    for (const key of Object.keys(target) as (keyof typeof target)[]) this.now[key] += (target[key] - this.now[key]) * ease;
    const { low, neck, roll, up, curl, wall } = this.now;

    const sin = Math.sin(squirrel.heading);
    const cos = Math.cos(squirrel.heading);
    const slope = Math.atan2(
      groundAt(squirrel.x - sin * 0.15, squirrel.z - cos * 0.15) - groundAt(squirrel.x + sin * 0.15, squirrel.z + cos * 0.15), 0.3);
    this.group.position.set(squirrel.x, groundAt(squirrel.x, squirrel.z) + squirrel.up, squirrel.z);
    // On a trunk it stands on the bark, so the whole body tips back a quarter turn.
    this.angles.set(slope * (1 - wall) - (wall * Math.PI) / 2, squirrel.heading, 0);
    this.group.quaternion.setFromEuler(this.angles);
    this.spin += ((cling === 'down' ? Math.PI : 0) - this.spin) * (cling ? 1 - Math.exp(-seconds * 11) : 1);
    this.angles.set(0, this.spin, 0);
    this.group.quaternion.multiply(this.tilt.setFromEuler(this.angles));
    this.group.scale.setScalar(squirrel.size);

    this.bound = going ? this.bound + (squirrel.speed * seconds * Math.PI * 2) / (running ? flatOut : easy) : 0;
    const lift = (1 - Math.cos(this.bound)) / 2 * this.now.going;
    const push = Math.sin(this.bound) * this.now.going;
    const { body, head, tail, brush } = this.bones as Record<'body' | 'head' | 'tail' | 'brush', Object3D>;
    const down = clamp(roll / 1.5, 0, 1);
    body.position.y = hips - Math.max(0, low) * (1 - down) - down * 0.02 + lift * (running ? 0.09 : 0.045) * (1 - wall * 0.8);
    const pitch = -up - push * (running ? 0.35 : 0.25) * (1 - wall * 0.5);
    const breath = alive ? Math.sin(this.time * (squirrel.life === 'well' ? 6 : 12)) * 0.015 : 0;
    body.rotation.set(pitch + breath, 0, roll);

    const look = alive && !cling ? clamp(turn(squirrel.heading, squirrel.facing), -1.3, 1.3) : 0;
    this.sway += (look - this.sway) * (1 - Math.exp(-seconds * 12));
    const nibble = pose === 'graze' && !going ? Math.sin(this.time * 19) * 0.07 : 0;
    head.rotation.set((neck - builtTilt) * 0.9 - pitch * 0.75 + nibble, this.sway, 0, 'YXZ');

    // Each scold jerks the tail.
    this.flick = Math.max(0, this.flick - seconds);
    const jerk = Math.sin(this.flick * 34) * Math.min(1, this.flick * 3);
    tail.rotation.set(-curl * 0.8 + jerk * 0.5 - pitch * 0.35, 0, 0);
    brush.rotation.set(-curl * 0.45 + jerk * 0.8 + push * 0.2, 0, alive ? Math.sin(this.time * 1.3) * 0.06 : 0.2);

    const reach = running ? 1.1 : 0.7;
    for (const side of ['L', 'R']) {
      const apart = side === 'L' ? 1 : -1;
      const front = this.bones[`front${side}`]!;
      const back = this.bones[`back${side}`]!;
      // Sitting up, it holds its food in both hands.
      const hold = clamp(up, 0, 1) * (pose === 'graze' ? -0.75 : 0.35);
      front.rotation.set(-push * reach + hold - wall * 0.5 + down * (-0.5 + apart * 0.15), 0, apart * wall * 0.45);
      back.rotation.set(push * reach - pitch * (1 - this.now.going) + wall * 0.35 + down * 0.6, 0, apart * wall * 0.35);
    }
  }
}
