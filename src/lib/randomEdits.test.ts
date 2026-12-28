import { expect, test } from 'vitest';
import { createState, runAll } from '../engine/scheduler.ts';
import type { Level } from '../engine/types.ts';
import { clickAround } from './clickAround.ts';
import { breaksOneAtATime, compile } from './compile.ts';
import { actionInWords } from './editMine.ts';
import { fits, parseMine, problemsIn } from './mine.ts';
import { sceneOf } from './scene.ts';
import { smarterOf } from './smarter.ts';
import { sqlScript } from './sqlScript.ts';
import { tell } from './tell.ts';
import { blank, templates } from './templates.ts';

const levels: Level[] = ['READ_UNCOMMITTED', 'READ_COMMITTED', 'REPEATABLE_READ', 'SERIALIZABLE'];

test('whatever people click, it can be saved, shown, told and exported', () => {
  let finished = 0;
  for (let seed = 1; seed <= 120; seed++) {
    const from = seed % 7 === 0 ? blank : templates[seed % templates.length]!.make;
    const m = clickAround(from, seed, 1 + (seed % 16));
    expect(parseMine(JSON.parse(JSON.stringify(m)))).toEqual(m);
    for (const p of m.people) for (const a of p.actions) expect(actionInWords(m, a).main).not.toMatch(/undefined|NaN/);

    const sc = compile(m), level = levels[seed % 4]!;
    runAll(createState(sc.rows, sc.steps, level)).forEach((now, i, film) => {
      const scene = sceneOf(sc, sc.steps, now, film[i - 1]);
      const added = m.people.flatMap((p) => p.actions).filter((a) => a.do === 'add' && fits(m.things, a)).length;
      const keys = scene.blocks.flatMap((b) => b.cells).filter((c) => c.isKey).length;
      expect(scene.blocks.flatMap((b) => b.cells)).toHaveLength(m.things.reduce((n, t) => n + (t.list ? t.list.entries.length : 1), added + keys));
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
