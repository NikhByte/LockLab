import type { Scenario } from '../engine/scenarios.ts';
import type { Check, Op } from '../engine/types.ts';

// The engine works on named numbers. This turns its steps into SQL you'd recognise.
export type SqlLine = {
  guard?: string;   // the app's own if-check around the statement
  sql: string;
  saves?: string;   // the name the app keeps the result under
};

const literal = (id: string) => (/^\d+$/.test(id) ? id : `'${id}'`);

// Where a row lives: which table, which column, and its id as SQL.
export function place(sc: Scenario, key: string) {
  const exact = sc.tables[key];
  if (exact?.id !== undefined) return { ...exact, id: String(exact.id) };
  const colon = key.indexOf(':') + 1;
  const group = colon > 0 ? sc.tables[key.slice(0, colon)] : undefined;
  if (group) return { ...group, id: literal(key.slice(colon)) };
  return { table: 'rows', column: 'value', idColumn: 'name', id: literal(key) };
}

const guard = (check?: Check) => (check && { guard: `if (${check.note} ${check.atMost === undefined ? `>= ${check.atLeast}` : `<= ${check.atMost}`})` });
const signed = (n: number) => (n === 0 ? '' : n < 0 ? ` - ${-n}` : ` + ${n}`);

export function toSql(op: Op, sc: Scenario): SqlLine {
  switch (op.kind) {
    case 'BEGIN': case 'COMMIT': case 'ROLLBACK':
      return { sql: `${op.kind};` };

    case 'READ': case 'READ_FOR_UPDATE': {
      const p = place(sc, op.key);
      const lock = op.kind === 'READ_FOR_UPDATE' ? ' FOR UPDATE' : '';
      return { sql: `SELECT ${p.column} FROM ${p.table} WHERE ${p.idColumn} = ${p.id}${lock};`, saves: op.as };
    }

    case 'RANGE_READ': {
      const p = place(sc, op.prefix);
      return { sql: `SELECT count(*) FROM ${p.table} WHERE ${p.column} >= ${op.min};`, saves: op.as };
    }

    case 'INCREMENT': {
      const p = place(sc, op.key);
      const min = op.min === undefined ? '' : ` AND ${p.column} >= ${op.min}`;
      return {
        ...guard(op.onlyIf),
        sql: `UPDATE ${p.table} SET ${p.column} = ${p.column}${signed(op.by)} WHERE ${p.idColumn} = ${p.id}${min};`,
        ...(op.as && { saves: op.as }),
      };
    }

    case 'WRITE': {
      const p = place(sc, op.key);
      const value = typeof op.value === 'number' ? String(op.value) : op.value.note + signed(op.value.plus);
      const isNew = sc.rows[op.key] === undefined;
      return {
        ...guard(op.onlyIf),
        sql: isNew
          ? `INSERT INTO ${p.table} (${p.idColumn}, ${p.column}) VALUES (${p.id}, ${value});`
          : `UPDATE ${p.table} SET ${p.column} = ${value} WHERE ${p.idColumn} = ${p.id};`,
      };
    }
  }
}
