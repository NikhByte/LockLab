import { test } from 'vitest';
import { expectSerializable } from './randomSchedules.ts';

// Split into files so the seeds run side by side.
test('SERIALIZABLE matches some one-at-a-time order (seeds 1500 to 1999)', () => {
  expectSerializable(1500, 2000);
}, 30_000);
