import type { Scenario } from '../engine/scenarios.ts';
import type { Level, Step } from '../engine/types.ts';
import { castOf, LEVELS } from './cast.ts';
import { toSql } from './sql.ts';
import { list } from './tell.ts';

// The same scenario as statements for a real database, one window per person, in the order on screen.
export function sqlScript(sc: Scenario, steps: Step[], level: Level): string {
  const { actors, goal } = castOf(sc);
  const people = (['T1', 'T2', 'T3'] as const).filter((tx) => steps.some((s) => s.tx === tx)).map((tx) => actors[tx].name);
  const term = LEVELS.find((l) => l.id === level)!.term.toUpperCase();

  const setup = Object.entries(sc.rows).flatMap(([key, value]) => {
    const { table, column, idColumn, id } = sc.tables[key]!;
    return [`CREATE TABLE ${table} (${idColumn} int PRIMARY KEY, ${column} bigint NOT NULL);`, `INSERT INTO ${table} VALUES (${id}, ${value});`];
  });

  const body = steps.map(({ tx, op }, i) => {
    const { guard, sql, saves } = toSql(op, sc);
    const notes = [
      guard && `only ${guard.replace(/[()]/g, '')}`,
      saves && (op.kind === 'INCREMENT' ? `remember how many rows it changed as ${saves}` : `remember the answer as ${saves}`),
    ].filter(Boolean);
    return `-- ${i + 1}. ${actors[tx].name}${notes.length > 0 ? `: ${notes.join(', ')}` : ''}\n${op.kind === 'BEGIN' ? `BEGIN ISOLATION LEVEL ${term};` : sql}`;
  });

  return [
    `-- ${sc.title}`,
    `-- Rule: ${goal}`,
    `-- Open one database window each for ${list(people)}, and run the numbered steps in order.`,
    '-- Names ending in _seen or _ok stand for a number you got earlier. Type the number instead.',
    '', ...setup, '', body.join('\n\n'), '',
  ].join('\n');
}
