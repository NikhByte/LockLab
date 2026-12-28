import { isNumber } from './parseStep.ts';

// A scenario somebody made themselves, as plain data. This is what gets saved and shared.

export type Unit = 'number' | 'money' | 'yesno';
export type Thing = { id: string; name: string; unit: Unit; start: number };   // yes/no is 1 or 0

export type When =
  | { kind: 'saw'; thing: string; atLeast: number }   // what they saw earlier was at least this
  | { kind: 'worked'; thing: string };                // their earlier 'only if there is enough' went through

export type Action =
  | { do: 'look'; thing: string; lock: boolean }
  | { do: 'change'; thing: string; by: number; how: 'seen' | 'direct'; atLeast?: number; when?: When }
  | { do: 'set'; thing: string; to: number; when?: When }
  | { do: 'copy'; from: string; thing: string; when?: When };

export type Person = { name: string; actions: Action[]; ends: 'finish' | 'give-up' };

export type Rule =
  | { kind: 'total'; things: string[]; is: 'exactly' | 'least' | 'most'; value: number }
  | { kind: 'same'; a: string; b: string }
  | { kind: 'everyone' };

export type Mine = { id: string; name: string; people: Person[]; things: Thing[]; rule: Rule };

export const LIMITS = { people: 4, things: 5, actions: 6, name: 24, title: 40 };

// ---- Reading it back from storage or a link. Neither is trusted. ----

type Loose = Record<string, unknown>;
const isObject = (x: unknown): x is Loose => typeof x === 'object' && x !== null && !Array.isArray(x);
const isText = (x: unknown, max: number): x is string => typeof x === 'string' && x.length <= max && !/\p{Cc}/u.test(x);
const isId = (x: unknown): x is string => typeof x === 'string' && /^[a-z0-9-]{1,40}$/.test(x);
const oneOf = <T extends string>(x: unknown, all: readonly T[]): x is T => (all as readonly unknown[]).includes(x);

function all<T>(x: unknown, min: number, max: number, read: (raw: unknown) => T | null): T[] | null {
  if (!Array.isArray(x) || x.length < min || x.length > max) return null;
  const list = x.map(read);
  return list.includes(null) ? null : (list as T[]);
}

function parseThing(x: unknown): Thing | null {
  if (!isObject(x) || !isId(x.id) || !isText(x.name, LIMITS.name) || !isNumber(x.start)) return null;
  if (!oneOf(x.unit, ['number', 'money', 'yesno'] as const)) return null;
  if (x.unit === 'yesno' && x.start !== 0 && x.start !== 1) return null;
  return { id: x.id, name: x.name, unit: x.unit, start: x.start };
}

export function parseMine(x: unknown): Mine | null {
  if (!isObject(x) || !isId(x.id) || !isText(x.name, LIMITS.title)) return null;
  const things = all(x.things, 1, LIMITS.things, parseThing);
  if (!things || new Set(things.map((t) => t.id)).size !== things.length) return null;
  const known = (id: unknown): id is string => things.some((t) => t.id === id);

  // undefined = always, null = broken
  const parseWhen = (w: unknown): { when?: When } | null => {
    if (w === undefined) return {};
    if (!isObject(w) || !known(w.thing)) return null;
    if (w.kind === 'saw' && isNumber(w.atLeast)) return { when: { kind: 'saw', thing: w.thing, atLeast: w.atLeast } };
    return w.kind === 'worked' ? { when: { kind: 'worked', thing: w.thing } } : null;
  };
  const parseAction = (a: unknown): Action | null => {
    if (!isObject(a) || !known(a.thing)) return null;
    const { thing } = a;
    if (a.do === 'look') return typeof a.lock === 'boolean' ? { do: 'look', thing, lock: a.lock } : null;
    const when = parseWhen(a.when);
    if (!when) return null;
    if (a.do === 'set') return isNumber(a.to) ? { do: 'set', thing, to: a.to, ...when } : null;
    if (a.do === 'copy') return known(a.from) ? { do: 'copy', from: a.from, thing, ...when } : null;
    if (a.do !== 'change' || !isNumber(a.by) || !oneOf(a.how, ['seen', 'direct'] as const)) return null;
    if (a.atLeast !== undefined && !isNumber(a.atLeast)) return null;
    return { do: 'change', thing, by: a.by, how: a.how, ...(a.atLeast !== undefined && { atLeast: a.atLeast }), ...when };
  };
  const parsePerson = (p: unknown): Person | null => {
    if (!isObject(p) || !isText(p.name, LIMITS.name) || !oneOf(p.ends, ['finish', 'give-up'] as const)) return null;
    const actions = all(p.actions, 0, LIMITS.actions, parseAction);
    return actions && { name: p.name, actions, ends: p.ends };
  };
  const parseRule = (r: unknown): Rule | null => {
    if (!isObject(r)) return null;
    if (r.kind === 'everyone') return { kind: 'everyone' };
    if (r.kind === 'same') return known(r.a) && known(r.b) ? { kind: 'same', a: r.a, b: r.b } : null;
    if (r.kind !== 'total' || !isNumber(r.value) || !oneOf(r.is, ['exactly', 'least', 'most'] as const)) return null;
    const ids = all(r.things, 0, LIMITS.things, (id) => (known(id) ? id : null));
    return ids && new Set(ids).size === ids.length ? { kind: 'total', things: ids, is: r.is, value: r.value } : null;
  };

  const people = all(x.people, 2, LIMITS.people, parsePerson);
  const rule = parseRule(x.rule);
  return people && rule && { id: x.id, name: x.name, people, things, rule };
}

