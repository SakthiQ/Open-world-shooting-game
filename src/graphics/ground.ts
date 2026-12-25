import {
  BufferAttribute, BufferGeometry, Color, DataTexture, DataUtils, HalfFloatType, LinearFilter,
  Mesh, MeshLambertMaterial, MeshStandardMaterial, RGBAFormat,
} from 'three';
import { tuning } from '../settings/tuning';
import { brookAt } from '../rules/forest';
import { brookWaterAt, creekAt, grassAt, groundAt, isInside, waterAt } from '../rules/meadow';
import { groundColour, meadowColour } from './colours';

/** Fine steps where the hunter walks, finer still along the brook, and coarser ones out in the hills. */
function gridLines(from: number, to: number, fine?: readonly [number, number]): number[] {
  const lines: number[] = [];
  for (let v = from; v <= to; v += fine && v >= fine[0] && v < fine[1] ? 1.25 : 2.5) lines.push(v);
  for (let i = 1, low = from, high = lines.at(-1)!; i <= 10; i++) { low -= 4 + i * 3; high += 4 + i * 3; lines.unshift(low); lines.push(high); }
  return lines;
}

export function makeGround(reach: { value: number }): Mesh<BufferGeometry, MeshLambertMaterial> {
  const half = tuning.meadow.size / 2 + 5;
  const { forest } = tuning;
  const across = gridLines(-half, half);
  const along = gridLines(-half, forest.z + forest.radius + 5, [295, 340]);
  const n = across.length;
  const positions = new Float32Array(n * along.length * 3);
  const colours = new Float32Array(n * along.length * 3);
  const grass = new Float32Array(n * along.length);
  const colour = new Color();
  along.forEach((z, j) => across.forEach((x, i) => {
    const at = (j * n + i) * 3;
    positions.set([x, groundAt(x, z), z], at);
    groundColour(x, z, colour).toArray(colours, at);
    grass[j * n + i] = grassAt(x, z);
  }));
  const index: number[] = [];
  for (let j = 0; j < along.length - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i;
    index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  geometry.setAttribute('grass', new BufferAttribute(grass, 1));
  const material = new MeshLambertMaterial({ vertexColors: true });
  // Shade under the grass near the hunter. Past the last blade, plain ground stands in for grass.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.reach = reach;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float grass;\nvarying float vGrass;\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrass = grass;\nvAt = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float reach;\nvarying float vGrass;\nvarying vec3 vAt;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float shade = smoothstep(0.1, 0.8, vGrass) * (1.0 - smoothstep(reach * 0.35, reach * 0.95, distance(vAt, cameraPosition)));
        diffuseColor.rgb *= mix(1.0, 0.42, shade);`);
  };
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

export const makeCreek = (): Mesh => water(creekAt, waterAt, 330, 3.4);
export const makeBrook = (): Mesh => water(brookAt, brookWaterAt, 190, 1.9);

function water(middle: (x: number) => number, level: (x: number) => number, reach: number, wide: number): Mesh {
  const positions: number[] = [];
  const index: number[] = [];
  let row = 0;
  for (let x = -reach; x <= reach; x += 2.5, row++) {
    for (const side of [-wide, 0, wide]) positions.push(x, level(x), middle(x) + side);
    if (row === 0) continue;
    const b = row * 3;
    const a = b - 3;
    for (const i of [0, 1]) index.push(a + i, a + i + 1, b + i, b + i, a + i + 1, b + i + 1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ color: '#4d6470', roughness: 0.22, metalness: 0.1 }));
  mesh.receiveShadow = true;
  return mesh;
}

/** The maps cover the valley and as far past its edges as grass is ever drawn. */
export const mapSpan = { x: 520, z: 796, middle: 138 } as const;
const mapSize = { x: 512, z: 784 } as const;

/** Ground height, grass height and colour baked into textures, so the graphics card can place every blade. */
export function makeMaps(): { heights: DataTexture; colours: DataTexture } {
  const heights = new Uint16Array(mapSize.x * mapSize.z * 4);
  const colours = new Uint16Array(mapSize.x * mapSize.z * 4);
  const colour = new Color();
  const half = DataUtils.toHalfFloat;
  for (let j = 0; j < mapSize.z; j++) for (let i = 0; i < mapSize.x; i++) {
    const x = ((i + 0.5) / mapSize.x - 0.5) * mapSpan.x;
    const z = ((j + 0.5) / mapSize.z - 0.5) * mapSpan.z + mapSpan.middle;
    // Nobody ever stands near the corners.
    if (!isInside({ x, z }, -70)) continue;
    const at = (j * mapSize.x + i) * 4;
    heights[at] = half(groundAt(x, z));
    const grass = grassAt(x, z);
    heights[at + 1] = half(grass);
    meadowColour(x, z, colour, grass);
    colours[at] = half(colour.r);
    colours[at + 1] = half(colour.g);
    colours[at + 2] = half(colour.b);
  }
  const texture = (data: Uint16Array<ArrayBuffer>): DataTexture => {
    const t = new DataTexture(data, mapSize.x, mapSize.z, RGBAFormat, HalfFloatType);
    t.minFilter = t.magFilter = LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  return { heights: texture(heights), colours: texture(colours) };
}
