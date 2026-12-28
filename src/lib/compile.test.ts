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
const named = (id: string) => mines.find((m) => m.id === id)!;
const seat = named('seat');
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
    class: 'Take the key to the list before counting',
    gift: 'Take the key to the list before counting',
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

// one for each number, and one for each entry a list has or gets
const cellsIn = (m: Mine) => m.things.reduce((n, t) => n + (t.list ? t.list.entries.length : 1), 0) + m.people.flatMap((p) => p.actions).filter((a) => a.do === 'add').length;

test('the picture works for every moment of every template', () => {
  for (const mine of mines) {
    const sc = compile(mine);
    runAll(createState(sc.rows, sc.steps, 'SERIALIZABLE')).forEach((now, i, film) => {
      const scene = sceneOf(sc, sc.steps, now, film[i - 1]);
      expect(scene.actors).toHaveLength(mine.people.length);
      expect(scene.blocks.flatMap((b) => b.cells)).toHaveLength(cellsIn(mine));
      for (const w of scene.wires) expect(scene.blocks.some((b) => b.id === w.to || b.cells.some((c) => c.key === w.to))).toBe(true);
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
  const admin = named('admin'), wallet = named('wallet'), full = named('class');
  expect(say({ kind: 'total', things: ['asha', 'vikram'], is: 'least', value: 1 }, admin)).toBe("At least 1 must be Yes: Asha's access, Vikram's access");
  expect(say({ kind: 'total', things: ['asha'], is: 'exactly', value: 1 }, admin)).toBe("Asha's access must be Yes");
  expect(say({ kind: 'total', things: ['wallet'], is: 'least', value: 0 }, wallet)).toBe('Wallet must be at least ₹0');
  expect(say({ kind: 'same', a: 'wallet', b: 'paid' }, wallet)).toBe('Wallet and Paid out must be the same');
  expect(say(full.rule, full)).toBe('Sign-ups must have at most 3 entries');
  expect(say({ kind: 'total', things: ['signups'], is: 'exactly', value: 1 }, full)).toBe('Sign-ups must have exactly 1 entry');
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

// ---- Lists ----

const orders: Mine = {
  id: 'orders', name: 'Two free gifts',
  people: ['Asha', 'Vikram'].map((name) => ({ name, ends: 'finish', actions: [
    { do: 'count', thing: 'o', atLeast: 1000, lock: false },
    { do: 'copy', from: 'o', thing: 'big' },
    { do: 'add', thing: 'o', value: 1500, when: { kind: 'saw', thing: 'o', atMost: 1 } },
  ] })),
  things: [
    { id: 'o', name: 'Orders', unit: 'list', start: 0, list: { each: 'money', entries: [400, 1200] } },
    { id: 'big', name: 'Big orders', unit: 'number', start: 0 },
  ],
  rule: { kind: 'total', things: ['o'], is: 'most', value: 3 },
};

test('a list can count only the big ones, like orders of ₹1,000 or more', () => {
  const sc = compile(orders), told = sentences(sc, sc.steps, 'READ_COMMITTED');
  expect(told).toContain('Asha counts the entries of ₹1,000 or more in Orders and gets 1.');
  expect(told).toContain('Vikram adds an entry of ₹1,500 to Orders. Not final yet.');
  const rows = runAll(createState(sc.rows, sc.steps, 'READ_COMMITTED')).at(-1)!;
  expect(goalOf(sc, sc.steps, rows, true).state).toBe('broken');
  expect(castOf(sc).goal).toBe('Orders must have at most 3 entries');
});

test('with the key to a list, the second person counts what is really there', () => {
  const sc = compile(named('class')), told = sentences(sc, smarterOf(sc)!.steps, 'READ_COMMITTED');
  expect(told).toContain('Meera takes the key to Sign-ups, so anyone else who needs it has to wait.');
  expect(told).toContain('Kabir wants to take the key to Sign-ups, but Meera is still busy with it. So Kabir has to wait.');
  expect(told).toContain('Kabir counts Sign-ups and gets 3.');
  expect(told).toContain('Kabir adds nothing to Sign-ups, because the check said no.');
});

test('the key to a list is only in the picture when somebody uses it', () => {
  const sc = compile(named('class'));
  const keys = (steps: Step[]) => sceneOf(sc, steps, createState(sc.rows, steps, 'READ_COMMITTED'), undefined).blocks.flatMap((b) => b.cells).filter((c) => c.isKey).map((c) => c.value);
  expect(keys(sc.steps)).toEqual([]);
  expect(keys(smarterOf(sc)!.steps)).toEqual(['Free']);
});

test('two lists and a number never share a table name', () => {
  const list = (id: string, name: string): Thing => ({ id, name, unit: 'list', start: 0, list: { each: 'nothing', entries: [] } });
  const names = [...keysFor([list('a', 'Orders'), { id: 'b', name: 'Orders key', unit: 'number', start: 0 }, list('c', 'Orders')]).values()];
  const all = names.flatMap((n, i) => (i === 1 ? [n] : [n, `${n}_key`]));
  expect(new Set(all).size).toBe(all.length);
});

test('an empty list that nobody adds to still works', () => {
  const m: Mine = { ...orders, people: orders.people.map((p) => ({ ...p, actions: [{ do: 'count', thing: 'o', lock: false }] })), things: [{ id: 'o', name: 'Orders', unit: 'list', start: 0, list: { each: 'nothing', entries: [] } }] };
  const sc = compile(m);
  expect(sentences(sc, sc.steps, 'SERIALIZABLE')).toContain('Asha counts Orders and gets 0.');
  const edited: Step[] = [...sc.steps, { id: 99, tx: 'T1', op: { kind: 'WRITE', key: 'orders:7', value: 1 } }];
  expect(sceneOf(sc, edited, createState(sc.rows, edited, 'READ_COMMITTED'), undefined).blocks[0]!.cells).toHaveLength(1);
});

test('on MySQL every template goes wrong too, and every fix holds, in the usual protection as well', () => {
  for (const mine of mines) {
    const sc = compile(mine), fix = smarterOf(sc, 'mysql')!;
    expect([mine.id, judge(sc, sc.steps, 'READ_COMMITTED', 'mysql').report.bad > 0]).toEqual([mine.id, true]);
    for (const level of ['READ_COMMITTED', 'REPEATABLE_READ'] as const) {
      const { safe, report } = judge(sc, fix.steps, level, 'mysql');
      expect([mine.id, level, safe, report.kickedOut]).toEqual([mine.id, level, true, 0]);
    }
  }
});

test('a snapshot saves the last seat on PostgreSQL, but not on MySQL', () => {
  const sc = compile(seat);
  expect(judge(sc, sc.steps, 'REPEATABLE_READ', 'postgres').report.bad).toBe(0);
  expect(judge(sc, sc.steps, 'REPEATABLE_READ', 'mysql').report.bad).toBeGreaterThan(0);
});
