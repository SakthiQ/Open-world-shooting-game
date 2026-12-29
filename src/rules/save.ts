import type { Animal } from './animal';
import type { Arrow } from './bow';
import { randomFrom, type Luck } from './maths';
import { Pack } from './pack';
import { moveIn } from './residents';
import { Roamer } from './roamer';
import type { Sign } from './signs';
import { World, type Weapon } from './world';

/** Goes up when an old save can no longer be read. */
export const saveVersion = 1;

type Fields = Record<string, unknown>;
interface SavedAnimal { home: number; luck: number; goal: number; trail?: Fields; fields: Fields }
export interface Saved {
  version: number;
  seed: number; nights: number; time: number; wind: number; owed: number; luck: number;
  pack: Fields; hunter: Fields; bow: Fields; focus: Fields;
  /** Missing from hunts saved before there was a rifle. */
  rifle?: Fields; weapon?: Weapon;
  /** Missing from hunts saved before there was a story. */
  story?: Fields;
  /** Missing from hunts saved before you could be hungry. */
  food?: Fields;
  animals: SavedAnimal[];
  arrows: (Omit<Arrow, 'hit'> & { hit?: number })[];
  signs: unknown[][];
}

/** Things every animal gets back when it is made again, or that are kept separately. */
const remade = new Set(['species', 'ways', 'random', 'home', 'homeNumber', 'routine', 'feeding', 'mother', 'cub', 'around', 'covers', 'goal', 'sounds']);

/** Copies everything an object holds, including what other code cannot see. Endless numbers become words, because JSON has none. */
function copy(value: unknown): unknown {
  if (value === undefined) return null;
  if (value === Infinity) return 'endless';
  if (Array.isArray(value)) return value.map(copy);
  if (value !== null && typeof value === 'object') return fieldsOf(value);
  return value;
}
const fieldsOf = (from: object, without?: ReadonlySet<string>): Fields =>
  Object.fromEntries(Object.entries(from).filter(([name]) => !without?.has(name)).map(([name, value]) => [name, copy(value)]));

/** Puts saved values back into an object made the usual way. Anything the save does not mention stays as it was made. */
function putBack(into: object, saved: Fields): void {
  const target = into as Fields;
  for (const [name, value] of Object.entries(saved)) {
    const now = target[name];
    if (value !== null && typeof value === 'object' && !Array.isArray(value) && now !== null && typeof now === 'object') putBack(now, value as Fields);
    else target[name] = read(value);
  }
}
function read(value: unknown): unknown {
  if (value === null) return undefined;
  if (value === 'endless') return Infinity;
  if (Array.isArray(value)) return value.map(read);
  if (typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([name, v]) => [name, read(v)]));
  return value;
}

const spotsOf = (animal: Animal): readonly unknown[] => (animal instanceof Roamer ? animal.places : []);

/** Tracks are kept to the centimetre. There are thousands, so each is a plain row. */
const columns = ['kind', 'x', 'z', 'heading', 'at', 'lasts', 'by', 'running', 'size', 'mud', 'organ', 'spread', 'pooled'] as const;
const short = (v: unknown): unknown => (typeof v === 'number' ? Math.round(v * 100) / 100 : typeof v === 'boolean' ? Number(v) : v ?? null);
const yesOrNo = new Set<string>(['running', 'mud', 'pooled']);
function toRow(sign: Sign): unknown[] {
  const row = columns.map((c) => short((sign as unknown as Fields)[c]));
  while (row.at(-1) === null) row.pop();
  return row;
}
const fromRow = (row: unknown[]): Sign =>
  Object.fromEntries(columns.flatMap((c, i) => (row[i] === null || row[i] === undefined ? [] : [[c, yesOrNo.has(c) ? row[i] === 1 : row[i]]]))) as unknown as Sign;

/** Everything needed to carry on from this exact moment. */
export function save(world: World): Saved {
  const inside = world as unknown as { owed: number; random: Luck; wind: { time: number }; signs: { trails: Map<Animal, object> } };
  const now = world.clock.total;
  return {
    version: saveVersion,
    seed: world.seed, nights: world.nights, time: now, wind: inside.wind.time, owed: inside.owed, luck: inside.random.state,
    pack: fieldsOf(world.pack), hunter: fieldsOf(world.hunter), bow: fieldsOf(world.bow), focus: fieldsOf(world.focus), rifle: fieldsOf(world.rifle), weapon: world.weapon, story: fieldsOf(world.story), food: fieldsOf(world.food),
    animals: world.animals.map((animal) => {
      const trail = inside.signs.trails.get(animal);
      return {
        home: animal.homeNumber, luck: (animal.random as Luck).state,
        goal: animal instanceof Roamer && animal.goal ? spotsOf(animal).indexOf(animal.goal) : -1,
        ...(trail && { trail: fieldsOf(trail) }), fields: fieldsOf(animal, remade),
      };
    }),
    arrows: world.arrows.map(({ hit, ...arrow }) => ({ ...arrow, ...(hit && { hit: world.animals.indexOf(hit) }) })),
    signs: world.signs.list.filter((s) => now - s.at < s.lasts).map(toRow),
  };
}

/** Carries on from a save. Throws if the save is damaged or too old, so the caller can start afresh. */
export function load(saved: Saved): World {
  if (saved?.version !== saveVersion) throw new Error('This save cannot be read');
  const world = new World(saved.seed, 'hunt', new Pack(), false);
  const inside = world as unknown as { owed: number; random: Luck; wind: { time: number }; signs: { trails: Map<Animal, object> } };
  world.nights = saved.nights;
  world.clock.total = saved.time;
  inside.wind.time = saved.wind;
  world.wind.tick(0);
  world.weather.tick(saved.time);
  world.wind.rain = world.weather.rain;
  inside.owed = saved.owed;
  inside.random = randomFrom(saved.luck);
  putBack(world.pack, saved.pack);
  putBack(world.hunter, saved.hunter);
  putBack(world.bow, saved.bow);
  putBack(world.focus, saved.focus);
  if (saved.rifle) putBack(world.rifle, saved.rifle);
  world.weapon = saved.weapon ?? 'bow';
  if (saved.story) putBack(world.story, saved.story);
  if (saved.food) putBack(world.food, saved.food);

  world.animals.length = 0;
  for (const { home, luck, goal, trail, fields } of saved.animals) {
    const animal = moveIn(home, randomFrom(1), world.animals);
    putBack(animal, fields);
    (animal as unknown as { random: Luck }).random = randomFrom(luck);
    if (animal instanceof Roamer && goal >= 0) animal.goal = animal.places[goal];
    if (trail) inside.signs.trails.set(animal, read(trail) as object);
    world.animals.push(animal);
  }
  if (!world.deer) throw new Error('This save has no deer');
  for (const { hit, ...arrow } of saved.arrows) world.arrows.push(hit === undefined ? arrow : { ...arrow, hit: world.animals[hit]! });
  world.signs.list = saved.signs.map(fromRow);
  if (![world.clock.total, world.hunter.x, world.hunter.z, world.hunter.health.points, world.pack.money, world.food.fed].every(Number.isFinite)) throw new Error('This save is damaged');
  return world;
}
