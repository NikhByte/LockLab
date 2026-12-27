import { expect, test } from 'vitest';
import { finish, randomSteps } from './randomSchedules.ts';

test('REPEATABLE_READ never shows dirty, fuzzy, phantom or lost update', () => {
  for (let seed = 0; seed < 2000; seed++) {
    const flags = finish(randomSteps(seed), 'REPEATABLE_READ').events.flatMap((e) => e.anomalies);
    expect(flags.filter((f) => f !== 'WRITE_SKEW' && f !== 'DEADLOCK')).toEqual([]);
  }
}, 30_000);
