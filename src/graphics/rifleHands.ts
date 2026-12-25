import { ConeGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, Vector3, type Object3D } from 'three';
import { mix, smoothstep } from '../rules/maths';
import type { Rifle } from '../rules/rifle';
import { tuning } from '../settings/tuning';

const muzzle = new Vector3(0, 0.04, -0.86);
const flashFor = 0.07;
const smokeFor = 1.6;

/** The rifle, seen from behind it. The bolt works after each shot, and it tips up to load. */
export class RifleHands {
  readonly group = new Group();
  private readonly bolt: Object3D;
  private readonly right: Object3D;
  private readonly flash: Mesh;
  private readonly smoke: Mesh<IcosahedronGeometry, MeshBasicMaterial>[];
  private step = 0;
  private since = Infinity;
  private tipped = 0;
  private lowered = 0;
  private raise = 1;

  constructor(model: Object3D, private readonly still: boolean) {
    const part = (name: string): Object3D => {
      const found = model.getObjectByName(name);
      if (!found) throw new Error(`rifle.glb has no part called ${name}`);
      return found;
    };
    this.bolt = part('bolt');
    this.right = part('rifleRight');
    this.flash = new Mesh(new ConeGeometry(0.05, 0.26, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.13), new MeshBasicMaterial({ color: '#ffd98a' }));
    this.flash.position.copy(muzzle);
    this.smoke = Array.from({ length: 5 }, () => new Mesh(new IcosahedronGeometry(0.05, 0), new MeshBasicMaterial({ color: '#cfccc4', transparent: true, depthWrite: false })));
    this.group.add(part('rifle'), this.bolt, part('rifleLeft'), this.right, this.flash, ...this.smoke);
    this.group.traverse((o) => { o.frustumCulled = false; });
  }

  fire(): void { this.since = 0; }
  /** Comes up from below, just after it is picked up. */
  takeOut(): void { this.raise = 0; }

  update(seconds: number, rifle: Rifle, speed: number, running: boolean): void {
    this.since += seconds;
    this.raise = Math.min(1, this.raise + seconds * 3);
    this.step += speed * seconds * 2.6;
    const ease = 1 - Math.exp(-seconds * 8);
    this.tipped += (Number(rifle.loading > 0) - this.tipped) * ease;
    this.lowered += (Number(running) - this.lowered) * ease;
    const swing = this.still ? 0 : Math.min(1, speed / 2);
    const kick = Math.exp(-this.since * 9) * Math.min(1, this.since * 60);
    const { tipped, lowered } = this;

    this.group.position.set(
      0.17 - tipped * 0.05 + Math.sin(this.step) * 0.01 * swing,
      -0.2 - lowered * 0.08 - (1 - this.raise) * 0.4 + Math.abs(Math.cos(this.step)) * 0.012 * swing + kick * 0.015,
      -0.4 + kick * 0.07,
    );
    this.group.rotation.set(0.03 + kick * 0.13 + tipped * 0.28 - lowered * 0.45, 0.05 + tipped * 0.3 + lowered * 0.75, tipped * -0.5 - lowered * 0.1);

    // Up, back, forward and down again.
    const worked = rifle.bolt > 0 ? 1 - rifle.bolt / tuning.rifle.boltSeconds : 1;
    const lift = smoothstep(0.2, 0.34, worked) * (1 - smoothstep(0.8, 0.92, worked));
    const back = smoothstep(0.34, 0.52, worked) * (1 - smoothstep(0.62, 0.8, worked));
    this.bolt.position.set(0, 0, back * 0.075);
    this.bolt.rotation.z = 0;
    // The bolt turns about its own middle, not about the trigger.
    const turned = lift * 1.05;
    this.bolt.rotation.z = turned;
    this.bolt.position.x = Math.sin(turned) * 0.041;
    this.bolt.position.y = 0.041 - Math.cos(turned) * 0.041;
    const hand = Math.max(lift, rifle.loading > 0 ? Math.sin(rifle.loading * Math.PI) : 0);
    this.right.position.set(hand * 0.035, hand * 0.05, back * 0.075 + hand * 0.01);

    this.flash.visible = this.since < flashFor;
    this.flash.scale.setScalar(mix(1, 0.4, this.since / flashFor));
    this.smoke.forEach((puff, i) => {
      const age = this.since / smokeFor - i * 0.03;
      puff.visible = age > 0 && age < 1;
      if (!puff.visible) return;
      puff.position.set(muzzle.x + Math.sin(i * 2.4) * 0.12 * age, muzzle.y + age * 0.22 + i * 0.01, muzzle.z - 0.1 - i * 0.07 - age * 0.3);
      puff.scale.setScalar(0.5 + age * 4);
      puff.material.opacity = 0.3 * (1 - age) ** 1.6;
    });
  }
}
