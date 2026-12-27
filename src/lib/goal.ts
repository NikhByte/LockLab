import { committedRows } from '../engine/mvcc.ts';
import type { Scenario } from '../engine/scenarios.ts';
import type { EngineState, Step } from '../engine/types.ts';
import { castOf } from './cast.ts';

export type Goal = { state: 'open' | 'broken' | 'kept'; now: string };

// Is the thing that must never break still fine, going only by what is final?
export function goalOf(sc: Scenario, steps: Step[], now: EngineState, isEnd: boolean): Goal {
  const rows = committedRows(now);
  const askedToStop = new Set(steps.filter((s) => s.op.kind === 'ROLLBACK').map((s) => s.tx));
  const cancelled = Object.values(now.txs).some((t) => t.status === 'ABORTED' && !askedToStop.has(t.id));
  // Some rules only make sense at the end, like 'exactly 2 tickets sold'. Don't call those broken halfway.
  const matters = isEnd || sc.invariant.check(sc.rows);
  const broken = (matters && !sc.invariant.check(rows)) || (sc.bug === 'DEADLOCK' && cancelled) || now.events.at(-1)?.kind === 'STUCK';
  return { state: broken ? 'broken' : isEnd && now.events.length > 0 ? 'kept' : 'open', now: castOf(sc).now(rows) };
}
