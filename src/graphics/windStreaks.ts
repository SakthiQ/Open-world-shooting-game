import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, Vector2, Vector3 } from 'three';
import { clamp, randomFrom } from '../rules/maths';
import type { Air } from '../rules/senses';
import type { Daylight } from './daylight';

const box = new Vector3(44, 6, 44);
const many = 44;
const parts = 14;

/** Faint curling ribbons that run with the wind, so you can see which way your scent is going. They come and go, and grow longer as it blows harder. */
export class WindStreaks {
  readonly lines: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly drift = new Vector3();

  constructor(light: Daylight, private readonly calm: boolean) {
    const random = randomFrom(21);
    const place: number[] = [];
    const along: number[] = [];
    const chance: number[] = [];
    const edge: number[] = [];
    for (let i = 0; i < many; i++) {
      const at = [random() * box.x, random() * box.y, random() * box.z];
      const own = random();
      for (let p = 0; p < parts; p++) for (const [end, side] of [[p, -1], [p + 1, -1], [p, 1], [p, 1], [p + 1, -1], [p + 1, 1]] as const) { place.push(...at); along.push(end / parts); chance.push(own); edge.push(side); }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(place), 3));
    geometry.setAttribute('along', new BufferAttribute(new Float32Array(along), 1));
    geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
    geometry.setAttribute('chance', new BufferAttribute(new Float32Array(chance), 1));
    this.lines = new Mesh(geometry, new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide,
      uniforms: { drift: { value: this.drift }, box: { value: box }, way: { value: new Vector2() }, reach: { value: 1 }, time: { value: 0 }, colour: { value: light.sky }, amount: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float along, chance, edge;
        uniform vec3 drift, box;
        uniform vec2 way;
        uniform float reach, time;
        varying float vFade;
        void main() {
          // Kept in the air in front of you, from the grass tops to a little over your head.
          vec3 p = position + drift;
          vec3 middle = box * vec3(0.5, 0.0, 0.5);
          p.xz = mod(p.xz - cameraPosition.xz + middle.xz, box.xz) - middle.xz;
          p.y = position.y - 1.1;
          float back = along * reach * (0.7 + chance * 0.6);
          p.xz -= way * back;
          float curl = sin(back * 0.9 + chance * 30.0 + time * 0.7);
          p.xz += vec2(way.y, -way.x) * curl * 0.28;
          p.y += cos(back * 0.7 + chance * 50.0) * 0.16;
          float away = length(p.xz);
          // Thin at both ends. Wider far off, so it never breaks up into dots.
          p.y += edge * sin(along * 3.14159) * (0.006 + away * 0.0011);
          float life = smoothstep(0.35, 0.9, sin(time * 0.55 + chance * 60.0));
          vFade = life * sin(along * 3.14159) * smoothstep(box.x * 0.5, box.x * 0.3, away) * smoothstep(1.5, 4.0, away);
          gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 colour;
        uniform float amount;
        varying float vFade;
        void main() {
          gl_FragColor = vec4(colour * 0.4 + 0.6, vFade * amount);
          #include <colorspace_fragment>
        }`,
    }));
    this.lines.frustumCulled = false;
  }

  update(seconds: number, wind: Air, rain: number, shade: number, darkness: number): void {
    const amount = clamp((wind.speed - 1.5) / 3.5, 0, 1) * 0.6 * (1 - rain) * (1 - shade * 0.5) * (1 - darkness * 0.6);
    this.lines.visible = amount > 0.01;
    if (!this.lines.visible) return;
    const pace = this.calm ? 0.4 : 1;
    this.drift.x = (this.drift.x + Math.sin(wind.direction) * wind.speed * pace * seconds) % box.x;
    this.drift.z = (this.drift.z + Math.cos(wind.direction) * wind.speed * pace * seconds) % box.z;
    const u = this.lines.material.uniforms;
    (u.way!.value as Vector2).set(Math.sin(wind.direction), Math.cos(wind.direction));
    u.reach!.value = 1.5 + wind.speed * 0.8;
    u.time!.value = (u.time!.value + seconds * pace) % 1000;
    u.amount!.value = amount;
  }
}
