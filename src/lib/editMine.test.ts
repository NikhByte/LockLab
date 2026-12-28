import { expect, test } from 'vitest';
import {
  actionInWords, addAction, addPerson, addThing, moveAction, removeAction, removePerson, removeThing, setAction, setThing,
} from './editMine.ts';
import { LIMITS, parseMine, problemsIn, type Mine } from './mine.ts';
import { blank, templates } from './templates.ts';

const named = (id: string): Mine => ({ ...templates.find((t) => t.id === id)!.make, id: 'x' });
const seat = named('seat'), price = named('price');
const words = (m: Mine, person = 0) => m.people[person]!.actions.map((a) => { const { main, extra } = actionInWords(m, a); return `${main}${extra && `, ${extra}`}`; });

test('steps read like instructions', () => {
  expect(words(seat)).toEqual([
    'Look at Seats left',
    'Take 1 from Seats left, using the number seen, if Seats left was at least 1',
    'Add 1 to Tickets sold, in one go, if Seats left was at least 1',
  ]);
  expect(words(named('admin'))).toEqual(["Look at Vikram's access", "Set Asha's access to No, if Vikram's access was Yes"]);
  expect(words(price)[1]).toBe('Write Price into Price shown');
  expect(words(named('class'))).toEqual(['Count Sign-ups', 'Add an entry to Sign-ups, if Sign-ups had at most 2']);
});

test('building the last seat from nothing', () => {
  let m: Mine = { id: 'x', ...blank };
  for (const person of [0, 1]) {
    m = addAction(m, person, 'look');
    m = addAction(m, person, 'change');
  }
  expect(words(m)).toEqual(['Look at Items left', 'Take 1 from Items left, using the number seen']);
  expect(problemsIn(m)).toEqual([]);
});

test('removing data takes along every step, check and rule that used it', () => {
  const m = removeThing(seat, 'seats');
  expect(m.people[0]!.actions).toEqual([{ do: 'change', thing: 'sold', by: 1, how: 'direct' }]);
  expect(m.rule).toMatchObject({ things: ['sold'] });
  expect(removeThing(price, 'shown').rule).toEqual({ kind: 'same', a: 'price', b: 'charged' });
  expect(removeThing(m, 'sold')).toBe(m);   // the last one stays
});

test('limits are kept, and every result can be saved', () => {
  let m = seat;
  for (let i = 0; i < 9; i++) m = addAction(addThing(addPerson(m)), 0, 'look');
  expect([m.people.length, m.things.length, m.people[0]!.actions.length]).toEqual([LIMITS.people, LIMITS.things, LIMITS.actions]);
  expect(new Set(m.things.map((t) => t.id)).size).toBe(LIMITS.things);
  expect(parseMine(JSON.parse(JSON.stringify(m)))).toEqual(m);
  expect(removePerson(removePerson(m, 2), 1).people).toHaveLength(2);
});

test('moving, changing and removing steps', () => {
  expect(words(moveAction(seat, 0, 0, 1))[1]).toBe('Look at Seats left');
  expect(moveAction(seat, 0, 0, -1)).toEqual(seat);
  expect(words(setAction(seat, 0, 0, { do: 'look', thing: 'sold', lock: true }))[0]).toBe('Look at Tickets sold, and lock it until the end');
  expect(removeAction(seat, 0, 0).people[0]!.actions).toHaveLength(2);
});

test('switching to yes or no keeps the start valid', () => {
  expect(setThing(price, 'price', { unit: 'yesno' }).things[0]!.start).toBe(1);
  expect(problemsIn(setThing(seat, 'seats', { unit: 'yesno' })).map((p) => p.text)).toContain('Seats left is yes or no. Set it instead of taking or adding.');
});
