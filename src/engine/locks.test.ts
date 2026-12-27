import { expect, test } from 'vitest';
import { acquire, blockers, covers, releaseAll } from './locks.ts';
import { lock, makeState } from './testHelpers.ts';

const fresh = () => makeState('SERIALIZABLE');

test('a pattern covers its rows and nothing else', () => {
  expect(covers('doctors:*', 'doctors:alice')).toBe(true);
  expect(covers('doctors:*', 'orders:1')).toBe(false);
  expect(covers('doctors:alice', 'doctors:alice')).toBe(true);
  expect(covers('doctors:alice', 'doctors:*')).toBe(false);
});

test('two readers can share, a writer has to wait for both', () => {
  const s = fresh();
  expect(acquire(s, lock('T1', 'a', 'S'))).toBe(true);
  expect(acquire(s, lock('T2', 'a', 'S'))).toBe(true);
  expect(acquire(s, lock('T3', 'a', 'X'))).toBe(false);
  expect(blockers(s, lock('T3', 'a', 'X'))).toEqual(['T1', 'T2']);
});

test('different rows never clash', () => {
  const s = fresh();
  expect(acquire(s, lock('T1', 'a', 'X'))).toBe(true);
  expect(acquire(s, lock('T2', 'b', 'X'))).toBe(true);
});

test('a pattern lock blocks a brand new row', () => {
  const s = fresh();
  acquire(s, lock('T1', 'orders:*', 'S'));
  expect(acquire(s, lock('T2', 'orders:99', 'X'))).toBe(false);
});

test('releasing wakes the next in line, not the whole queue', () => {
  const s = fresh();
  acquire(s, lock('T1', 'a', 'X'));
  for (const id of ['T2', 'T3'] as const) {
    acquire(s, lock(id, 'a', 'X'));
    s.txs[id]!.status = 'BLOCKED';
  }
  releaseAll(s, 'T1');
  expect(s.txs.T2!.status).toBe('ACTIVE');
  expect(s.txs.T3!.status).toBe('BLOCKED');
});

test('a new reader cannot cut in front of a waiting writer', () => {
  const s = fresh();
  acquire(s, lock('T1', 'a', 'S'));
  acquire(s, lock('T2', 'a', 'X'));
  expect(acquire(s, lock('T3', 'a', 'S'))).toBe(false);
  expect(blockers(s, lock('T3', 'a', 'S'))).toEqual(['T2']);
});

test('upgrading S to X skips the queue, so it does not deadlock with a waiter', () => {
  const s = fresh();
  acquire(s, lock('T1', 'a', 'S'));
  acquire(s, lock('T2', 'a', 'X'));
  expect(acquire(s, lock('T1', 'a', 'X'))).toBe(true);
});

test('asking twice for the same lock does not store it twice', () => {
  const s = fresh();
  acquire(s, lock('T1', 'a', 'X'));
  acquire(s, lock('T1', 'a', 'X'));
  acquire(s, lock('T1', 'a', 'S'));
  expect(s.held).toEqual([lock('T1', 'a', 'X')]);
});
