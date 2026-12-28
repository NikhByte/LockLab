import { committedRows } from './mvcc.ts';
import { neverGoesBad, tryOrders, type OrderReport } from './orders.ts';
import { createState, runToEnd } from './scheduler.ts';
import type { Scenario } from './scenarios.ts';
import type { Db, Level, Op, Step, TxId } from './types.ts';

export const LEVEL_ORDER: Level[] = ['READ_UNCOMMITTED', 'READ_COMMITTED', 'REPEATABLE_READ', 'SERIALIZABLE'];

export type Rewrite = { level: Level; solution: Step[] };   // level = the weakest one where it works

const lane = (tx: TxId, ...ops: Op[]): Step[] => ops.map((op) => ({ id: 0, tx, op }));
const program = (...lanes: Step[][]): Step[] => lanes.flat().map((s, i) => ({ ...s, id: i + 1 }));
const BEGIN: Op = { kind: 'BEGIN' };
const COMMIT: Op = { kind: 'COMMIT' };
const withdraw = (tx: TxId) => lane(tx, BEGIN,
  { kind: 'INCREMENT', key: 'balance', by: -5000, min: 5000, as: 'took' },
  { kind: 'WRITE', key: `cash_out:${tx}`, value: 5000, onlyIf: { note: 'took', atLeast: 1 } },
  COMMIT);
const leave = (tx: TxId, me: string, other: string) => lane(tx, BEGIN,
  { kind: 'READ_FOR_UPDATE', key: 'doctors:alice', as: 'alice' },
  { kind: 'READ_FOR_UPDATE', key: 'doctors:bob', as: 'bob' },
  { kind: 'WRITE', key: `doctors:${me}`, value: 0, onlyIf: { note: other, atLeast: 1 } },
  COMMIT);

export const rewrites: Record<string, Rewrite> = {
  'dirty-read': {
    level: 'READ_UNCOMMITTED',
    solution: program(
      lane('T1', BEGIN, { kind: 'WRITE', key: 'wallet', value: 5000 }, { kind: 'ROLLBACK' }),
      lane('T2', BEGIN, { kind: 'READ_FOR_UPDATE', key: 'wallet', as: 'money' },
        { kind: 'WRITE', key: 'shipped', value: 1, onlyIf: { note: 'money', atLeast: 5000 } }, COMMIT),
    ),
  },
  'non-repeatable': {
    level: 'READ_COMMITTED',
    solution: program(
      lane('T1', BEGIN, { kind: 'READ_FOR_UPDATE', key: 'price', as: 'shown' }, { kind: 'READ', key: 'price', as: 'charged' },
        { kind: 'WRITE', key: 'bill:shown', value: { note: 'shown', plus: 0 } },
        { kind: 'WRITE', key: 'bill:charged', value: { note: 'charged', plus: 0 } }, COMMIT),
      lane('T2', BEGIN, { kind: 'WRITE', key: 'price', value: 800 }, COMMIT),
    ),
  },
  phantom: {
    level: 'READ_COMMITTED',
    solution: program(
      lane('T1', BEGIN, { kind: 'RANGE_READ', prefix: 'orders:', min: 1000, as: 'first' },
        { kind: 'WRITE', key: 'report:first', value: { note: 'first', plus: 0 } },
        { kind: 'WRITE', key: 'report:second', value: { note: 'first', plus: 0 } }, COMMIT),
      lane('T2', BEGIN, { kind: 'WRITE', key: 'orders:4', value: 1500 }, COMMIT),
    ),
  },
  'lost-update': {
    level: 'READ_COMMITTED',
    solution: program(withdraw('T1'), withdraw('T2')),
  },
  'write-skew': {
    level: 'READ_COMMITTED',
    solution: program(leave('T1', 'alice', 'bob'), leave('T2', 'bob', 'alice')),
  },
  deadlock: {
    level: 'READ_COMMITTED',
    solution: program(
      lane('T1', BEGIN, { kind: 'INCREMENT', key: 'accounts:A', by: -100 }, { kind: 'INCREMENT', key: 'accounts:B', by: 100 }, COMMIT),
      lane('T2', BEGIN, { kind: 'INCREMENT', key: 'accounts:A', by: 200 }, { kind: 'INCREMENT', key: 'accounts:B', by: -200 }, COMMIT),
    ),
  },
};

const orders = <T>(xs: T[]): T[][] =>
  xs.length === 0 ? [[]] : xs.flatMap((x) => orders(xs.filter((y) => y !== x)).map((rest) => [x, ...rest]));

// Deleting the withdrawal also "fixes" the double spend. To rule that out, both versions must
// leave the same data behind when the transactions run one at a time, in every possible order.
export function doesSameJob(scenario: Scenario, steps: Step[]): boolean {
  const txs = [...new Set([...scenario.steps, ...steps].map((s) => s.tx))];
  const alone = (program: Step[], order: TxId[]) => {
    const inTurn = order.flatMap((tx) => program.filter((s) => s.tx === tx));
    return committedRows(runToEnd(createState(scenario.rows, inTurn, 'SERIALIZABLE')));
  };
  return orders(txs).every((order) => {
    const wanted = alone(scenario.steps, order);
    const got = alone(steps, order);
    return Object.keys({ ...wanted, ...got }).every((key) => wanted[key] === got[key]);
  });
}

export type Verdict = {
  report: OrderReport;
  safe: boolean;
  sameJob: boolean;         // the edited steps still do what the original ones did
  enough: Level | null;     // a weaker level that would already do
};

// One good run proves nothing. This looks at every order.
export function judge(scenario: Scenario, steps: Step[], level: Level, db: Db = 'postgres'): Verdict {
  const report = tryOrders(scenario, steps, level, undefined, db);
  const sameJob = steps === scenario.steps || doesSameJob(scenario, steps);
  const safe = report.bad === 0 && sameJob;
  const weaker = safe ? LEVEL_ORDER.slice(0, LEVEL_ORDER.indexOf(level)) : [];
  return { report, safe, sameJob, enough: weaker.find((l) => neverGoesBad(scenario, steps, l, undefined, db)) ?? null };
}
