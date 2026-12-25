import { Timer, Vector3 } from 'three';
import '@fontsource/alegreya/latin-500.css';
import '@fontsource/alegreya/latin-700.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import { loadModels } from './graphics/models';
import { View, type Gaze } from './graphics/view';
import type { Animal } from './rules/animal';
import { distance } from './rules/maths';
import { canSee, groundAt } from './rules/meadow';
import { Pack } from './rules/pack';
import { World } from './rules/world';
import { tuning } from './settings/tuning';
import { Sound } from './sound/sound';
import { Controls } from './ui/controls';
import { FrameRate } from './ui/frameRate';
import { find, Hud } from './ui/hud';
import { Menu } from './ui/menu';
import { Morning } from './ui/morning';
import { Result } from './ui/result';
import { TestPanel } from './ui/testPanel';

const canvas = find<HTMLCanvasElement>('#view');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const menu = new Menu();
/** Money and pelts, which last from one day to the next. */
const pack = new Pack();
const newWorld = (): World => new World(Date.now() % 100000, menu.choices.mode, pack);
let world = newWorld();
const view = new View(canvas, await loadModels(), menu.choices.quality, calm);
const controls = new Controls(canvas);
const sound = new Sound();
const hud = new Hud();
const result = new Result();
const morning = new Morning();
const panel = new TestPanel(() => world);
const rate = new FrameRate();
const rateLabel = find('#fps');
const windArrow = find<HTMLElement>('#wind');

function begin(): void {
  controls.active = true;
  hud.show(true);
  sound.start();
  if (!panel.isOpen) controls.capture();
}

function stop(): void {
  controls.active = false;
  controls.release();
  sound.pause();
  hud.show(false);
}

function pause(): void {
  stop();
  menu.open();
}

menu.onPlay = () => {
  // Changing what to play starts over.
  if (world.mode !== menu.choices.mode) world = newWorld();
  hudFor(world);
  begin();
};

let shown: World | undefined;
function hudFor(w: World): void {
  if (shown !== w) hud.reset(w.mode);
  shown = w;
}

function setOut(): void {
  hud.reset(world.mode);
  shown = world;
  controls.gaze.yaw = Math.PI;
  controls.gaze.pitch = -0.03;
  begin();
}

result.onAgain = () => {
  pack.bringBack();
  world = newWorld();
  setOut();
};
morning.onRise = setOut;

result.onKeep = begin;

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
panel.onNear = (animal) => {
  controls.gaze.yaw = Math.atan2(world.hunter.x - animal.x, world.hunter.z - animal.z);
  controls.gaze.pitch = Math.atan2(groundAt(animal.x, animal.z) + animal.up + animal.species.ways.middle - groundAt(world.hunter.x, world.hunter.z) - tuning.hunter.standingEye, distance(world.hunter, animal));
};
controls.onPress = (key) => {
  if (key === 'KeyT') panel.toggle();
  if (key === 'Escape') pause();
};
controls.onReleased = () => { if (controls.active && !panel.isOpen) pause(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && controls.active) pause(); });
addEventListener('resize', () => view.resize());

const towards = new Vector3();
const ahead = new Vector3();
/** The animal the hunter is looking at, if any. */
function animalInView(): Animal | undefined {
  const { animals, hunter } = world;
  const eye = hunter.crouched ? tuning.hunter.crouchedEye : tuning.hunter.standingEye;
  view.camera.getWorldDirection(ahead);
  let best: Animal | undefined;
  let closest = 0.985;
  for (const animal of animals) {
    const { middle, top } = animal.species.ways;
    towards.set(animal.x, groundAt(animal.x, animal.z) + animal.up + middle, animal.z).sub(view.camera.position).normalize();
    const straight = ahead.dot(towards);
    if (straight <= closest || !canSee(hunter, eye, animal, animal.up + top)) continue;
    best = animal;
    closest = straight;
  }
  return best;
}

/** Where the hunter is really looking, with the wander of a drawn bow. */
let swayTime = 0;
function steadyGaze(seconds: number): Gaze {
  swayTime += seconds;
  const { gaze } = controls;
  const amount = world.bow.unsteady(world.hunter.moving, world.hunter.crouched);
  return {
    yaw: gaze.yaw + amount * (Math.sin(swayTime * 1.31) * 0.7 + Math.sin(swayTime * 2.9 + 1) * 0.3),
    pitch: gaze.pitch + amount * (Math.sin(swayTime * 1.73 + 2) * 0.7 + Math.sin(swayTime * 3.3) * 0.3),
    closer: gaze.closer,
  };
}

const timer = new Timer();
timer.connect(document);
view.renderer.setAnimationLoop((now) => {
  timer.update(now);
  const real = timer.getDelta();
  const seconds = Math.min(real, 0.1);
  const steps = controls.steps();
  const gaze = steadyGaze(seconds);
  if (controls.active) {
    world.tick(seconds, steps, controls.actions(gaze.yaw, gaze.pitch));
    sound.update(seconds, world, gaze.yaw);
    hud.update(seconds, world, controls, gaze.closer ? animalInView() : undefined, view.marks.showing);
    panel.update(seconds);
    if (world.happenings.some((h) => h.what === 'harvested') && world.harvest) {
      stop();
      document.exitPointerLock();
      result.show(world.harvest, pack);
    }
    if (world.beaten) {
      stop();
      document.exitPointerLock();
      morning.show(world.wake(), pack);
    }
  }
  view.watched = panel.animal;
  view.render(seconds, world, gaze);
  if (rate.tick(real)) rateLabel.textContent = `${rate.fps} fps`;
});
menu.open();

// Lets automatic browser checks reach inside. Left out of the published game.
if (import.meta.env.DEV) Object.assign(window, { game: { get world() { return world; }, view, controls, menu, panel, result, pack } });
