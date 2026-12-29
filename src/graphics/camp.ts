import {
  Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry, Group, IcosahedronGeometry, BoxGeometry,
  InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PointLight, type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { directionTo } from '../rules/maths';
import { camp, groundAt } from '../rules/meadow';
import type { Wind } from '../rules/wind';
import { HangingMeat } from './meat';
import { paint } from './scenery';
import type { Food } from '../rules/food';

/** A pole from one point to another. */
function pole(from: readonly [number, number, number], to: readonly [number, number, number], thick: number, colour: string): BufferGeometry {
  const at = new Object3D();
  at.position.set(...from);
  at.lookAt(...to);
  at.updateMatrix();
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  return paint(new CylinderGeometry(thick * 0.8, thick, length, 6).rotateX(Math.PI / 2).translate(0, 0, length / 2).applyMatrix4(at.matrix), colour);
}

/** A sloping roof of poles and pine branches, open at the front, with a bedroll underneath. Its front faces +z. */
function leanTo(): BufferGeometry {
  const bark = '#74604f';
  const parts: BufferGeometry[] = [
    pole([-1.35, -0.2, 0.75], [-1.3, 1.75, 0.7], 0.065, bark), pole([1.35, -0.2, 0.75], [1.3, 1.75, 0.7], 0.065, bark),
    // Forks that hold the long pole.
    pole([-1.3, 1.6, 0.7], [-1.42, 1.85, 0.76], 0.035, bark), pole([1.3, 1.6, 0.7], [1.42, 1.85, 0.76], 0.035, bark),
    pole([-1.65, 1.66, 0.7], [1.65, 1.7, 0.7], 0.055, '#85705c'),
  ];
  for (let i = 0; i < 7; i++) {
    const x = -1.38 + i * 0.46;
    parts.push(pole([x * 1.04, -0.12, -1.55], [x, 1.82 + (i % 2) * 0.07, 0.86], 0.04, i % 2 ? '#7d6957' : bark));
  }
  // Branches laid like tiles, from the ground up.
  const greens = ['#48573f', '#55664a', '#5f7152', '#4e5f45'];
  for (let row = 0; row < 6; row++) for (let i = 0; i < 6; i++) {
    const up = row / 6;
    const tuft = new ConeGeometry(0.36, 0.72, 5).scale(1, 1, 0.24).rotateX(0.66)
      .translate(-1.3 + i * 0.52 + (row % 2) * 0.13, 0.16 + up * 1.72, -1.5 + up * 2.2 - 0.12);
    parts.push(paint(tuft, greens[(row * 3 + i * 5) % 4]!));
  }
  parts.push(
    paint(new BoxGeometry(2, 0.1, 0.78).translate(0, 0.07, -0.25), '#9a7f57'),
    paint(new BoxGeometry(1.5, 0.07, 0.72).translate(0.2, 0.14, -0.25), '#8a4a37'),
    paint(new BoxGeometry(0.1, 0.075, 0.725).translate(0.62, 0.142, -0.25), '#d9c69c'),
    paint(new CylinderGeometry(0.12, 0.12, 0.66, 7).rotateX(Math.PI / 2).translate(-0.8, 0.2, -0.25), '#c9b48a'),
  );
  return finish(parts);
}

/** Stones, ash and burning logs, with a log to sit on. */
function hearth(): BufferGeometry {
  const parts: BufferGeometry[] = [paint(new CylinderGeometry(0.46, 0.5, 0.06, 10).translate(0, 0.02, 0), '#38332f')];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    parts.push(paint(new DodecahedronGeometry(0.13 + (i % 3) * 0.02).scale(1, 0.75, 1).rotateY(i).translate(Math.sin(a) * 0.55, 0.06, Math.cos(a) * 0.55), i % 2 ? '#7b7a73' : '#8c8b83'));
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    parts.push(pole([Math.sin(a) * 0.4, 0.05, Math.cos(a) * 0.4], [-Math.sin(a) * 0.04, 0.36, -Math.cos(a) * 0.04], 0.05, i % 2 ? '#3b2e26' : '#574234'));
  }
  // Two forked sticks and a bar, to hang meat over the flames.
  for (const side of [-1, 1]) {
    parts.push(pole([side * 0.72, -0.1, 0], [side * 0.66, barHeight + 0.02, 0], 0.03, '#74604f'));
    for (const lean of [-1, 1]) parts.push(pole([side * 0.665, barHeight - 0.05, 0], [side * 0.66, barHeight + 0.09, lean * 0.07], 0.02, '#74604f'));
  }
  parts.push(pole([-0.8, barHeight, 0], [0.8, barHeight + 0.01, 0], 0.022, '#85705c'));
  parts.push(
    paint(new CylinderGeometry(0.17, 0.19, 1.5, 8).rotateX(Math.PI / 2).rotateY(0.2).translate(-1.75, 0.14, 0.15), '#6d5746'),
    ...[0, 1, 2].map((i) => paint(new CylinderGeometry(0.06, 0.07, 0.7, 6).rotateX(Math.PI / 2).translate(1.25 + (i % 2) * 0.13 + (i === 2 ? 0.07 : 0), i === 2 ? 0.18 : 0.06, 0.1), '#7d6650')),
  );
  return finish(parts);
}

