import type { EngineState, Step } from '../engine/types.ts';

export type StepStatus =
  | 'pending'   // hasn't had its turn
  | 'done'
  | 'skipped'   // ran, but its check failed so it changed nothing
  | 'waiting'   // stuck in a lock queue right now
  | 'killed'    // the step where its transaction was rolled back by the database
  | 'dropped';  // never ran, because its transaction was already rolled back

export function stepStatuses(s: EngineState, steps: Step[]): Map<number, StepStatus> {
  const result = new Map<number, StepStatus>();
  for (const step of steps) {
    if (s.todo.some((t) => t.id === step.id)) {
      const isNextInLane = s.todo.find((t) => t.tx === step.tx)?.id === step.id;
      const blocked = isNextInLane && s.txs[step.tx]?.status === 'BLOCKED';
      result.set(step.id, blocked ? 'waiting' : 'pending');
      continue;
    }
    const last = s.events.findLast((e) => e.stepId === step.id);
    if (!last) result.set(step.id, 'dropped');
    else if (last.kind === 'SKIPPED') result.set(step.id, 'skipped');
    else if (last.kind === 'OK' || step.op.kind === 'ROLLBACK') result.set(step.id, 'done');
    else result.set(step.id, 'killed');
  }
  return result;
}
