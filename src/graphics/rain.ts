import { BufferAttribute, BufferGeometry, LineSegments, ShaderMaterial, Vector3 } from 'three';
import { randomFrom } from '../rules/maths';
import type { Air } from '../rules/senses';
import type { Daylight } from './daylight';

const box = new Vector3(18, 11, 18);
const most = 1500;

/** Falling rain, as thin lines that wrap around the camera. One small draw, and none at all when it is dry. */
export class Rain {
  readonly lines: LineSegments<BufferGeometry, ShaderMaterial>;
  private readonly fallen = new Vector3();

  constructor(light: Daylight) {
    const random = randomFrom(8);
    const place = new Float32Array(most * 6);
    const end = new Float32Array(most * 2);
    for (let i = 0; i < most; i++) {
      const at = [random() * box.x, random() * box.y, random() * box.z];
      place.set([...at, ...at], i * 6);
      end[i * 2 + 1] = 0.7 + random() * 0.6;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(place, 3));
    geometry.setAttribute('end', new BufferAttribute(end, 1));
    this.lines = new LineSegments(geometry, new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { fallen: { value: this.fallen }, box: { value: box }, slant: { value: new Vector3() }, colour: { value: light.sky }, amount: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float end;
        uniform vec3 fallen, box, slant;
        varying float vFade;
        void main() {
          vec3 p = mod(position + fallen - cameraPosition + box * 0.5, box) - box * 0.5;
          float away = length(p.xz);
          vFade = smoothstep(box.x * 0.5, box.x * 0.3, away) * smoothstep(0.4, 1.4, away) * (1.0 - step(0.01, end) * 0.6);
          gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition + slant * end * 0.5, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 colour;
        uniform float amount;
        varying float vFade;
        void main() {
          gl_FragColor = vec4(colour * 0.5 + 0.42, vFade * amount);
          #include <colorspace_fragment>
        }`,
    }));
    this.lines.frustumCulled = false;
    this.lines.visible = false;
  }

  update(seconds: number, rain: number, wind: Air, low: boolean, shade: number, darkness: number): void {
    this.lines.visible = rain > 0.02;
    if (!this.lines.visible) return;
    const push = wind.speed * 0.5;
    this.fallen.x += Math.sin(wind.direction) * push * seconds;
    this.fallen.z += Math.cos(wind.direction) * push * seconds;
    this.fallen.y -= 9 * seconds;
    for (const axis of ['x', 'y', 'z'] as const) this.fallen[axis] %= box[axis];
    const u = this.lines.material.uniforms;
    // Each streak points back the way it came.
    (u.slant!.value as Vector3).set(-Math.sin(wind.direction) * push / 9, 1, -Math.cos(wind.direction) * push / 9);
    // Trees catch some of it.
    u.amount!.value = 0.95 * Math.min(1, rain * 1.4) * (1 - shade * 0.3) * (1 - darkness * 0.55);
    this.lines.geometry.setDrawRange(0, Math.round((low ? 800 : most) * (0.35 + 0.65 * rain)) * 2);
  }
}
