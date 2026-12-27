import { judge, rewrites } from '../engine/challenges.ts';
import { neverGoesBad } from '../engine/orders.ts';
import type { Scenario } from '../engine/scenarios.ts';
import type { Step } from '../engine/types.ts';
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
    if (a.do === 'look') return a;
    const { when, ...rest } = a;
    if (a.do === 'change' && a.how === 'seen') {
      const own = when?.kind === 'saw' && when.thing === a.thing;
      if (own) merged.add(a.thing);
      const direct: Action = { do: 'change', thing: a.thing, by: a.by, how: 'direct', ...(own && { atLeast: when.atLeast }) };
      return own || !when ? direct : { ...direct, when };
    }
    return when?.kind === 'saw' && merged.has(when.thing) ? { ...rest, when: { kind: 'worked', thing: when.thing } } as Action : a;
  });
  const stillNeeded = (id: string) => actions.some((a) => a.do !== 'look'
    && ((a.when?.kind === 'saw' && a.when.thing === id) || (a.do === 'copy' && a.from === id) || (a.do === 'change' && a.how === 'seen' && a.thing === id)));
  return { ...p, actions: actions.filter((a) => a.do !== 'look' || stillNeeded(a.thing)) };
}

const lockWhileLooking = (p: Person): Person => ({ ...p, actions: p.actions.map((a) => (a.do === 'look' ? { ...a, lock: true } : a)) });

// Everybody takes what they need before doing anything, and always in the same order, so nobody can block anybody halfway.
function lockAllFirst(p: Person, order: string[]): Person {
  const touched = order.filter((id) => p.actions.some((a) => a.thing === id || (a.do === 'copy' && a.from === id)));
  const changed = new Set<string>();
  const rest = p.actions.filter((a) => {
    if (a.do === 'look') return changed.has(a.thing);   // looking again only matters after changing it
    changed.add(a.thing);
    return true;
  });
  return { ...p, actions: [...touched.map((thing): Action => ({ do: 'look', thing, lock: true })), ...rest] };
}

function findFor(sc: Scenario, mine: Mine): Smarter | null {
  if (neverGoesBad(sc, sc.steps, sc.startLevel)) return null;   // nothing to fix
  const order = mine.things.map((t) => t.id);
  const ideas: [string, (p: Person) => Person][] = [
    ['Check and change it in one go, with no gap in between.', inOneGo],
    ['Lock what you look at until you are done.', lockWhileLooking],
    ['Lock everything first, always in the same order.', (p) => lockAllFirst(p, order)],
  ];
  for (const [text, improve] of ideas) {
    const better = { ...mine, people: mine.people.map(improve) };
    if (problemsIn(better).length > 0) continue;
    const steps = takeTurns(lanesOf(better));
    const { safe, report } = judge(sc, steps, sc.startLevel);
    if (safe && report.kickedOut === 0) return { steps, text };
  }
  return null;
}

const found = new WeakMap<Scenario, Smarter | null>();

export function smarterOf(sc: Scenario): Smarter | null {
  const mine = mineOf(sc);
  if (!mine) return { steps: rewrites[sc.id]!.solution, text: castOf(sc).better };
  if (!found.has(sc)) found.set(sc, findFor(sc, mine));
  return found.get(sc)!;
}
