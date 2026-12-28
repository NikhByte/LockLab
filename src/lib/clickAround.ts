import { addAction, addPerson, addThing, moveAction, removeAction, removePerson, removeThing, setPerson, setThing } from './editMine.ts';
import type { Action, Mine, Rule } from './mine.ts';

// Only for tests and the PostgreSQL comparison.
// Somebody clicking around without a plan. Same seed, same clicks.
export function clickAround(start: Omit<Mine, 'id'>, seed: number, clicks: number): Mine {
  let s = seed * 7919 + 1;
  const pick = (n: number) => (s = (s * 48271) % 2147483647) % n;
  let m: Mine = { id: 'x', ...structuredClone(start) };
  const names = ['', 'Seats', 'seats', 'Order', 'सीट', 'सेल 🎟', 'a'.repeat(24), "O'Brien; DROP TABLE x"];
  for (let i = 0; i < clicks; i++) {
    const person = pick(m.people.length), at = pick(Math.max(1, m.people[person]!.actions.length)), has = m.people[person]!.actions.length > 0;
    const thing = m.things[pick(m.things.length)]!.id, other = m.things[pick(m.things.length)]!.id;
    const rules: Rule[] = [{ kind: 'everyone' }, { kind: 'same', a: thing, b: other }, { kind: 'total', things: pick(3) ? [thing] : [], is: (['exactly', 'least', 'most'] as const)[pick(3)]!, value: pick(3) }];
    const edits: (() => Mine)[] = [
      () => addPerson(m), () => removePerson(m, person), () => addThing(m), () => removeThing(m, thing),
      () => setPerson(m, person, { name: names[pick(names.length)]! }), () => setPerson(m, person, { ends: pick(2) ? 'finish' : 'give-up' }),
      () => setThing(m, thing, { name: names[pick(names.length)]! }), () => setThing(m, thing, { unit: (['number', 'money', 'yesno'] as const)[pick(3)]!, start: pick(4) }),
      () => addAction(m, person, (['look', 'change', 'set', 'copy'] as Action['do'][])[pick(4)]!), () => addAction(m, person, 'change'),
      () => (has ? removeAction(m, person, at) : m), () => (has ? moveAction(m, person, at, pick(2) ? 1 : -1) : m),
      () => ({ ...m, rule: rules[pick(3)]! }),
    ];
    m = edits[pick(edits.length)]!();
  }
  return m;
}
