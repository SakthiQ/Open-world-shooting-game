import { Color, CylinderGeometry, DodecahedronGeometry, Group, Mesh, MeshLambertMaterial } from 'three';
import { mix } from '../rules/maths';
import type { Food } from '../rules/food';
import { tuning } from '../settings/tuning';

export const cookedMeat = '#8a4a22';
const raw = new Color('#c23a3a');
const done = new Color(cookedMeat);
const burnt = new Color('#231a16');

/** The meat hanging over the camp fire. It browns as it cooks, then blackens. */
export class HangingMeat {
  readonly group = new Group();
  private readonly pieces: Group[] = [];
  private readonly colour = new MeshLambertMaterial({ flatShading: true });

  constructor(high: number) {
    const lump = new DodecahedronGeometry(0.095).scale(0.8, 1.45, 0.65);
    const cord = new CylinderGeometry(0.006, 0.006, 0.12, 4);
    const string = new MeshLambertMaterial({ color: '#c9b48a' });
    for (let i = 0; i < tuning.food.fireHolds; i++) {
      const piece = new Group();
      const meat = new Mesh(lump, this.colour);
      meat.position.y = -0.2;
      meat.rotation.y = i * 1.3;
      meat.castShadow = true;
      const tie = new Mesh(cord, string);
      tie.position.y = -0.06;
      piece.add(meat, tie);
      piece.position.set((i - (tuning.food.fireHolds - 1) / 2) * 0.2, high, 0);
      this.pieces.push(piece);
      this.group.add(piece);
    }
  }

  update(food: Food, now: number, time: number, wind: number): void {
    const { fire } = food;
    this.pieces.forEach((piece, i) => {
      piece.visible = Boolean(fire && i < fire.meals);
      piece.rotation.x = Math.sin(time * 1.9 + i * 1.1) * 0.02 * (1 + wind);
    });
    if (!fire) return;
    const { cookHours, burnHours } = tuning.food;
    const cooked = food.doneness(now);
    // It only starts to blacken in the second half of the wait.
    const over = Math.max(0, mix(-1, 1, (now - fire.since - cookHours) / (burnHours - cookHours)));
    const { color, emissive } = this.colour;
    color.copy(raw).lerp(done, cooked).lerp(burnt, over);
    // The fire right below would wash the colour out, and the colour is how you tell when it is done.
    emissive.copy(color).multiplyScalar(0.3);
    color.multiplyScalar(0.12);
  }
}
