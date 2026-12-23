import { BoxGeometry, Color, CylinderGeometry, Group, Mesh, MeshLambertMaterial, type BufferGeometry } from 'three';
import type { Deer, Pose } from '../rules/deer';
import { clamp, directionTo, turn } from '../rules/maths';
import { groundAt } from '../rules/meadow';

interface Leg { hip: Group; knee: Group; front: boolean; side: number }

/** What each pose asks of the body. The model eases from one to the next. */
interface Shape { neck: number; head: number; tail: number; ears: number; low: number; ear: number }

const shapes: Record<Pose, Shape> = {
  walk: { neck: 0.5, head: 0.25, tail: 0, ears: 0.2, low: 0, ear: 0 },
  graze: { neck: 2.05, head: 0.55, tail: 0, ears: 0.5, low: 0, ear: 0 },
  drink: { neck: 2.2, head: 0.5, tail: 0, ears: 0.4, low: 0.04, ear: 0 },
  rest: { neck: 0.35, head: 0.15, tail: 0, ears: 0.3, low: 0.55, ear: 0 },
  watch: { neck: 0.02, head: 0.1, tail: 0.25, ears: -0.25, low: 0, ear: 1 },
  check: { neck: 0.12, head: 0.3, tail: 0.2, ears: -0.25, low: 0, ear: 1 },
  stamp: { neck: -0.1, head: 0.05, tail: 1.5, ears: -0.3, low: 0, ear: 1 },
  run: { neck: 0.75, head: 0.1, tail: 2.5, ears: 0.9, low: 0, ear: 0 },
  hide: { neck: 0.05, head: 0.1, tail: 0.5, ears: -0.25, low: 0.06, ear: 1 },
};

/**
 * A stand-in deer made of blocks. Its head, ears and tail do the acting,
 * because the player has to read its mood from its body.
 */
export class DeerModel {
  readonly group = new Group();
  private readonly body = new Group();
  private readonly neck = new Group();
  private readonly head = new Group();
  private readonly tail = new Group();
  private readonly ears: Group[] = [];
  private readonly legs: Leg[] = [];
  private readonly now: Shape = { ...shapes.walk };
  private stride = 0;
  private sway = 0;
  private stampFor = 0;
  private time = 0;

