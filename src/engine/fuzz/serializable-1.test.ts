import { test } from 'vitest';
import { expectSerializable } from './randomSchedules.ts';

// Split into files so the seeds run side by side.
test('SERIALIZABLE matches some one-at-a-time order (seeds 0 to 499)', () => {
  expectSerializable(0, 500);
}, 30_000);
