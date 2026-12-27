import type { AnomalyName, Level, Op, Step, TxId } from './types.ts';

// How a row name is shown as SQL. 'balance' is one row, 'doc:' covers 'doc:alice' and friends.
export type TableInfo = { table: string; column: string; idColumn: string; id?: number };

export type Scenario = {
  id: string; title: string; story: string;
  bug: AnomalyName;
  startLevel: Level; // a level where the bug shows up
  rows: Record<string, number>;
  tables: Record<string, TableInfo>;
  steps: Step[];
  invariant: {
    label: string;
    check: (rows: Record<string, number>) => boolean;
    actual: (rows: Record<string, number>) => string; // the numbers behind the verdict
  };
};

const schedule = (...list: [TxId, Op][]): Step[] => list.map(([tx, op], i) => ({ id: i + 1, tx, op }));
const BEGIN: Op = { kind: 'BEGIN' };
const COMMIT: Op = { kind: 'COMMIT' };
const ROLLBACK: Op = { kind: 'ROLLBACK' };
const sum = (rows: Record<string, number>, prefix: string) =>
  Object.entries(rows).filter(([k]) => k.startsWith(prefix)).reduce((n, [, v]) => n + v, 0);

export const dirtyRead: Scenario = {
  id: 'dirty-read', title: 'The money that never was',
  story: 'Shop ships a phone using wallet money from a payment that then fails.',
  bug: 'DIRTY_READ', startLevel: 'READ_UNCOMMITTED',
  rows: { wallet: 0 },
  tables: {
    wallet: { table: 'wallets', column: 'balance', idColumn: 'id', id: 1 },
    shipped: { table: 'shipments', column: 'phones', idColumn: 'id', id: 1 },
  },
  steps: schedule(
    ['T1', BEGIN], ['T1', { kind: 'WRITE', key: 'wallet', value: 5000 }],
    ['T2', BEGIN], ['T2', { kind: 'READ', key: 'wallet', as: 'money' }],
    ['T1', ROLLBACK],
    ['T2', { kind: 'WRITE', key: 'shipped', value: 1, onlyIf: { note: 'money', atLeast: 5000 } }],
    ['T2', COMMIT],
  ),
  invariant: {
    label: 'nothing ships unless the wallet has money',
    check: (r) => !(r.shipped === 1 && (r.wallet ?? 0) < 5000),
    actual: (r) => `${r.shipped ?? 0} shipped, wallet has ${r.wallet ?? 0}`,
  },
};

export const nonRepeatable: Scenario = {
  id: 'non-repeatable', title: 'The price that moved',
  story: 'Checkout shows one price and charges another.',
  bug: 'NON_REPEATABLE_READ', startLevel: 'READ_COMMITTED',
  rows: { price: 500 },
  tables: {
    price: { table: 'products', column: 'price', idColumn: 'id', id: 1 },
    'bill:': { table: 'bill', column: 'amount', idColumn: 'line' },
  },
  steps: schedule(
    ['T1', BEGIN], ['T1', { kind: 'READ', key: 'price', as: 'shown' }],
    ['T2', BEGIN], ['T2', { kind: 'WRITE', key: 'price', value: 800 }], ['T2', COMMIT],
    ['T1', { kind: 'READ', key: 'price', as: 'charged' }],
    ['T1', { kind: 'WRITE', key: 'bill:shown', value: { note: 'shown', plus: 0 } }],
    ['T1', { kind: 'WRITE', key: 'bill:charged', value: { note: 'charged', plus: 0 } }],
    ['T1', COMMIT],
  ),
  invariant: {
    label: 'price shown = price charged',
    check: (r) => r['bill:shown'] === r['bill:charged'],
    actual: (r) => (r['bill:shown'] === undefined ? 'no bill yet' : `shown ${r['bill:shown']}, charged ${r['bill:charged']}`),
  },
};

export const phantom: Scenario = {
  id: 'phantom', title: 'The row from nowhere',
  story: 'A report counts big orders twice and gets two different answers.',
  bug: 'PHANTOM_READ', startLevel: 'READ_COMMITTED',
  rows: { 'order:1': 1200, 'order:2': 3000, 'order:3': 200 },
  tables: {
    'order:': { table: 'orders', column: 'amount', idColumn: 'id' },
    'report:': { table: 'report', column: 'big_orders', idColumn: 'line' },
  },
  steps: schedule(
    ['T1', BEGIN], ['T1', { kind: 'RANGE_READ', prefix: 'order:', min: 1000, as: 'first' }],
    ['T2', BEGIN], ['T2', { kind: 'WRITE', key: 'order:4', value: 1500 }], ['T2', COMMIT],
    ['T1', { kind: 'RANGE_READ', prefix: 'order:', min: 1000, as: 'second' }],
    ['T1', { kind: 'WRITE', key: 'report:first', value: { note: 'first', plus: 0 } }],
    ['T1', { kind: 'WRITE', key: 'report:second', value: { note: 'second', plus: 0 } }],
    ['T1', COMMIT],
  ),
  invariant: {
    label: 'both counts in the report match',
    check: (r) => r['report:first'] === r['report:second'],
    actual: (r) => (r['report:first'] === undefined ? 'no report yet' : `first count ${r['report:first']}, second count ${r['report:second']}`),
  },
};

