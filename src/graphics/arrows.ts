import { Group, Quaternion, Vector3, type Object3D } from 'three';
import type { Arrow } from '../rules/bow';

const forward = new Vector3(0, 0, -1);

/** Arrows in the air and in the ground. */
export class Arrows {
  readonly group = new Group();
  private readonly shown = new Map<Arrow, Object3D>();
  private readonly way = new Vector3();
  private readonly turned = new Quaternion();

  constructor(private readonly model: Object3D) {}

  update(arrows: readonly Arrow[]): void {
    for (const [arrow, mesh] of this.shown) {
      if (arrows.includes(arrow) && arrow.state !== 'inside' && !arrow.bullet) continue;
      this.group.remove(mesh);
      this.shown.delete(arrow);
    }
    for (const a of arrows) {
      if (a.state === 'inside' || a.bullet) continue;
      let mesh = this.shown.get(a);
      if (!mesh) {
        mesh = this.model.clone();
        this.shown.set(a, mesh);
        this.group.add(mesh);
      }
      this.way.set(a.vx, a.vy, a.vz).normalize();
      mesh.quaternion.copy(this.turned.setFromUnitVectors(forward, this.way));
      // The rules follow the point, and the model starts at the nock.
      mesh.position.set(a.x, a.y, a.z).addScaledVector(this.way, a.state === 'stuck' ? -0.72 : -0.8);
    }
  }
}
