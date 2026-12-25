import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import type { Daylight } from './daylight';

export class Sky {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;

  constructor(light: Daylight) {
    const material = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        zenith: { value: light.zenith }, horizon: { value: light.horizon },
        glow: { value: light.light }, sun: { value: light.sun }, moon: { value: light.moon },
        darkness: { value: 0 }, clear: { value: 1 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDirection;
        void main() {
          vDirection = position;
          vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 zenith, horizon, glow, sun, moon;
        uniform float darkness, clear;
        varying vec3 vDirection;

        float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }

        void main() {
          vec3 d = normalize(vDirection);
          float up = clamp(d.y, 0.0, 1.0);
          vec3 colour = mix(horizon, zenith, pow(up, 0.55));

          float day = (1.0 - darkness) * clear;
          float near = max(dot(d, sun), 0.0);
          colour += glow * day * (pow(near, 6.0) * 0.16 + pow(near, 90.0) * 0.3);
          colour += glow * day * smoothstep(0.99955, 0.99975, near) * 4.0;

          float full = max(dot(d, moon), 0.0);
          colour += vec3(0.75, 0.83, 1.0) * darkness * clear * (smoothstep(0.99955, 0.9997, full) * 1.5 + pow(full, 220.0) * 0.12);

          vec3 cell = floor(d * 190.0);
          float star = step(0.9984, hash(cell));
          float size = length(fract(d * 190.0) - 0.5);
          colour += star * smoothstep(0.42, 0.05, size) * darkness * clear * smoothstep(0.02, 0.3, d.y) * (0.4 + hash(cell + 7.0));

          gl_FragColor = vec4(colour, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          // A little grain hides the bands in smooth skies.
          gl_FragColor.rgb += (hash(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 128.0;
        }`,
    });
    this.mesh = new Mesh(new SphereGeometry(1, 48, 24), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
  }

  update(light: Daylight): void { this.mesh.material.uniforms.darkness!.value = light.darkness;
    this.mesh.material.uniforms.clear!.value = 1 - light.cloud * 0.96; }
}
