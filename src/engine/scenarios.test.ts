import { expect, test } from 'vitest';
import { committedRows } from './mvcc.ts';
import { createState, runAll } from './scheduler.ts';
import { deadlock, dirtyRead, lostUpdate, nonRepeatable, phantom, scenarios, writeSkew, type Scenario } from './scenarios.ts';
import type { Level } from './types.ts';

const RU = 'READ_UNCOMMITTED', RC = 'READ_COMMITTED', RR = 'REPEATABLE_READ', SER = 'SERIALIZABLE';

const run = (sc: Scenario, level: Level) => {
  const end = runAll(createState(sc.rows, sc.steps, level)).at(-1)!;
  return {
    flags: end.events.flatMap((e) => e.anomalies).join(),
    aborted: Object.values(end.txs).filter((t) => t.status === 'ABORTED').map((t) => t.id).join(),
    safe: sc.invariant.check(committedRows(end)),
  };
};

const matrix: [Scenario, Level, string, string, boolean][] = [
  // scenario     level  flags                  aborted  invariant holds?
  [dirtyRead,     RU,  'DIRTY_READ',            'T1',    false],
  [dirtyRead,     RC,  '',                      'T1',    true],
  [dirtyRead,     RR,  '',                      'T1',    true],
  [dirtyRead,     SER, '',                      'T1',    true],
  [nonRepeatable, RU,  'NON_REPEATABLE_READ',   '',      false],
  [nonRepeatable, RC,  'NON_REPEATABLE_READ',   '',      false],
  [nonRepeatable, RR,  '',                      '',      true],
  [nonRepeatable, SER, '',                      '',      true],
  [phantom,       RU,  'PHANTOM_READ',          '',      false],
  [phantom,       RC,  'PHANTOM_READ',          '',      false],
  [phantom,       RR,  '',                      '',      true],
  [phantom,       SER, '',                      '',      true],
  [lostUpdate,    RU,  'LOST_UPDATE',           '',      false],
  [lostUpdate,    RC,  'LOST_UPDATE',           '',      false],
  [lostUpdate,    RR,  '',                      'T2',    true],
  [lostUpdate,    SER, 'DEADLOCK',              'T2',    true],
  [writeSkew,     RU,  'WRITE_SKEW',            '',      false],
  [writeSkew,     RC,  'WRITE_SKEW',            '',      false],
  [writeSkew,     RR,  'WRITE_SKEW',            '',      false],
  [writeSkew,     SER, 'DEADLOCK',              'T2',    true],
  [deadlock,      RU,  'DEADLOCK',              'T2',    true],
  [deadlock,      RC,  'DEADLOCK',              'T2',    true],
  [deadlock,      RR,  'DEADLOCK',              'T2',    true],
  [deadlock,      SER, 'DEADLOCK',              'T2',    true],
];

for (const [sc, level, flags, aborted, safe] of matrix) {
  test(`${sc.id} at ${level}`, () => {
    expect(run(sc, level)).toEqual({ flags, aborted, safe });
  });
}

test('same input, same history, every time', () => {
  const go = () => runAll(createState(writeSkew.rows, writeSkew.steps, SER));
  expect(go()).toEqual(go());
});

test('every scenario shows its bug at its starting level', () => {
  for (const sc of scenarios) expect(run(sc, sc.startLevel).flags).toBe(sc.bug);
});
