import { Timer, Vector3 } from 'three';
import '@fontsource/alegreya/latin-500.css';
import '@fontsource/alegreya/latin-700.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import { View } from './graphics/view';
import { canSee } from './rules/meadow';
import { World } from './rules/world';
import { tuning } from './settings/tuning';
import { Sound } from './sound/sound';
import { Controls } from './ui/controls';
import { FrameRate } from './ui/frameRate';
import { find, Hud } from './ui/hud';
import { Menu } from './ui/menu';
import { TestPanel } from './ui/testPanel';

const canvas = find<HTMLCanvasElement>('#view');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const menu = new Menu();
const world = new World(Date.now() % 100000);
const view = new View(canvas, menu.choices.quality, calm);
const controls = new Controls(canvas);
const sound = new Sound();
const hud = new Hud();
const panel = new TestPanel(() => world);
const rate = new FrameRate();
const rateLabel = find('#fps');
const windArrow = find<HTMLElement>('#wind');

function pause(): void {
  controls.active = false;
  controls.release();
  sound.pause();
  hud.show(false);
  menu.open();
}

menu.onPlay = () => {
  controls.active = true;
  hud.show(true);
  sound.start();
  if (!panel.isOpen) controls.capture();
};

let quality = menu.choices.quality;
const apply = (): void => {
  sound.mute(!menu.choices.sound);
  windArrow.hidden = !menu.choices.arrow;
  if (quality !== menu.choices.quality) view.setQuality(quality = menu.choices.quality);
};
menu.onChange = apply;
apply();

panel.onToggle = (open) => {
  view.markers.group.visible = open;
  // The panel needs the mouse. The game keeps running behind it.
  if (open) document.exitPointerLock();
  else controls.capture();
};
controls.onPress = (key) => {
  if (key === 'KeyT') panel.toggle();
  if (key === 'Escape') pause();
};
controls.onReleased = () => { if (controls.active && !panel.isOpen) pause(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && controls.active) pause(); });
addEventListener('resize', () => view.resize());

const towardsDeer = new Vector3();
const ahead = new Vector3();
function deerInView(): boolean {
  const { deer, hunter } = world;
  towardsDeer.copy(view.deer.group.position).setY(view.deer.group.position.y + 1).sub(view.camera.position).normalize();
  view.camera.getWorldDirection(ahead);
  return ahead.dot(towardsDeer) > 0.985 && canSee(hunter, hunter.crouched ? tuning.hunter.crouchedEye : tuning.hunter.standingEye, deer, 1.2);
}

const timer = new Timer();
timer.connect(document);
view.renderer.setAnimationLoop((now) => {
  timer.update(now);
  const real = timer.getDelta();
  const seconds = Math.min(real, 0.1);
  const steps = controls.steps();
  if (controls.active) {
    world.tick(seconds, steps);
    sound.update(seconds, world, controls.gaze.yaw);
    hud.update(seconds, world, controls, controls.gaze.closer && deerInView());
    panel.update(seconds);
  }
  view.render(seconds, world, controls.gaze);
  if (rate.tick(real)) rateLabel.textContent = `${rate.fps} fps`;
});
menu.open();

// Lets automatic browser checks reach inside. Left out of the published game.
if (import.meta.env.DEV) Object.assign(window, { game: { world, view, controls, menu, panel } });
