import { Timer, Vector3 } from 'three';
import '@fontsource/alegreya/latin-500.css';
import '@fontsource/alegreya/latin-700.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import { opening, watched, type Shot } from './graphics/film';
import { loadModels } from './graphics/models';
import { View, type Gaze } from './graphics/view';
import type { Animal } from './rules/animal';
import { distance } from './rules/maths';
import { canSee, groundAt } from './rules/meadow';
import { World } from './rules/world';
import { tuning } from './settings/tuning';
import { Sound } from './sound/sound';
import { Controls } from './ui/controls';
import { Film } from './ui/film';
import { FrameRate } from './ui/frameRate';
import { find, Hud } from './ui/hud';
import { ValleyMap } from './ui/map';
import { Menu } from './ui/menu';
import { Morning } from './ui/morning';
import { Paper } from './ui/paper';
import { keep, lastTime } from './ui/storage';
import { dollars, Result } from './ui/result';
import { TestPanel } from './ui/testPanel';

const canvas = find<HTMLCanvasElement>('#view');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const menu = new Menu();
const newWorld = (): World => new World(Date.now() % 100000, menu.choices.mode);
const found = lastTime();
const before = found === 'damaged' ? undefined : found;
if (found === 'damaged') menu.note('Your last hunt could not be opened, so this is a new one.');
if (before) menu.welcomeBack();
/** The hunt goes on from day to day, and waits while you try the stalk test. */
let hunt = before?.world;
let world = menu.choices.mode === 'hunt' ? hunt ??= newWorld() : newWorld();
const view = new View(canvas, await loadModels(), menu.choices.quality, calm);
const controls = new Controls(canvas);
if (before && world === hunt) Object.assign(controls.gaze, before.look);
const sound = new Sound();
const hud = new Hud();
const result = new Result();
const morning = new Morning();
const film = new Film(calm);
const paper = new Paper();
const map = new ValleyMap();
hud.onRead = (sign) => map.note(sign);
const miniMap = find<HTMLElement>('#miniMap');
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
  map.toggle(false);
}

/** Shows a film, then does what comes next. Sound carries on underneath. */
function show(shots: readonly Shot[], then: () => void): void {
  stop();
  document.exitPointerLock();
  // Whatever just happened must not sound again and again.
  world.happenings = [];
  world.calls = [];
  sound.start();
  film.play(shots, then);
}

/** A new hunt opens with the story. */
function setOff(): void {
  if (world.mode !== 'hunt' || world.story.opened) { begin(); return; }
  show(opening, () => { world.story.opened = true; remember(); begin(); });
}
menu.onFilm = () => {
  if (world.mode !== 'hunt' && hunt) { world = hunt; hudFor(world); }
  show(opening, begin);
};

let unsaved = 0;
function remember(): void {
  unsaved = 0;
  if (world === hunt && !keep(world, controls.gaze)) menu.note('This browser is not saving your hunt. It will be gone when you close this tab.');
}

function pause(): void {
  remember();
  stop();
  menu.open();
}

menu.standing = () => {
  if (!hunt) return '';
  const { clock, pack } = hunt;
  const pelts = pack.carried.length;
  return `Day ${clock.day}, ${clock.label}. You have ${dollars(pack.money)} saved${pelts ? ` and ${pelts === 1 ? 'a pelt' : `${pelts} pelts`} to take back to camp` : ''}.`;
};
menu.onFresh = () => {
  world = hunt = new World(Date.now() % 100000, 'hunt');
  facePast();
  remember();
};

menu.onPlay = () => {
  if (world.mode !== menu.choices.mode) {
    world = menu.choices.mode === 'hunt' ? hunt ??= newWorld() : newWorld();
    if (before && world === before.world) Object.assign(controls.gaze, before.look);
  }
  hudFor(world);
  remember();
  setOff();
};

let shown: World | undefined;
function hudFor(w: World): void {
  if (shown !== w) { hud.reset(w.mode); map.forget(); }
  shown = w;
}

/** Looks out over the meadow from camp. */
function facePast(): void {
  controls.gaze.yaw = Math.PI;
  controls.gaze.pitch = -0.03;
}

function setOut(): void {
  hud.reset(world.mode);
  shown = world;
  facePast();
  remember();
  begin();
}

morning.onRise = setOut;
morning.onBuy = (ware) => { if (world.buy(ware)) remember(); };

result.onKeep = begin;

let quality = menu.choices.quality;
const apply = (): void => {
  sound.mute(!menu.choices.sound);
  windArrow.hidden = !menu.choices.arrow;
  miniMap.hidden = !menu.choices.map;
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
  if (key === 'KeyM') map.toggle();
  if (key === 'Escape') { if (map.isOpen) map.toggle(false); else pause(); }
};
controls.onReleased = () => { if (controls.active && !panel.isOpen) pause(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && controls.active) pause(); });
// Closing the tab. Nothing is lost, even in the middle of a hunt.
addEventListener('pagehide', remember);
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
  const { moving, crouched } = world.hunter;
  const amount = world.weapon === 'rifle' ? world.rifle.unsteady(moving, crouched, gaze.closer) : world.bow.unsteady(moving, crouched);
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
  controls.scoped = world.weapon === 'rifle';
  if (controls.active) {
    world.tick(seconds, steps, controls.actions(gaze.yaw, gaze.pitch));
    sound.update(seconds, world, gaze.yaw);
    hud.update(seconds, world, controls, gaze.closer ? animalInView() : undefined, view.marks.showing);
    map.update(seconds, world, gaze.yaw);
    panel.update(seconds);
    if (world.happenings.some((h) => h.what === 'fired')) controls.gaze.pitch = Math.min(1.4, controls.gaze.pitch + tuning.rifle.kick * (gaze.closer ? 0.5 : 1));
    if ((unsaved += seconds) > tuning.save.every) remember();
    if (world.happenings.some((h) => h.what === 'harvested') && world.harvest) {
      stop();
      document.exitPointerLock();
      remember();
      result.show(world.harvest, world.pack);
    }
    if (world.reading) {
      const page = world.reading;
      world.reading = undefined;
      stop();
      document.exitPointerLock();
      remember();
      paper.show(page, world.story.step === 'done' ? () => show(watched, begin) : begin);
    }
    if (world.beaten) {
      stop();
      document.exitPointerLock();
      const lost = world.wake();
      remember();
      morning.beaten(lost, world);
    } else if (world.happenings.some((h) => h.what === 'slept')) {
      stop();
      document.exitPointerLock();
      remember();
      morning.slept(world.clock.day, world.sold, world);
    }
  }
  view.watched = panel.animal;
  const frame = film.update(seconds);
  if (frame) sound.update(seconds, world, frame.yaw);
  view.render(seconds, world, gaze, frame);
  if (rate.tick(real)) rateLabel.textContent = `${rate.fps} fps`;
});
menu.open();

// Lets automatic browser checks reach inside. Left out of the published game.
if (import.meta.env.DEV) Object.assign(window, { game: { get world() { return world; }, view, controls, menu, panel, result, remember, sound, film, map, paper } });
