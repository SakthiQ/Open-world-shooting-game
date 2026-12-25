import { brookAt, toTrail, underTrees, gladeAt } from '../rules/forest';
import { distance, noise, type Point } from '../rules/maths';
import { camp, creekAt, grassAt, isInside, isTallGrass } from '../rules/meadow';
import type { World } from '../rules/world';
import { find } from './hud';

/** The part of the valley on the map, in metres. West is on the left and north is up. */
const area = { west: -205, east: 205, south: -205, north: 485 };
/** Dots in the drawing for each metre. */
const fine = 2;
const wide = (area.east - area.west) * fine;
const high = (area.north - area.south) * fine;
/** Metres from the middle of the small map to its edge. */
const reach = 85;

/** Tom's map of the valley. Animals are never on it, because finding them is the game. */
export class ValleyMap {
  private readonly small = find<HTMLCanvasElement>('#mini');
  private readonly big = find<HTMLCanvasElement>('#bigMap');
  private readonly sheet = find<HTMLElement>('#mapSheet');
  private readonly land = drawLand();
  /** Where tracks and blood were read, newest last. */
  private seen: Point[] = [];
  private wait = 0;

  get isOpen(): boolean { return !this.sheet.hidden; }
  toggle(on = !this.isOpen): void { this.sheet.hidden = !on; this.wait = 0; }
  /** Forgets the marks made in the last hunt. */
  forget(): void { this.seen = []; this.toggle(false); }

  /** Remembers a sign the hunter has read. */
  note(at: Point): void {
    if (this.seen.some((s) => distance(s, at) < 6)) return;
    this.seen.push({ x: at.x, z: at.z });
    if (this.seen.length > 60) this.seen.shift();
  }

  update(seconds: number, world: World, yaw: number): void {
    this.wait -= seconds;
    if (this.wait > 0) return;
    this.wait = 1 / 20;
    this.drawSmall(world, yaw);
    if (this.isOpen) this.drawBig(world, yaw);
  }

  private drawSmall(world: World, yaw: number): void {
    const size = fit(this.small);
    const g = this.small.getContext('2d')!;
    const { hunter } = world;
    const scale = size / 2 / reach;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#8b8a6a';
    g.fillRect(0, 0, size, size);
    g.drawImage(this.land, size / 2 - (hunter.x - area.west) * scale, size / 2 - (area.north - hunter.z) * scale, (wide / fine) * scale, (high / fine) * scale);
    const place = (p: Point): [number, number] => [size / 2 + (p.x - hunter.x) * scale, size / 2 - (p.z - hunter.z) * scale];
    const unit = size / 168;
    this.marks(g, world, unit, (p, always) => {
      const [x, y] = place(p);
      const away = Math.hypot(x - size / 2, y - size / 2);
      const edge = size / 2 - 11 * unit;
      if (away <= edge) return [x, y];
      return always ? [size / 2 + ((x - size / 2) * edge) / away, size / 2 + ((y - size / 2) * edge) / away] : undefined;
    });
    you(g, size / 2, size / 2, yaw, unit);
  }

