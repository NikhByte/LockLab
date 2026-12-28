import { LIMITS, type Action, type Mine, type Person, type Rule, type Thing, type When } from './mine.ts';

// Every change somebody can make in the maker, as plain functions from one scenario to the next.

const nextThingId = (things: Thing[]): string => {
  for (let n = 1; ; n++) if (!things.some((t) => t.id === `d${n}`)) return `d${n}`;
};

export const thingOptions = (things: Thing[]) => things.map((t, i) => ({ id: t.id, name: t.name.trim() || `Data ${i + 1}` }));

export const setPerson = (m: Mine, at: number, change: Partial<Person>): Mine =>
  ({ ...m, people: m.people.map((p, i) => (i === at ? { ...p, ...change } : p)) });

export const addPerson = (m: Mine): Mine => (m.people.length >= LIMITS.people ? m
  // a new person starts with the same steps as the first one, because that's usually the point
  : { ...m, people: [...m.people, { ...structuredClone(m.people[0]!), name: `Person ${m.people.length + 1}` }] });

export const removePerson = (m: Mine, at: number): Mine =>
  (m.people.length <= 2 ? m : { ...m, people: m.people.filter((_, i) => i !== at) });

export const addThing = (m: Mine): Mine => (m.things.length >= LIMITS.things ? m
  : { ...m, things: [...m.things, { id: nextThingId(m.things), name: '', unit: 'number', start: 0 }] });

export function setThing(m: Mine, id: string, change: Partial<Thing>): Mine {
  return { ...m, things: m.things.map((t) => {
    if (t.id !== id) return t;
    const { list, ...next } = { ...t, ...change };
    if (next.unit === 'list') return { ...next, start: 0, list: list ?? { each: 'nothing', entries: [] } };
    return next.unit === 'yesno' ? { ...next, start: next.start >= 1 ? 1 : 0 } : next;
  }) };
}

// Takes everything that mentioned it along, so nothing points at data that is gone.
export function removeThing(m: Mine, id: string): Mine {
  const things = m.things.filter((t) => t.id !== id);
  if (things.length === 0) return m;
  const people = m.people.map((p) => ({
    ...p,
    actions: p.actions
      .filter((a) => a.thing !== id && !(a.do === 'copy' && a.from === id))
      .map((a): Action => { if (a.do === 'look' || a.do === 'count' || a.when?.thing !== id) return a; const { when: _, ...rest } = a; return rest; }),
  }));
  const first = things[0]!.id;
  const rule: Rule = m.rule.kind === 'total' ? { ...m.rule, things: m.rule.things.filter((t) => t !== id) }
    : m.rule.kind === 'same' ? { kind: 'same', a: m.rule.a === id ? first : m.rule.a, b: m.rule.b === id ? first : m.rule.b } : m.rule;
  return { ...m, things, people, rule };
}

const withActions = (m: Mine, person: number, change: (list: Action[]) => Action[]): Mine =>
  setPerson(m, person, { actions: change(m.people[person]!.actions) });

export const setAction = (m: Mine, person: number, at: number, next: Action): Mine =>
  withActions(m, person, (list) => list.with(at, next));
export const removeAction = (m: Mine, person: number, at: number): Mine =>
  withActions(m, person, (list) => list.toSpliced(at, 1));
export const moveAction = (m: Mine, person: number, at: number, by: -1 | 1): Mine =>
  withActions(m, person, (list) => (list[at + by] ? list.with(at, list[at + by]!).with(at + by, list[at]!) : list));

export const seenBefore = (p: Person, at: number): string[] =>
  [...new Set(p.actions.slice(0, at).flatMap((a) => (a.do === 'look' || a.do === 'count' ? [a.thing] : [])))];
export const checkedBefore = (p: Person, at: number): string[] =>
  [...new Set(p.actions.slice(0, at).flatMap((a) => (a.do === 'change' && a.how === 'direct' && a.atLeast !== undefined ? [a.thing] : [])))];

