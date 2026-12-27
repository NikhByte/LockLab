import { expect, test } from 'vitest';
import { countOrders, neverGoesBad, tryOrders } from './orders.ts';
import { deadlock, lostUpdate, scenarios, writeSkew } from './scenarios.ts';
import type { Step, TxId } from './types.ts';

const lanes = (sizes: [TxId, number][]): Step[] =>
  sizes.flatMap(([tx, n]) => Array.from({ length: n }, (_, i) => ({ id: Number(tx[1]) * 100 + i, tx, op: { kind: 'BEGIN' } as const })));

test('counts how many ways the lanes can mix', () => {
  expect(countOrders([])).toBe(1);
  expect(countOrders(lanes([['T1', 3]]))).toBe(1);
  expect(countOrders(lanes([['T1', 5], ['T2', 5]]))).toBe(252);
  expect(countOrders(lanes([['T1', 2], ['T2', 2], ['T3', 2]]))).toBe(90);
});

test('tries every single order when there are few enough', () => {
  const r = tryOrders(lostUpdate, lostUpdate.steps, 'READ_COMMITTED');
  expect(r.total).toBe(252);
  expect(r.tried).toBe(252);
});

test('a race breaks in some orders but not all of them', () => {
  const r = tryOrders(lostUpdate, lostUpdate.steps, 'READ_COMMITTED');
  expect(r.bad > 0 && r.bad < r.tried).toBe(true);
  expect(r.example).toHaveLength(lostUpdate.steps.length);
});

test('at SERIALIZABLE nothing goes bad in any order, except that a deadlock still kicks someone out', () => {
  for (const sc of scenarios) {
    expect([sc.id, neverGoesBad(sc, sc.steps, 'SERIALIZABLE')]).toEqual([sc.id, sc !== deadlock]);
  }
});

test('write skew survives REPEATABLE_READ', () => {
  expect(tryOrders(writeSkew, writeSkew.steps, 'REPEATABLE_READ').bad).toBeGreaterThan(0);
});

test('a deadlock counts as bad because someone gets kicked out', () => {
  const r = tryOrders(deadlock, deadlock.steps, 'READ_COMMITTED');
  expect(r.kickedOut).toBeGreaterThan(0);
  expect(r.bad).toBe(r.kickedOut);
  expect(r.example).not.toBeNull();
});

test('long schedules are sampled, and the sample is the same every time', () => {
  const once = () => tryOrders(lostUpdate, lostUpdate.steps, 'READ_COMMITTED', 50);
  expect(once().tried).toBe(50);
  expect(once()).toEqual(once());
});
