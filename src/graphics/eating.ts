import { CylinderGeometry, DodecahedronGeometry, Group, Mesh, MeshLambertMaterial, type Object3D } from 'three';
import { mix, smoothstep } from '../rules/maths';
import { cookedMeat } from './meat';

const bites = 3;

/** A gloved hand that brings a piece of meat up to your mouth, and takes it down smaller. */
export class Eating {
  readonly group = new Group();
  private readonly meat: Mesh;
  /** 0 with the hand down, 1 with it raised. The weapon makes way for it. */
  up = 0;

  constructor(model: Object3D, private readonly still: boolean) {
    const hand = model.getObjectByName('rightHand')!.clone();
    hand.position.set(0, 0, 0);
    this.meat = new Mesh(new DodecahedronGeometry(0.05).scale(0.8, 0.75, 1.35), new MeshLambertMaterial({ color: cookedMeat, flatShading: true }));
    this.meat.position.set(-0.012, 0.03, -0.045);
    // The meat sits on the end of a short stick, held in the fist.
    const stick = new Mesh(new CylinderGeometry(0.005, 0.006, 0.2, 5).rotateX(Math.PI / 2), new MeshLambertMaterial({ color: '#85705c', flatShading: true }));
    stick.position.copy(this.meat.position).multiplyScalar(0.35);
    stick.lookAt(this.meat.position.clone().multiplyScalar(3));
    this.group.add(hand, stick, this.meat);
    this.group.traverse((o) => { o.frustumCulled = false; });
    this.group.visible = false;
  }

  /** How far through the meal you are, from 0 to 1. */
  update(seconds: number, eating: number): void {
    this.up += (Number(eating > 0) - this.up) * (1 - Math.exp(-seconds * 9));
    this.group.visible = this.up > 0.02;
    if (!this.group.visible) return;
    // Up for each bite, and down a little to chew.
    const bite = this.still ? 0.5 : 0.5 - Math.cos(eating * bites * Math.PI * 2) * 0.5;
    this.meat.scale.setScalar(1 - 0.22 * Math.floor(eating * bites + 0.5));
    const near = smoothstep(0, 1, bite);
    this.group.position.set(mix(0.17, 0.07, near), mix(-0.62, mix(-0.24, -0.15, near), this.up), mix(-0.5, -0.36, near));
    this.group.rotation.set(mix(0.5, 0.75, near), 0.35, 0.25);
  }
}
