import { expect, test } from 'vitest';
import { committedRows } from './mvcc.ts';
import { createState, runAll } from './scheduler.ts';
import type { Level, Op, Step, TxId } from './types.ts';

// tiny seeded random, so a failing case can be replayed
const rng = (seed: number) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

function randomSteps(seed: number): Step[] {
  const rand = rng(seed + 1);
  const pick = <T,>(xs: T[]): T => xs[Math.floor(rand() * xs.length)]!;
  const op = (): Op => {
    const key = pick(['r:a', 'r:b', 'r:c']);
    const note = pick(['x', 'y']);
    return pick<Op>([
      { kind: 'READ', key, as: note },
      { kind: 'READ_FOR_UPDATE', key, as: note },
      { kind: 'RANGE_READ', prefix: 'r:', min: 5, as: note },
      { kind: 'WRITE', key, value: { note, plus: pick([1, 2, 3]) } },
      { kind: 'INCREMENT', key, by: pick([1, 10]) },
    ]);
  };
  const lanes = (['T1', 'T2', 'T3'] as TxId[]).map((tx) => ({
    tx, ops: [{ kind: 'BEGIN' }, op(), op(), op(), { kind: 'COMMIT' }] as Op[],
  }));
  const steps: Step[] = [];
  while (lanes.some((l) => l.ops.length)) {
    const lane = pick(lanes.filter((l) => l.ops.length));
    steps.push({ id: steps.length + 1, tx: lane.tx, op: lane.ops.shift()! });
  }
  return steps;
}

const orders = <T,>(xs: T[]): T[][] =>
  xs.length === 0 ? [[]] : xs.flatMap((x) => orders(xs.filter((y) => y !== x)).map((r) => [x, ...r]));

const rows = { 'r:a': 1, 'r:b': 10 };
const finish = (steps: Step[], level: Level) => runAll(createState(rows, steps, level)).at(-1)!;
const show = (r: Record<string, number>) => JSON.stringify(Object.entries(r).sort());

test('SERIALIZABLE always equals SOME one-at-a-time order', () => {
  for (let seed = 0; seed < 2000; seed++) {
    const steps = randomSteps(seed);
    const end = finish(steps, 'SERIALIZABLE');
    const winners = Object.values(end.txs).filter((t) => t.status === 'COMMITTED').map((t) => t.id);
    const possible = orders(winners).map((order) =>
      show(committedRows(finish(order.flatMap((tx) => steps.filter((s) => s.tx === tx)), 'SERIALIZABLE'))));
    expect(possible).toContain(show(committedRows(end)));
    expect(end.todo.length).toBe(0);   // nobody left hanging
  }
}, 30_000);

test('REPEATABLE_READ never shows dirty, fuzzy, phantom or lost update', () => {
  for (let seed = 0; seed < 2000; seed++) {
    const flags = finish(randomSteps(seed), 'REPEATABLE_READ').events.flatMap((e) => e.anomalies);
    expect(flags.filter((f) => f !== 'WRITE_SKEW' && f !== 'DEADLOCK')).toEqual([]);
  }
}, 30_000);
