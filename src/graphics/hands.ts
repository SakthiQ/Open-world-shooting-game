import { BufferAttribute, BufferGeometry, Group, Line, LineBasicMaterial, Mesh, Vector3, type Object3D } from 'three';
import { mix, smoothstep } from '../rules/maths';
import type { Bow } from '../rules/bow';

/** Where the bow's tips are, at rest and fully drawn. These match tools/models/build.py. */
const tips = { rest: { up: 0.72, back: 0.15 }, drawn: { up: 0.6, back: 0.4 } };
const pullLength = 0.5;

/** The bow, seen from behind it. Lowered while walking, raised to shoot. */
export class Hands {
  readonly group = new Group();
  private readonly bow: Mesh;
  private readonly right: Object3D;
  private readonly arrow: Object3D;
  private readonly string: Line<BufferGeometry, LineBasicMaterial>;
  private readonly at = new Vector3();
  private raised = 0;
  private step = 0;
  private empty = 0;

  constructor(model: Object3D, private readonly still: boolean) {
    const part = (name: string): Object3D => {
      const found = model.getObjectByName(name);
      if (!found) throw new Error(`hunter.glb has no part called ${name}`);
      return found;
    };
    this.bow = part('bow') as Mesh;
    this.right = part('rightHand');
    this.arrow = part('arrow');
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
    this.string = new Line(geometry, new LineBasicMaterial({ color: '#d8ceb8' }));
    this.group.add(this.bow, part('leftHand'), this.right, this.arrow, this.string);
    this.group.traverse((o) => { o.frustumCulled = false; });
  }

  update(seconds: number, bow: Bow, speed: number, shape: number): void {
    const { draw } = bow;
    const up = smoothstep(0, 0.35, draw);
    this.raised += (up - this.raised) * (1 - Math.exp(-seconds * (up > this.raised ? 12 : 6)));
    this.step += speed * seconds * 2.6;
    const swing = this.still ? 0 : Math.min(1, speed / 2) * (1 - this.raised);

    // From low on the right, up to the eye. A narrow window shows less to the side, so the bow moves in with it.
    const aside = 0.2 * Math.min(1, Math.max(0.3, shape / 1.75));
    this.at.set(mix(aside, 0.045, this.raised), mix(-0.25, -0.085, this.raised), mix(-0.78, -0.66, this.raised));
    this.at.x += Math.sin(this.step) * 0.012 * swing;
    this.at.y += Math.abs(Math.cos(this.step)) * 0.014 * swing;
    this.group.position.copy(this.at);
    this.group.rotation.set(mix(-0.12, 0, this.raised), mix(0.3, 0.035, this.raised), mix(-0.5, -0.3, this.raised));

    this.bow.morphTargetInfluences![0] = draw;
    const tipUp = mix(tips.rest.up, tips.drawn.up, draw);
    const tipBack = mix(tips.rest.back, tips.drawn.back, draw);
    const nock = tips.rest.back + pullLength * draw;
    const string = this.string.geometry.getAttribute('position');
    string.setXYZ(0, 0, tipUp, tipBack);
    string.setXYZ(1, 0, 0, nock);
    string.setXYZ(2, 0, -tipUp, tipBack);
    string.needsUpdate = true;

    // The empty hand drops away to fetch the next arrow.
    this.empty += ((bow.ready ? 0 : 1) - this.empty) * (1 - Math.exp(-seconds * 9));
    this.right.position.set(this.empty * 0.12, -this.empty * 0.42, nock + this.empty * 0.12);
    this.arrow.visible = bow.ready;
    this.arrow.position.set(0.012 * (1 - draw), 0.004, nock);
  }
}
