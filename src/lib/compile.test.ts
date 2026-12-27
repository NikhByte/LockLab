import { expect, test } from 'vitest';
import { judge, LEVEL_ORDER } from '../engine/challenges.ts';
import { createState, runAll } from '../engine/scheduler.ts';
import type { Scenario } from '../engine/scenarios.ts';
import type { Level, Step } from '../engine/types.ts';
import { castOf } from './cast.ts';
import { breaksOneAtATime, compile, keysFor, ruleInWords } from './compile.ts';
import { goalOf } from './goal.ts';
import type { Action, Mine, Rule, Thing } from './mine.ts';
import { sceneOf } from './scene.ts';
import { smarterOf } from './smarter.ts';
import { tell } from './tell.ts';
import { templates } from './templates.ts';

const mines: Mine[] = templates.map((t) => ({ id: t.id, ...t.make }));
const seat = mines[0]!;
const sentences = (sc: Scenario, steps: Step[], level: Level) => runAll(createState(sc.rows, steps, level)).slice(1).map((s) => tell(sc, steps, s));

test('every template goes wrong with basic protection, but never when people go one at a time', () => {
  for (const mine of mines) {
    const sc = compile(mine);
    expect([mine.id, judge(sc, sc.steps, 'READ_COMMITTED').report.bad > 0]).toEqual([mine.id, true]);
    expect([mine.id, breaksOneAtATime(sc)]).toEqual([mine.id, false]);
  }
});

test('it opens on a timing that goes wrong', () => {
  for (const mine of mines) {
    const sc = compile(mine);
    const film = runAll(createState(sc.rows, sc.steps, sc.startLevel));
    expect([mine.id, goalOf(sc, sc.steps, film.at(-1)!, true).state]).toEqual([mine.id, 'broken']);
  }
});

test('a fix is found for every template, and it really holds in every timing', () => {
  const texts = mines.map((mine) => {
    const sc = compile(mine), fix = smarterOf(sc)!;
    const { safe, report } = judge(sc, fix.steps, 'READ_COMMITTED');
    expect([mine.id, safe, report.kickedOut]).toEqual([mine.id, true, 0]);
    return [mine.id, fix.text.split(',')[0]];
  });
  expect(Object.fromEntries(texts)).toEqual({
    seat: 'Check and change it in one go',
    coupon: 'Lock what you look at until you are done.',
    wallet: 'Check and change it in one go',
    admin: 'Lock everything first',
    price: 'Lock what you look at until you are done.',
    swap: 'Lock everything first',
  });
});

test('the last seat reads like a story', () => {
  const sc = compile(seat);
  const told = sentences(sc, sc.steps, 'READ_COMMITTED');
  expect(told).toContain('Rahul looks at Seats left and sees 1.');
  expect(told).toContain('Priya puts 1 into Tickets sold. Not final yet.');
  expect(castOf(sc).goal).toBe('Seats left + Tickets sold must be exactly 1');
  expect(castOf(sc).now({ seats_left: 0, tickets_sold: 2 })).toBe('0 + 2 = 2');
  expect(sc.story).toBe('Rahul and Priya use Seats left and Tickets sold at the same moment.');
});

test('no database words in anything it says, at any level, fixed or not', () => {
  const jargon = /\b(T[123]|transactions?|commit\w*|uncommitted|roll\w* ?back|isolation|serializ\w+|exclusive|rows?|v\d+|query)\b|_|undefined|NaN/i;
  for (const mine of mines) {
    const sc = compile(mine), { goal, broken, now } = castOf(sc);
    for (const text of [sc.title, sc.story, goal, broken, now(sc.rows)]) expect(text).not.toMatch(jargon);
    for (const steps of [sc.steps, smarterOf(sc)!.steps]) {
      for (const level of LEVEL_ORDER) for (const text of sentences(sc, steps, level)) expect(text).not.toMatch(jargon);
    }
  }
});

test('the picture works for every moment of every template', () => {
  for (const mine of mines) {
    const sc = compile(mine);
    runAll(createState(sc.rows, sc.steps, 'SERIALIZABLE')).forEach((now, i, film) => {
      const scene = sceneOf(sc, sc.steps, now, film[i - 1]);
      expect(scene.actors).toHaveLength(mine.people.length);
      expect(scene.blocks.flatMap((b) => b.cells)).toHaveLength(mine.things.length);
      for (const w of scene.wires) expect(scene.blocks.some((b) => b.cells.some((c) => c.key === w.to))).toBe(true);
    });
  }
});

test('names become safe table names', () => {
  const names = ['Seats left', 'seats LEFT!', 'Order', '2 rooms', 'सीट', 'constructor', "Rahul's account", '   '];
  const things = names.map((name, i): Thing => ({ id: `d${i}`, name, unit: 'number', start: 0 }));
  expect([...keysFor(things).values()]).toEqual(['seats_left', 'seats_left_2', 'my_order', 'data_2_rooms', 'data_5', 'my_constructor', 'rahul_s_account', 'data_8']);
});

test('rules in words', () => {
  const say = (rule: Rule, mine: Mine) => ruleInWords({ ...mine, rule });
  const admin = mines[3]!, wallet = mines[2]!;
  expect(say({ kind: 'total', things: ['asha', 'vikram'], is: 'least', value: 1 }, admin)).toBe("At least 1 must be Yes: Asha's access, Vikram's access");
  expect(say({ kind: 'total', things: ['asha'], is: 'exactly', value: 1 }, admin)).toBe("Asha's access must be Yes");
  expect(say({ kind: 'total', things: ['wallet'], is: 'least', value: 0 }, wallet)).toBe('Wallet must be at least ₹0');
  expect(say({ kind: 'same', a: 'wallet', b: 'paid' }, wallet)).toBe('Wallet and Paid out must be the same');
});

test('a rule that can only be true at the end is not called broken halfway', () => {
  const add: Action[] = [{ do: 'change', thing: 'sold', by: 1, how: 'direct' }];
  const sc = compile({ ...seat, people: seat.people.map((p) => ({ ...p, actions: add })), rule: { kind: 'total', things: ['sold'], is: 'exactly', value: 2 } });
  const film = runAll(createState(sc.rows, sc.steps, 'READ_COMMITTED'));
  expect(film.map((s, i) => goalOf(sc, sc.steps, s, i === film.length - 1).state).filter((s) => s === 'broken')).toEqual([]);
  expect(goalOf(sc, sc.steps, film.at(-1)!, true).state).toBe('kept');
});

test('a rule that breaks even one at a time is spotted', () => {
  expect(breaksOneAtATime(compile({ ...seat, rule: { kind: 'total', things: ['sold'], is: 'exactly', value: 5 } }))).toBe(true);
});

test('three people work too', () => {
  const sc = compile({ ...seat, people: [...seat.people, { ...seat.people[0]!, name: 'Zoya' }] });
  expect(judge(sc, sc.steps, 'READ_COMMITTED').report.bad).toBeGreaterThan(0);
  expect(smarterOf(sc)?.text).toContain('in one go');
});
