import { expect, test } from 'vitest';
import { createState, runAll } from '../engine/scheduler.ts';
import type { Level } from '../engine/types.ts';
import { breaksOneAtATime, compile } from './compile.ts';
import { actionInWords, addAction, addPerson, addThing, moveAction, removeAction, removePerson, removeThing, setPerson, setThing } from './editMine.ts';
import { parseMine, problemsIn, type Action, type Mine, type Rule } from './mine.ts';
import { sceneOf } from './scene.ts';
import { smarterOf } from './smarter.ts';
import { sqlScript } from './sqlScript.ts';
import { tell } from './tell.ts';
import { blank, templates } from './templates.ts';

// Somebody clicking around without a plan. Same seed, same clicks.
function clickAround(start: Omit<Mine, 'id'>, seed: number, clicks: number): Mine {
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

const levels: Level[] = ['READ_UNCOMMITTED', 'READ_COMMITTED', 'REPEATABLE_READ', 'SERIALIZABLE'];

test('whatever people click, it can be saved, shown, told and exported', () => {
  let finished = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const from = seed % 7 === 0 ? blank : templates[seed % 6]!.make;
    const m = clickAround(from, seed, 1 + (seed % 25));
    expect(parseMine(JSON.parse(JSON.stringify(m)))).toEqual(m);
    for (const p of m.people) for (const a of p.actions) expect(actionInWords(m, a).main).not.toMatch(/undefined|NaN/);

    const sc = compile(m), level = levels[seed % 4]!;
    runAll(createState(sc.rows, sc.steps, level)).forEach((now, i, film) => {
      const scene = sceneOf(sc, sc.steps, now, film[i - 1]);
      expect(scene.blocks.flatMap((b) => b.cells)).toHaveLength(m.things.length);
      if (i > 0) expect(tell(sc, sc.steps, now)).not.toMatch(/undefined|NaN/);
    });
    for (const line of sqlScript(sc, sc.steps, level).split('\n')) expect(line).toMatch(/^$|^-- |;$/);

    if (problemsIn(m).length === 0) {
      finished++;
      smarterOf(sc);
      breaksOneAtATime(sc);
    }
  }
  expect(finished).toBeGreaterThan(15);   // enough of them were complete to mean something
}, 30_000);
