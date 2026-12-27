import { expect, test } from 'vitest';
import { wirePath } from './wirePath.ts';

const block = { left: 200, right: 400, top: 100, bottom: 200 };

test('side by side, the line runs between the facing edges', () => {
  const left = wirePath({ left: 0, right: 100, top: 100, bottom: 200 }, block, 150, 600);
  expect(left.d).toBe('M100 150C150 150 150 150 200 150');
  const right = wirePath({ left: 500, right: 600, top: 100, bottom: 200 }, block, 120, 600);
  expect(right.d).toBe('M500 150C450 150 450 120 400 120');
  expect(right.tag).toEqual({ x: 450, y: 135 });
});

test('a card higher up on the side is still beside the data, not above it', () => {
  const path = wirePath({ left: 0, right: 100, top: 0, bottom: 90 }, block, 150, 600);
  expect(path.stacked).toBe(false);
  expect(path.d).toBe('M100 45C150 45 150 150 200 150');
});

test('stacked, it drops down the edge on its own side and turns in', () => {
  const phone = { left: 28, right: 330, top: 160, bottom: 300 };
  expect(wirePath({ left: 0, right: 170, top: 0, bottom: 120 }, phone, 200, 358).d).toBe('M10 120V190Q10 200 20 200H28');
  expect(wirePath({ left: 188, right: 358, top: 0, bottom: 120 }, phone, 200, 358).d).toBe('M348 120V190Q348 200 338 200H330');
  expect(wirePath({ left: 0, right: 170, top: 0, bottom: 120 }, phone, 200, 358, 164).tag).toEqual({ x: 10, y: 142 });
});
