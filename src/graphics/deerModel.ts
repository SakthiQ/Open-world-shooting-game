import { Group, Mesh, type Object3D } from 'three';
import type { Pose } from '../rules/body';
import { stance } from '../rules/body';
import type { Animal } from '../rules/animal';
import { clamp, directionTo, turn } from '../rules/maths';
import { groundAt } from '../rules/meadow';
import type { AnimalModel } from './herd';

interface Leg { hip: Object3D; knee: Object3D; front: boolean; side: number }

/** What each pose asks of the body, beyond its stance. The model eases from one to the next. */
interface Acting { nose: number; tail: number; ears: number; listen: number }

const acting: Record<Pose, Acting> = {
  walk: { nose: 0.1, tail: 0, ears: 0.2, listen: 0 },
  graze: { nose: 1.15, tail: 0, ears: 0.4, listen: 0 },
  drink: { nose: 1.1, tail: 0, ears: 0.3, listen: 0 },
  rest: { nose: 0.1, tail: 0, ears: 0.2, listen: 0 },
  watch: { nose: -0.02, tail: 0.3, ears: -0.2, listen: 1 },
  check: { nose: 0.25, tail: 0.25, ears: -0.2, listen: 1 },
  stamp: { nose: 0.05, tail: 1.6, ears: -0.25, listen: 1 },
  run: { nose: 0.15, tail: 2.5, ears: 0.9, listen: 0 },
  hide: { nose: 0, tail: 0.6, ears: -0.2, listen: 1 },
  down: { nose: 0.7, tail: 0, ears: 0.8, listen: 0 },
  dead: { nose: 1.1, tail: 0, ears: 0.6, listen: 0 },
};

/** The neck already leans this far forward in the model. */
const builtTilt = 0.5;
const bodyHeight = 0.98;

/** Moves the deer's skeleton to match what the rules say it is doing. */
export class DeerModel implements AnimalModel {
  readonly group = new Group();
  private readonly body: Object3D;
  private readonly neck: Object3D;
  private readonly head: Object3D;
  private readonly tail: Object3D;
  private readonly ears: Object3D[];
  private readonly legs: Leg[];
  private readonly now = { low: 0, neck: 0.62, roll: 0, ...acting.walk };
  private stride = 0;
  private sway = 0;
  private stampFor = 0;
  private time = 0;

