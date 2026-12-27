import { committedRows } from '../engine/mvcc.ts';
import { useLabStore, useNow } from '../store/useLabStore.ts';

export function RuleBanner() {
  const rule = useLabStore((s) => s.scenario.invariant);
  const steps = useLabStore((s) => s.steps);
  const isEnd = useLabStore((s) => s.cursor > 0 && s.cursor === s.history.length - 1);
  const now = useNow();

  const holds = rule.check(committedRows(now));
  const askedToRollBack = new Set(steps.filter((s) => s.op.kind === 'ROLLBACK').map((s) => s.tx));
  const kickedOut = Object.values(now.txs).filter((t) => t.status === 'ABORTED' && !askedToRollBack.has(t.id)).map((t) => t.id);

  const tone = !holds ? 'border-bad text-bad' : isEnd ? 'border-good text-good' : 'border-line';
  const verdict = !holds ? 'Rule broken' : isEnd ? 'Rule held' : 'Rule';

  return (
    <div role="status" className={`rounded-xl border bg-surface px-4 py-3 ${tone}`}>
      <p><strong className="font-semibold">{verdict}:</strong> {rule.label}</p>
      {isEnd && kickedOut.length > 0 && (
        <p className="mt-0.5 text-sm text-muted">{kickedOut.join(' and ')} got rolled back. A real app would run it again.</p>
      )}
    </div>
  );
}
