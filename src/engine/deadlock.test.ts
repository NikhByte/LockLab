import { expect, test } from 'vitest';
import { findCycle, waitForEdges } from './deadlock.ts';
import { acquire } from './locks.ts';
import { lock, makeState } from './testHelpers.ts';
import type { Edge, TxId } from './types.ts';

const edges = (...pairs: [TxId, TxId][]): Edge[] => pairs.map(([from, to]) => ({ from, to }));

test('two transactions waiting for each other form a loop', () => {
  expect(findCycle(edges(['T1', 'T2'], ['T2', 'T1']), 'T1')).toEqual(['T1', 'T2']);
});

test('a chain is not a loop', () => {
  expect(findCycle(edges(['T1', 'T2'], ['T2', 'T3']), 'T1')).toBeNull();
});

test('a three-way loop is found', () => {
  expect(findCycle(edges(['T1', 'T2'], ['T2', 'T3'], ['T3', 'T1']), 'T3')).toEqual(['T3', 'T1', 'T2']);
});

test('a loop that does not include the start is ignored and does not hang', () => {
  expect(findCycle(edges(['T1', 'T2'], ['T2', 'T3'], ['T3', 'T2']), 'T1')).toBeNull();
});

test('edges come straight from the lock queue', () => {
  const s = makeState('READ_COMMITTED');
  acquire(s, lock('T1', 'a', 'X'));
  acquire(s, lock('T2', 'b', 'X'));
  acquire(s, lock('T1', 'b', 'X'));
  acquire(s, lock('T2', 'a', 'X'));
  expect(waitForEdges(s)).toEqual(edges(['T1', 'T2'], ['T2', 'T1']));
});
