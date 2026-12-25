import type { Pack } from '../rules/pack';
import { find } from './hud';
import { dollars } from './result';

/** The card for a new day, whether you slept at camp or a bear beat you. */
export class Morning {
  onRise: () => void = () => {};
  private readonly dialog = find<HTMLDialogElement>('#morning');

  constructor() {
    const rise = (): void => { this.dialog.close(); this.onRise(); };
    find('#rise').addEventListener('click', rise);
    this.dialog.addEventListener('cancel', (e) => { e.preventDefault(); rise(); });
  }

  /** After sleeping at camp. */
  slept(day: number, sold: { pelts: number; worth: number }, pack: Pack): void {
    this.show(`Day ${day}`, 'You slept by the fire. It is nearly light.', 'Pelts sold', sold, pack,
      'Your health is full again. The animals still remember yesterday.');
  }

  /** After losing all your health. */
  beaten(lost: { pelts: number; worth: number }, pack: Pack): void {
    this.show('You wake the next morning', 'The bear was too strong. You got back to camp, and slept until dawn.', 'Pelts lost', lost, pack,
      'You still have your bow, and you have rested. Next time, do not run from a bear. Stand still, or back away slowly.');
  }

  private show(title: string, story: string, were: string, { pelts, worth }: { pelts: number; worth: number }, pack: Pack, advice: string): void {
    find('#morningTitle').textContent = title;
    find('#morningStory').textContent = story;
    find('#peltsWere').textContent = were;
    find('#lostPelts').textContent = pelts ? `${pelts}, worth ${dollars(worth)}` : 'None';
    find('#savedMoney').textContent = dollars(pack.money);
    find('#morningAdvice').textContent = advice;
    this.dialog.showModal();
    this.dialog.focus();
  }
}
