import { expect, test } from 'vitest';
import { LIMITS, parseMine, problemsIn, type Mine } from './mine.ts';
import { blank, templates } from './templates.ts';

const seat: Mine = { id: 'mine-1', ...templates[0]!.make };
const copy = (): Mine => structuredClone(seat);

test('every template survives being saved and read back', () => {
  for (const { make } of [...templates, { make: blank }]) {
    const mine = { id: 'x', ...make };
    expect(parseMine(JSON.parse(JSON.stringify(mine)))).toEqual(mine);
  }
});

test('templates are complete, a blank one says what is missing', () => {
  for (const { make } of templates) expect(problemsIn({ id: 'x', ...make })).toEqual([]);
  expect(problemsIn({ id: 'x', ...blank }).map((p) => p.text)).toEqual(["Person 1 doesn't do anything yet.", "Person 2 doesn't do anything yet."]);
});

test.each<[string, (m: Record<string, any>) => void]>([
  ['no people', (m) => { m.people = []; }],
  ['too many people', (m) => { m.people = Array(5).fill(m.people[0]); }],
  ['too much data', (m) => { m.things = Array.from({ length: 6 }, (_, i) => ({ ...m.things[0], id: `d${i}` })); }],
  ['too many steps', (m) => { m.people[0].actions = Array(LIMITS.actions + 1).fill(m.people[0].actions[0]); }],
  ['the same data twice', (m) => { m.things[1].id = 'seats'; }],
  ['a step on unknown data', (m) => { m.people[0].actions[0].thing = 'ghost'; }],
  ['a rule on unknown data', (m) => { m.rule.things = ['ghost']; }],
  ['a very long name', (m) => { m.people[0].name = 'x'.repeat(LIMITS.name + 1); }],
  ['a line break in a name', (m) => { m.things[0].name = 'Seats\nDROP TABLE users;'; }],
  ['half a number', (m) => { m.things[0].start = 0.5; }],
  ['an unknown step', (m) => { m.people[0].actions[0].do = 'explode'; }],
  ['a yes/no that is 7', (m) => { m.things[0] = { ...m.things[0], unit: 'yesno', start: 7 }; }],
  ['a script for an id', (m) => { m.id = '<script>'; }],
])('refuses %s', (_, breakIt) => {
  const bad = copy();
  breakIt(bad);
  expect(parseMine(bad)).toBeNull();
});

test('extra fields are dropped', () => {
  expect(parseMine({ ...copy(), evil: true })).toEqual(seat);
});

test.each<[string, (m: Mine) => void]>([
  ['Give everyone a name.', (m) => { m.people[0]!.name = ' '; }],
  ['Two people are called rahul.', (m) => { m.people[1]!.name = 'rahul'; }],
  ['Two pieces of data are called Seats left.', (m) => { m.things[1]!.name = 'Seats left'; }],
  ['Pick what the rule is about.', (m) => { m.rule = { kind: 'total', things: [], is: 'exactly', value: 1 }; }],
  ['Pick two different things to compare.', (m) => { m.rule = { kind: 'same', a: 'sold', b: 'sold' }; }],
])('says: %s', (text, breakIt) => {
  const mine = copy();
  breakIt(mine);
  expect(problemsIn(mine).map((p) => p.text)).toContain(text);
});

test('using a number before looking at it is caught, with the exact step', () => {
  const mine = copy();
  mine.people[0]!.actions = mine.people[0]!.actions.slice(1);
  expect(problemsIn(mine)).toContainEqual({ part: 'steps', person: 0, action: 0, text: 'Rahul has to look at Seats left before using the number seen.' });
});

test('only lists can be counted and added to, and nothing else can be done with them', () => {
  const m = { ...templates.find((t) => t.id === 'class')!.make, id: 'x' };
  const say = (actions: Mine['people'][0]['actions']) => problemsIn({ ...m, people: [{ ...m.people[0]!, actions }, m.people[1]!], things: [...m.things, { id: 'n', name: 'Money', unit: 'money', start: 0 }] }).map((p) => p.text);
  expect(say(m.people[0]!.actions)).toEqual([]);
  expect(say([{ do: 'look', thing: 'signups', lock: false }])).toEqual(['Sign-ups is a list. Count it or add to it instead.']);
  expect(say([{ do: 'count', thing: 'n', lock: false }])).toEqual(['Money is not a list, so there is nothing to count or add to.']);
  expect(say([{ do: 'add', thing: 'signups', value: 1, when: { kind: 'saw', thing: 'signups', atMost: 2 } }])).toEqual(['Meera has to count Sign-ups before checking it.']);
});
