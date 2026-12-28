import { committedRows } from './mvcc.ts';
import { createState, runToEnd } from './scheduler.ts';
import type { Scenario } from './scenarios.ts';
import type { Db, Level, Step, TxId } from './types.ts';

// A race condition only bites in some orders. So a fix is only a fix if it holds
// in all of them, not just in the order on screen.

export type OrderReport = {
  total: number;              // how many orders exist
  tried: number;              // how many we ran, less than total for long schedules
  bad: number;                // the bug of this scenario happened
  kickedOut: number;          // someone was rolled back who didn't ask for it
  example: Step[] | null;     // first order that went bad
};

function lanesOf(steps: Step[]): Step[][] {
  const lanes = new Map<TxId, Step[]>();
  for (const s of steps) lanes.set(s.tx, [...(lanes.get(s.tx) ?? []), s]);
  return [...lanes.values()];
}

// Ways to mix the lanes while each lane keeps its own order: (a+b+c)! / (a! b! c!)
export function countOrders(steps: Step[]): number {
  let ways = 1, placed = 0;
  for (const lane of lanesOf(steps)) {
    for (let i = 1; i <= lane.length; i++) ways = (ways * ++placed) / i;
  }
  return Math.round(ways);
}

function* everyOrder(lanes: Step[][], done: Step[] = []): Generator<Step[]> {
  if (lanes.every((l) => l.length === 0)) { yield done; return; }
  for (const [i, lane] of lanes.entries()) {
    const head = lane[0];
    if (head) yield* everyOrder(lanes.with(i, lane.slice(1)), [...done, head]);
  }
}

function* randomOrders(lanes: Step[][], howMany: number): Generator<Step[]> {
  let seed = 1;   // fixed seed, so the same steps always give the same report
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let n = 0; n < howMany; n++) {
    const left = lanes.map((l) => [...l]);
    const order: Step[] = [];
    while (left.some((l) => l.length > 0)) {
      // longer lanes get picked more often, which makes every order equally likely
      let ticket = rand() * left.reduce((sum, l) => sum + l.length, 0);
      const lane = left.find((l) => (ticket -= l.length) < 0) ?? left.find((l) => l.length > 0)!;
      order.push(lane.shift()!);
    }
    yield order;
  }
}

// Every order, or a fixed random sample when there are more than the limit.
export function ordersOf(steps: Step[], limit: number): Generator<Step[]> {
  const lanes = lanesOf(steps);
  return countOrders(steps) <= limit ? everyOrder(lanes) : randomOrders(lanes, limit);
}

type Ending = { order: Step[]; bad: boolean; kickedOut: boolean };

function* endings(scenario: Scenario, steps: Step[], level: Level, limit: number, db: Db): Generator<Ending> {
  for (const order of ordersOf(steps, limit)) {
    const end = runToEnd(createState(scenario.rows, order, level, db));
    const asked = new Set(order.filter((s) => s.op.kind === 'ROLLBACK').map((s) => s.tx));
    const kickedOut = Object.values(end.txs).some((t) => t.status === 'ABORTED' && !asked.has(t.id));
    const stuck = end.events.at(-1)?.kind === 'STUCK';
    // In the deadlock scenario the numbers always add up. What goes wrong is that someone gets rolled back.
    const bug = scenario.bug === 'DEADLOCK' ? kickedOut : !scenario.invariant.check(committedRows(end));
    yield { order, bad: bug || stuck, kickedOut };
  }
}

export function tryOrders(scenario: Scenario, steps: Step[], level: Level, limit = 1000, db: Db = 'postgres'): OrderReport {
  const report: OrderReport = { total: countOrders(steps), tried: 0, bad: 0, kickedOut: 0, example: null };
  for (const { order, bad, kickedOut } of endings(scenario, steps, level, limit, db)) {
    report.tried++;
    if (kickedOut) report.kickedOut++;
    if (bad) { report.bad++; report.example ??= order; }
  }
  return report;
}

// Same question, but it stops at the first bad one.
export function neverGoesBad(scenario: Scenario, steps: Step[], level: Level, limit = 1000, db: Db = 'postgres'): boolean {
  for (const { bad } of endings(scenario, steps, level, limit, db)) if (bad) return false;
  return true;
}
