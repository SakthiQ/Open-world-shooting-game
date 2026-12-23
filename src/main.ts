import {
  Color, DirectionalLight, Fog, HemisphereLight, Mesh, MeshLambertMaterial,
  PerspectiveCamera, PlaneGeometry, Scene, Timer, WebGLRenderer,
} from 'three';
import { tuning } from './settings/tuning';
import { FrameRate } from './ui/frameRate';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const label = document.querySelector<HTMLElement>('#fps')!;

const renderer = new WebGLRenderer({ canvas, antialias: true });
const scene = new Scene();
scene.background = new Color('#b9c7cf');
scene.fog = new Fog('#b9c7cf', 80, 260);

const camera = new PerspectiveCamera(65, 1, 0.1, 600);
camera.position.set(0, 1.7, 0);

scene.add(new HemisphereLight('#dfe8ee', '#5c6248', 1.6));
const sun = new DirectionalLight('#ffe9c4', 2);
sun.position.set(60, 80, 30);
scene.add(sun);

const ground = new Mesh(
  new PlaneGeometry(tuning.meadow.size, tuning.meadow.size),
  new MeshLambertMaterial({ color: '#7d8459' }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

function resize(): void {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const timer = new Timer();
const rate = new FrameRate();
renderer.setAnimationLoop((now) => {
  timer.update(now);
  if (rate.tick(timer.getDelta())) label.textContent = `${rate.fps} fps`;
  renderer.render(scene, camera);
});
