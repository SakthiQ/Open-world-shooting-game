import { BufferAttribute, BufferGeometry, Group, Line, LineBasicMaterial } from 'three';
import { tuning } from '../settings/tuning';
import type { Animal } from '../rules/animal';
import { radians } from '../rules/maths';
import { groundAt, spots } from '../rules/meadow';
import { scentReach } from '../rules/senses';
import type { World } from '../rules/world';

const points = 64;

/** Lines on the ground that show what one animal knows. Only for the test panel. */
export class Markers {
  readonly group = new Group();
  private readonly scent = line('#f2c14e');
  private readonly gaze = line('#ffffff');
  private readonly places = Array.from({ length: tuning.memory.places }, () => line('#ff7a59'));
  private readonly spots = spots.map((s) => line(s.backup ? '#7fb7be' : '#9fe0a8'));

  constructor() {
    this.group.visible = false;
    this.group.add(this.scent, this.gaze, ...this.places, ...this.spots);
    spots.forEach((s, i) => circle(this.spots[i]!, s.x, s.z, 4));
  }

  /** Shows the animal picked in the test panel. */
  update({ hunter, wind }: World, animal: Animal): void {
    if (!this.group.visible) return;
    const reach = scentReach(wind);
    const wide = radians(tuning.senses.smell.coneAngle) / 2;
    if (wind.speed < tuning.senses.smell.calmWind) circle(this.scent, hunter.x, hunter.z, reach);
    else {
      trace(this.scent, (t) => {
        if (t === 0 || t === 1) return [hunter.x, hunter.z];
        const a = wind.direction - wide + wide * 2 * t;
        return [hunter.x + Math.sin(a) * reach, hunter.z + Math.cos(a) * reach];
      });
    }
    trace(this.gaze, (t) => [animal.x + Math.sin(animal.facing) * t * 12, animal.z + Math.cos(animal.facing) * t * 12]);
    this.places.forEach((mark, i) => {
      const p = animal.memory?.places[i];
      mark.visible = Boolean(p);
      if (p) circle(mark, p.x, p.z, tuning.memory.placeRadius);
    });
  }
}

function line(colour: string): Line<BufferGeometry, LineBasicMaterial> {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points * 3), 3));
  const made = new Line(geometry, new LineBasicMaterial({ color: colour, depthTest: false, transparent: true, fog: false }));
  made.frustumCulled = false;
  made.renderOrder = 5;
  return made;
}

function trace(on: Line, at: (t: number) => [number, number]): void {
  const position = on.geometry.getAttribute('position');
  for (let i = 0; i < points; i++) {
    const [x, z] = at(i / (points - 1));
    position.setXYZ(i, x, groundAt(x, z) + 0.4, z);
  }
  position.needsUpdate = true;
}

const circle = (on: Line, x: number, z: number, r: number): void =>
  trace(on, (t) => [x + Math.sin(t * Math.PI * 2) * r, z + Math.cos(t * Math.PI * 2) * r]);
