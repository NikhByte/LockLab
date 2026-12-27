import { committedRows } from './mvcc.ts';
import { createState, runAll } from './scheduler.ts';
import type { Scenario } from './scenarios.ts';
import type { Level, Step, TxId } from './types.ts';

// A race condition only bites in some orders. So a fix is only a fix if it holds
// in all of them, not just in the order on screen.

export type OrderReport = {
  total: number;              // how many orders exist
  tried: number;              // how many we ran, less than total for long schedules
  broken: number;             // the rule failed at the end
  kickedOut: number;          // someone was rolled back who didn't ask for it
  stuck: number;              // everyone left was waiting
  example: Step[] | null;     // first order that broke the rule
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

export function tryOrders(scenario: Scenario, steps: Step[], level: Level, limit = 1000): OrderReport {
  const total = countOrders(steps);
  const lanes = lanesOf(steps);
  const report: OrderReport = { total, tried: 0, broken: 0, kickedOut: 0, stuck: 0, example: null };
  for (const order of total <= limit ? everyOrder(lanes) : randomOrders(lanes, limit)) {
    const end = runAll(createState(scenario.rows, order, level)).at(-1)!;
    report.tried++;
    const asked = new Set(order.filter((s) => s.op.kind === 'ROLLBACK').map((s) => s.tx));
    if (Object.values(end.txs).some((t) => t.status === 'ABORTED' && !asked.has(t.id))) report.kickedOut++;
    if (end.events.at(-1)?.kind === 'STUCK') report.stuck++;
    if (!scenario.invariant.check(committedRows(end))) {
      report.broken++;
      report.example ??= order;
    }
  }
  return report;
}
