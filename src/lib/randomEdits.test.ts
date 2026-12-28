import { expect, test } from 'vitest';
import { createState, runAll } from '../engine/scheduler.ts';
import type { Level } from '../engine/types.ts';
import { clickAround } from './clickAround.ts';
import { breaksOneAtATime, compile } from './compile.ts';
import { actionInWords } from './editMine.ts';
import { parseMine, problemsIn } from './mine.ts';
import { sceneOf } from './scene.ts';
import { smarterOf } from './smarter.ts';
import { sqlScript } from './sqlScript.ts';
import { tell } from './tell.ts';
import { blank, templates } from './templates.ts';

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
