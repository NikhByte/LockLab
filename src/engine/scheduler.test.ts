import { expect, test } from 'vitest';
import { committedRows } from './mvcc.ts';
import { createState, runAll, step } from './scheduler.ts';
import type { Db, Level, Op, Step, TxId } from './types.ts';

const steps = (...list: [TxId, Op][]): Step[] => list.map(([tx, op], i) => ({ id: i + 1, tx, op }));
const run = (list: Step[], level: Level = 'READ_COMMITTED') =>
  runAll(createState({ a: 1, b: 2 }, list, level)).at(-1)!;
const kinds = (list: Step[], level?: Level) => run(list, level).events.map((e) => e.kind);

const write = (key: string, value: number): Op => ({ kind: 'WRITE', key, value });
const read = (key: string): Op => ({ kind: 'READ', key, as: key });
const COMMIT: Op = { kind: 'COMMIT' };
const ROLLBACK: Op = { kind: 'ROLLBACK' };

test('commit makes writes real, rollback throws them away', () => {
  expect(committedRows(run(steps(['T1', write('a', 9)], ['T1', COMMIT])))).toEqual({ a: 9, b: 2 });
  expect(committedRows(run(steps(['T1', write('a', 9)], ['T1', ROLLBACK])))).toEqual({ a: 1, b: 2 });
});

test('a write can use a number the transaction read earlier', () => {
  const end = run(steps(
    ['T1', read('a')],
    ['T1', { kind: 'WRITE', key: 'b', value: { note: 'a', plus: 10 } }],
    ['T1', COMMIT],
  ));
  expect(committedRows(end).b).toBe(11);
});

test('a write is skipped when its check fails', () => {
  const list = steps(
    ['T1', read('a')],
    ['T1', { kind: 'WRITE', key: 'b', value: 0, onlyIf: { note: 'a', atLeast: 5 } }],
    ['T1', COMMIT],
  );
  expect(kinds(list)).toEqual(['OK', 'SKIPPED', 'OK']);
  expect(committedRows(run(list)).b).toBe(2);
});

test('a blocked step runs once the lock is free, and later steps of others go first', () => {
  const end = run(steps(['T1', write('a', 10)], ['T2', write('a', 20)], ['T1', COMMIT], ['T2', COMMIT]));
  expect(end.events.map((e) => [e.stepId, e.kind])).toEqual([[1, 'OK'], [2, 'BLOCKED'], [3, 'OK'], [2, 'OK'], [4, 'OK']]);
  expect(committedRows(end).a).toBe(20);
});

test('the snapshot is taken at the first real statement, not at BEGIN', () => {
  const end = run(steps(
    ['T1', { kind: 'BEGIN' }], ['T2', write('a', 7)], ['T2', COMMIT], ['T1', read('a')],
  ), 'REPEATABLE_READ');
  expect(end.txs.T1!.notes.a).toBe(7);
});

test('REPEATABLE_READ rolls back a write on a row that changed after the snapshot', () => {
  const end = run(steps(
    ['T1', read('b')], ['T2', write('a', 7)], ['T2', COMMIT], ['T1', write('a', 8)], ['T1', COMMIT],
  ), 'REPEATABLE_READ');
  expect(end.txs.T1!.status).toBe('ABORTED');
  expect(committedRows(end).a).toBe(7);
});

test('REPEATABLE_READ lets the write through if the other one rolled back', () => {
  const end = run(steps(
    ['T1', read('b')], ['T2', write('a', 7)], ['T1', write('a', 8)], ['T2', ROLLBACK], ['T1', COMMIT],
  ), 'REPEATABLE_READ');
  expect(committedRows(end).a).toBe(8);
});

test('an atomic increment never uses a stale value', () => {
  const add: Op = { kind: 'INCREMENT', key: 'a', by: 5 };
  const end = run(steps(['T1', add], ['T2', add], ['T1', COMMIT], ['T2', COMMIT]));
  expect(committedRows(end).a).toBe(11);
});

test('an increment below its minimum changes nothing and says so in its note', () => {
  const end = run(steps(['T1', { kind: 'INCREMENT', key: 'a', by: -5, min: 5, as: 'ok' }], ['T1', COMMIT]));
  expect(end.txs.T1!.notes.ok).toBe(0);
  expect(committedRows(end).a).toBe(1);
});

test('a deadlock rolls back the youngest and saves the loop for drawing', () => {
  const end = run(steps(
    ['T1', write('a', 1)], ['T2', write('b', 1)], ['T1', write('b', 1)], ['T2', write('a', 1)],
    ['T1', COMMIT], ['T2', COMMIT],
  ));
  const event = end.events.find((e) => e.deadlock)!;
  expect(event.deadlock).toEqual({
    edges: [{ from: 'T1', to: 'T2' }, { from: 'T2', to: 'T1' }], cycle: ['T2', 'T1'], victims: ['T2'],
  });
  expect(end.txs.T1!.status).toBe('COMMITTED');
  expect(end.txs.T2!.status).toBe('ABORTED');
  expect(end.held).toEqual([]);
});

test('one wait that closes two loops gets both broken', () => {
  // T3 starts first, so it is the oldest and never the victim
  const end = run(steps(
    ['T3', write('b', 1)], ['T1', read('a')], ['T2', read('a')],
    ['T1', write('b', 2)], ['T2', write('b', 3)], ['T3', write('a', 4)], ['T3', COMMIT],
  ), 'SERIALIZABLE');
  expect(end.events.find((e) => e.deadlock)!.deadlock!.victims.toSorted()).toEqual(['T1', 'T2']);
  expect(committedRows(end)).toEqual({ a: 4, b: 1 });
});

