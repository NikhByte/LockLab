import { expect, test } from 'vitest';
import { doesSameJob, judge, LEVEL_ORDER, rewrites } from './challenges.ts';
import { tryOrders } from './orders.ts';
import { deadlock, lostUpdate, scenarios, writeSkew } from './scenarios.ts';
import type { Step } from './types.ts';

for (const sc of scenarios) {
  test(`${sc.id}: goes wrong as it starts, and the smarter steps fix it`, () => {
    expect(judge(sc, sc.steps, sc.startLevel)).toMatchObject({ safe: false, sameJob: true });
    // A snapshot cancels whoever changes data that moved since its photo, so transfers still get cancelled there.
    const levels = LEVEL_ORDER.filter((l) => !(sc === deadlock && l === 'REPEATABLE_READ'));
    for (const level of levels) expect(judge(sc, rewrites[sc.id]!.solution, level).safe).toBe(true);
  });

  test(`${sc.id}: the smarter steps never get anyone cancelled at their own level`, () => {
    const { level, solution } = rewrites[sc.id]!;
    expect(judge(sc, solution, level).report.kickedOut).toBe(0);
  });
}

test('the weakest level that fixes each scenario', () => {
  const weakest = scenarios.map((sc) => [sc.id, LEVEL_ORDER.find((l) => judge(sc, sc.steps, l).safe) ?? null]);
  expect(Object.fromEntries(weakest)).toEqual({
    'dirty-read': 'READ_COMMITTED',
    'non-repeatable': 'REPEATABLE_READ',
    phantom: 'REPEATABLE_READ',
    'lost-update': 'REPEATABLE_READ',
    'write-skew': 'SERIALIZABLE',
    deadlock: null,
  });
});

test('it says so when a weaker level would already do', () => {
  expect(judge(lostUpdate, lostUpdate.steps, 'SERIALIZABLE').enough).toBe('REPEATABLE_READ');
  expect(judge(lostUpdate, lostUpdate.steps, 'REPEATABLE_READ').enough).toBeNull();
});

test('locking the read is also a valid answer to the double spend', () => {
  const steps = lostUpdate.steps.map((s): Step => (s.op.kind === 'READ' ? { ...s, op: { ...s.op, kind: 'READ_FOR_UPDATE' } } : s));
  expect(judge(lostUpdate, steps, 'READ_COMMITTED').safe).toBe(true);
});

test('deleting the withdrawal is not a fix', () => {
  const steps = lostUpdate.steps.filter((s) => s.op.kind !== 'WRITE');
  expect(doesSameJob(lostUpdate, steps)).toBe(false);
  expect(judge(lostUpdate, steps, 'READ_COMMITTED').safe).toBe(false);
});

test('locking the doctors in opposite order swaps write skew for a deadlock', () => {
  const [t1, t2] = (['T1', 'T2'] as const).map((tx) => rewrites['write-skew']!.solution.filter((s) => s.tx === tx));
  const [begin, alice, bob, ...rest] = t2!;
  expect(judge(writeSkew, [...t1!, begin!, bob!, alice!, ...rest], 'READ_COMMITTED').report.kickedOut).toBeGreaterThan(0);
});

test('a forgotten finish leaves people waiting, and that counts as going wrong', () => {
  const steps = deadlock.steps.filter((s) => !(s.tx === 'T1' && s.op.kind === 'COMMIT'));
  expect(judge(deadlock, steps, 'READ_COMMITTED').safe).toBe(false);
});

test('MySQL differs from PostgreSQL in one story and one level: its snapshot does not stop the double spend', () => {
  const differs = scenarios.flatMap((sc) => LEVEL_ORDER.filter((level) =>
    tryOrders(sc, sc.steps, level, 1000, 'postgres').bad > 0 !== tryOrders(sc, sc.steps, level, 1000, 'mysql').bad > 0).map((level) => [sc.id, level]));
  expect(differs).toEqual([['lost-update', 'REPEATABLE_READ']]);
});

test('the smarter steps hold on MySQL too', () => {
  for (const sc of scenarios) {
    const { level, solution } = rewrites[sc.id]!;
    for (const at of LEVEL_ORDER.slice(LEVEL_ORDER.indexOf(level), 3)) expect([sc.id, at, judge(sc, solution, at, 'mysql').safe]).toEqual([sc.id, at, true]);
  }
});
