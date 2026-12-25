import {
  AdditiveBlending, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4,
  NormalBlending, PlaneGeometry, ShaderMaterial, Vector3,
} from 'three';
import { tuning } from '../settings/tuning';
import type { Organ } from '../rules/body';
import { distance } from '../rules/maths';
import { grassAt, groundAt } from '../rules/meadow';
import { species } from '../rules/species';
import type { World } from '../rules/world';
import type { Daylight } from './daylight';

const most = 700;
const seenFrom = 40;
const shapes = { claws: -4, paw: -3, bound: -2, hop: -1, hoof: 0, blood: 1, dropping: 2, arrow: 3 };

const blood: Record<Organ, { colour: Color; size: number }> = {
  heart: { colour: new Color('#6e0808'), size: 0.3 },
  lungs: { colour: new Color('#d8433c'), size: 0.24 },
  liver: { colour: new Color('#3d0d0a'), size: 0.17 },
  spine: { colour: new Color('#8a1010'), size: 0.2 },
  muscle: { colour: new Color('#a01c17'), size: 0.09 },
};
const pressed = new Color('#2b241a');
const pellet = new Color('#2a1f14');
const plain = new Color('#ffffff');
const freshGlow = new Color('#ffc861');
const oldGlow = new Color('#7fa0b8');
const bloodGlow = new Color('#ff4a3a');

const vertex = /* glsl */ `
  attribute vec4 mark;   // shape, how clear it still is, chance, unused
  attribute vec3 tint;
  attribute vec3 shine;
  uniform float focus, reach;
  varying vec2 vUv;
  varying vec4 vMark;
  varying vec3 vColour;
  varying float vNear;
  void main() {
    vUv = uv - 0.5;
    vMark = mark;
    vec4 at = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float away = distance(at.xz, cameraPosition.xz);
    #ifdef GLOW
      vColour = shine;
      vNear = focus * (1.0 - smoothstep(reach * 0.8, reach, away));
      vec4 p = instanceMatrix * vec4(position * (mark.x > 2.5 ? 1.0 : 1.9), 1.0);
    #else
      vColour = tint;
      vNear = 1.0 - smoothstep(${(seenFrom * 0.7).toFixed(1)}, ${seenFrom.toFixed(1)}, away);
      vec4 p = instanceMatrix * vec4(position, 1.0);
    #endif
    gl_Position = projectionMatrix * viewMatrix * p;
    if (vNear <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`;

