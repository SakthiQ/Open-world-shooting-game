import { Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import type { Animal } from '../rules/animal';
import { skunkAnatomy } from '../rules/body';
import { clamp, turn } from '../rules/maths';
import { groundAt } from '../rules/meadow';
import { Skunk } from '../rules/skunk';
import { tuning } from '../settings/tuning';
import type { AnimalModel } from './herd';

/** The neck already leans this far forward in the model, and the hips are this high. */
const builtTilt = 1.35;
const hips = 0.17;
/** How far the tail lifts at each stage of its warning, from level. */
const tailAt = [-0.15, 0.35, 1.75, 2.1] as const;
const strideLength = 0.3;
const puffs = 26;
const cloudSeconds = 1.9;

/** Moves the skunk's skeleton to match what the rules say it is doing, and draws its spray. */
export class SkunkModel implements AnimalModel {
  readonly group = new Group();
  private readonly body = new Group();
  private readonly cloud = new Group();
  private readonly mist = new MeshBasicMaterial({ color: '#d3d760', transparent: true, depthWrite: false });
  private readonly bones: Record<string, Object3D> = {};
  private readonly now = { low: 0, neck: 1.35, roll: 0, going: 0, tail: 0 };
  private stride = 0;
  private sway = 0;
  private stampFor = 0;
  private time = Math.random() * 20;

  constructor(model: Object3D) {
    this.body.add(model);
    this.group.add(this.body, this.cloud);
    model.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      part.castShadow = true;
      part.frustumCulled = false;
    });
    for (const name of ['body', 'head', 'tail', 'brush', 'frontL', 'frontR', 'backL', 'backR']) {
      const found = model.getObjectByName(name);
      if (!found) throw new Error(`skunk.glb has no bone called ${name}`);
      this.bones[name] = found;
    }
    const puff = new IcosahedronGeometry(1, 1);
    for (let i = 0; i < puffs; i++) this.cloud.add(new Mesh(puff, this.mist));
    this.cloud.visible = false;
  }

  stamp(): void { this.stampFor = 0.36; }

  update(seconds: number, animal: Animal): void {
    const skunk = animal as Skunk;
    this.time += seconds;
    const { pose, stage } = skunk;
    const alive = skunk.life !== 'dead';
    const target = {
      ...skunkAnatomy.stance[pose], going: skunk.speed > 0.05 ? 1 : 0,
      roll: pose === 'dead' ? 1.5 : pose === 'down' ? 0.4 : 0,
      tail: skunk.life === 'well' ? skunk.mood === 'fleeing' ? 0.9 : tailAt[stage] : -0.3,
    };
    const ease = 1 - Math.exp(-seconds * (stage > 0 ? 7 : 5));
    for (const key of Object.keys(target) as (keyof typeof target)[]) this.now[key] += (target[key] - this.now[key]) * ease;
    const { low, neck, roll, going, tail } = this.now;

    const sin = Math.sin(skunk.heading);
    const cos = Math.cos(skunk.heading);
    const slope = Math.atan2(
      groundAt(skunk.x - sin * 0.25, skunk.z - cos * 0.25) - groundAt(skunk.x + sin * 0.25, skunk.z + cos * 0.25), 0.5);
    this.body.position.set(skunk.x, groundAt(skunk.x, skunk.z), skunk.z);
    this.body.rotation.set(slope, skunk.heading, 0, 'YXZ');
    this.body.scale.setScalar(skunk.size);

    this.stride += (skunk.speed * seconds * Math.PI * 2) / strideLength / (pose === 'run' ? 1.7 : 1);
    this.stampFor = Math.max(0, this.stampFor - seconds);
    const beat = this.stampFor > 0 ? Math.abs(Math.sin((this.stampFor / 0.36) * Math.PI * 2)) : 0;
    const down = clamp(roll / 1.5, 0, 1);
    const { body, head, tail: tailBone, brush } = this.bones as Record<'body' | 'head' | 'tail' | 'brush', Object3D>;
    body.position.y = hips - Math.max(0, low) * (1 - down) - down * 0.06 + Math.abs(Math.sin(this.stride)) * 0.008 * going + beat * 0.012;
    const breath = alive ? Math.sin(this.time * (skunk.life === 'well' ? 2.4 : 6)) * 0.01 : 0;
    // It waddles, rolling from side to side. Taking aim, it lifts its rear.
    body.rotation.set(breath + (stage === 3 ? 0.22 : 0) + beat * 0.05, Math.sin(this.stride) * 0.1 * going, roll + Math.sin(this.stride) * 0.07 * going);

    const look = alive ? clamp(turn(skunk.heading, skunk.facing), -1.5, 1.5) : 0;
    this.sway += (look - this.sway) * (1 - Math.exp(-seconds * 7));
    const dig = pose === 'graze' ? Math.sin(this.time * 9) * 0.09 : 0;
    head.rotation.set((neck - builtTilt) * 0.9 + dig, this.sway, 0, 'YXZ');
    tailBone.rotation.set(tail * 0.62, 0, Math.sin(this.time * 1.4) * 0.05 * Number(alive));
    brush.rotation.set(tail * 0.3 + (stage >= 2 ? Math.sin(this.time * 14) * 0.03 : 0), 0, 0);

    for (const [name, phase] of [['frontL', 0], ['backR', 0.5], ['frontR', Math.PI], ['backL', Math.PI + 0.5]] as const) {
      const front = name.startsWith('front');
      const side = name.endsWith('L') ? 1 : -1;
      const digging = pose === 'graze' && front ? Math.sin(this.time * 9 + side) * 0.35 - 0.2 : 0;
      const thump = front && side > 0 === Math.sin((this.stampFor / 0.36) * Math.PI * 2) > 0 ? beat * -0.75 : 0;
      this.bones[name]!.rotation.set(Math.sin(this.stride + phase) * 0.5 * going + digging + thump + down * side * 0.25, 0, 0);
    }
    this.spray(skunk);
  }

  /** A yellow cloud that shoots out behind it, spreads and fades. */
  private spray(skunk: Skunk): void {
    const age = skunk.sprayedAgo / cloudSeconds;
    this.cloud.visible = age < 1;
    if (!this.cloud.visible) return;
    if (skunk.sprayedAgo < 0.1) {
      const back = skunk.heading + Math.PI;
      this.cloud.position.set(skunk.x + Math.sin(back) * 0.2, groundAt(skunk.x, skunk.z) + 0.26, skunk.z + Math.cos(back) * 0.2);
      this.cloud.rotation.y = back;
    }
    this.mist.opacity = 0.34 * (1 - age) ** 1.2;
    const out = 1 - (1 - age) ** 3;
    this.cloud.children.forEach((puff, i) => {
      const along = ((i + 1) / puffs) * tuning.skunk.sprayWithin * out;
      const wide = along * 0.3;
      puff.position.set(Math.sin(i * 2.4) * wide * 0.8, 0.05 + along * 0.13 + Math.cos(i * 2.4) * wide * 0.45, along);
      puff.scale.setScalar(0.05 + along * 0.11 + age * 0.12);
    });
  }
}
