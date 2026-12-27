import { test } from 'vitest';
import { expectSerializable } from './randomSchedules.ts';

// Split into files so the seeds run side by side.
test('SERIALIZABLE matches some one-at-a-time order (seeds 500 to 999)', () => {
  expectSerializable(500, 1000);
}, 30_000);