const fragment = /* glsl */ `
  uniform vec3 lit;
  varying vec2 vUv;
  varying vec4 vMark;
  varying vec3 vColour;
  varying float vNear;

  float toe(vec2 p, float side) {
    p.x = p.x * side - 0.13;
    p.x += p.y * 0.12;
    float wide = 0.115 * (1.0 - smoothstep(-0.1, 0.46, p.y)) + 0.012;
    return smoothstep(wide, wide * 0.55, abs(p.x)) * smoothstep(-0.44, -0.34, p.y) * smoothstep(0.46, 0.36, p.y);
  }
  float paw(vec2 p, vec2 at, vec2 size) { return smoothstep(1.0, 0.7, length((p - at) / size)); }
  /** A rabbit's whole hop: long back feet in front, small front feet behind them, one after the other. */
  float hop(vec2 p) {
    float back = max(paw(p, vec2(0.15, 0.24), vec2(0.075, 0.18)), paw(p, vec2(-0.15, 0.2), vec2(0.075, 0.18)));
    float front = max(paw(p, vec2(0.05, -0.2), vec2(0.06, 0.08)), paw(p, vec2(-0.04, -0.38), vec2(0.06, 0.08)));
    return max(back, front);
  }
  /** One skunk foot: a pad, five toes in a row, and the points of its long claws. */
  float pawprint(vec2 p) {
    float all = paw(p, vec2(0.0, -0.12), vec2(0.2, 0.2));
    for (int i = -2; i <= 2; i++) {
      float k = float(i);
      all = max(all, paw(p, vec2(k * 0.1, 0.17 - k * k * 0.018), vec2(0.052, 0.07)));
      all = max(all, paw(p, vec2(k * 0.115, 0.38 - k * k * 0.03), vec2(0.022, 0.045)));
    }
    return all;
  }
  /** One bear foot: a very wide pad, five big toes and short claws. */
  float clawprint(vec2 p) {
    float all = paw(p, vec2(0.0, -0.14), vec2(0.36, 0.2));
    for (int i = -2; i <= 2; i++) {
      float k = float(i);
      all = max(all, paw(p, vec2(k * 0.155, 0.2 - k * k * 0.028), vec2(0.075, 0.095)));
      all = max(all, paw(p, vec2(k * 0.165, 0.385 - k * k * 0.034), vec2(0.022, 0.055)));
    }
    return all;
  }
  /** A squirrel's: big back feet spread in front, small front feet side by side behind. */
  float bound(vec2 p) {
    p.x = abs(p.x);
    return max(paw(p, vec2(0.2, 0.17), vec2(0.08, 0.17)), paw(p, vec2(0.09, -0.22), vec2(0.06, 0.08)));
  }
  float blot(vec2 p, float seed) {
    float a = atan(p.y, p.x);
    float edge = 0.3 + 0.07 * sin(a * 3.0 + seed * 20.0) + 0.05 * sin(a * 7.0 + seed * 50.0);
    float d = length(p);
    float dots = smoothstep(0.06, 0.03, length(p - 0.4 * vec2(cos(seed * 40.0), sin(seed * 40.0))));
    return max(smoothstep(edge, edge - 0.06, d), dots);
  }
  float pellets(vec2 p) {
    float all = 0.0;
    for (int i = 0; i < 7; i++) {
      float k = float(i);
      vec2 at = 0.24 * vec2(sin(k * 2.4) * (0.4 + 0.1 * k), cos(k * 2.4) * (0.4 + 0.1 * k));
      all = max(all, smoothstep(0.1, 0.07, length((p - at) * vec2(1.0, 1.3))));
    }
    return all;
  }
  void main() {
    float shape = vMark.x < -3.5 ? clawprint(vUv) : vMark.x < -2.5 ? pawprint(vUv) : vMark.x < -1.5 ? bound(vUv) : vMark.x < -0.5 ? hop(vUv) : vMark.x < 0.5 ? max(toe(vUv, 1.0), toe(vUv, -1.0))
      : vMark.x < 1.5 ? blot(vUv, vMark.z)
      : vMark.x < 2.5 ? pellets(vUv)
      : smoothstep(0.5, 0.42, length(vUv)) * smoothstep(0.32, 0.42, length(vUv));
    #ifdef GLOW
      float halo = vMark.x > 2.5 ? 0.0 : 0.2 * smoothstep(0.5, 0.0, length(vUv));
      gl_FragColor = vec4(vColour, (shape * 0.85 + halo) * vNear * (0.45 + 0.55 * vMark.y));
    #else
      if (vMark.x > 2.5) discard;
      float alpha = shape * vNear * (0.25 + 0.6 * vMark.y);
      if (alpha < 0.02) discard;
      gl_FragColor = vec4(vColour * lit, alpha);
      #include <tonemapping_fragment>
    #endif
    #include <colorspace_fragment>
  }`;

/** Tracks, droppings and blood on the ground, and their glow in Tracking Focus. */
export class Marks {
  readonly plain: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  readonly glow: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private readonly mark = new InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(DynamicDrawUsage);
  private readonly tint = new InstancedBufferAttribute(new Float32Array(most * 3), 3).setUsage(DynamicDrawUsage);
  private readonly shine = new InstancedBufferAttribute(new Float32Array(most * 3), 3).setUsage(DynamicDrawUsage);
  private readonly matrix = new Matrix4();
  private readonly across = new Vector3();
  private readonly up = new Vector3();
  private readonly ahead = new Vector3();
  private readonly colour = new Color();
  private wait = 0;
  private focus = 0;