function finish(parts: BufferGeometry[]): BufferGeometry {
  const all = mergeGeometries(parts);
  all.computeVertexNormals();
  return all;
}

const barHeight = 1.12;
const puffs = 22;
const smokeSeconds = 7;

/** Your camp. The fire lights the ground at night, and its smoke leans with the wind. */
export class Camp {
  readonly group = new Group();
  private readonly flames: Mesh[] = [];
  private readonly light = new PointLight('#ff9a4d', 0, 16, 1.7);
  private readonly smoke: InstancedMesh<BufferGeometry, MeshBasicMaterial>;
  private readonly meat = new HangingMeat(barHeight);
  private readonly at = new Object3D();
  private time = 0;

  constructor(private readonly calm: boolean) {
    const solid = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const { fire, shelter } = camp;
    const roof = new Mesh(leanTo(), solid);
    roof.position.set(shelter.x, groundAt(shelter.x, shelter.z), shelter.z);
    roof.rotation.y = directionTo(shelter, fire);
    const ring = new Mesh(hearth(), solid);
    ring.position.set(fire.x, groundAt(fire.x, fire.z), fire.z);
    ring.rotation.y = roof.rotation.y;
    for (const m of [roof, ring]) { m.castShadow = true; m.receiveShadow = true; }

    for (const [size, high, colour, x, z] of [[0.24, 0.72, '#e2571c', 0, 0], [0.17, 0.5, '#f08a24', 0.13, 0.06], [0.16, 0.46, '#f08a24', -0.11, 0.09], [0.12, 0.36, '#ffd766', 0.01, 0.02]] as const) {
      const flame = new Mesh(new ConeGeometry(size, high, 5).translate(0, high / 2, 0), new MeshBasicMaterial({ color: new Color(colour).multiplyScalar(1.6) }));
      flame.position.set(x, 0.1, z);
      ring.add(flame);
      this.flames.push(flame);
    }
    ring.add(this.meat.group);
    this.light.position.set(fire.x, ring.position.y + 0.9, fire.z);
    this.smoke = new InstancedMesh(new IcosahedronGeometry(0.2, 1), new MeshBasicMaterial({ transparent: true, opacity: 0.045, depthWrite: false }), puffs);
    this.smoke.frustumCulled = false;
    this.group.add(roof, ring, this.light, this.smoke);
  }

  update(seconds: number, wind: Wind, sky: Color, night: number, rain: number, food: Food, now: number): void {
    this.time += seconds * (this.calm ? 0.25 : 1);
    const t = this.time;
    this.meat.update(food, now, t, wind.speed);
    this.flames.forEach((flame, i) => {
      flame.scale.set(1 + Math.sin(t * 7 + i * 2) * 0.12, (1 - rain * 0.35) * 0.85 + Math.sin(t * 9.3 + i * 1.7) * 0.16 + Math.sin(t * 14 + i) * 0.08, 1);
      flame.rotation.y = t * 0.6 + i;
    });
    this.light.intensity = (6 + night * 26) * (0.9 + Math.sin(t * 8.1) * 0.05 + Math.sin(t * 13.7) * 0.05);
    const { fire } = camp;
    const base = groundAt(fire.x, fire.z);
    for (let i = 0; i < puffs; i++) {
      const age = (t / smokeSeconds + i / puffs) % 1;
      const drift = wind.speed * age * age * 1.6;
      this.at.position.set(fire.x + Math.sin(wind.direction) * drift + Math.sin(i * 5 + t * 0.4) * 0.12, base + 0.8 + age * 5.5, fire.z + Math.cos(wind.direction) * drift);
      this.at.rotation.set(i, t * 0.2 + i, 0);
      this.at.scale.setScalar((0.5 + age * 3.2) * Math.min(1, (1 - age) * 3));
      this.at.updateMatrix();
      this.smoke.setMatrixAt(i, this.at.matrix);
    }
    this.smoke.instanceMatrix.needsUpdate = true;
    this.smoke.material.color.copy(sky).multiplyScalar(1 - night * 0.5);
  }
}
