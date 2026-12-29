import type { Page } from '../rules/story';
import { find } from './hud';

/** One of Tom's pages, held up to read. */
export class Paper {
  private readonly dialog = find<HTMLDialogElement>('#paper');
  private onClose: () => void = () => {};

  constructor() {
    const close = (): void => { this.dialog.close(); this.onClose(); };
    find('#paperClose').addEventListener('click', close);
    this.dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  }

  show(page: Page, onClose: () => void): void {
    this.onClose = onClose;
    find('#paperTitle').textContent = page.title;
    find('#paperText').replaceChildren(...page.text.map((line) => Object.assign(document.createElement('p'), { textContent: line })));
    this.dialog.showModal();
    this.dialog.scrollTop = 0;
    this.dialog.focus();
  }
}
