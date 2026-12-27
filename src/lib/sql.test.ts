import { expect, test } from 'vitest';
import { deadlock, lostUpdate, phantom, scenarios, writeSkew } from '../engine/scenarios.ts';
import { toSql } from './sql.ts';

test('reads name the table, the row and where the result is kept', () => {
  expect(toSql({ kind: 'READ', key: 'balance', as: 'bal' }, lostUpdate))
    .toEqual({ sql: 'SELECT balance FROM accounts WHERE id = 1;', saves: 'bal' });
  expect(toSql({ kind: 'READ_FOR_UPDATE', key: 'doctors:bob', as: 'bob' }, writeSkew).sql)
    .toBe("SELECT on_call FROM doctors WHERE name = 'bob' FOR UPDATE;");
  expect(toSql({ kind: 'RANGE_READ', prefix: 'orders:', min: 1000, as: 'n' }, phantom).sql)
    .toBe('SELECT count(*) FROM orders WHERE amount >= 1000;');
});

test('writing an existing row is an UPDATE, a new one is an INSERT', () => {
  expect(toSql({ kind: 'WRITE', key: 'balance', value: { note: 'bal', plus: -5000 }, onlyIf: { note: 'bal', atLeast: 5000 } }, lostUpdate))
    .toEqual({ guard: 'if (bal >= 5000)', sql: 'UPDATE accounts SET balance = bal - 5000 WHERE id = 1;' });
  expect(toSql({ kind: 'WRITE', key: 'orders:4', value: 1500 }, phantom).sql)
    .toBe('INSERT INTO orders (id, amount) VALUES (4, 1500);');
});

test('an increment reads and writes in one statement', () => {
  expect(toSql({ kind: 'INCREMENT', key: 'accounts:A', by: -100, min: 100 }, deadlock).sql)
    .toBe("UPDATE accounts SET balance = balance - 100 WHERE name = 'A' AND balance >= 100;");
});

test('a made-up row still gives readable SQL', () => {
  expect(toSql({ kind: 'READ', key: 'mystery', as: 'x' }, lostUpdate).sql).toBe("SELECT value FROM rows WHERE name = 'mystery';");
});

test('every row used by the built-in scenarios has a real table', () => {
  for (const sc of scenarios) for (const s of sc.steps) expect(toSql(s.op, sc).sql).not.toContain('FROM rows');
});
