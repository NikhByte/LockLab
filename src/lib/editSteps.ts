import type { Op, Step, TxId } from '../engine/types.ts';

const isEnding = (op: Op) => op.kind === 'COMMIT' || op.kind === 'ROLLBACK';
const nextId = (steps: Step[]) => Math.max(0, ...steps.map((s) => s.id)) + 1;

export function moveStep(steps: Step[], id: number, by: -1 | 1): Step[] {
  const from = steps.findIndex((s) => s.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= steps.length) return steps;
  return steps.with(from, steps[to]!).with(to, steps[from]!);
}

export const removeStep = (steps: Step[], id: number): Step[] => steps.filter((s) => s.id !== id);

export const replaceOp = (steps: Step[], id: number, op: Op): Step[] =>
  steps.map((s) => (s.id === id ? { ...s, op } : s));

// New steps go before the transaction's COMMIT, because after it they'd do nothing.
export function addStep(steps: Step[], tx: TxId, op: Op): Step[] {
  const step = { id: nextId(steps), tx, op };
  const ending = isEnding(op) ? -1 : steps.findIndex((s) => s.tx === tx && isEnding(s.op));
  return steps.toSpliced(ending < 0 ? steps.length : ending, 0, step);
}

export const addTransaction = (steps: Step[], tx: TxId): Step[] =>
  addStep(addStep(steps, tx, { kind: 'BEGIN' }), tx, { kind: 'COMMIT' });

// The same steps in the same order. Ids don't matter.
export const sameSteps = (a: Step[], b: Step[]): boolean =>
  JSON.stringify(a.map(({ tx, op }) => [tx, op])) === JSON.stringify(b.map(({ tx, op }) => [tx, op]));

// Same work per transaction, even if the transactions are mixed in a different order.
export function sameLanes(a: Step[], b: Step[]): boolean {
  const lanes = (steps: Step[]) => JSON.stringify(
    (['T1', 'T2', 'T3'] as const).map((tx) => steps.filter((s) => s.tx === tx).map((s) => s.op)));
  return lanes(a) === lanes(b);
}
