import { judge, rewrites } from '../../../src/engine/challenges.ts';
import { committedRows } from '../../../src/engine/mvcc.ts';
import { ordersOf } from '../../../src/engine/orders.ts';
import { scenarios, type Scenario } from '../../../src/engine/scenarios.ts';
import { createState, runAll, runToEnd } from '../../../src/engine/scheduler.ts';
import type { Db, EngineState, Level, Step } from '../../../src/engine/types.ts';
import { compile } from '../../../src/lib/compile.ts';
import { smarterOf } from '../../../src/lib/smarter.ts';
import { templates } from '../../../src/lib/templates.ts';

// Nothing in the video is made up: every state, sentence and number comes from LockLab itself.
export type Film = { sc: Scenario; steps: Step[]; states: EngineState[] };

const film = (sc: Scenario, steps: Step[], level: Level): Film => ({ sc, steps, states: runAll(createState(sc.rows, steps, level)) });
const story = (id: string) => scenarios.find((s) => s.id === id)!;
const template = (id: string) => compile({ id, ...templates.find((t) => t.id === id)!.make });

export const spend = story('lost-update');
export const spendFilm = film(spend, spend.steps, 'READ_COMMITTED');

// the same steps in another order, so that one of the two has to wait
const [a, b] = (['T1', 'T2'] as const).map((tx) => spend.steps.filter((s) => s.tx === tx)) as [Step[], Step[]];
export const waitFilm = film(spend, [a[0]!, b[0]!, a[1]!, b[1]!, a[2]!, b[2]!, a[3]!, a[4]!, b[3]!, b[4]!], 'READ_COMMITTED');
export const stuckFilm = film(story('deadlock'), story('deadlock').steps, 'READ_COMMITTED');

export const seat = template('seat');
export const seatFix = smarterOf(seat)!;
const full = template('class');
export const keyFilm = film(full, smarterOf(full)!.steps, 'READ_COMMITTED');

// One entry per possible timing: true if it goes wrong.
const endings = (sc: Scenario, steps: Step[], level: Level, db: Db = 'postgres'): boolean[] =>
  [...ordersOf(steps, 1000)].map((order) => !sc.invariant.check(committedRows(runToEnd(createState(sc.rows, order, level, db)))));

export const timings = {
  basic: endings(spend, spend.steps, 'READ_COMMITTED'),
  snapshotPostgres: endings(spend, spend.steps, 'REPEATABLE_READ', 'postgres'),
  snapshotMysql: endings(spend, spend.steps, 'REPEATABLE_READ', 'mysql'),
};
export const snapshotCancels = judge(spend, spend.steps, 'REPEATABLE_READ').report.kickedOut;
export const smarterTimings = endings(spend, rewrites['lost-update']!.solution, 'READ_COMMITTED');
export const seatTimings = endings(seat, seat.steps, 'READ_COMMITTED');
export const seatFixTimings = endings(seat, seatFix.steps, 'READ_COMMITTED');

export const wrongOf = (list: boolean[]): string => {
  const wrong = list.filter(Boolean).length;
  return wrong > 0 ? `${wrong} of ${list.length} go wrong` : `All ${list.length} go well`;
};

// The last admin needs the third idea: the first two were tried and didn't hold.
const admin = template('admin');
export const adminFix = smarterOf(admin)!;
export const adminTimings = endings(admin, admin.steps, 'READ_COMMITTED');
export const adminFixTimings = endings(admin, adminFix.steps, 'READ_COMMITTED');
