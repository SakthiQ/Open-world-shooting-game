import {
  BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry,
  InstancedMesh, MeshLambertMaterial, Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { randomFrom } from '../rules/maths';
import { bearSpots, blockers, groundAt, isInside, oldPines } from '../rules/meadow';

export function paint(geometry: BufferGeometry, colour: string): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const c = new Color(colour);
  const position = flat.getAttribute('position');
  const values = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) c.toArray(values, i * 3);
  flat.setAttribute('color', new BufferAttribute(values, 3));
  flat.deleteAttribute('uv');
  return flat;
}

/** A pine one metre tall, scaled up for each tree. */
function pine(): BufferGeometry {
  const parts = [paint(new CylinderGeometry(0.014, 0.03, 0.3, 6).translate(0, 0.14, 0), '#5b5147')];
  for (const [y, r, h, c] of [[0.36, 0.2, 0.36, '#4a5743'], [0.58, 0.15, 0.34, '#52604a'], [0.82, 0.095, 0.36, '#5c6b52']] as const) {
    parts.push(paint(new ConeGeometry(r, h, 7).rotateY(y * 9).translate(0, y, 0), c));
  }
  const tree = mergeGeometries(parts);
  tree.computeVertexNormals();
  return tree;
}

/** An old pine, bare for the first few metres. One metre tall, but already as wide as it should be. */
function oldPine(): BufferGeometry {
  const parts = [paint(new CylinderGeometry(0.2, 0.36, 0.8, 9).translate(0, 0.375, 0), '#6d5646')];
  for (const [y, r, h, c] of [[0.52, 2.3, 0.26, '#46543f'], [0.68, 1.8, 0.27, '#4e5c45'], [0.87, 1.15, 0.28, '#5a6a4f']] as const) {
    parts.push(paint(new ConeGeometry(r, h, 8).rotateY(y * 9).translate(0, y, 0), c));
  }
  // Stubs of dead branches.
  for (const [y, turn] of [[0.2, 0.6], [0.27, 2.9], [0.33, 4.6]] as const) {
    parts.push(paint(new CylinderGeometry(0.02, 0.05, 0.5, 4).rotateZ(-Math.PI / 2).scale(1, 0.1, 1).translate(0.45, 0, 0).rotateY(turn).translate(0, y, 0), '#5f4a3a'));
  }
  const tree = mergeGeometries(parts);
  tree.computeVertexNormals();
  return tree;
}

/** A low bush covered in red berries. */
function berryBush(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const balls = [[0, 0.42, 0, 0.55, '#5d7d4c'], [0.42, 0.3, 0.12, 0.4, '#6b8c57'], [-0.36, 0.33, -0.2, 0.42, '#547345'], [0.02, 0.28, -0.45, 0.36, '#64854f']] as const;
  for (const [x, y, z, r, c] of balls) {
    parts.push(paint(new IcosahedronGeometry(r, 0).scale(1, 0.85, 1).rotateY(x * 7).translate(x, y, z), c));
  }
  for (const [x, y, z, r] of balls) {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + x * 9;
      const up = 0.05 + (i / 9) * 0.8;
      const out = Math.sqrt(1 - up * up) * r * 0.9;
      parts.push(paint(new IcosahedronGeometry(0.045, 0).translate(x + Math.sin(a) * out, y + up * r * 0.77, z + Math.cos(a) * out), '#c4302f'));
    }
  }
  const bush = mergeGeometries(parts);
  bush.computeVertexNormals();
  return bush;
}

function boulder(): BufferGeometry {
  const rock = new IcosahedronGeometry(1, 1);
  const p = rock.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const push = 0.86 + 0.24 * Math.sin(p.getX(i) * 5.1 + p.getY(i) * 3.7) * Math.cos(p.getZ(i) * 4.3);
    p.setXYZ(i, p.getX(i) * push, p.getY(i) * push, p.getZ(i) * push);
  }
  rock.computeVertexNormals();
  return paint(rock, '#85857c');
}

export function makeScenery(): Group {
  const group = new Group();
  const solid = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const at = new Object3D();
  const random = randomFrom(12);

  const rocks = blockers.filter((b) => b.kind === 'rock');
  const stones = new InstancedMesh(boulder(), solid, rocks.length);
  rocks.forEach((b, i) => {
    at.position.set(b.x, groundAt(b.x, b.z) + b.height * 0.3, b.z);
    at.rotation.set(0, random() * 6, 0);
    at.scale.set(b.radius, b.height * 0.72, b.radius);
    at.updateMatrix();
    stones.setMatrixAt(i, at.matrix);
  });

  const trees = blockers.filter((b) => b.kind === 'tree').filter((b) => !oldPines.includes(b)).map((b) => ({ x: b.x, z: b.z, height: b.height }));
  const cast = trees.length;
  // The forest around the edge, thicker further out.
  while (trees.length < cast + 620) {
    const a = random() * Math.PI * 2;
    const r = 200 + random() ** 0.8 * 95;
    const p = { x: Math.sin(a) * r, z: Math.cos(a) * r, height: 9 + random() * 9 };
    // To the north, the real forest stands instead.
    if (!isInside(p, -4)) trees.push(p);
  }
  const shape = pine();
  const plant = (list: typeof trees): InstancedMesh => {
    const mesh = new InstancedMesh(shape, solid, list.length);
    list.forEach((t, i) => {
      at.position.set(t.x, groundAt(t.x, t.z) - 0.2, t.z);
      at.rotation.set(0, random() * 6, 0);
      at.scale.set(t.height * (0.8 + random() * 0.4), t.height, t.height * (0.8 + random() * 0.4));
      at.updateMatrix();
      mesh.setMatrixAt(i, at.matrix);
      mesh.setColorAt(i, new Color().setScalar(0.85 + random() * 0.3));
    });
    return mesh;
  };
  const inside = plant(trees.slice(0, cast));
  const border = plant(trees.slice(cast));
  const old = new InstancedMesh(oldPine(), solid, oldPines.length);
  oldPines.forEach((t, i) => {
    at.position.set(t.x, groundAt(t.x, t.z), t.z);
    at.rotation.set(0, i * 1.7, 0);
    at.scale.set(1, t.height, 1);
    at.updateMatrix();
    old.setMatrixAt(i, at.matrix);
  });
  const patches = Object.values(bearSpots).flat().filter((s) => s.need === 'food');
  const each = 9;
  const bushes = new InstancedMesh(berryBush(), solid, patches.length * each);
  patches.forEach((s, j) => {
    for (let i = 0; i < each; i++) {
      const a = i * 2.4 + j;
      const r = 1.6 + Math.sqrt(i / each) * 6.5;
      const x = s.x + Math.sin(a) * r;
      const z = s.z + Math.cos(a) * r;
      at.position.set(x, groundAt(x, z) - 0.05, z);
      at.rotation.set(0, a, 0);
      at.scale.setScalar(0.9 + ((i * 0.618) % 1) * 0.55);
      at.updateMatrix();
      bushes.setMatrixAt(j * each + i, at.matrix);
    }
  });
  for (const m of [stones, inside, old, bushes]) { m.castShadow = true; m.receiveShadow = true; }
  group.add(stones, inside, old, bushes, border);
  return group;
}
