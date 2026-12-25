import type { Pack } from '../rules/pack';
import { find } from './hud';
import { dollars } from './result';

/** The card after a bear beats you. It says what was lost, what was kept, and what to do next time. */
export class Morning {
  onRise: () => void = () => {};
  private readonly dialog = find<HTMLDialogElement>('#morning');

  constructor() {
    const rise = (): void => { this.dialog.close(); this.onRise(); };
    find('#rise').addEventListener('click', rise);
    this.dialog.addEventListener('cancel', (e) => { e.preventDefault(); rise(); });
  }

  show(lost: { pelts: number; worth: number }, pack: Pack): void {
    find('#lostPelts').textContent = lost.pelts ? `${lost.pelts}, worth ${dollars(lost.worth)}` : 'None';
    find('#savedMoney').textContent = dollars(pack.money);
    this.dialog.showModal();
    this.dialog.focus();
  }
}
