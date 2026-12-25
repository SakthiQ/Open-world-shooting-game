import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshLambertMaterial, TorusGeometry, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint } from './scenery';

const solid = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
const join = (parts: BufferGeometry[]): Mesh => {
  const all = mergeGeometries(parts);
  all.computeVertexNormals();
  const mesh = new Mesh(all, solid);
  mesh.castShadow = true;
  return mesh;
};

export interface Look { coat: string; hat: string; trousers: string; scarf: string; pack: boolean }
export const wrenLook: Look = { coat: '#7a5a3c', hat: '#5a4632', trousers: '#4b4a44', scarf: '#8c3f2e', pack: true };
export const strangerLook: Look = { coat: '#24262b', hat: '#1b1c20', trousers: '#26272b', scarf: '#17181b', pack: false };

/** Somebody seen in a cutscene, in the clothes of 1908. Faces +z, and stands 1.7 m tall. */
export class Person {
  readonly group = new Group();
  private readonly legs: Mesh[];
  private readonly arms: Mesh[];
  private readonly body: Group;
  private walked = 0;

  constructor({ coat, hat, trousers, scarf, pack }: Look) {
    const skin = '#b98463';
    const leg = (): Mesh => join([
      paint(new CylinderGeometry(0.085, 0.07, 0.62, 7).translate(0, -0.31, 0), trousers),
      paint(new CylinderGeometry(0.08, 0.085, 0.28, 7).translate(0, -0.7, 0), '#3a2a1f'),
      paint(new BoxGeometry(0.13, 0.09, 0.28).translate(0, -0.82, 0.06), '#33251b'),
    ]);
    const arm = (): Mesh => join([
      paint(new CylinderGeometry(0.072, 0.058, 0.54, 7).translate(0, -0.26, 0), coat),
      paint(new IcosahedronGeometry(0.058, 1).translate(0, -0.56, 0.01), skin),
    ]);
    const trunk = [
      paint(new CylinderGeometry(0.2, 0.17, 0.5, 9).scale(1, 1, 0.68).translate(0, 1.18, 0), coat),
      // The coat flares below the belt.
      paint(new CylinderGeometry(0.18, 0.27, 0.46, 9).scale(1, 1, 0.74).translate(0, 0.72, 0), coat),
      paint(new CylinderGeometry(0.185, 0.185, 0.05, 9).scale(1, 1, 0.74).translate(0, 0.95, 0), '#33251b'),
      paint(new TorusGeometry(0.1, 0.045, 6, 10).rotateX(Math.PI / 2).translate(0, 1.45, 0), scarf),
      paint(new IcosahedronGeometry(0.115, 1).scale(0.92, 1.12, 1).translate(0, 1.57, 0.01), skin),
      paint(new IcosahedronGeometry(0.12, 1).scale(1, 0.95, 0.9).translate(0, 1.59, -0.035), '#3d2a1c'),
      paint(new CylinderGeometry(0.23, 0.235, 0.022, 14).translate(0, 1.65, 0), hat),
      paint(new CylinderGeometry(0.098, 0.125, 0.13, 10).translate(0, 1.72, 0), hat),
    ];
    if (pack) {
      trunk.push(
        paint(new BoxGeometry(0.34, 0.4, 0.19).translate(0, 1.18, -0.24), '#8d7a52'),
        paint(new BoxGeometry(0.36, 0.1, 0.21).translate(0, 1.37, -0.24), '#74633f'),
        paint(new CylinderGeometry(0.075, 0.075, 0.48, 8).rotateZ(Math.PI / 2).translate(0, 1.48, -0.24), '#8a4a37'),
      );
    } else {
      // A long city coat.
      trunk.push(paint(new ConeGeometry(0.31, 0.5, 9, 1, true).scale(1, 1, 0.76).translate(0, 0.6, 0), coat));
    }
    this.body = new Group();
    this.body.add(join(trunk));
    this.legs = [leg(), leg()];
    this.arms = [arm(), arm()];
    this.legs.forEach((l, i) => l.position.set(i ? 0.09 : -0.09, 0.87, 0));
    this.arms.forEach((a, i) => { a.position.set(i ? 0.235 : -0.235, 1.38, 0); a.rotation.z = i ? 0.12 : -0.12; });
    this.body.add(...this.arms);
    this.group.add(this.body, ...this.legs);
    this.group.visible = false;
  }

  /** Walks at a speed, or stands and breathes at zero. */
  update(seconds: number, speed: number): void {
    this.walked += seconds * (speed > 0 ? speed * 4.3 : 1.3);
    const stride = speed > 0 ? Math.sin(this.walked) * 0.52 : 0;
    this.legs.forEach((l, i) => { l.rotation.x = i ? stride : -stride; });
    this.arms.forEach((a, i) => { a.rotation.x = (i ? -stride : stride) * 0.75; });
    this.body.position.y = speed > 0 ? Math.abs(Math.cos(this.walked)) * 0.025 : Math.sin(this.walked) * 0.004;
    this.body.rotation.x = speed > 0 ? 0.05 : 0;
  }
}
