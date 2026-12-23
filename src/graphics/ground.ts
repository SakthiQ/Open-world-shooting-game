import {
  BufferAttribute, BufferGeometry, Color, DataTexture, DataUtils, HalfFloatType, LinearFilter,
  Mesh, MeshLambertMaterial, MeshStandardMaterial, RGBAFormat,
} from 'three';
import { tuning } from '../settings/tuning';
import { creekAt, grassAt, groundAt, waterAt } from '../rules/meadow';
import { groundColour, meadowColour } from './colours';

/** Fine steps where the hunter walks, coarser ones out in the hills. */
function gridLines(): number[] {
  const half = tuning.meadow.size / 2 + 5;
  const lines: number[] = [];
  for (let v = -half; v <= half; v += 2.5) lines.push(v);
  for (let i = 1, v = half; i <= 10; i++) { v += 4 + i * 3; lines.push(v); lines.unshift(-v); }
  return lines;
}

export function makeGround(reach: { value: number }): Mesh {
  const lines = gridLines();
  const n = lines.length;
  const positions = new Float32Array(n * n * 3);
  const colours = new Float32Array(n * n * 3);
  const grass = new Float32Array(n * n);
  const colour = new Color();
  lines.forEach((z, j) => lines.forEach((x, i) => {
    const at = (j * n + i) * 3;
    positions.set([x, groundAt(x, z), z], at);
    groundColour(x, z, colour).toArray(colours, at);
    grass[j * n + i] = grassAt(x, z);
  }));
  const index: number[] = [];
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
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

export function makeCreek(): Mesh {
  const positions: number[] = [];
  const index: number[] = [];
  const across = [-3.4, 0, 3.4];
  let row = 0;
  for (let x = -330; x <= 330; x += 3, row++) {
    for (const side of across) positions.push(x, waterAt(x), creekAt(x) + side);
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

export const mapSize = 512;
export const mapSpan = 520;

/** Ground height, grass height and colour baked into textures, so the graphics card can place every blade. */
export function makeMaps(): { heights: DataTexture; colours: DataTexture } {
  const heights = new Uint16Array(mapSize * mapSize * 4);
  const colours = new Uint16Array(mapSize * mapSize * 4);
  const colour = new Color();
  const half = DataUtils.toHalfFloat;
  for (let j = 0; j < mapSize; j++) for (let i = 0; i < mapSize; i++) {
    const x = ((i + 0.5) / mapSize - 0.5) * mapSpan;
    const z = ((j + 0.5) / mapSize - 0.5) * mapSpan;
    const at = (j * mapSize + i) * 4;
    heights[at] = half(groundAt(x, z));
    heights[at + 1] = half(grassAt(x, z));
    meadowColour(x, z, colour);
    colours[at] = half(colour.r);
    colours[at + 1] = half(colour.g);
    colours[at + 2] = half(colour.b);
  }
  const texture = (data: Uint16Array<ArrayBuffer>): DataTexture => {
    const t = new DataTexture(data, mapSize, mapSize, RGBAFormat, HalfFloatType);
    t.minFilter = t.magFilter = LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  return { heights: texture(heights), colours: texture(colours) };
}