const withdraw = (tx: TxId): [TxId, Op][] => [
  [tx, { kind: 'WRITE', key: 'balance', value: { note: 'bal', plus: -5000 }, onlyIf: { note: 'bal', atLeast: 5000 } }],
  [tx, { kind: 'WRITE', key: `cash:${tx}`, value: 5000, onlyIf: { note: 'bal', atLeast: 5000 } }],
  [tx, COMMIT],
];
export const lostUpdate: Scenario = {
  id: 'lost-update', title: 'The ₹5,000 double spend',
  story: 'Two ATMs, one account, ₹5,000 in it. Both hand out ₹5,000.',
  bug: 'LOST_UPDATE', startLevel: 'READ_COMMITTED',
  rows: { balance: 5000 },
  tables: {
    balance: { table: 'accounts', column: 'balance', idColumn: 'id', id: 1 },
    'cash:': { table: 'cash_out', column: 'amount', idColumn: 'atm' },
  },
  steps: schedule(
    ['T1', BEGIN], ['T2', BEGIN],
    ['T1', { kind: 'READ', key: 'balance', as: 'bal' }],
    ['T2', { kind: 'READ', key: 'balance', as: 'bal' }],
    ...withdraw('T1'), ...withdraw('T2'),
  ),
  invariant: {
    label: 'balance + cash handed out = 5000',
    check: (r) => (r.balance ?? 0) + sum(r, 'cash:') === 5000,
    actual: (r) => `balance ${r.balance ?? 0} + cash ${sum(r, 'cash:')} = ${(r.balance ?? 0) + sum(r, 'cash:')}`,
  },
};

const countDocs: Op = { kind: 'RANGE_READ', prefix: 'doc:', min: 1, as: 'onCall' };
export const writeSkew: Scenario = {
  id: 'write-skew', title: 'The empty hospital',
  story: 'Two doctors on call. Both go home because the other one is still there.',
  bug: 'WRITE_SKEW', startLevel: 'REPEATABLE_READ',
  rows: { 'doc:alice': 1, 'doc:bob': 1 },
  tables: { 'doc:': { table: 'doctors', column: 'on_call', idColumn: 'name' } },
  steps: schedule(
    ['T1', BEGIN], ['T2', BEGIN], ['T1', countDocs], ['T2', countDocs],
    ['T1', { kind: 'WRITE', key: 'doc:alice', value: 0, onlyIf: { note: 'onCall', atLeast: 2 } }],
    ['T2', { kind: 'WRITE', key: 'doc:bob', value: 0, onlyIf: { note: 'onCall', atLeast: 2 } }],
    ['T1', COMMIT], ['T2', COMMIT],
  ),
  invariant: {
    label: 'at least 1 doctor on call',
    check: (r) => sum(r, 'doc:') >= 1,
    actual: (r) => `${sum(r, 'doc:')} on call`,
  },
};

export const deadlock: Scenario = {
  id: 'deadlock', title: 'The hallway standoff',
  story: 'Two transfers in opposite directions grab the accounts in opposite order.',
  bug: 'DEADLOCK', startLevel: 'READ_COMMITTED',
  rows: { 'acc:A': 1000, 'acc:B': 1000 },
  tables: { 'acc:': { table: 'accounts', column: 'balance', idColumn: 'name' } },
  steps: schedule(
    ['T1', BEGIN], ['T2', BEGIN],
    ['T1', { kind: 'INCREMENT', key: 'acc:A', by: -100 }],
    ['T2', { kind: 'INCREMENT', key: 'acc:B', by: -200 }],
    ['T1', { kind: 'INCREMENT', key: 'acc:B', by: 100 }],
    ['T2', { kind: 'INCREMENT', key: 'acc:A', by: 200 }],
    ['T1', COMMIT], ['T2', COMMIT],
  ),
  invariant: {
    label: 'A + B = 2000',
    check: (r) => sum(r, 'acc:') === 2000,
    actual: (r) => `A ${r['acc:A'] ?? 0} + B ${r['acc:B'] ?? 0} = ${sum(r, 'acc:')}`,
  },
};

export const scenarios = [dirtyRead, nonRepeatable, phantom, lostUpdate, writeSkew, deadlock];
