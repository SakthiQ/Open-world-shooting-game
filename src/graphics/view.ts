import {
  ACESFilmicToneMapping, Color, DirectionalLight, FogExp2, HemisphereLight,
  PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer, type BufferGeometry, type Mesh, type MeshLambertMaterial,
} from 'three';
import { tuning } from '../settings/tuning';
import { qualities, type Quality } from '../settings/quality';
import { gladeAt, underTrees } from '../rules/forest';
import { groundAt } from '../rules/meadow';
import type { Animal } from '../rules/animal';
import type { World } from '../rules/world';
import { Arrows } from './arrows';
import { Camp } from './camp';
import { Eating } from './eating';
import { Clouds } from './clouds';
import { Daylight } from './daylight';
import type { Frame } from './film';
import { Fireflies } from './fireflies';
import { Grass } from './grass';
import { makeBrook, makeCreek, makeGround, makeMaps } from './ground';
import { Hands } from './hands';
import { Impacts } from './impacts';
import { Kick } from './kick';
import { Herd } from './herd';
import { Markers } from './markers';
import { Marks } from './marks';
import type { Models } from './models';
import { Papers } from './papers';
import { Person, strangerLook, wrenLook } from './person';
import { Pollen } from './pollen';
import { makeScenery } from './scenery';
import { Rain } from './rain';
import { RifleHands } from './rifleHands';
import { Sky } from './sky';
import { WindStreaks } from './windStreaks';
import { Woods } from './woods';

export interface Gaze { yaw: number; pitch: number; closer: boolean }

const wideView = 65;
const closeView = 17;
const aimingView = 54;
const closeAimingView = 34;
/** Through the scope, about nine times closer. */
const scopeView = 8;

export class View {
  readonly renderer: WebGLRenderer;
  readonly camera = new PerspectiveCamera(wideView, 1, 0.08, 900);
  /** Which animal the test markers describe. */
  watched: Animal | undefined;
  private readonly herd: Herd;
  readonly marks = new Marks();
  readonly markers = new Markers();
  readonly daylight = new Daylight();
  private readonly scene = new Scene();
  private readonly hands: Hands;
  private readonly rifle: RifleHands;
  private weapon: World['weapon'] = 'bow';
  private seen: World['happenings'] | undefined;
  private readonly arrows: Arrows;
  private readonly camp: Camp;
  private readonly eating: Eating;
  private readonly papers: Papers;
  private readonly people = { wren: new Person(wrenLook), stranger: new Person(strangerLook) };
  private readonly woods = new Woods();
  private shade = 0;
  private readonly rain = new Rain(this.daylight);
  private readonly clouds = new Clouds();
  private readonly streaks: WindStreaks;
  private readonly impacts: Impacts;
  private readonly kick = new Kick();
  private readonly fireflies = new Fireflies();
  private readonly ground: Mesh<BufferGeometry, MeshLambertMaterial>;
  /** The ground darkens as it gets wet, and dries slowly. */
  private wet = 0;
  private low = false;
  private readonly sky: Sky;
  private readonly grass: Grass;
  private readonly pollen: Pollen;
  private readonly fill = new HemisphereLight();
  private readonly lamp = new DirectionalLight();
  private readonly fog = new FogExp2(0, 0.003);
  private sharpness = 1;
  private eye: number = tuning.hunter.standingEye;
  private bob = 0;
  private frame = 0;

  constructor(private readonly canvas: HTMLCanvasElement, models: Models, quality: Quality, private readonly calm: boolean) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.scene.fog = this.fog;

