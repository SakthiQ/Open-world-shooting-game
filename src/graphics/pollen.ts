import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector3 } from 'three';
import { randomFrom } from '../rules/maths';
import type { Air } from '../rules/senses';
import type { Daylight } from './daylight';

const box = 26;
/** Kept low, so it never reads as stars in the sky. */
const high = 5;

/** Drifting seed and pollen, so the wind can be read without the arrow. */
export class Pollen {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly drift = new Vector3();

  constructor(light: Daylight, count = 420) {
    const random = randomFrom(5);
    const places = new Float32Array(count * 3).map(() => random() * box);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(places, 3));
    this.points = new Points(geometry, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: {
        drift: { value: this.drift }, box: { value: new Vector3(box, high, box) }, scale: { value: 1 }, time: { value: 0 },
        colour: { value: light.light }, amount: { value: 1 },
      },
      vertexShader: /* glsl */ `
        uniform vec3 drift, box;
        uniform float scale, time;
        varying float vFade;
        void main() {
          vec3 p = position + drift;
          p.y += sin(time * 0.9 + position.x * 3.0) * 0.25;
          p = mod(p - cameraPosition + box * vec3(0.5, 0.75, 0.5), box) - box * vec3(0.5, 0.75, 0.5);
          float away = length(p);
          vFade = smoothstep(box.x * 0.5, box.x * 0.3, away) * smoothstep(0.5, 1.6, away) * smoothstep(box.y * 0.25, 0.2, p.y);
          vec4 view = viewMatrix * vec4(p + cameraPosition, 1.0);
          gl_PointSize = clamp(scale * 0.03 / -view.z, 1.2, 9.0);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 colour;
        uniform float amount;
        varying float vFade;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(colour, smoothstep(0.5, 0.15, d) * vFade * amount);
          #include <colorspace_fragment>
        }`,
    }));
    this.points.frustumCulled = false;
  }

  update(seconds: number, wind: Air, light: Daylight, screenHeight: number): void {
    const step = wind.speed * 0.8 * seconds;
    this.drift.x = (this.drift.x + Math.sin(wind.direction) * step) % box;
    this.drift.z = (this.drift.z + Math.cos(wind.direction) * step) % box;
    const u = this.points.material.uniforms;
    u.time!.value = (u.time!.value + seconds) % 1000;
    u.scale!.value = screenHeight;
    u.amount!.value = (0.6 - light.darkness * 0.35) * Math.max(0, 1 - (wind.rain ?? 0) * 3);
  }
}
