import { expect, test } from 'vitest';
import { doesSameJob, judgeLevel, judgeRewrite, LEVEL_ORDER, rewrites } from './challenges.ts';
import { tryOrders } from './orders.ts';
import { lostUpdate, scenarios, writeSkew, type Scenario } from './scenarios.ts';
import type { Step } from './types.ts';

const rewrite = (sc: Scenario, steps: Step[], level = rewrites[sc.id]!.level) =>
  judgeRewrite(sc, steps, level, tryOrders(sc, steps, level));

for (const sc of scenarios) {
  test(`${sc.id}: the original steps lose and the sample answer wins`, () => {
    expect(rewrite(sc, sc.steps).won).toBe(false);
    expect(rewrite(sc, rewrites[sc.id]!.solution)).toEqual({ won: true, text: 'The rule holds in every order and nobody gets rolled back.' });
  });
}

test('exactly one level wins each level challenge', () => {
  const winners = scenarios.filter((sc) => sc.bug !== 'DEADLOCK').map((sc) =>
    [sc.id, LEVEL_ORDER.filter((l) => judgeLevel(sc, l, tryOrders(sc, sc.steps, l)).won)]);
  expect(Object.fromEntries(winners)).toEqual({
    'dirty-read': ['READ_COMMITTED'],
    'non-repeatable': ['REPEATABLE_READ'],
    phantom: ['REPEATABLE_READ'],
    'lost-update': ['REPEATABLE_READ'],
    'write-skew': ['SERIALIZABLE'],
  });
});

test('locking the read is also a valid answer to the double spend', () => {
  const steps = lostUpdate.steps.map((s): Step => (s.op.kind === 'READ' ? { ...s, op: { ...s.op, kind: 'READ_FOR_UPDATE' } } : s));
  expect(rewrite(lostUpdate, steps).won).toBe(true);
});

test('deleting the withdrawal is not a fix', () => {
  const steps = lostUpdate.steps.filter((s) => s.op.kind !== 'WRITE');
  expect(doesSameJob(lostUpdate, steps)).toBe(false);
  expect(rewrite(lostUpdate, steps).won).toBe(false);
});

test('locking the doctors in opposite order swaps write skew for a deadlock', () => {
  const [t1, t2] = (['T1', 'T2'] as const).map((tx) => rewrites['write-skew']!.solution.filter((s) => s.tx === tx));
  const [begin, alice, bob, ...rest] = t2!;
  const verdict = rewrite(writeSkew, [...t1!, begin!, bob!, alice!, ...rest]);
  expect(verdict.won).toBe(false);
  expect(verdict.text).toContain('rolled back');
});

test('a rewrite at a stricter level does not count', () => {
  expect(rewrite(lostUpdate, rewrites['lost-update']!.solution, 'SERIALIZABLE').won).toBe(false);
});
