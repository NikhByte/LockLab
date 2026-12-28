import type { Scenario } from '../engine/scenarios.ts';
import { TX_IDS, type Db, type Level, type Step } from '../engine/types.ts';
import { castOf, DATABASES, LEVELS } from './cast.ts';
import { place, toSql } from './sql.ts';
import { list } from './tell.ts';

// The same scenario as statements for a real database, one window per person, in the order on screen.
export function sqlScript(sc: Scenario, steps: Step[], level: Level, db: Db = 'postgres'): string {
  const { actors, goal } = castOf(sc);
  const people = TX_IDS.filter((tx) => steps.some((s) => s.tx === tx)).map((tx) => actors[tx].name);
  const term = LEVELS.find((l) => l.id === level)!.term.toUpperCase();

  const begin = db === 'mysql' ? `SET TRANSACTION ISOLATION LEVEL ${term};\nSTART TRANSACTION;` : `BEGIN ISOLATION LEVEL ${term};`;

  // a list's key is only there for people who use it
  const used = new Set([...steps.flatMap(({ op }) => ('key' in op ? [op.key] : [])), ...steps.flatMap(({ op }) => ('prefix' in op ? [op.prefix] : []))]);
  const tables = Object.entries(sc.tables).filter(([key]) => used.has(key) || key.endsWith(':') || !key.endsWith('_key'));
  const setup = tables.flatMap(([key, { table, column, idColumn }]) => [
    `CREATE TABLE ${table} (${idColumn} int PRIMARY KEY, ${column} bigint NOT NULL);`,
    ...Object.entries(sc.rows).filter(([row]) => row === key || (key.endsWith(':') && row.startsWith(key))).map(([row, value]) => `INSERT INTO ${table} VALUES (${place(sc, row).id}, ${value});`),
  ]);

  const body = steps.map(({ tx, op }, i) => {
    const { guard, sql, saves } = toSql(op, sc);
    const notes = [
      guard && `only ${guard.replace(/[()]/g, '')}`,
      saves && (op.kind === 'INCREMENT' ? `remember how many rows it changed as ${saves}` : `remember the answer as ${saves}`),
    ].filter(Boolean);
    return `-- ${i + 1}. ${actors[tx].name}${notes.length > 0 ? `: ${notes.join(', ')}` : ''}\n${op.kind === 'BEGIN' ? begin : sql}`;
  });

  return [
    `-- ${sc.title}, for ${DATABASES[db].name}`,
    `-- Rule: ${goal}`,
    `-- Open one database window each for ${list(people)}, and run the numbered steps in order.`,
    '-- Names ending in _seen or _ok stand for a number you got earlier. Type the number instead.',
    '', ...setup, '', body.join('\n\n'), '',
  ].join('\n');
}
