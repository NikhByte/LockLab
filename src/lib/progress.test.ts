import { expect, test } from 'vitest';
import { createState, runAll } from '../engine/scheduler.ts';
import { deadlock, dirtyRead, lostUpdate, type Scenario } from '../engine/scenarios.ts';
import type { Level } from '../engine/types.ts';
import { stepStatuses } from './progress.ts';

const at = (sc: Scenario, level: Level, cursor: number) => {
  const history = runAll(createState(sc.rows, sc.steps, level));
  return [...stepStatuses(history.at(cursor)!, sc.steps).values()];
};

test('nothing has run at the start, everything has at the end', () => {
  expect(new Set(at(lostUpdate, 'READ_COMMITTED', 0))).toEqual(new Set(['pending']));
  expect(new Set(at(lostUpdate, 'READ_COMMITTED', -1))).toEqual(new Set(['done']));
});

test('a blocked step waits, then its transaction dies and the rest is dropped', () => {
  expect(at(deadlock, 'READ_COMMITTED', 5)).toEqual(['done', 'done', 'done', 'done', 'waiting', 'pending', 'pending', 'pending']);
  expect(at(deadlock, 'READ_COMMITTED', -1)).toEqual(['done', 'done', 'done', 'done', 'done', 'killed', 'done', 'dropped']);
});

test('a rollback the user asked for counts as done, a failed check as skipped', () => {
  expect(at(dirtyRead, 'READ_COMMITTED', -1)).toEqual(['done', 'done', 'done', 'done', 'done', 'skipped', 'done']);
});
