import { expect, test } from 'vitest';
import { committedRows, visibleVersion } from './mvcc.ts';
import { makeState, makeTx } from './testHelpers.ts';
import type { Level, Version } from './types.ts';

// v1 was there from the start, v2 was committed by T1, v3 is still T2's draft
const versions: Version[] = [
  { id: 1, key: 'balance', value: 5000, by: 'SETUP' },
  { id: 2, key: 'balance', value: 3000, by: 'T1' },
  { id: 3, key: 'balance', value: 0, by: 'T2' },
];
const state = (level: Level) => makeState(level, {
  versions, commitSeq: 1,
  txs: {
    T1: makeTx('T1', { status: 'COMMITTED', commitSeq: 1 }),
    T2: makeTx('T2'),
    T3: makeTx('T3', { snapshotSeq: 0 }),
  },
});
const seenBy = (level: Level, id: 'T2' | 'T3') => {
  const s = state(level);
  return visibleVersion(s, s.txs[id]!, 'balance')?.value;
};

test('each level picks a different version of the same row', () => {
  expect(seenBy('READ_UNCOMMITTED', 'T3')).toBe(0);
  expect(seenBy('READ_COMMITTED', 'T3')).toBe(3000);
  expect(seenBy('REPEATABLE_READ', 'T3')).toBe(5000);
  expect(seenBy('SERIALIZABLE', 'T3')).toBe(3000);
});

test('you always see your own uncommitted write', () => {
  expect(seenBy('READ_COMMITTED', 'T2')).toBe(0);
});

test('versions from a rolled back transaction are invisible to everyone', () => {
  const s = state('READ_UNCOMMITTED');
  s.txs.T2!.status = 'ABORTED';
  expect(visibleVersion(s, s.txs.T3!, 'balance')?.value).toBe(3000);
});

test('a row that was never written is not visible', () => {
  const s = state('READ_COMMITTED');
  expect(visibleVersion(s, s.txs.T3!, 'nope')).toBeUndefined();
});

test('committedRows ignores drafts', () => {
  expect(committedRows(state('READ_COMMITTED'))).toEqual({ balance: 3000 });
});