  constructor() {
    const paint = (c: string): MeshLambertMaterial => new MeshLambertMaterial({ color: new Color(c), flatShading: true });
    const coat = paint('#8d8a82');
    const dark = paint('#5e5c57');
    const pale = paint('#d9d6cb');
    const add = (to: Group, shape: BufferGeometry, m: MeshLambertMaterial, x = 0, y = 0, z = 0): Mesh => {
      const mesh = new Mesh(shape, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      to.add(mesh);
      return mesh;
    };
    const taper = (top: number, bottom: number, length: number, squash = 0.8): BufferGeometry =>
      new CylinderGeometry(top, bottom, length, 7).scale(squash, 1, 1);

    this.group.add(this.body);
    this.body.position.y = 0.98;
    add(this.body, taper(0.3, 0.27, 0.62).rotateX(Math.PI / 2), coat, 0, 0.02, 0.36);
    add(this.body, taper(0.27, 0.28, 0.5).rotateX(Math.PI / 2), coat, 0, 0, -0.16);
    add(this.body, taper(0.28, 0.2, 0.36).rotateX(Math.PI / 2), coat, 0, 0.03, -0.55);

    this.neck.position.set(0, 0.14, 0.58);
    this.body.add(this.neck);
    add(this.neck, taper(0.1, 0.17, 0.62), coat, 0, 0.27, 0);
    this.head.position.set(0, 0.56, 0);
    this.neck.add(this.head);
    add(this.head, new BoxGeometry(0.17, 0.18, 0.24), coat, 0, 0.04, 0.05);
    add(this.head, new CylinderGeometry(0.045, 0.085, 0.24, 6).rotateX(Math.PI / 2), coat, 0, 0, 0.26);
    add(this.head, new BoxGeometry(0.07, 0.05, 0.04), dark, 0, 0.01, 0.38);
    for (const side of [-1, 1]) {
      add(this.head, new BoxGeometry(0.02, 0.04, 0.045), dark, side * 0.086, 0.07, 0.1);
      const ear = new Group();
      ear.position.set(side * 0.085, 0.11, -0.03);
      add(ear, new CylinderGeometry(0.012, 0.055, 0.2, 5).scale(1, 1, 0.45), coat, side * 0.03, 0.09, 0).rotation.z = -side * 0.45;
      this.head.add(ear);
      this.ears.push(ear);
      this.antler(side, dark, add);
    }

    this.tail.position.set(0, 0.14, -0.72);
    this.body.add(this.tail);
    add(this.tail, new BoxGeometry(0.12, 0.26, 0.03), coat, 0, -0.12, -0.02);
    // The white underside only shows when the tail goes up.
    add(this.tail, new BoxGeometry(0.15, 0.27, 0.025), pale, 0, -0.125, 0.012);

    for (const front of [true, false]) for (const side of [-1, 1]) {
      const hip = new Group();
      hip.position.set(side * 0.14, -0.1, front ? 0.46 : -0.52);
      const knee = new Group();
      knee.position.y = -0.44;
      add(hip, taper(front ? 0.08 : 0.11, 0.045, 0.46), coat, 0, -0.2, 0);
      add(knee, new CylinderGeometry(0.035, 0.026, 0.42, 5), coat, 0, -0.2, 0);
      add(knee, new BoxGeometry(0.055, 0.05, 0.08), dark, 0, -0.42, 0.01);
      hip.add(knee);
      this.body.add(hip);
      this.legs.push({ hip, knee, front, side });
    }
  }

  private antler(side: number, m: MeshLambertMaterial, add: (to: Group, s: BufferGeometry, m: MeshLambertMaterial, x: number, y: number, z: number) => Mesh): void {
    const beam = new Group();
    beam.position.set(side * 0.05, 0.13, 0);
    beam.rotation.set(-0.25, 0, -side * 0.5);
    add(beam, new CylinderGeometry(0.01, 0.018, 0.36, 5), m, 0, 0.17, 0);
    add(beam, new CylinderGeometry(0.005, 0.012, 0.17, 4), m, 0, 0.2, 0.06).rotation.x = 0.8;
    add(beam, new CylinderGeometry(0.005, 0.011, 0.14, 4), m, 0, 0.32, 0.05).rotation.x = 0.7;
    this.head.add(beam);
  }

  /** Makes the next stamp visible. */
  stamp(): void { this.stampFor = 0.4; }

  update(seconds: number, deer: Deer): void {
    this.time += seconds;
    const target = shapes[deer.pose];
    const quick = deer.pose === 'watch' || deer.pose === 'stamp' || deer.pose === 'run' ? 9 : 3;
    const ease = 1 - Math.exp(-seconds * quick);
    for (const key of Object.keys(target) as (keyof Shape)[]) this.now[key] += (target[key] - this.now[key]) * ease;

    const sin = Math.sin(deer.heading);
    const cos = Math.cos(deer.heading);
    const slope = Math.atan2(
      groundAt(deer.x - sin * 0.5, deer.z - cos * 0.5) - groundAt(deer.x + sin * 0.5, deer.z + cos * 0.5), 1);
    this.group.position.set(deer.x, groundAt(deer.x, deer.z), deer.z);
    this.group.rotation.set(slope, deer.heading, 0, 'YXZ');

    const running = deer.pose === 'run';
    this.stride += deer.speed * seconds * (running ? 1.35 : 4.6);
    const bounce = running ? Math.max(0, Math.sin(this.stride)) * 0.42 : Math.abs(Math.sin(this.stride)) * 0.02 * Math.min(1, deer.speed);
    this.body.position.y = 0.98 - this.now.low + bounce;
    this.body.rotation.x = running ? Math.cos(this.stride) * -0.16 : 0;

    // The head turns by itself, shared between neck and skull.
    const look = clamp(turn(deer.heading, deer.facing), -2.2, 2.2);
    this.sway += (look - this.sway) * (1 - Math.exp(-seconds * 8));
    const chew = deer.pose === 'graze' ? Math.sin(this.time * 7) * 0.03 + Math.sin(this.time * 0.7) * 0.08 : 0;
    this.neck.rotation.set(this.now.neck + chew, this.sway * 0.55, 0, 'YXZ');
    this.head.rotation.set(this.now.head - this.now.neck * 0.32, this.sway * 0.45, 0, 'YXZ');

    const towards = clamp(turn(deer.facing, directionTo(deer, deer.attention)), -0.9, 0.9) * this.now.ear;
    this.ears.forEach((ear, i) => {
      const flick = Math.sin(this.time * 2.3 + i * 2.1) > 0.985 ? 0.5 : 0;
      ear.rotation.set(-this.now.ears + flick, towards, 0);
    });
    this.tail.rotation.x = this.now.tail + (deer.pose === 'graze' && Math.sin(this.time * 1.7) > 0.9 ? Math.sin(this.time * 30) * 0.3 : 0);
    if (deer.pose === 'watch') this.tail.rotation.x += Math.sin(this.time * 14) * 0.16;

    this.stampFor = Math.max(0, this.stampFor - seconds);
    this.legs.forEach((leg) => this.moveLeg(leg, deer, running));
  }

  private moveLeg(leg: Leg, deer: Deer, running: boolean): void {
    const folded = clamp(this.now.low / 0.55, 0, 1);
    let hip = 0;
    let knee = 0;
    if (running) {
      const phase = this.stride + (leg.front ? 0 : 1.1) + leg.side * 0.2;
      hip = Math.cos(phase) * 0.95;
      knee = leg.front ? Math.max(0, -Math.sin(phase)) * 1.3 : Math.max(0, Math.sin(phase)) * -0.9;
    } else if (deer.speed > 0.05) {
      const phase = this.stride + (leg.front === leg.side > 0 ? 0 : Math.PI);
      const reach = Math.min(1, deer.speed) * 0.42;
      hip = Math.sin(phase) * -reach;
      knee = Math.max(0, Math.cos(phase)) * reach * (leg.front ? 1.4 : -1.1);
    }
    if (this.stampFor > 0 && leg.front && leg.side > 0) {
      const lift = Math.sin((1 - this.stampFor / 0.4) * Math.PI);
      hip -= lift * 0.95;
      knee += lift * 1.4;
    }
    leg.hip.rotation.x = hip * (1 - folded) + folded * (leg.front ? -1.25 : -1.35);
    leg.knee.rotation.x = knee * (1 - folded) + folded * (leg.front ? 2.5 : 2.6);
  }
}
