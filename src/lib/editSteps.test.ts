import { expect, test } from 'vitest';
import { lostUpdate } from '../engine/scenarios.ts';
import type { Op } from '../engine/types.ts';
import { addStep, addTransaction, moveStep, removeStep, replaceOp, sameLanes } from './editSteps.ts';

const steps = lostUpdate.steps;
const read: Op = { kind: 'READ', key: 'balance', as: 'again' };

test('moving swaps neighbours and stops at the edges', () => {
  expect(moveStep(steps, 1, 1).map((s) => s.id).slice(0, 3)).toEqual([2, 1, 3]);
  expect(moveStep(steps, 1, -1)).toBe(steps);
  expect(moveStep(steps, 10, 1)).toBe(steps);
});

test('a new step lands before the commit of its own transaction', () => {
  const next = addStep(steps, 'T1', read);
  const lane = next.filter((s) => s.tx === 'T1').map((s) => s.op.kind);
  expect(lane.at(-1)).toBe('COMMIT');
  expect(lane.at(-2)).toBe('READ');
  expect(new Set(next.map((s) => s.id)).size).toBe(next.length);
});

test('a third transaction starts with BEGIN and COMMIT', () => {
  expect(addTransaction(steps, 'T3').filter((s) => s.tx === 'T3').map((s) => s.op.kind)).toEqual(['BEGIN', 'COMMIT']);
});

test('removing and replacing touch one step only', () => {
  expect(removeStep(steps, 3)).toHaveLength(steps.length - 1);
  expect(replaceOp(steps, 3, read).filter((s, i) => s !== steps[i])).toHaveLength(1);
});

test('sameLanes ignores how transactions are mixed but notices changed work', () => {
  expect(sameLanes(steps, moveStep(steps, 1, 1))).toBe(true);
  expect(sameLanes(steps, removeStep(steps, 3))).toBe(false);
});
