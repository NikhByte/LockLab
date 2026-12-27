import { expect, test } from 'vitest';
import { createState, runAll } from './scheduler.ts';
import type { AnomalyName, Level, Op, Step, TxId } from './types.ts';

const flags = (level: Level, ...list: [TxId, Op][]): AnomalyName[] => {
  const steps: Step[] = list.map(([tx, op], i) => ({ id: i + 1, tx, op }));
  return runAll(createState({ 'r:a': 10, 'r:b': 10 }, steps, level)).at(-1)!.events.flatMap((e) => e.anomalies);
};
const read = (key: string): Op => ({ kind: 'READ', key, as: key });
const count: Op = { kind: 'RANGE_READ', prefix: 'r:', min: 5, as: 'n' };
const write = (key: string, value: number): Op => ({ kind: 'WRITE', key, value });
const COMMIT: Op = { kind: 'COMMIT' };

test('reading a draft is a dirty read, reading your own draft is not', () => {
  expect(flags('READ_UNCOMMITTED', ['T1', write('r:a', 1)], ['T2', read('r:a')])).toEqual(['DIRTY_READ']);
  expect(flags('READ_UNCOMMITTED', ['T1', write('r:a', 1)], ['T1', read('r:a')])).toEqual([]);
});

test('a changed row between two reads is flagged once you read it again', () => {
  expect(flags('READ_COMMITTED', ['T1', read('r:a')], ['T2', write('r:a', 1)], ['T2', COMMIT], ['T1', read('r:a')]))
    .toEqual(['NON_REPEATABLE_READ']);
});

test('your own changes are never a phantom or a non-repeatable read', () => {
  expect(flags('READ_COMMITTED', ['T1', count], ['T1', write('r:a', 0)], ['T1', write('r:c', 9)], ['T1', count])).toEqual([]);
});

test('a new row in a range is a phantom', () => {
  expect(flags('READ_COMMITTED', ['T1', count], ['T2', write('r:c', 9)], ['T2', COMMIT], ['T1', count])).toEqual(['PHANTOM_READ']);
});

test('a new row outside the filter is not a phantom', () => {
  expect(flags('READ_COMMITTED', ['T1', count], ['T2', write('r:c', 1)], ['T2', COMMIT], ['T1', count])).toEqual([]);
});

test('writing after a stale read is a lost update, writing after a fresh one is not', () => {
  const other: [TxId, Op][] = [['T2', write('r:a', 1)], ['T2', COMMIT]];
  expect(flags('READ_COMMITTED', ['T1', read('r:a')], ...other, ['T1', write('r:a', 2)])).toEqual(['LOST_UPDATE']);
  expect(flags('READ_COMMITTED', ...other, ['T1', read('r:a')], ['T1', write('r:a', 2)])).toEqual([]);
});

test('write skew needs both sides to miss each other', () => {
  const both: [TxId, Op][] = [
    ['T1', read('r:b')], ['T2', read('r:a')], ['T1', write('r:a', 0)], ['T2', write('r:b', 0)], ['T1', COMMIT], ['T2', COMMIT],
  ];
  expect(flags('REPEATABLE_READ', ...both)).toEqual(['WRITE_SKEW']);
  const oneSided = both.filter(([, op]) => !(op.kind === 'READ' && op.key === 'r:a'));
  expect(flags('REPEATABLE_READ', ...oneSided)).toEqual([]);
});
