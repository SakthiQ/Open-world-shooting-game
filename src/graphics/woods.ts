import {
  BufferGeometry, Color, ConeGeometry, CylinderGeometry, Group, InstancedMesh, MeshLambertMaterial, Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { brushAt, forestBlockers, logs, underTrees } from '../rules/forest';
import { distance, randomFrom, type Point } from '../rules/maths';
import { grassAt, groundAt, isInside } from '../rules/meadow';
import { tuning } from '../settings/tuning';
import { paint } from './scenery';

const { forest } = tuning;

function whole(parts: BufferGeometry[]): BufferGeometry {
  const all = mergeGeometries(parts);
  all.computeVertexNormals();
  return all;
}

/** A tall forest pine: a long bare trunk with broken stubs, and a dark crown. One metre tall, but as wide as it should be. */
function tallPine(): BufferGeometry {
  const parts = [paint(new CylinderGeometry(0.17, 0.35, 0.86, 8, 1, true).translate(0, 0.4, 0), '#6a5445')];
  for (const [y, r, h, c] of [[0.42, 2.5, 0.2, '#3c4d38'], [0.56, 2.15, 0.21, '#43553d'], [0.71, 1.65, 0.21, '#4b5e43'], [0.89, 1.0, 0.24, '#55694a']] as const) {
    parts.push(paint(new ConeGeometry(r, h, 7, 1).rotateY(y * 11).translate(0, y, 0), c));
  }
  for (const [y, turn, long] of [[0.13, 0.4, 0.7], [0.2, 2.5, 1.0], [0.26, 4.4, 0.9], [0.3, 1.3, 1.2]] as const) {
    parts.push(paint(new CylinderGeometry(0.012, 0.045, long, 3, 1, true).rotateZ(-Math.PI / 2).scale(1, 0.07, 1).translate(long / 2 + 0.2, 0, 0).rotateY(turn).translate(0, y, 0), '#57463a'));
  }
  return whole(parts);
}

/** A young fir, bushy right down to the ground. One metre tall and one across. */
function youngFir(): BufferGeometry {
  return whole(([[0.24, 0.5, 0.44, '#4c6a42'], [0.5, 0.39, 0.42, '#557649'], [0.79, 0.25, 0.46, '#628453']] as const)
    .map(([y, r, h, c]) => paint(new ConeGeometry(r, h, 7, 1).rotateY(y * 8).translate(0, y, 0), c)));
}

/** A fallen trunk lying along z, one metre long and one metre through, with moss on top. */
function fallenLog(): BufferGeometry {
  const bark = paint(new CylinderGeometry(0.46, 0.5, 1, 9, 1, true).rotateX(Math.PI / 2), '#6b5646');
  const colour = bark.getAttribute('color');
  const position = bark.getAttribute('position');
  const moss = new Color('#5f7440');
  for (let i = 0; i < position.count; i += 3) {
    const up = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3;
    if (up > 0.28) for (let k = 0; k < 3; k++) moss.toArray(colour.array, (i + k) * 3);
  }
  const end = (z: number): BufferGeometry => paint(new ConeGeometry(z < 0 ? 0.5 : 0.46, 0.012, 9).rotateX(z < 0 ? -Math.PI / 2 : Math.PI / 2).translate(0, 0, z), '#b89a6d');
  return whole([bark, end(-0.5), end(0.5)]);
}

/** A tangle of dead sticks. */
function deadSticks(): BufferGeometry {
  const random = randomFrom(40);
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const long = 0.5 + random() * 0.75;
    parts.push(paint(new CylinderGeometry(0.008, 0.022, long, 3, 1, true)
      .rotateZ(Math.PI / 2 - (0.05 + random() * 0.5)).rotateY(random() * 6.3).translate((random() - 0.5) * 0.9, 0.05 + random() * 0.16, (random() - 0.5) * 0.9),
    ['#9b7a54', '#86684a', '#ab8a60'][i % 3]!));
  }
  return whole(parts);
}

/** Pale fern fronds in a low fan. */
function fern(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    parts.push(paint(new ConeGeometry(0.13, 0.8, 3, 1).scale(1, 1, 0.12).translate(0, 0.4, 0).rotateX(0.55 + (i % 3) * 0.2).rotateY((i / 7) * Math.PI * 2), i % 2 ? '#6b8f48' : '#5d8140'));
  }
  return whole(parts);
}

const fernsAt = (x: number, z: number): boolean => underTrees(x, z) > 0.6 && grassAt(x, z) > 0.62;

