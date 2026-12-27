import { expect, test } from 'vitest';
import { countOrders, tryOrders } from './orders.ts';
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
  expect(r.broken > 0 && r.broken < r.tried).toBe(true);
  expect(r.example).toHaveLength(lostUpdate.steps.length);
});

test('every rule holds in every order at SERIALIZABLE', () => {
  for (const sc of scenarios) {
    const r = tryOrders(sc, sc.steps, 'SERIALIZABLE');
    expect([sc.id, r.broken, r.stuck]).toEqual([sc.id, 0, 0]);
  }
});

test('write skew survives REPEATABLE_READ', () => {
  expect(tryOrders(writeSkew, writeSkew.steps, 'REPEATABLE_READ').broken).toBeGreaterThan(0);
});

test('a deadlock never breaks the rule, it only kicks someone out', () => {
  const r = tryOrders(deadlock, deadlock.steps, 'READ_COMMITTED');
  expect(r.broken).toBe(0);
  expect(r.kickedOut).toBeGreaterThan(0);
});

test('long schedules are sampled, and the sample is the same every time', () => {
  const once = () => tryOrders(lostUpdate, lostUpdate.steps, 'READ_COMMITTED', 50);
  expect(once().tried).toBe(50);
  expect(once()).toEqual(once());
});
