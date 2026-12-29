import { Color, Group, IcosahedronGeometry, InstancedMesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, TetrahedronGeometry, Vector3 } from 'three';
import type { Impact } from '../rules/world';

interface Bit { at: Vector3; way: Vector3; age: number; lasts: number; size: number; colour: Color; falls: number; floor: number }
const chips = 90;
const puffs = 24;
const sparks = 40;

/** What flies off each surface: the chips, the dust, and how much of both. */
const looks = {
  rock: { chip: ['#8c8b83', '#6f6e68'], dust: '#b9b5a8', amount: 9 },
  wood: { chip: ['#8a6a4c', '#c79c6b'], dust: '#a88d6d', amount: 9 },
  dirt: { chip: ['#5b4632', '#7a6243'], dust: '#a08a68', amount: 10 },
  water: { chip: ['#d5e4e6', '#a9c6cc'], dust: '#dfeaea', amount: 14 },
} as const;

/** Chips, dust and sparks where a shot lands. A bullet throws up far more than an arrow. */
export class Impacts {
  readonly group = new Group();
  private readonly sets = {
    chips: { list: [] as Bit[], most: chips, mesh: new InstancedMesh(new TetrahedronGeometry(1), new MeshLambertMaterial({ flatShading: true }), chips) },
    puffs: { list: [] as Bit[], most: puffs, mesh: new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshLambertMaterial({ transparent: true, opacity: 0.42, depthWrite: false, flatShading: true }), puffs) },
    sparks: { list: [] as Bit[], most: sparks, mesh: new InstancedMesh(new TetrahedronGeometry(1).scale(0.35, 0.35, 2.4), new MeshBasicMaterial({ toneMapped: false }), sparks) },
  };
  private readonly one = new Object3D();
  private readonly look = new Vector3();

  constructor(private readonly calm: boolean) {
    for (const { mesh, most } of Object.values(this.sets)) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      // Gives every one a colour of its own from the start.
      for (let i = 0; i < most; i++) mesh.setColorAt(i, new Color());
      this.group.add(mesh);
    }
  }

  private add(set: keyof Impacts['sets'], bit: Omit<Bit, 'age'>): void {
    const { list, most } = this.sets[set];
    if (list.length >= most) list.shift();
    list.push({ ...bit, age: 0 });
  }

  burst({ x, y, z, on, bullet }: Impact): void {
    const { chip, dust, amount } = looks[on];
    const strong = bullet ? 1 : 0.4;
    const some = (n: number): number => Math.max(1, Math.round(n * strong * (this.calm ? 0.5 : 1)));
    const way = (out: number, up: number): Vector3 => new Vector3((Math.random() - 0.5) * out, up * (0.4 + Math.random() * 0.6), (Math.random() - 0.5) * out).multiplyScalar(0.5 + strong * 0.5);
    for (let i = 0; i < some(amount); i++) {
      this.add('chips', { at: new Vector3(x, y + 0.03, z), way: way(4.2, on === 'water' ? 5.4 : 4.6), lasts: 0.9 + Math.random() * 0.5, size: (0.022 + Math.random() * 0.035) * (0.6 + strong * 0.5), colour: new Color(chip[i % 2]!), falls: 9.81, floor: y - 0.05 });
    }
    for (let i = 0; i < some(6); i++) {
      this.add('puffs', { at: new Vector3(x, y + 0.08, z), way: way(1.6, 2.2), lasts: 0.8 + Math.random() * 0.7, size: 0.12 + strong * 0.42, colour: new Color(dust), falls: 0, floor: -Infinity });
    }
    // Only metal at full speed on stone strikes sparks.
    if (on === 'rock') for (let i = 0; i < (bullet ? 14 : 3); i++) {
      this.add('sparks', { at: new Vector3(x, y + 0.03, z), way: way(7, 4.5), lasts: 0.18 + Math.random() * 0.25, size: 0.02, colour: new Color('#ffcf6b').multiplyScalar(2.2), falls: 9.81, floor: y - 0.05 });
    }
  }

  update(seconds: number, wind: { direction: number; speed: number }): void {
    for (const [name, set] of Object.entries(this.sets)) {
      set.list = set.list.filter((b) => (b.age += seconds) < b.lasts);
      const { list, mesh } = set;
      mesh.count = list.length;
      mesh.visible = list.length > 0;
      if (!mesh.visible) continue;
      list.forEach((b, i) => {
        const part = b.age / b.lasts;
        b.way.y -= b.falls * seconds;
        if (name === 'puffs') {
          // Dust slows down at once, and then goes wherever the wind does.
          b.way.multiplyScalar(Math.exp(-seconds * 3));
          b.at.x += Math.sin(wind.direction) * wind.speed * 0.35 * seconds;
          b.at.z += Math.cos(wind.direction) * wind.speed * 0.35 * seconds;
        }
        b.at.addScaledVector(b.way, seconds);
        if (b.at.y < b.floor) { b.at.y = b.floor; b.way.set(0, 0, 0); }
        this.one.position.copy(b.at);
        if (name === 'sparks') this.one.lookAt(this.look.copy(b.at).add(b.way));
        else this.one.rotation.set(i + b.age * 7, i * 2 + b.age * 5, 0);
        this.one.scale.setScalar(name === 'puffs' ? b.size * (0.5 + part * 1.8) * Math.min(1, (1 - part) * 2.5) : b.size * Math.min(1, (1 - part) * 3));
        this.one.updateMatrix();
        mesh.setMatrixAt(i, this.one.matrix);
        mesh.setColorAt(i, b.colour);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }
}
