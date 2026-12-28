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
  [{ key: '' }, 'Fill in every name.', ['key']],
  [{ value: '' }, 'Use whole numbers up to a billion.', ['value']],
  [{ value: '1.5' }, 'Use whole numbers up to a billion.', ['value']],
  [{ guardNote: 'x', atLeast: 'lots' }, 'Use whole numbers up to a billion.', ['atLeast']],
  [{ key: '9 lives' }, 'Names start with a letter and use only letters, digits, _ - and :', ['key']],
])('points at the field that is wrong: %j', (change, error, fields) => {
  expect(formToOp({ ...opToForm(write), ...change }).problem).toEqual({ error, fields });
});

test('an optional name can stay empty but not be nonsense', () => {
  const form = opToForm({ kind: 'INCREMENT', key: 'a', by: 1 });
  expect(formToOp(form).op).toEqual({ kind: 'INCREMENT', key: 'a', by: 1 });
  expect(formToOp({ ...form, as: '1st' }).problem?.fields).toEqual(['as']);
});

test('an add or take can depend on an earlier check too', () => {
  const op: Op = { kind: 'INCREMENT', key: 'tickets', by: 1, onlyIf: { note: 'seen', atLeast: 1 } };
  expect(formToOp(opToForm(op))).toEqual({ op });
  expect(formToOp({ ...opToForm(op), atLeast: 'some' }).problem?.fields).toEqual(['atLeast']);
});

test('a check can also look at an upper limit', () => {
  const op: Op = { kind: 'WRITE', key: 'bookings:3', value: 1, onlyIf: { note: 'count', atMost: 2 } };
  expect(formToOp(opToForm(op))).toEqual({ op });
});