// ---- What still has to be filled in, in words, and where to find it. ----

export type Part = 'people' | 'data' | 'steps' | 'rule';
export type Problem = { part: Part; person?: number; action?: number; text: string };

const repeated = (names: string[]) => names.find((n, i) => n && names.findIndex((m) => m.toLowerCase() === n.toLowerCase()) !== i);

export function problemsIn({ people, things, rule }: Mine): Problem[] {
  const found: Problem[] = [];
  const nameOf = (id: string) => things.find((t) => t.id === id)!.name.trim() || 'this';

  if (people.some((p) => !p.name.trim())) found.push({ part: 'people', text: 'Give everyone a name.' });
  const twin = repeated(people.map((p) => p.name.trim()));
  if (twin) found.push({ part: 'people', text: `Two people are called ${twin}.` });

  if (things.some((t) => !t.name.trim())) found.push({ part: 'data', text: 'Give every piece of data a name.' });
  const copy = repeated(things.map((t) => t.name.trim()));
  if (copy) found.push({ part: 'data', text: `Two pieces of data are called ${copy}.` });

  people.forEach((p, person) => {
    const who = p.name.trim() || `Person ${person + 1}`;
    if (p.actions.length === 0) found.push({ part: 'steps', person, text: `${who} doesn't do anything yet.` });
    const seen = new Set<string>(), checked = new Set<string>();
    p.actions.forEach((a, action) => {
      const say = (text: string) => found.push({ part: 'steps', person, action, text });
      if (a.do === 'look') { seen.add(a.thing); return; }
      if (a.when?.kind === 'saw' && !seen.has(a.when.thing)) say(`${who} has to look at ${nameOf(a.when.thing)} before checking it.`);
      if (a.when?.kind === 'worked' && !checked.has(a.when.thing)) say(`${who} has no earlier check on ${nameOf(a.when.thing)}.`);
      if (a.do === 'copy' && !seen.has(a.from)) say(`${who} has to look at ${nameOf(a.from)} before writing it down.`);
      if (a.do === 'copy' && a.from === a.thing) say(`${who} writes ${nameOf(a.from)} into itself.`);
      if (a.do === 'change' && things.find((t) => t.id === a.thing)!.unit === 'yesno') say(`${nameOf(a.thing)} is yes or no. Set it instead of taking or adding.`);
      if (a.do === 'change' && a.by === 0) say(`${who} changes ${nameOf(a.thing)} by 0.`);
      if (a.do === 'change' && a.how === 'seen' && !seen.has(a.thing)) say(`${who} has to look at ${nameOf(a.thing)} before using the number seen.`);
      if (a.do === 'change' && a.how === 'direct' && a.atLeast !== undefined) checked.add(a.thing);
    });
  });

  if (rule.kind === 'total' && rule.things.length === 0) found.push({ part: 'rule', text: 'Pick what the rule is about.' });
  if (rule.kind === 'same' && rule.a === rule.b) found.push({ part: 'rule', text: 'Pick two different things to compare.' });
  return found;
}
