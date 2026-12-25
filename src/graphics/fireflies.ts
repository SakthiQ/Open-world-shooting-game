import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial } from 'three';
import { randomFrom, type Point } from '../rules/maths';
import { byWater, groundAt, isTallGrass } from '../rules/meadow';

const most = 180;
/** They fill a square this wide around you, and there are never more than these few to draw. */
const box = 44;

/** Small lights over tall grass and beside the water on dry nights. */
export class Fireflies {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  /** How much they like it where you are standing. */
  private liked = 0;

  constructor() {
    const random = randomFrom(1908);
    const place = new Float32Array(most * 3);
    const chance = new Float32Array(most);
    for (let i = 0; i < most; i++) {
      place.set([random() * box, 0.35 + random() * 1.5, random() * box], i * 3);
      chance[i] = random();
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(place, 3));
    geometry.setAttribute('chance', new BufferAttribute(chance, 1));
    this.points = new Points(geometry, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { time: { value: 0 }, amount: { value: 0 }, scale: { value: 1 }, ground: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float chance;
        uniform float time, scale, ground;
        varying float vGlow;
        void main() {
          float t = time * (0.5 + chance * 0.5) + chance * 80.0;
          vec3 p = position;
          p.xz = mod(p.xz - cameraPosition.xz, 44.0) - 22.0 + cameraPosition.xz;
          p.y += ground;
          p += vec3(sin(t * 0.7), sin(t * 1.1) * 0.35, cos(t * 0.6)) * 1.3;
          // Each one glows for a moment, then goes dark.
          vGlow = smoothstep(0.3, 1.0, sin(t * 1.7));
          vec4 view = viewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(scale * 0.2 / -view.z, 2.5, 26.0);
          gl_Position = vGlow <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        uniform float amount;
        varying float vGlow;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(0.82, 1.0, 0.38, (pow(max(0.0, 1.0 - d * 2.0), 2.5) * 0.7 + 1.0 - smoothstep(0.05, 0.13, d)) * vGlow * amount);
          #include <colorspace_fragment>
        }`,
    }));
    this.points.frustumCulled = false;
  }

  update(seconds: number, { x, z }: Point, darkness: number, rain: number, screenHeight: number): void {
    const u = this.points.material.uniforms;
    this.liked += (Number(byWater(x, z) || isTallGrass(x, z)) - this.liked) * (1 - Math.exp(-seconds * 0.5));
    u.ground!.value += (groundAt(x, z) - u.ground!.value) * (1 - Math.exp(-seconds * 3));
    u.amount!.value = Math.max(0, darkness - 0.3) * Math.max(0, 1 - rain * 4) * (0.15 + 0.85 * this.liked);
    this.points.visible = u.amount!.value > 0.02;
    u.time!.value = (u.time!.value + seconds) % 1000;
    u.scale!.value = screenHeight;
  }
}
