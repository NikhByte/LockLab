import { committedRows } from './mvcc.ts';
import { tryOrders, type OrderReport } from './orders.ts';
import { createState, runAll } from './scheduler.ts';
import type { Scenario } from './scenarios.ts';
import type { Level, Op, Step, TxId } from './types.ts';

export const LEVEL_ORDER: Level[] = ['READ_UNCOMMITTED', 'READ_COMMITTED', 'REPEATABLE_READ', 'SERIALIZABLE'];

export type Rewrite = { level: Level; hint: string; solution: Step[] };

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
    hint: 'Make the shop wait until the payment is finished. Which kind of read waits for a lock?',
    solution: program(
      lane('T1', BEGIN, { kind: 'WRITE', key: 'wallet', value: 5000 }, { kind: 'ROLLBACK' }),
      lane('T2', BEGIN, { kind: 'READ_FOR_UPDATE', key: 'wallet', as: 'money' },
        { kind: 'WRITE', key: 'shipped', value: 1, onlyIf: { note: 'money', atLeast: 5000 } }, COMMIT),
    ),
  },
  'non-repeatable': {
    level: 'READ_COMMITTED',
    hint: 'Stop the price from moving while checkout is running, or stop looking twice.',
    solution: program(
      lane('T1', BEGIN, { kind: 'READ_FOR_UPDATE', key: 'price', as: 'shown' }, { kind: 'READ', key: 'price', as: 'charged' },
        { kind: 'WRITE', key: 'bill:shown', value: { note: 'shown', plus: 0 } },
        { kind: 'WRITE', key: 'bill:charged', value: { note: 'charged', plus: 0 } }, COMMIT),
      lane('T2', BEGIN, { kind: 'WRITE', key: 'price', value: 800 }, COMMIT),
    ),
  },
  phantom: {
    level: 'READ_COMMITTED',
    hint: 'You cannot lock a row that does not exist yet. Do you really need to count twice?',
    solution: program(
      lane('T1', BEGIN, { kind: 'RANGE_READ', prefix: 'orders:', min: 1000, as: 'first' },
        { kind: 'WRITE', key: 'report:first', value: { note: 'first', plus: 0 } },
        { kind: 'WRITE', key: 'report:second', value: { note: 'first', plus: 0 } }, COMMIT),
      lane('T2', BEGIN, { kind: 'WRITE', key: 'orders:4', value: 1500 }, COMMIT),
    ),
  },
  'lost-update': {
    level: 'READ_COMMITTED',
    hint: 'The gap between reading and writing is the problem. Lock while reading, or do both in one statement.',
    solution: program(withdraw('T1'), withdraw('T2')),
  },
  'write-skew': {
    level: 'READ_COMMITTED',
    hint: 'Each doctor relies on a row they never lock. Lock both rows, and mind the order you lock them in.',
    solution: program(leave('T1', 'alice', 'bob'), leave('T2', 'bob', 'alice')),
  },
  deadlock: {
    level: 'READ_COMMITTED',
    hint: 'A loop needs two people grabbing things in opposite order.',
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
    return committedRows(runAll(createState(scenario.rows, inTurn, 'SERIALIZABLE')).at(-1)!);
  };
  return orders(txs).every((order) => {
    const wanted = alone(scenario.steps, order);
    const got = alone(steps, order);
    return Object.keys({ ...wanted, ...got }).every((key) => wanted[key] === got[key]);
  });
}

export type Verdict = { won: boolean; text: string };

// Goal 1: keep the steps, change the level.
export function judgeLevel(scenario: Scenario, level: Level, report: OrderReport): Verdict {
  if (report.broken > 0) return { won: false, text: 'Try a stricter level, or leave the level and change the steps.' };
  const weaker = LEVEL_ORDER.slice(0, LEVEL_ORDER.indexOf(level))
    .find((l) => tryOrders(scenario, scenario.steps, l).broken === 0);
  return weaker
    ? { won: false, text: 'This works, but a weaker level is enough. Stricter levels cost more waiting and retries.' }
    : { won: true, text: 'This is the weakest level that holds in every order.' };
}

// Goal 2: keep the level, change the steps.
export function judgeRewrite(scenario: Scenario, steps: Step[], level: Level, report: OrderReport): Verdict {
  const goal = rewrites[scenario.id]!;
  if (LEVEL_ORDER.indexOf(level) > LEVEL_ORDER.indexOf(goal.level)) return { won: false, text: 'Set the level back first. This one is about the steps.' };
  if (!doesSameJob(scenario, steps)) return { won: false, text: 'The transactions no longer do the same job. Run one at a time, they must leave the same data as before.' };
  if (report.stuck > 0) return { won: false, text: 'In some orders everyone ends up waiting. Is a COMMIT missing?' };
  if (report.broken > 0) return { won: false, text: 'Not fixed yet.' };
  if (report.kickedOut > 0) return { won: false, text: 'The rule holds, but someone still gets rolled back in some orders.' };
  return { won: true, text: 'The rule holds in every order and nobody gets rolled back.' };
}
