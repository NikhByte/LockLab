import { expect, test } from 'vitest';
import { scenarios } from '../engine/scenarios.ts';
import { MAX_STEPS, parseOp, parseSteps } from './parseStep.ts';

test('every built-in step survives unchanged', () => {
  for (const sc of scenarios) expect(parseSteps(JSON.parse(JSON.stringify(sc.steps)))).toEqual(sc.steps);
});

test.each([
  null, 42, 'READ', [], {},
  { kind: 'DROP TABLE' },
  { kind: 'READ', key: 'a' },
  { kind: 'READ', key: 7, as: 'x' },
  { kind: 'READ', key: '__proto__', as: 'x' },
  { kind: 'READ', key: 'constructor', as: 'x' },
  { kind: 'READ', key: 'a*', as: 'x' },
  { kind: 'READ', key: 'a'.repeat(99), as: 'x' },
  { kind: 'RANGE_READ', prefix: 'a:', min: '5', as: 'x' },
  { kind: 'INCREMENT', key: 'a', by: 1.5 },
  { kind: 'INCREMENT', key: 'a', by: 1, min: null },
  { kind: 'INCREMENT', key: 'a', by: 1, onlyIf: { note: 'x' } },
  { kind: 'WRITE', key: 'a', value: 1e300 },
  { kind: 'WRITE', key: 'a', value: { note: 'x' } },
  { kind: 'WRITE', key: 'a', value: 1, onlyIf: 'always' },
])('rejects %j', (bad) => {
  expect(parseOp(bad)).toBeNull();
});

test('unknown extra fields are dropped', () => {
  expect(parseOp({ kind: 'COMMIT', evil: true })).toEqual({ kind: 'COMMIT' });
});

test('step ids are always handed out fresh', () => {
  const op = { kind: 'BEGIN' };
  expect(parseSteps([{ id: 9, tx: 'T1', op }, { id: 9, tx: 'T2', op }])?.map((s) => s.id)).toEqual([1, 2]);
});

test('rejects unknown transactions and huge lists', () => {
  expect(parseSteps([{ tx: 'T9', op: { kind: 'BEGIN' } }])).toBeNull();
  expect(parseSteps(Array(MAX_STEPS + 1).fill({ tx: 'T1', op: { kind: 'BEGIN' } }))).toBeNull();
});