  constructor(model: Object3D) {
    this.group.add(model);
    model.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      part.castShadow = true;
      // Its skeleton carries it away from where the mesh thinks it is.
      part.frustumCulled = false;
    });
    const bone = (name: string): Object3D => {
      const found = model.getObjectByName(name);
      if (!found) throw new Error(`deer.glb has no bone called ${name}`);
      return found;
    };
    this.body = bone('body');
    this.neck = bone('neck');
    this.head = bone('head');
    this.tail = bone('tail');
    this.ears = [bone('earL'), bone('earR')];
    this.legs = ([['front', true], ['back', false]] as const).flatMap(([end, front]) =>
      ([['L', 1], ['R', -1]] as const).map(([name, side]) =>
        ({ hip: bone(`${end}${name}`), knee: bone(`${end}Knee${name}`), front, side })));
  }

  /** Makes the next stamp visible. */
  stamp(): void { this.stampFor = 0.4; }

  update(seconds: number, deer: Animal): void {
    this.time += seconds;
    const { pose } = deer;
    const target = { ...acting[pose], ...stance[pose], roll: pose === 'dead' ? 1.42 : pose === 'down' ? 0.22 : 0 };
    const quick = pose === 'dead' || pose === 'down' ? 5 : pose === 'watch' || pose === 'stamp' || pose === 'run' ? 9 : 3;
    const ease = 1 - Math.exp(-seconds * quick);
    for (const key of Object.keys(target) as (keyof typeof target)[]) this.now[key] += (target[key] - this.now[key]) * ease;

    const sin = Math.sin(deer.heading);
    const cos = Math.cos(deer.heading);
    const slope = Math.atan2(
      groundAt(deer.x - sin * 0.5, deer.z - cos * 0.5) - groundAt(deer.x + sin * 0.5, deer.z + cos * 0.5), 1);
    this.group.position.set(deer.x, groundAt(deer.x, deer.z), deer.z);
    this.group.rotation.set(slope, deer.heading, 0, 'YXZ');
    this.group.scale.setScalar(deer.size);

    const running = pose === 'run';
    this.stride += deer.speed * seconds * (running ? 1.35 : 4.6);
    const bounce = running ? Math.max(0, Math.sin(this.stride)) * 0.4 : Math.abs(Math.sin(this.stride)) * 0.018 * Math.min(1, deer.speed);
    this.body.position.y = bodyHeight - this.now.low + bounce;
    this.body.rotation.set(running ? Math.cos(this.stride) * -0.15 : 0, 0, this.now.roll);

    // The head turns by itself, shared between neck and skull.
    const alive = deer.life !== 'dead';
    const look = alive ? clamp(turn(deer.heading, deer.facing), -2.2, 2.2) : 0;
    this.sway += (look - this.sway) * (1 - Math.exp(-seconds * 8));
    const chew = pose === 'graze' ? Math.sin(this.time * 7) * 0.025 + Math.sin(this.time * 0.7) * 0.07 : 0;
    const breath = alive ? Math.sin(this.time * (deer.life === 'well' ? 1.6 : 4.5)) * (deer.life === 'well' ? 0.008 : 0.04) : 0;
    const neck = this.now.neck - builtTilt + chew + breath;
    this.neck.rotation.set(neck, this.sway * 0.55, 0, 'YXZ');
    this.head.rotation.set(this.now.nose - neck, this.sway * 0.45, 0, 'YXZ');

    const towards = clamp(turn(deer.facing, directionTo(deer, deer.attention)), -0.9, 0.9) * this.now.listen;
    this.ears.forEach((ear, i) => {
      const flick = alive && Math.sin(this.time * 2.3 + i * 2.1) > 0.985 ? 0.5 : 0;
      ear.rotation.set(-this.now.ears + flick, towards, 0);
    });
    this.tail.rotation.x = this.now.tail;
    if (pose === 'graze' && Math.sin(this.time * 1.7) > 0.9) this.tail.rotation.x += Math.sin(this.time * 30) * 0.3;
    if (pose === 'watch') this.tail.rotation.x += Math.sin(this.time * 14) * 0.16;

    this.stampFor = Math.max(0, this.stampFor - seconds);
    for (const leg of this.legs) this.moveLeg(leg, deer, running);
  }

  private moveLeg(leg: Leg, deer: Animal, running: boolean): void {
    // Lying on its side, the legs stretch out. Resting, they fold under.
    const stretched = clamp(this.now.roll / 1.42, 0, 1);
    const folded = clamp(this.now.low / 0.56, 0, 1) * (1 - stretched);
    let hip = 0;
    let knee = 0;
    if (running) {
      const phase = this.stride + (leg.front ? 0 : 1.1) + leg.side * 0.2;
      hip = Math.cos(phase) * 0.9;
      knee = leg.front ? Math.max(0, -Math.sin(phase)) * 1.3 : Math.max(0, Math.sin(phase)) * -0.8;
    } else if (deer.speed > 0.05) {
      const phase = this.stride + (leg.front === leg.side > 0 ? 0 : Math.PI);
      const reach = Math.min(1, deer.speed) * 0.4;
      hip = Math.sin(phase) * -reach;
      knee = Math.max(0, Math.cos(phase)) * reach * (leg.front ? 1.4 : -1);
    }
    if (this.stampFor > 0 && leg.front && leg.side > 0) {
      const lift = Math.sin((1 - this.stampFor / 0.4) * Math.PI);
      hip -= lift * 0.95;
      knee += lift * 1.4;
    }
    const upright = 1 - Math.max(folded, stretched);
    const loose = stretched * (leg.side > 0 ? 0.12 : -0.1);
    leg.hip.rotation.x = hip * upright + folded * (leg.front ? -1.15 : -1.0) + stretched * (leg.front ? -0.45 : 0.3) + loose;
    leg.knee.rotation.x = knee * upright + folded * (leg.front ? 2.35 : 2.3) + stretched * (leg.front ? 0.35 : -0.15);
  }
}
