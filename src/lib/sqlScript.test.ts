import { expect, test } from 'vitest';
import { compile } from './compile.ts';
import { sqlScript } from './sqlScript.ts';
import { templates } from './templates.ts';

test('the last seat as SQL', () => {
  const sc = compile({ id: 'x', ...templates[0]!.make });
  const sql = sqlScript(sc, sc.steps, 'READ_COMMITTED');
  expect(sql).toContain('CREATE TABLE seats_left (id int PRIMARY KEY, value bigint NOT NULL);\nINSERT INTO seats_left VALUES (1, 1);');
  expect(sql).toContain('BEGIN ISOLATION LEVEL READ COMMITTED;');
  expect(sql).toContain('Rahul: remember the answer as seats_left_seen\nSELECT value FROM seats_left WHERE id = 1;');
  expect(sql).toContain('only if seats_left_seen >= 1\nUPDATE seats_left SET value = seats_left_seen - 1 WHERE id = 1;');
});

test('every line is either a comment or a whole statement', () => {
  for (const { make } of templates) {
    const sc = compile({ id: 'x', ...make });
    for (const line of sqlScript(sc, sc.steps, 'SERIALIZABLE').split('\n')) expect(line).toMatch(/^$|^-- |;$/);
  }
});

test('for MySQL it starts the MySQL way', () => {
  const sc = compile({ id: 'x', ...templates[0]!.make });
  const sql = sqlScript(sc, sc.steps, 'REPEATABLE_READ', 'mysql');
  expect(sql).toContain('-- The last seat, for MySQL');
  expect(sql).toContain('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;\nSTART TRANSACTION;');
  expect(sql).not.toContain('BEGIN');
});
