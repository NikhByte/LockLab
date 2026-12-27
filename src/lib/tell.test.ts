import { expect, test } from 'vitest';
import { rewrites } from '../engine/challenges.ts';
import { tryOrders } from '../engine/orders.ts';
import { createState, runAll } from '../engine/scheduler.ts';
import { deadlock, lostUpdate, scenarios, type Scenario } from '../engine/scenarios.ts';
import type { Level, Step } from '../engine/types.ts';
import { boardOf, castOf, LEVELS, PROBLEMS } from './cast.ts';
import { tell } from './tell.ts';

const sentences = (sc: Scenario, steps: Step[], level: Level) =>
  runAll(createState(sc.rows, steps, level)).slice(1).map((s) => tell(sc, steps, s));

// Words you only know if you already know databases.
const JARGON = /\b(T[123]|transactions?|commit\w*|uncommitted|roll\w* ?back|isolation|serializ\w+|exclusive|shared|phantom|dirty|anomal\w+|invariant|rows?|v\d+|MVCC|SQL|query|aborted?)\b|_|undefined|NaN/i;

test('no step is ever told in jargon, in any scenario, at any level, in any order', () => {
  for (const sc of scenarios) {
    for (const steps of [sc.steps, rewrites[sc.id]!.solution]) {
      for (const { id: level } of LEVELS) {
        const orders = [steps, tryOrders(sc, steps, level).example ?? steps, [...steps].sort((a, b) => a.tx.localeCompare(b.tx))];
        for (const text of orders.flatMap((o) => sentences(sc, o, level))) {
          expect(text).not.toMatch(JARGON);
          expect(text).toMatch(/^[A-Z₹].*\.$/);
        }
      }
    }
  }
});

test('the words on the board are plain too', () => {
  for (const sc of scenarios) {
    const { actors, blocks, goal, broken, better, now } = castOf(sc);
    const words = [sc.title, sc.story, goal, broken, better, now(sc.rows), ...Object.values(actors).map((a) => a.name),
      ...blocks.flatMap((b) => [b.title, ...b.cells.flatMap((c) => [c.label, c.empty, c.show(1)])]),
      ...LEVELS.flatMap((l) => [l.name, l.means]), ...Object.values(PROBLEMS).map((p) => p.what)];
    for (const w of words) expect(w).not.toMatch(JARGON);
  }
});

test('the double spend reads like a story', () => {
  expect(sentences(lostUpdate, lostUpdate.steps, 'READ_COMMITTED')).toEqual([
    'ATM 1 starts.',
    'ATM 2 starts.',
    'ATM 1 looks at the account and sees ₹5,000.',
    'ATM 2 looks at the account and sees ₹5,000.',
    'ATM 1 sets the balance to ₹0. Not final yet.',
    'ATM 1 hands out ₹5,000. Not final yet.',
    "ATM 1 finishes, and now it's final.",
    'ATM 2 sets the balance to ₹0. Not final yet.',
    'ATM 2 hands out ₹5,000. Not final yet.',
    "ATM 2 finishes, and now it's final.",
  ]);
});

test('waiting and getting stuck are explained by name', () => {
  const told = sentences(deadlock, deadlock.steps, 'READ_COMMITTED');
  expect(told).toContain('Transfer 1 wants to change account B, but Transfer 2 is still busy with it. So Transfer 1 has to wait.');
  expect(told).toContain('Transfer 2 and Transfer 1 are waiting for each other. Neither can move, so Transfer 2 gets cancelled.');
});

test('data that only exists in edited steps still gets a place', () => {
  const steps: Step[] = [...lostUpdate.steps,
    { id: 90, tx: 'T3', op: { kind: 'WRITE', key: 'cash_out:T3', value: 100 } },
    { id: 91, tx: 'T3', op: { kind: 'WRITE', key: 'tips', value: 5 } }];
  const board = boardOf(lostUpdate, steps);
  expect(board.map((b) => b.cells.length)).toEqual([1, 3, 1]);
  expect(board[1]!.cells[2]!.show(100)).toBe('₹100');
});