const patch = 32;
/** Small things are only drawn this near, in square patches. */
const seenFrom = { low: 42, usual: 62 };

/** Everything that grows or has fallen in the forest. */
export class Woods {
  readonly group = new Group();
  private readonly patches: { mesh: InstancedMesh; middle: Point }[] = [];

  constructor() {
    const solid = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const at = new Object3D();
    const random = randomFrom(31);
    const tint = new Color();
    const plant = <T extends Point>(shape: BufferGeometry, list: readonly T[], pose: (thing: T) => void, varies = 0.26): InstancedMesh => {
      const mesh = new InstancedMesh(shape, solid, list.length);
      list.forEach((thing, i) => {
        at.position.set(thing.x, groundAt(thing.x, thing.z), thing.z);
        at.rotation.set(0, random() * Math.PI * 2, 0);
        at.scale.setScalar(1);
        pose(thing);
        at.updateMatrix();
        mesh.setMatrixAt(i, at.matrix);
        mesh.setColorAt(i, tint.setScalar(1 - varies / 2 + random() * varies));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    };

    const ofKind = (kind: string): typeof forestBlockers => forestBlockers.filter((b) => b.kind === kind);
    const tall = tallPine();
    const pines = plant(tall, ofKind('pine'), (b) => { const wide = 0.85 + random() * 0.45; at.position.y -= 0.15; at.scale.set(wide, b.height, wide); at.rotation.z = (random() - 0.5) * 0.04; });
    const firs = plant(youngFir(), ofKind('fir'), (b) => { const wide = b.height * (0.62 + random() * 0.15); at.position.y -= 0.05; at.scale.set(wide, b.height, wide); });
    const fallen = plant(fallenLog(), logs, (l) => {
      // Lies along the slope, half sunk where it has been for years.
      const half = l.length / 2;
      const [sin, cos] = [Math.sin(l.heading) * half, Math.cos(l.heading) * half];
      const rise = groundAt(l.x + sin, l.z + cos) - groundAt(l.x - sin, l.z - cos);
      at.position.y += l.radius * 0.8;
      at.rotation.set(-Math.atan2(rise, l.length), l.heading, 0, 'YXZ');
      at.scale.set(l.radius * 2.2, l.radius * 2.2, l.length + l.radius);
    });
    at.rotation.order = 'XYZ';
    // A wall of trees past the edge.
    const beyond: (Point & { height: number })[] = [];
    while (beyond.length < 420) {
      const a = random() * Math.PI * 2;
      const r = forest.radius + 1 + random() ** 1.3 * 75;
      const p = { x: forest.x + Math.sin(a) * r, z: forest.z + Math.cos(a) * r, height: 12 + random() * 11 };
      if (!isInside(p, -1.5)) beyond.push(p);
    }
    const wall = plant(tall, beyond, (b) => { const wide = 0.9 + random() * 0.6; at.position.y -= 0.3; at.scale.set(wide, b.height, wide); });
    wall.castShadow = false;
    this.group.add(pines, firs, fallen, wall);

    const small = (shape: BufferGeometry, every: number, here: (x: number, z: number) => boolean, size: readonly [number, number]): void => {
      const found = new Map<string, Point[]>();
      for (let x = -forest.radius; x < forest.radius; x += every) for (let z = forest.begins - 5; z < forest.z + forest.radius; z += every) {
        const p = { x: x + (random() - 0.5) * every, z: z + (random() - 0.5) * every };
        if (!here(p.x, p.z) || !isInside(p, 2)) continue;
        const key = `${Math.floor(p.x / patch)},${Math.floor(p.z / patch)}`;
        found.get(key)?.push(p) ?? found.set(key, [p]);
      }
      for (const [key, list] of found) {
        const [i, j] = key.split(',').map(Number) as [number, number];
        const mesh = plant(shape, list, () => { at.scale.setScalar(size[0] + random() * (size[1] - size[0])); at.position.y -= 0.03; });
        mesh.castShadow = false;
        this.patches.push({ mesh, middle: { x: (i + 0.5) * patch, z: (j + 0.5) * patch } });
        this.group.add(mesh);
      }
    };
    small(deadSticks(), 1.7, (x, z) => brushAt(x, z) > 0.5, [0.85, 1.5]);
    small(fern(), 2.3, fernsAt, [0.75, 1.25]);
  }

  update(from: Point, low: boolean): void {
    const reach = (low ? seenFrom.low : seenFrom.usual) + patch * 0.6;
    for (const { mesh, middle } of this.patches) mesh.visible = distance(from, middle) < reach;
  }
}