    this.herd = new Herd(models);
    this.arrows = new Arrows(models.hunter.getObjectByName('arrow')!.clone());
    this.camp = new Camp(calm);
    this.streaks = new WindStreaks(this.daylight, calm);
    this.impacts = new Impacts(calm);
    this.papers = new Papers(calm);
    // Borrows a copy of the hand before the bow takes the real one.
    this.eating = new Eating(models.hunter, calm);
    this.hands = new Hands(models.hunter, calm);
    this.rifle = new RifleHands(models.rifle, calm);
    this.camera.add(this.hands.group, this.rifle.group, this.eating.group);
    this.sky = new Sky(this.daylight);
    this.grass = new Grass(makeMaps(), this.daylight);
    this.pollen = new Pollen(this.daylight);
    const shadow = this.lamp.shadow;
    shadow.mapSize.set(2048, 2048);
    Object.assign(shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 1, far: 400 });
    shadow.bias = -0.0006;
    shadow.normalBias = 0.08;

    this.ground = makeGround(this.grass.material.uniforms.reach as { value: number });
    this.scene.add(
      this.clouds.group, this.streaks.lines, this.impacts.group, this.fireflies.points, this.rain.lines, this.sky.mesh, this.ground, makeCreek(), makeBrook(), makeScenery(), this.woods.group, this.grass.group,
      this.pollen.points, this.marks.plain, this.marks.glow, this.arrows.group, this.camp.group, this.papers.group, this.people.wren.group, this.people.stranger.group, this.camera, this.herd.group, this.markers.group, this.fill, this.lamp, this.lamp.target,
    );
    this.setQuality(quality);
    this.resize();
  }

  setQuality(quality: Quality): void {
    const detail = qualities[quality];
    this.low = quality === 'low';
    this.grass.setDetail(detail.grass);
    this.sharpness = detail.sharpness;
    this.renderer.shadowMap.enabled = detail.shadows;
    this.lamp.castShadow = detail.shadows;
    this.resize();
  }

  resize(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.sharpness));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  /** Draws what the hunter sees, or one frame of a film. */
  render(seconds: number, world: World, gaze: Gaze, film?: Frame): void {
    const { clock, wind } = world;
    // Everything that follows the hunter follows the camera during a film.
    const hunter = film ? { x: film.x, z: film.z, speed: 0, moving: false, running: false, crouched: false } : world.hunter;
    const under = underTrees(hunter.x, hunter.z) * (1 - gladeAt(hunter.x, hunter.z));
    this.shade += (under - this.shade) * (1 - Math.exp(-seconds * 1.2));
    const { rain, cloud, mist } = film ? { rain: 0, cloud: 0.15, mist: film.mist } : world.weather;
    this.daylight.update(film?.hour ?? clock.hour, this.shade, cloud, rain, mist);
    this.daylight.lookTowards(film?.yaw ?? gaze.yaw);
    this.clouds.update(seconds, hunter.x, hunter.z, wind.speed, this.daylight);
    this.fireflies.update(this.calm ? seconds * 0.4 : seconds, hunter, this.daylight.darkness, rain, this.renderer.domElement.height);
    this.wet += (rain - this.wet) * (1 - Math.exp(-seconds * (rain > this.wet ? 0.25 : 0.02)));
    this.ground.material.color.setScalar(1 - this.wet * 0.3);
    this.rain.update(seconds, rain, wind, this.low, this.shade, this.daylight.darkness);
    this.streaks.update(seconds, wind, rain, this.shade, this.daylight.darkness);
    this.woods.update(hunter, this.low);
    const light = this.daylight;

    const eye = hunter.crouched ? tuning.hunter.crouchedEye : tuning.hunter.standingEye;
    this.eye += (eye - this.eye) * (1 - Math.exp(-seconds * 9));
    this.bob += hunter.speed * seconds * 2.6;
    const bob = this.calm || !hunter.moving ? 0 : Math.sin(this.bob) * 0.022 * Math.min(1.6, hunter.speed / 1.8);
    this.camera.position.set(hunter.x, groundAt(hunter.x, hunter.z) + this.eye + bob, hunter.z);
    // While paused, the last moment stays as it was, and must not happen again.
    if (this.seen !== world.happenings) for (const { what, at } of world.happenings) {
      if (at) this.impacts.burst(at);
      if (this.calm) continue;
      if (what === 'fired') this.kick.hit(gaze.closer ? 0.55 : 0.9);
      if (what === 'loose') this.kick.hit(0.12);
    }
    this.impacts.update(seconds, wind);
    this.kick.update(seconds);
    this.camera.rotation.set(gaze.pitch + this.kick.pitch, gaze.yaw, this.kick.roll, 'YXZ');
    if (film) {
      this.camera.position.y = film.y;
      this.camera.rotation.set(film.pitch, film.yaw, 0, 'YXZ');
    }
    const aiming = world.bow.draw > 0.15;
    const scoped = world.mode === 'hunt' && world.weapon === 'rifle' && gaze.closer;
    const angle = film ? film.lens : scoped ? scopeView : aiming ? (gaze.closer ? closeAimingView : aimingView) : gaze.closer ? closeView : wideView;
    if (Math.abs(this.camera.fov - angle) > 0.05) {
      this.camera.fov += (angle - this.camera.fov) * (this.calm || film ? 1 : 1 - Math.exp(-seconds * 12));
      this.camera.updateProjectionMatrix();
    }

    this.sky.update(light);
    this.fog.color.copy(light.haze);
    this.fog.density = light.fog;
    (this.fill.color as Color).copy(light.sky);
    this.fill.groundColor.copy(light.ground);
    this.fill.intensity = light.fill;
    this.lamp.color.copy(light.light);
    this.lamp.intensity = light.strength;
    // Moves in steps, so shadow edges do not shimmer.
    this.lamp.target.position.set(Math.round(hunter.x / 4) * 4, groundAt(hunter.x, hunter.z), Math.round(hunter.z / 4) * 4);
    this.lamp.position.copy(this.lamp.target.position).addScaledVector(light.from, 180);
    this.renderer.shadowMap.needsUpdate = this.frame++ % 3 === 0;

    this.grass.update(seconds, hunter, film ? film.y - groundAt(film.x, film.z) : this.eye, wind, light);
    this.pollen.update(seconds, wind, light, this.renderer.domElement.height);
    if (!film) this.herd.update(seconds, world);
    else {
      // Only the deer the film asks for, without moving the real one.
      const { deer } = film.shot;
      const actor = deer && Object.create(world.deer, Object.fromEntries(Object.entries({ x: deer.x, z: deer.z, heading: deer.heading, facing: deer.heading - 0.9, pose: 'watch', speed: 0, up: 0, life: 'well', size: 1.15 }).map(([k, value]) => [k, { value, writable: true, configurable: true }])));
      this.herd.update(film.seconds, { animals: actor ? [actor] : [], calls: [] });
    }
    this.markers.update(world, this.watched ?? world.deer);
    const hunting = world.mode === 'hunt' && !film;
    for (const who of ['wren', 'stranger'] as const) {
      const { group } = this.people[who];
      const actor = film?.actor?.who === who ? film.actor : undefined;
      group.visible = Boolean(actor);
      if (!actor) continue;
      group.position.set(actor.x, groundAt(actor.x, actor.z), actor.z);
      group.rotation.y = actor.heading;
      this.people[who].update(film!.seconds, actor.speed);
    }
    this.papers.update(seconds, world.story, world.mode === 'hunt');
    this.marks.plain.visible = hunting;
    this.marks.update(seconds, world, light);
    this.arrows.update(world.arrows);
    this.camp.update(seconds, wind, light.horizon, light.darkness, rain, world.food, world.clock.total);
    // Out of the way while looking closer.
    if (this.weapon !== world.weapon) { this.weapon = world.weapon; this.rifle.takeOut(); }
    // While paused, the last moment stays as it was, and must not fire again.
    if (this.seen !== world.happenings && world.happenings.some((h) => h.what === 'fired')) this.rifle.fire();
    this.seen = world.happenings;
    this.rifle.group.visible = hunting && world.weapon === 'rifle' && !gaze.closer;
    this.rifle.update(seconds, world.rifle, hunter.speed, hunter.running);
    this.hands.group.visible = hunting && world.weapon === 'bow' && (aiming || !gaze.closer);
    this.hands.update(seconds, world.bow, hunter.speed, this.camera.aspect);
    this.eating.update(seconds, hunting ? world.food.eating : 0);
    for (const held of [this.hands.group, this.rifle.group]) held.position.y -= this.eating.up * 0.55;
    this.renderer.render(this.scene, this.camera);
  }
}
