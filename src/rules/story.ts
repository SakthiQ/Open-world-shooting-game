import { distance, type Point } from './maths';
import { camp } from './meadow';

/** What the hunter is doing for the story right now. */
export type Step = 'notebook' | 'hunt' | 'rest' | 'creek' | 'forest' | 'done';

export interface Page extends Point { title: string; text: readonly string[] }

/** Tom's pages, and where he left them. */
export const pages: Partial<Record<Step, Page>> = {
  notebook: {
    x: camp.fire.x + 1.9, z: camp.fire.z - 0.9,
    title: 'Tom’s notebook, 9 August',
    text: [
      'Wren, if you are reading this, I am not back yet. Do not worry until the snow.',
      'The bow is yours. There is only a little flour left, so you will have to hunt. The trader comes by each morning and pays fair for pelts.',
      'Keep the wind in your face. The animals here learn. Scare one twice in the same place and it will not come back by day.',
      'I tied my next page to a stake where the creek runs slow, north of camp.',
    ],
  },
  creek: {
    x: -8, z: -22,
    title: 'Second page, 14 August',
    text: [
      'Men from Ashdown Timber & Rail were at the creek today, putting stakes in the mud. They mean to run a railway straight through.',
      'Their agent, Mr. Crane, asked what I had been drawing. I told him deer.',
      'It was not deer. The tracks are wider than my hand, and they go up into the pines.',
      'I am moving into the forest. Look for my marker in the first glade.',
    ],
  },
  forest: {
    x: -41, z: 241,
    title: 'Last page, 21 August',
    text: [
      'I saw them this morning. Elk, but not the kind anyone living has seen. The books say the last was shot thirty years ago.',
      'If I can prove it, no railway will ever come here. If Crane proves it first, there will be nothing left to save.',
      'Someone has been at my camp. I am going higher, where they will not follow.',
      'Wren, do not trust anyone who asks for this book.',
    ],
  },
};

const order: readonly Step[] = ['notebook', 'hunt', 'rest', 'creek', 'forest', 'done'];
export const readWithin = 2.4;

/** Follows Tom's trail one step at a time. */
export class Story {
  step: Step = 'notebook';
  /** The opening has been watched or skipped. */
  opened = false;

  /** The page the hunter should find next, if that is the next thing to do. */
  get page(): Page | undefined { return pages[this.step]; }
  /** How many of Tom's pages have been read. */
  get read(): number { return order.slice(0, order.indexOf(this.step)).filter((s) => pages[s]).length; }

  /** Close enough to read the page that comes next. */
  pageNearby(from: Point): Page | undefined {
    return this.page && distance(from, this.page) < readWithin ? this.page : undefined;
  }

  /** Reads the page and moves on. */
  turnPage(): void { if (this.page) this.next(); }
  tookPelt(): void { if (this.step === 'hunt') this.next(); }
  slept(pelts: number): void { if (this.step === 'rest' && pelts > 0) this.next(); }
  /** Losing the pelts means hunting again. */
  lostPelts(): void { if (this.step === 'rest') this.step = 'hunt'; }

  private next(): void { this.step = order[order.indexOf(this.step) + 1] ?? 'done'; }
}

/** What to do now, in a few words. */
export const goals: Record<Step, { title: string; detail: string }> = {
  notebook: { title: 'Read Tom’s notebook', detail: 'It is on the ground by the fire. Walk to it and press E.' },
  hunt: { title: 'Hunt for food and pelts', detail: '' },
  rest: { title: 'Take your pelt back to camp', detail: 'Hold E beside the shelter to sleep and sell it.' },
  creek: { title: 'Find Tom’s stake by the creek', detail: 'Follow the gold mark on your map. Press E to read his page.' },
  forest: { title: 'Follow Tom into the forest', detail: 'His marker is in the first glade, to the north. Press E to read his page.' },
  done: { title: 'Live off the valley', detail: 'You have found all of Tom’s pages for now. Hunt, earn money and stay alive.' },
};
