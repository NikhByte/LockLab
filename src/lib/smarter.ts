import { judge, rewrites } from '../engine/challenges.ts';
import { neverGoesBad } from '../engine/orders.ts';
import type { Scenario } from '../engine/scenarios.ts';
import type { Db, Step } from '../engine/types.ts';
import { castOf } from './cast.ts';
import { lanesOf, mineOf, takeTurns } from './compile.ts';
import { problemsIn, type Action, type Mine, type Person } from './mine.ts';

// The other way to fix a race: write the steps better. The stories come with an answer.
// For scenarios people made, try the three usual ones and keep the first that holds up.

export type Smarter = { steps: Step[]; text: string };

// Look, then take 1 using the number seen -> take 1 if there is still enough, all in one go.
function inOneGo(p: Person): Person {
  const merged = new Set<string>();
  const actions = p.actions.map((a): Action => {
    if (a.do === 'look' || a.do === 'count') return a;
    const { when, ...rest } = a;
    if (a.do === 'change' && a.how === 'seen') {
      const own = when?.kind === 'saw' && when.thing === a.thing;
      if (own && when.atLeast === undefined) return a;   // 'only if at most' has no in-one-go version here
      if (own) merged.add(a.thing);
      const direct: Action = { do: 'change', thing: a.thing, by: a.by, how: 'direct', ...(own && { atLeast: when.atLeast }) };
      return own || !when ? direct : { ...direct, when };
    }
    return when?.kind === 'saw' && merged.has(when.thing) ? { ...rest, when: { kind: 'worked', thing: when.thing } } as Action : a;
  });
  const stillNeeded = (id: string) => actions.some((a) => a.do !== 'look' && a.do !== 'count'
    && ((a.when?.kind === 'saw' && a.when.thing === id) || (a.do === 'copy' && a.from === id) || (a.do === 'change' && a.how === 'seen' && a.thing === id)));
  return { ...p, actions: actions.filter((a) => a.do !== 'look' || stillNeeded(a.thing)) };
}

const lockWhileLooking = (p: Person): Person => ({ ...p, actions: p.actions.map((a) => (a.do === 'look' || a.do === 'count' ? { ...a, lock: true } : a)) });

// Everybody takes what they need before doing anything, and always in the same order, so nobody can block anybody halfway.
function lockAllFirst(p: Person, order: string[], isList: (id: string) => boolean): Person {
  const touched = order.filter((id) => p.actions.some((a) => a.thing === id || (a.do === 'copy' && a.from === id)));
  const changed = new Set<string>();
  const lock = (thing: string): Action => {
    if (!isList(thing)) return { do: 'look', thing, lock: true };
    const first = p.actions.find((a) => a.do === 'count' && a.thing === thing);
    return { do: 'count', thing, ...(first?.do === 'count' && first.atLeast !== undefined && { atLeast: first.atLeast }), lock: true };
  };
  const rest = p.actions.filter((a) => {
    if (a.do === 'look') return changed.has(a.thing);   // looking again only matters after changing it
    if (a.do === 'count') return changed.has(a.thing) || JSON.stringify({ ...a, lock: true }) !== JSON.stringify(lock(a.thing));
    changed.add(a.thing);
    return true;
  });
  return { ...p, actions: [...touched.map(lock), ...rest] };
}

function findFor(sc: Scenario, mine: Mine, db: Db): Smarter | null {
  if (neverGoesBad(sc, sc.steps, sc.startLevel, undefined, db)) return null;   // nothing to fix
  const order = mine.things.map((t) => t.id);
  const onlyCounts = mine.people.every((p) => p.actions.every((a) => a.do !== 'look')) && mine.people.some((p) => p.actions.some((a) => a.do === 'count'));
  const ideas: [string, (p: Person) => Person][] = [
    ['Check and change it in one go, with no gap in between.', inOneGo],
    [onlyCounts ? 'Take the key to the list before counting, and keep it until you are done.' : 'Lock what you look at until you are done.', lockWhileLooking],
    ['Lock everything first, always in the same order.', (p) => lockAllFirst(p, order, (id) => mine.things.some((t) => t.id === id && t.unit === 'list'))],
  ];
  for (const [text, improve] of ideas) {
    const better = { ...mine, people: mine.people.map(improve) };
    if (problemsIn(better).length > 0) continue;
    const steps = takeTurns(lanesOf(better));
    const { safe, report } = judge(sc, steps, sc.startLevel, db);
    if (safe && report.kickedOut === 0) return { steps, text };
  }
  return null;
}

const found: Record<Db, WeakMap<Scenario, Smarter | null>> = { postgres: new WeakMap(), mysql: new WeakMap() };

export function smarterOf(sc: Scenario, db: Db = 'postgres'): Smarter | null {
  const mine = mineOf(sc);
  if (!mine) return { steps: rewrites[sc.id]!.solution, text: castOf(sc).better };
  if (!found[db].has(sc)) found[db].set(sc, findFor(sc, mine, db));
  return found[db].get(sc)!;
}
