import { Group, type Object3D } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { Animal } from '../rules/animal';
import type { Kind } from '../rules/species';
import { DeerModel } from './deerModel';
import type { Models } from './models';
import { RabbitModel } from './rabbitModel';
import { SquirrelModel } from './squirrelModel';

/** Acts out one animal. */
export interface AnimalModel {
  readonly group: Group;
  /** Makes the next stamp visible. */
  stamp(): void;
  update(seconds: number, animal: Animal): void;
}

const makers: Record<Kind, new (model: Object3D) => AnimalModel> = { deer: DeerModel, rabbit: RabbitModel, squirrel: SquirrelModel };

/** Draws every animal, making another model whenever one more is needed. */
export class Herd {
  readonly group = new Group();
  private readonly made: Partial<Record<Kind, AnimalModel[]>> = {};

  constructor(private readonly models: Models) {}

  update(seconds: number, animals: readonly Animal[]): void {
    const used: Partial<Record<Kind, number>> = {};
    for (const animal of animals) {
      const { kind } = animal.species;
      const nth = used[kind] ?? 0;
      used[kind] = nth + 1;
      const model = this.model(kind, nth);
      if (animal.sounds.some((s) => s === 'stamp' || s === 'thump' || s === 'scold')) model.stamp();
      model.update(seconds, animal);
    }
    for (const [kind, all] of Object.entries(this.made)) all.forEach((m, i) => { m.group.visible = i < (used[kind as Kind] ?? 0); });
  }

  private model(kind: Kind, nth: number): AnimalModel {
    const all = this.made[kind] ??= [];
    let model = all[nth];
    if (!model) {
      // Each one needs its own skeleton, or they would all move as one.
      model = all[nth] = new makers[kind](clone(this.models[kind]));
      this.group.add(model.group);
    }
    return model;
  }
}
