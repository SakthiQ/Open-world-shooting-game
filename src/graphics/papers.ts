import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshLambertMaterial, PlaneGeometry, SphereGeometry, MeshBasicMaterial } from 'three';
import { groundAt } from '../rules/meadow';
import { pages, type Story } from '../rules/story';
import { paint } from './scenery';

/** Tom's notebook and the stakes he tied his pages to. */
export class Papers {
  readonly group = new Group();
  private readonly glint = new Mesh(new SphereGeometry(0.05, 8, 6), new MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0.8 }));
  private readonly sheets = new Map<string, Mesh>();
  private time = 0;

  constructor(private readonly still: boolean) {
    const solid = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    for (const [step, page] of Object.entries(pages)) {
      const y = groundAt(page.x, page.z);
      const at = new Group();
      at.position.set(page.x, y, page.z);
      const book = step === 'notebook';
      if (!book) {
        const stake = new Mesh(paint(new CylinderGeometry(0.045, 0.06, 1.5, 6).translate(0, 0.62, 0), '#a98a5f'), solid);
        const flag = new Mesh(paint(new PlaneGeometry(0.34, 0.2).translate(0.19, 1.26, 0), '#b8432f'), solid.clone());
        flag.material.side = 2;
        stake.castShadow = true;
        at.add(stake, flag);
      }
      const sheet = new Mesh(book ? paint(new BoxGeometry(0.22, 0.045, 0.3).translate(0, 0.07, 0), '#7c3b2a') : paint(new BoxGeometry(0.2, 0.27, 0.012).translate(0, 0.98, -0.065), '#efe3c2'), solid);
      sheet.rotation.y = book ? 0.5 : 0;
      at.add(sheet);
      this.sheets.set(step, sheet);
      this.group.add(at);
    }
    this.group.add(this.glint);
  }

  update(seconds: number, story: Story, on: boolean): void {
    this.group.visible = on;
    this.time += seconds;
    for (const [step, sheet] of this.sheets) sheet.visible = story.step === step || (step === 'notebook' && story.read === 0);
    const { page, step } = story;
    this.glint.visible = Boolean(page);
    if (!page) return;
    const wave = this.still ? 0.5 : 0.5 + Math.sin(this.time * 2.4) * 0.5;
    this.glint.position.set(page.x, groundAt(page.x, page.z) + (step === 'notebook' ? 0.5 : 1.55) + wave * 0.06, page.z);
    this.glint.material.opacity = 0.45 + wave * 0.45;
  }
}
