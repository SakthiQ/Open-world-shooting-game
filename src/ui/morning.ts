import type { Ware, World } from '../rules/world';
import { tuning } from '../settings/tuning';
import { find } from './hud';
import { dollars } from './result';

const meals = (n: number): string => (n === 1 ? '1 meal' : `${n} meals`);
const carrying = ({ food: { raw, cooked } }: World): string =>
  [cooked.length && `${cooked.length} cooked`, raw.length && `${raw.length} raw`].filter(Boolean).join(', ') || 'None';

/** The card for a new day, whether you slept at camp or a bear beat you. */
export class Morning {
  onRise: () => void = () => {};
  onBuy: (ware: Ware) => void = () => {};
  private world: World | undefined;
  private readonly dialog = find<HTMLDialogElement>('#morning');

  constructor() {
    const rise = (): void => { this.dialog.close(); this.onRise(); };
    find('#rise').addEventListener('click', rise);
    for (const ware of ['rifle', 'cartridges'] as const) find(`#buy-${ware}`).addEventListener('click', () => { this.onBuy(ware); this.trade(); });
    this.dialog.addEventListener('cancel', (e) => { e.preventDefault(); rise(); });
  }

  /** After sleeping at camp. */
  slept(day: number, sold: { pelts: number; worth: number }, world: World): void {
    this.show(`Day ${day}`, 'You slept by the fire. It is nearly light.', 'Pelts sold', sold, world,
      world.food.hunger > 0 ? 'You are hungry. Eat something, or find something small to hunt close by.' : 'Your health is full again. The animals still remember yesterday.',
      ['Food left', carrying(world)]);
  }

  /** After losing all your health. */
  beaten(lost: { pelts: number; worth: number; meals: number }, world: World): void {
    this.show('You wake the next morning', 'The bear was too strong. You got back to camp, and slept until dawn.', 'Pelts lost', lost, world,
      'You still have your bow, and you have rested. Next time, do not run from a bear. Stand still, or back away slowly.',
      ['Food lost', lost.meals ? meals(lost.meals) : 'None']);
  }

  private show(title: string, story: string, were: string, { pelts, worth }: { pelts: number; worth: number }, world: World, advice: string, [foodWas, food]: [string, string]): void {
    find('#morningTitle').textContent = title;
    find('#morningStory').textContent = story;
    find('#peltsWere').textContent = were;
    find('#lostPelts').textContent = pelts ? `${pelts}, worth ${dollars(worth)}` : 'None';
    find('#mealsWere').textContent = foodWas;
    find('#mealsLeft').textContent = food;
    this.world = world;
    this.trade();
    find('#morningAdvice').textContent = advice;
    this.dialog.showModal();
    this.dialog.focus();
  }

  /** What the trader has this morning, and whether you can pay for it. */
  private trade(): void {
    const { pack, rifle } = this.world!;
    const { prices } = tuning;
    find('#savedMoney').textContent = dollars(pack.money);
    find<HTMLElement>('#ware-rifle').hidden = rifle.owned;
    find<HTMLElement>('#ware-cartridges').hidden = !rifle.owned;
    find('#cartridgesHave').textContent = `You have ${rifle.loaded + rifle.spare}`;
    for (const ware of ['rifle', 'cartridges'] as const) {
      const button = find<HTMLButtonElement>(`#buy-${ware}`);
      const short = prices[ware] - pack.money;
      button.disabled = short > 0;
      button.textContent = short > 0 ? `${dollars(short)} short` : `Buy for ${dollars(prices[ware])}`;
    }
  }
}