test('a forgotten commit ends in STUCK instead of running forever', () => {
  expect(kinds(steps(['T1', write('a', 1)], ['T2', write('a', 2)], ['T2', COMMIT]))).toEqual(['OK', 'BLOCKED', 'STUCK']);
});

test('steps after a commit do nothing and take no locks', () => {
  const end = run(steps(['T1', COMMIT], ['T1', write('a', 5)], ['T2', write('a', 6)], ['T2', COMMIT]));
  expect(end.events[1]!.kind).toBe('SKIPPED');
  expect(committedRows(end).a).toBe(6);
});

test('an empty schedule is fine', () => {
  expect(runAll(createState({ a: 1 }, [], 'SERIALIZABLE'))).toHaveLength(1);
});

test('step never changes the state it was given', () => {
  const start = createState({ a: 1 }, steps(['T1', write('a', 2)], ['T1', COMMIT]), 'READ_COMMITTED');
  const copy = structuredClone(start);
  step(start);
  expect(start).toEqual(copy);
});

test('an add that depends on an earlier check is skipped when the check fails', () => {
  const list = steps(['T1', read('a')], ['T1', { kind: 'INCREMENT', key: 'b', by: 1, onlyIf: { note: 'a', atLeast: 2 } }], ['T1', { kind: 'COMMIT' }]);
  expect(committedRows(run(list)).b).toBe(2);
  expect(kinds(list)).toEqual(['OK', 'SKIPPED', 'OK']);
});

// ---- Where MySQL has rules of its own. Every one of these was checked on a real server (npm run compare). ----

const play = (level: Level, db: Db, rows: Record<string, number>, ...steps: [TxId, Op][]) =>
  runAll(createState(rows, steps.map(([tx, op], i) => ({ id: i + 1, tx, op })), level, db)).at(-1)!;
const begin: Op = { kind: 'BEGIN' }, commit: Op = { kind: 'COMMIT' };
const look: Op = { kind: 'READ', key: 'x', as: 'x' }, lockIt: Op = { kind: 'READ_FOR_UPDATE', key: 'x', as: 'x' };
const takeOne: Op = { kind: 'INCREMENT', key: 'x', by: -1, min: 1, as: 'ok' }, addOne: Op = { kind: 'INCREMENT', key: 'x', by: 1 };

test('snapshot: PostgreSQL cancels a write based on an old photo, MySQL lets it overwrite', () => {
  const steps: [TxId, Op][] = [['T1', begin], ['T1', look], ['T2', begin], ['T2', { kind: 'WRITE', key: 'x', value: 7 }], ['T2', commit],
    ['T1', { kind: 'WRITE', key: 'x', value: { note: 'x', plus: 1 } }], ['T1', commit]];
  const pg = play('REPEATABLE_READ', 'postgres', { x: 1 }, ...steps), my = play('REPEATABLE_READ', 'mysql', { x: 1 }, ...steps);
  expect([pg.txs.T1!.status, committedRows(pg)]).toEqual(['ABORTED', { x: 7 }]);
  expect([my.txs.T1!.status, committedRows(my)]).toEqual(['COMMITTED', { x: 2 }]);
  expect(my.events.flatMap((e) => e.anomalies)).toContain('LOST_UPDATE');
});

test('snapshot: in MySQL a plain look shows the photo, and a locking look shows the newest', () => {
  const end = play('REPEATABLE_READ', 'mysql', { x: 1 }, ['T1', begin], ['T1', look], ['T2', begin], ['T2', { kind: 'WRITE', key: 'x', value: 7 }], ['T2', commit],
    ['T1', { ...look, as: 'again' }], ['T1', { ...lockIt, as: 'locked' }]);
  expect(end.txs.T1!.notes).toEqual({ x: 1, again: 1, locked: 7 });
});

test('snapshot: MySQL takes the photo at the first plain look, PostgreSQL at the first statement', () => {
  const steps: [TxId, Op][] = [['T1', begin], ['T1', { ...lockIt, key: 'y', as: 'y' }], ['T2', begin], ['T2', { kind: 'WRITE', key: 'x', value: 7 }], ['T2', commit], ['T1', look]];
  expect(play('REPEATABLE_READ', 'postgres', { x: 1, y: 1 }, ...steps).txs.T1!.notes.x).toBe(1);
  expect(play('REPEATABLE_READ', 'mysql', { x: 1, y: 1 }, ...steps).txs.T1!.notes.x).toBe(7);
});

test('too low already: PostgreSQL waits for nobody, MySQL waits for the newest number', () => {
  const steps: [TxId, Op][] = [['T1', begin], ['T1', addOne], ['T2', begin], ['T2', takeOne], ['T1', commit], ['T2', commit]];
  expect(play('READ_COMMITTED', 'postgres', { x: 0 }, ...steps).txs.T2!.notes.ok).toBe(0);
  expect(play('READ_COMMITTED', 'mysql', { x: 0 }, ...steps).txs.T2!.notes.ok).toBe(1);
});

test('too low: MySQL lets go of the row again, unless it had to wait for it', () => {
  const free = play('READ_COMMITTED', 'mysql', { x: 0 }, ['T1', begin], ['T1', takeOne]);
  expect(free.held).toEqual([]);
  const waited = play('READ_COMMITTED', 'mysql', { x: 1 }, ['T1', begin], ['T1', takeOne], ['T2', begin], ['T2', takeOne], ['T1', commit]);
  expect(waited.txs.T2!.notes.ok).toBe(0);
  expect(waited.held).toEqual([{ tx: 'T2', key: 'x', mode: 'X' }]);
  expect(play('REPEATABLE_READ', 'mysql', { x: 0 }, ['T1', begin], ['T1', takeOne]).held).toHaveLength(1);
});