// A sensible first version of a step, given what this person did before it.
export function freshAction(m: Mine, person: number, kind: Action['do'], at: number): Action {
  const seen = seenBefore(m.people[person]!, at);
  const unit = (id: string) => m.things.find((t) => t.id === id)!.unit;
  const first = m.things[0]!.id;
  const plain = m.things.filter((t) => t.unit !== 'list').map((t) => t.id), aList = m.things.find((t) => t.unit === 'list')?.id ?? first;
  const isAmount = (id: string) => unit(id) === 'number' || unit(id) === 'money';
  const countable = seen.find(isAmount) ?? plain.find(isAmount) ?? first;
  switch (kind) {
    case 'look': return { do: 'look', thing: plain.find((id) => !seen.includes(id)) ?? plain[0] ?? first, lock: false };
    case 'change': return { do: 'change', thing: countable, by: -1, how: seen.includes(countable) ? 'seen' : 'direct' };
    case 'set': return { do: 'set', thing: plain[0] ?? first, to: 0 };
    case 'copy': return { do: 'copy', from: seen[0] ?? first, thing: plain.find((id) => id !== (seen[0] ?? first)) ?? plain[0] ?? first };
    case 'count': return { do: 'count', thing: aList, lock: false };
    case 'add': return { do: 'add', thing: aList, value: m.things.find((t) => t.id === aList)!.list?.entries.at(-1) ?? 1 };
  }
}

export const addAction = (m: Mine, person: number, kind: Action['do']): Mine => {
  const at = m.people[person]!.actions.length;
  return at >= LIMITS.actions ? m : withActions(m, person, (list) => [...list, freshAction(m, person, kind, at)]);
};

// ---- In words, for the list of steps ----

export function whenInWords(m: Mine, w: When | undefined): string {
  if (!w) return '';
  const t = m.things.find((x) => x.id === w.thing)!, name = t.name.trim() || 'it';
  if (w.kind === 'worked') return `if there was enough ${name}`;
  const [how, n] = w.atMost === undefined ? ['at least', w.atLeast] : ['at most', w.atMost];
  if (t.unit === 'list') return `if ${name} had ${how} ${n}`;
  return t.unit === 'yesno' ? `if ${name} was ${w.atMost === undefined ? 'Yes' : 'No'}` : `if ${name} was ${how} ${amount(t, n)}`;
}

const amount = (t: Thing, n: number) => (t.unit === 'yesno' ? (n >= 1 ? 'Yes' : 'No') : `${t.unit === 'money' ? '₹' : ''}${n.toLocaleString('en-IN')}`);

export function actionInWords(m: Mine, a: Action): { main: string; extra: string } {
  const of = (id: string) => m.things.find((t) => t.id === id)!;
  const name = (id: string) => of(id).name.trim() || `Data ${m.things.findIndex((t) => t.id === id) + 1}`;
  const t = of(a.thing);
  if (a.do === 'look') return { main: `Look at ${name(a.thing)}`, extra: a.lock ? 'and lock it until the end' : '' };
  const each = t.list?.each ?? 'nothing';
  if (a.do === 'count') {
    const min = a.atLeast === undefined ? '' : `only entries of ${amount({ ...t, unit: each === 'money' ? 'money' : 'number' }, a.atLeast)} or more`;
    return { main: `Count ${name(a.thing)}`, extra: [min, a.lock && 'with the key, until the end'].filter(Boolean).join(', ') };
  }
  const when = whenInWords(m, a.when);
  if (a.do === 'add') return { main: each === 'nothing' ? `Add an entry to ${name(a.thing)}` : `Add ${amount({ ...t, unit: each }, a.value)} to ${name(a.thing)}`, extra: when };
  if (a.do === 'set') return { main: `Set ${name(a.thing)} to ${amount(t, a.to)}`, extra: when };
  if (a.do === 'copy') return { main: `Write ${name(a.from)} into ${name(a.thing)}`, extra: when };
  const how = a.how === 'seen' ? 'using the number seen' : a.atLeast !== undefined ? `in one go, if there is at least ${amount(t, a.atLeast)}` : 'in one go';
  return { main: a.by < 0 ? `Take ${amount(t, -a.by)} from ${name(a.thing)}` : `Add ${amount(t, a.by)} to ${name(a.thing)}`, extra: [how, when].filter(Boolean).join(', ') };
}
