import { Color, Group, IcosahedronGeometry, InstancedMesh, MeshBasicMaterial, Object3D } from 'three';
import { randomFrom } from '../rules/maths';
import type { Daylight } from './daylight';

const count = 13;
const puffs = 6;

/** Fair-weather clouds: a few simple shapes far away, in one draw. They fade out as the whole sky turns grey. */
export class Clouds {
  readonly group = new Group();
  private readonly mesh: InstancedMesh<IcosahedronGeometry, MeshBasicMaterial>;
  private readonly tint = new Color();

  constructor() {
    const random = randomFrom(64);
    this.mesh = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshBasicMaterial({ fog: false }), count * puffs);
    const at = new Object3D();
    const shade = new Color();
    for (let i = 0; i < count; i++) {
      const way = (i / count) * Math.PI * 2 + random() * 0.3;
      const out = 480 + random() * 190;
      const high = 105 + random() * 95;
      const size = 15 + random() * 17;
      for (let k = 0; k < puffs; k++) {
        const along = (k - (puffs - 1) / 2) * size * 0.62;
        const big = size * (1 - Math.abs(k - 2.5) * 0.2) * (0.75 + random() * 0.35);
        at.position.set(Math.sin(way) * out + Math.cos(way) * along, high + big * 0.22, Math.cos(way) * out - Math.sin(way) * along);
        at.rotation.set(random(), random() * 6, 0);
        at.scale.set(big, big * 0.42, big);
        at.updateMatrix();
        this.mesh.setMatrixAt(i * puffs + k, at.matrix);
        this.mesh.setColorAt(i * puffs + k, shade.setScalar(0.93 + random() * 0.07));
      }
    }
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -0.5;
    this.group.add(this.mesh);
  }

  update(seconds: number, x: number, z: number, wind: number, light: Daylight): void {
    this.group.position.set(x, 0, z);
    this.group.rotation.y += seconds * wind * 0.00035;
    // Lit by the sky and warmed by the sun, so they turn gold and pink at both ends of the day.
    this.tint.copy(light.horizon).lerp(light.light, 0.42).multiplyScalar(0.55 + 0.5 * (1 - light.darkness));
    // Fading into the colour of the sky behind them is cheaper than being see-through, and shows no seams.
    const clear = 0.7 * (1 - light.cloud) * (1 - light.darkness * 0.82);
    this.mesh.material.color.copy(light.horizon).lerp(light.zenith, 0.5).lerp(this.tint, clear);
    this.mesh.visible = clear > 0.03;
  }
}
