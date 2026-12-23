import { expect, test } from 'vitest';
import { FrameRate } from '../src/ui/frameRate';

test('reports the average frame rate twice a second', () => {
  const rate = new FrameRate();
  let updates = 0;
  for (let i = 0; i < 64; i++) if (rate.tick(1 / 60)) updates++;
  expect(updates).toBe(2);
  expect(rate.fps).toBe(60);
});
