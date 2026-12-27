import { test } from 'vitest';
import { expectSerializable } from './randomSchedules.ts';

// Split into files so the seeds run side by side.
test('SERIALIZABLE matches some one-at-a-time order (seeds 1000 to 1499)', () => {
  expectSerializable(1000, 1500);
}, 30_000);