  private drawBig(world: World, yaw: number): void {
    fit(this.big);
    const g = this.big.getContext('2d')!;
    const { width, height } = this.big;
    const scale = width / (area.east - area.west);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.land, 0, 0, width, height);
    const place = (p: Point): [number, number] => [(p.x - area.west) * scale, (area.north - p.z) * scale];
    const unit = width / 380;
    g.fillStyle = '#3b3222';
    g.textAlign = 'center';
    g.font = `700 ${15 * unit}px Alegreya, Georgia, serif`;
    for (const [name, x, z] of [['Timberline Forest', 0, 412], ['Heartland Meadows', 0, 70], ['Creek', 118, 22], ['Brook', -108, 300]] as const) {
      const [a, b] = place({ x, z });
      g.lineWidth = 4 * unit;
      g.strokeStyle = '#e4d9b4cc';
      g.lineJoin = 'round';
      g.strokeText(name, a, b);
      g.fillText(name, a, b);
    }
    this.marks(g, world, unit, place);
    const [x, y] = place(world.hunter);
    you(g, x, y, yaw, unit);
  }

  private marks(g: CanvasRenderingContext2D, world: World, unit: number, place: (p: Point, always?: boolean) => [number, number] | undefined): void {
    g.fillStyle = '#4a2f1c';
    for (const s of this.seen) {
      const at = place(s);
      if (at) dot(g, at, 1.9 * unit);
    }
    if (world.mode !== 'hunt') return;
    const home = place(camp.fire, true)!;
    tent(g, home, unit);
    const { page } = world.story;
    if (!page) return;
    const [x, y] = place(page, true)!;
    g.beginPath();
    for (const [dx, dy] of [[0, -7], [6, 0], [0, 7], [-6, 0]] as const) g.lineTo(x + dx * unit, y + dy * unit);
    g.closePath();
    outlined(g, '#f2b03d', unit);
  }
}

function fit(canvas: HTMLCanvasElement): number {
  const sharp = Math.min(devicePixelRatio, 2);
  const w = Math.round(canvas.clientWidth * sharp);
  const h = Math.round(canvas.clientHeight * sharp);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return w;
}

function outlined(g: CanvasRenderingContext2D, colour: string, unit: number): void {
  g.lineJoin = 'round';
  g.lineWidth = 2.4 * unit;
  g.strokeStyle = '#20180e';
  g.stroke();
  g.fillStyle = colour;
  g.fill();
}
function dot(g: CanvasRenderingContext2D, [x, y]: [number, number], r: number): void {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}
function tent(g: CanvasRenderingContext2D, [x, y]: [number, number], unit: number): void {
  g.beginPath();
  for (const [dx, dy] of [[0, -7], [8, 6], [-8, 6]] as const) g.lineTo(x + dx * unit, y + dy * unit);
  g.closePath();
  outlined(g, '#f4eedd', unit);
}
/** An arrow the way you are facing. */
function you(g: CanvasRenderingContext2D, x: number, y: number, yaw: number, unit: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(Math.PI - yaw);
  g.beginPath();
  for (const [dx, dy] of [[0, -9], [6.5, 7], [0, 3.5], [-6.5, 7]] as const) g.lineTo(dx * unit, dy * unit);
  g.closePath();
  outlined(g, '#d8452b', unit);
  g.restore();
}

/** Drawn once from the same rules that shape the land, in the colours of an old survey map. */
function drawLand(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = wide;
  canvas.height = high;
  const g = canvas.getContext('2d')!;
  const image = g.createImageData(wide, high);
  const coarse = 2;
  for (let j = 0; j < high; j += coarse) for (let i = 0; i < wide; i += coarse) {
    const x = area.west + i / fine;
    const z = area.north - j / fine;
    const grain = (noise(x / 4, z / 4) - 0.5) * 12;
    let colour: readonly [number, number, number] = [150, 141, 104];
    if (isInside({ x, z }, 0)) {
      const under = underTrees(x, z);
      if (z > 230 ? Math.abs(z - brookAt(x)) < 2.4 : Math.abs(z - creekAt(x)) < 4) colour = [92, 128, 140];
      else if (under > 0.5) colour = toTrail(x, z) < 1.9 ? [205, 183, 132] : gladeAt(x, z) > 0.5 ? [178, 178, 116] : [104, 122, 78];
      else colour = isTallGrass(x, z) ? [196, 172, 108] : grassAt(x, z) < 0.2 ? [206, 194, 146] : [180, 180, 118];
    }
    for (let b = 0; b < coarse; b++) for (let a = 0; a < coarse; a++) {
      const at = ((j + b) * wide + i + a) * 4;
      for (let c = 0; c < 3; c++) image.data[at + c] = colour[c]! + grain;
      image.data[at + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return canvas;
}
