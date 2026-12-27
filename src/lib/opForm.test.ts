import { expect, test } from 'vitest';
import { rewrites } from '../engine/challenges.ts';
import { scenarios } from '../engine/scenarios.ts';
import type { Op } from '../engine/types.ts';
import { formToOp, opToForm } from './opForm.ts';

test('every step used in the app can be opened and saved without changing', () => {
  const all = [...scenarios.flatMap((s) => s.steps), ...Object.values(rewrites).flatMap((r) => r.solution)];
  for (const { op } of all) expect(formToOp(opToForm(op))).toEqual({ op });
});

test('switching a read to a locking read keeps its row and name', () => {
  const form = opToForm({ kind: 'READ', key: 'balance', as: 'bal' });
  expect(formToOp({ ...form, kind: 'READ_FOR_UPDATE' }).op).toEqual({ kind: 'READ_FOR_UPDATE', key: 'balance', as: 'bal' });
});

const write: Op = { kind: 'WRITE', key: 'a', value: 1 };
test.each([
  [{ key: '' }, 'Fill in every name.'],
  [{ value: '' }, 'Use whole numbers up to a billion.'],
  [{ value: '1.5' }, 'Use whole numbers up to a billion.'],
  [{ guardNote: 'x', atLeast: 'lots' }, 'Use whole numbers up to a billion.'],
  [{ key: '9 lives' }, 'Row names start with a letter and use only letters, digits, _ - and :'],
])('explains what is wrong with %j', (change, message) => {
  expect(formToOp({ ...opToForm(write), ...change }).error).toBe(message);
});
