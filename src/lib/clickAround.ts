import { addAction, addPerson, addThing, moveAction, removeAction, removePerson, removeThing, seenBefore, setAction, setPerson, setThing } from './editMine.ts';
import type { Action, Mine, Rule } from './mine.ts';

// Only for tests and the comparison with real databases.
// 'in one go, only if there is enough'
function enough(m: Mine, person: number, at: number, atLeast: number, by: number): Mine {
  const a = m.people[person]!.actions[at];
  return a?.do === 'change' ? setAction(m, person, at, { ...a, how: 'direct', by, atLeast }) : m;
}

// 'only if there were at most this many', on whichever step can have it
function limit(m: Mine, person: number, at: number, atMost: number): Mine {
  const p = m.people[person]!, a = p.actions[at], seen = seenBefore(p, at)[0];
  return !a || !seen || a.do === 'look' || a.do === 'count' ? m : setAction(m, person, at, { ...a, when: { kind: 'saw', thing: seen, atMost } });
}

// Somebody clicking around without a plan. Same seed, same clicks.
export function clickAround(start: Omit<Mine, 'id'>, seed: number, clicks: number): Mine {
  let s = seed * 7919 + 1;
  const pick = (n: number) => (s = (s * 48271) % 2147483647) % n;
  let m: Mine = { id: 'x', ...structuredClone(start) };
  const names = ['', 'Seats', 'seats', 'Order', 'सीट', 'सेल 🎟', 'a'.repeat(24), "O'Brien; DROP TABLE x"];
  for (let i = 0; i < clicks; i++) {
    const person = pick(m.people.length), at = pick(Math.max(1, m.people[person]!.actions.length)), has = m.people[person]!.actions.length > 0;
    const thing = m.things[pick(m.things.length)]!.id, other = m.things[pick(m.things.length)]!.id;
    const hasList = m.things.some((t) => t.unit === 'list'), hasPlain = m.things.some((t) => t.unit !== 'list');
    const rules: Rule[] = [{ kind: 'everyone' }, { kind: 'same', a: thing, b: other }, { kind: 'total', things: pick(3) ? [thing] : [], is: (['exactly', 'least', 'most'] as const)[pick(3)]!, value: pick(3) }];
    const edits: (() => Mine)[] = [
      () => addPerson(m), () => removePerson(m, person), () => addThing(m), () => removeThing(m, thing),
      () => setPerson(m, person, { name: names[pick(names.length)]! }), () => setPerson(m, person, { ends: pick(2) ? 'finish' : 'give-up' }),
      () => setThing(m, thing, { name: names[pick(names.length)]! }), () => setThing(m, thing, { unit: (['number', 'money', 'yesno'] as const)[pick(3)]!, start: pick(4) }),
      () => setThing(m, thing, { unit: 'list', list: { each: (['nothing', 'number', 'money'] as const)[pick(3)]!, entries: [1, 2, 3].slice(pick(4)) } }),
      () => (hasList ? addAction(m, person, pick(2) ? 'count' : 'add') : m), () => limit(m, person, at, pick(3)),
      () => (m.people[person]!.actions[at] && 'lock' in m.people[person]!.actions[at] ? setAction(m, person, at, { ...m.people[person]!.actions[at], lock: true }) : m),
      () => enough(m, person, at, 1 + pick(3), pick(3) - 1 || 2),
      // the same buttons the screen shows: nothing to count without a list, nothing to look at with only lists
      () => (hasPlain ? addAction(m, person, (['look', 'change', 'set', 'copy'] as Action['do'][])[pick(4)]!) : m), () => (hasPlain ? addAction(m, person, 'change') : m),
      () => (has ? removeAction(m, person, at) : m), () => (has ? moveAction(m, person, at, pick(2) ? 1 : -1) : m),
      () => ({ ...m, rule: rules[pick(3)]! }),
    ];
    m = edits[pick(edits.length)]!();
  }
  return m;
}
