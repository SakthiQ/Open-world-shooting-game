import {
  BufferAttribute, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, ShaderMaterial, Sphere, Vector2, Vector3, type DataTexture,
} from 'three';
import { randomFrom, type Point } from '../rules/maths';
import type { Air } from '../rules/senses';
import type { Daylight } from './daylight';
import { mapSpan } from './ground';

export interface GrassDetail { reach: number; tuftsPerMetre: number }

const chunk = 16;
/** Beyond this distance only a third of the tufts are drawn, and each is wider. */
const nearReach = 24;
const farShare = 0.34;

/**
 * A field of grass that follows the hunter. Every chunk shares the same tufts,
 * and the graphics card shapes each one from its place in the meadow.
 */
export class Grass {
  readonly group = new Group();
  readonly material: ShaderMaterial;
  private readonly blown = new Vector2();
  private near!: InstancedBufferGeometry;
  private far!: InstancedBufferGeometry;
  private reach = 60;

  constructor(maps: { heights: DataTexture; colours: DataTexture }, light: Daylight) {
    this.material = new ShaderMaterial({
      side: DoubleSide,
      uniforms: {
        heights: { value: maps.heights }, colours: { value: maps.colours }, span: { value: new Vector3(mapSpan.x, mapSpan.z, mapSpan.middle) },
        hunter: { value: new Vector3() }, reach: { value: 60 }, nearReach: { value: nearReach }, farShare: { value: farShare },
        windTo: { value: new Vector2() }, windSpeed: { value: 0 }, blown: { value: this.blown }, time: { value: 0 },
        light: { value: light.light }, strength: { value: 1 }, from: { value: light.from },
        sky: { value: light.sky }, under: { value: light.ground }, fill: { value: 1 },
        haze: { value: light.horizon }, hazeAmount: { value: 0.003 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 place;   // where in the chunk, and which tuft
        attribute vec4 chance;
        uniform sampler2D heights, colours;
        uniform vec3 hunter;
        uniform vec2 windTo, blown;
        uniform vec3 span;
        uniform float reach, nearReach, farShare, windSpeed, time;
        varying vec3 vColour;
        varying float vUp;
        varying float vFar;
        varying float vShine;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
        float swell(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }

        void main() {
          vec2 root = (modelMatrix * vec4(place.x, 0.0, place.y, 1.0)).xz;
          vec2 uv = (root - vec2(0.0, span.z)) / span.xy + 0.5;
          vec4 here = texture2D(heights, uv);
          float away = distance(root, hunter.xz);

          // Thin out with distance, so near and far chunks meet without a line.
          float thin = smoothstep(nearReach * 0.35, nearReach * 0.8, away);
          float kept = 1.0 - smoothstep(mix(1.0, farShare, thin) - 0.06, mix(1.0, farShare, thin), place.z);
          kept = max(kept, step(place.z, farShare));
          float edge = 1.0 - smoothstep(reach * 0.72, reach * 0.98, away - chance.w * 6.0);
          float close = smoothstep(0.25, 0.8, away);
          float size = kept * edge * close;

          float tall = here.y * (0.62 + chance.y * 0.62) * size;
          float bend = position.y * position.y;
          float width = (0.017 + 0.017 * chance.x) * (1.0 + thin * 2.6) * (0.95 + here.y * 0.25) * min(1.0, size * 3.0);

          float a = chance.z * 6.2831;
          mat2 spin = mat2(cos(a), -sin(a), sin(a), cos(a));
          vec2 blade = spin * vec2(position.x * width, position.z * (0.35 + tall * 0.55));

          float gust = swell((root - blown) / 9.0) * 0.7 + swell((root - blown * 1.35) / 3.1) * 0.3;
          float push = windSpeed * (0.02 + 0.11 * gust);
          float flutter = sin(time * (5.0 + chance.x * 4.0) + chance.w * 40.0) * 0.035 * min(windSpeed, 4.0) * 0.4;
          vec2 lean = windTo * (push + flutter) * tall * 1.5;

          // Part around the hunter's legs.
          vec2 aside = root - hunter.xz;
          lean += normalize(aside + 0.001) * (1.0 - smoothstep(0.4, 1.3, away)) * tall * 0.7;

          vec3 p = vec3(root.x + blade.x, here.x - 0.05, root.y + blade.y);
          p.xz += lean * bend;
          p.y += tall * position.y * (1.0 - 0.28 * min(dot(lean, lean) * bend * 2.0, 1.0));

          vColour = texture2D(colours, uv).rgb * (0.82 + chance.x * 0.36);
          vUp = position.y;
          vShine = gust * smoothstep(1.0, 6.0, windSpeed);
          vec4 view = viewMatrix * vec4(p, 1.0);
          vFar = -view.z;
          gl_Position = projectionMatrix * view;
          if (tall < 0.03) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 light, sky, under, haze, from;
        uniform float strength, fill, hazeAmount;
        varying vec3 vColour;
        varying float vUp;
        varying float vFar;
        varying float vShine;

        void main() {
          // Matches the ground's shading, so the two blend at the edge.
          float sunlit = clamp(from.y, 0.0, 1.0) * 0.75 + 0.25;
          vec3 lit = (mix(under, sky, 0.45 + 0.55 * vUp) * fill + light * strength * sunlit * mix(0.45, 1.0, vUp)) * 0.3183;
          vec3 colour = vColour * mix(0.42, 1.15, smoothstep(0.0, 0.85, vUp)) * lit;
          colour += light * strength * vShine * vUp * vUp * 0.018;
          float fog = 1.0 - exp(-hazeAmount * hazeAmount * vFar * vFar);
          gl_FragColor = vec4(mix(colour, haze, fog), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  }

  setDetail(detail: GrassDetail): void {
    this.reach = detail.reach;
    this.material.uniforms.reach!.value = detail.reach;
    this.near?.dispose();
    this.far?.dispose();
    this.near = tufts(detail.tuftsPerMetre);
    this.far = this.near.clone();
    // Shared data, fewer tufts.
    this.far.instanceCount = Math.ceil(this.near.instanceCount * farShare);
    this.group.clear();
    const across = Math.ceil(detail.reach / chunk) * 2 + 1;
    for (let i = 0; i < across * across; i++) {
      const mesh = new Mesh(this.near, this.material);
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
    }
  }

  update(seconds: number, hunter: Point, eye: number, wind: Air, light: Daylight): void {
    const u = this.material.uniforms;
    const to = u.windTo!.value as Vector2;
    to.set(Math.sin(wind.direction), Math.cos(wind.direction));
    this.blown.addScaledVector(to, wind.speed * seconds * 1.15);
    u.windSpeed!.value = wind.speed;
    u.time!.value = (u.time!.value + seconds) % 1000;
    (u.hunter!.value as Vector3).set(hunter.x, eye, hunter.z);
    u.strength!.value = light.strength;
    u.fill!.value = light.fill;
    u.hazeAmount!.value = light.fog;

    const across = Math.sqrt(this.group.children.length);
    const middle = (across - 1) / 2;
    const cx = Math.round(hunter.x / chunk);
    const cz = Math.round(hunter.z / chunk);
    this.group.children.forEach((child, n) => {
      const mesh = child as Mesh;
      const x = (cx + (n % across) - middle) * chunk;
      const z = (cz + Math.floor(n / across) - middle) * chunk;
      const dx = Math.max(0, Math.abs(x - hunter.x) - chunk / 2);
      const dz = Math.max(0, Math.abs(z - hunter.z) - chunk / 2);
      const nearest = Math.hypot(dx, dz);
      mesh.visible = nearest < this.reach;
      if (!mesh.visible) return;
      mesh.geometry = nearest < nearReach * 0.8 ? this.near : this.far;
      mesh.matrix.makeTranslation(x, 0, z);
      mesh.matrixWorldNeedsUpdate = true;
    });
  }
}

/** One chunk of tufts, each made of three curved blades. */
function tufts(perMetre: number): InstancedBufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * Math.PI * 2;
    const out = (up: number): [number, number] => [Math.sin(a) * up, Math.cos(a) * up];
    const first = positions.length / 3;
    for (const [up, wide, away] of [[0, 0.55, 0.1], [0.45, 1, 0.2], [1, 0, 0.5]] as const) {
      const [ox, oz] = out(away);
      // x is multiplied by blade width and z by spread, so each blade keeps both.
      if (wide > 0) positions.push(ox * 9 - wide * 0.5, up, oz, ox * 9 + wide * 0.5, up, oz);
      else positions.push(ox * 9, up, oz);
    }
    index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3, first + 2, first + 3, first + 4);
  }
  const count = Math.round(perMetre * chunk * chunk);
  const random = randomFrom(77);
  const place = new Float32Array(count * 3);
  const chance = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    place.set([(random() - 0.5) * chunk, (random() - 0.5) * chunk, i / count], i * 3);
    chance.set([random(), random(), random(), random()], i * 4);
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('place', new InstancedBufferAttribute(place, 3));
  geometry.setAttribute('chance', new InstancedBufferAttribute(chance, 4));
  geometry.setIndex(index);
  geometry.instanceCount = count;
  geometry.boundingSphere = new Sphere(new Vector3(0, 3, 0), chunk * 0.75 + 7);
  return geometry;
}
