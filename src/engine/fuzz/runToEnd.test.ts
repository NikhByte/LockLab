import { expect, test } from 'vitest';
import { createState, runAll, runToEnd } from '../scheduler.ts';
import type { Level } from '../types.ts';
import { randomSteps } from './randomSchedules.ts';

const levels: Level[] = ['READ_UNCOMMITTED', 'READ_COMMITTED', 'REPEATABLE_READ', 'SERIALIZABLE'];

test('running straight to the end gives exactly the last state of the full history', () => {
  for (let seed = 0; seed < 400; seed++) {
    const start = createState({ a: 100, b: 100 }, randomSteps(seed), levels[seed % 4]!);
    const before = structuredClone(start);
    expect(runToEnd(start)).toEqual(runAll(start).at(-1));
    expect(start).toEqual(before);   // and it leaves the start alone
  }
});