  constructor() {
    const geometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI);
    geometry.setAttribute('mark', this.mark);
    geometry.setAttribute('tint', this.tint);
    geometry.setAttribute('shine', this.shine);
    const make = (glow: boolean): InstancedMesh<PlaneGeometry, ShaderMaterial> => {
      const material = new ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: !glow,
        blending: glow ? AdditiveBlending : NormalBlending,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        defines: glow ? { GLOW: '' } : {},
        uniforms: { focus: { value: 0 }, reach: { value: tuning.focus.reach }, lit: { value: new Color() } },
        vertexShader: vertex, fragmentShader: fragment,
      });
      const mesh = new InstancedMesh(geometry, material, most);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.renderOrder = glow ? 4 : 1;
      return mesh;
    };
    this.plain = make(false);
    this.glow = make(true);
    this.glow.instanceMatrix = this.plain.instanceMatrix;
  }

  /** How strongly Tracking Focus is showing, for the edges of the screen. */
  get showing(): number { return this.focus; }

  update(seconds: number, world: World, light: Daylight): void {
    this.focus += (Number(world.focus.on) - this.focus) * (1 - Math.exp(-seconds * 7));
    this.glow.visible = this.focus > 0.01;
    this.glow.material.uniforms.focus!.value = this.focus;
    (this.plain.material.uniforms.lit!.value as Color).copy(light.sky).multiplyScalar(light.fill * 0.32)
      .add(this.colour.copy(light.light).multiplyScalar(light.strength * 0.22));
    this.wait -= seconds;
    if (this.wait > 0) return;
    this.wait = 0.2;
    this.gather(world);
  }

  private gather({ signs, hunter, clock, arrows }: World): void {
    const now = clock.total;
    const near = signs.list
      .filter((s) => now - s.at < s.lasts && distance(s, hunter) < seenFrom)
      .sort((a, b) => distance(a, hunter) - distance(b, hunter))
      .slice(0, most - 30);
    let n = 0;
    for (const s of near) {
      const left = 1 - (now - s.at) / s.lasts;
      const grass = grassAt(s.x, s.z);
      if (s.kind === 'print') {
        this.place(n, s.x, s.z, s.heading, species[s.by ?? 'deer'].ways.tracks.length * s.size * (s.running ? 1.15 : 1), 0.02);
        this.paint(n++, species[s.by ?? 'deer'].mark, s.mud ? left : left * 0.7, pressed, this.colour.copy(oldGlow).lerp(freshGlow, left ** 3));
      } else if (s.kind === 'dropping') {
        this.place(n, s.x, s.z, s.heading, species[s.by ?? 'deer'].ways.tracks.droppingSize, 0.03);
        this.paint(n++, 'dropping', left, pellet, this.colour.copy(oldGlow).lerp(freshGlow, left ** 3));
      } else {
        // In grass, blood catches on the blades where it can be seen.
        this.place(n, s.x, s.z, s.x * 40, blood[s.organ].size * s.spread, s.pooled || grass < 0.2 ? 0.02 : grass * 0.55);
        this.paint(n++, 'blood', left, blood[s.organ].colour, this.colour.copy(bloodGlow));
      }
    }
    for (const a of arrows) {
      if (a.state !== 'stuck' || a.bullet || n >= most) continue;
      this.place(n, a.x, a.z, 0, 0.7, grassAt(a.x, a.z) * 0.6 + 0.1);
      this.paint(n++, 'arrow', 1, plain, this.colour.copy(plain));
    }
    this.plain.count = this.glow.count = n;
    for (const a of [this.mark, this.tint, this.shine, this.plain.instanceMatrix]) a.needsUpdate = true;
  }

  /** Lays a mark flat on the slope, turned the way the animal was going. */
  private place(i: number, x: number, z: number, heading: number, size: number, high: number): void {
    const d = 0.25;
    this.up.set(groundAt(x - d, z) - groundAt(x + d, z), 2 * d, groundAt(x, z - d) - groundAt(x, z + d)).normalize();
    this.ahead.set(Math.sin(heading), 0, Math.cos(heading));
    this.across.crossVectors(this.up, this.ahead).normalize();
    this.ahead.crossVectors(this.across, this.up);
    this.matrix.makeBasis(this.across, this.up, this.ahead).scale(new Vector3(size, 1, size));
    this.matrix.setPosition(x, groundAt(x, z) + high, z);
    this.plain.setMatrixAt(i, this.matrix);
  }

  private paint(i: number, shape: keyof typeof shapes, clear: number, tint: Color, shine: Color): void {
    this.mark.setXYZW(i, shapes[shape], clear, (i * 0.618) % 1, 0);
    this.tint.setXYZ(i, tint.r, tint.g, tint.b);
    this.shine.setXYZ(i, shine.r, shine.g, shine.b);
  }
}
