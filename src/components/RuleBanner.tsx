import { committedRows } from '../engine/mvcc.ts';
import { useLabStore, useNow } from '../store/useLabStore.ts';

export function RuleBanner() {
  const rule = useLabStore((s) => s.scenario.invariant);
  const steps = useLabStore((s) => s.steps);
  const isEnd = useLabStore((s) => s.cursor > 0 && s.cursor === s.history.length - 1);
  const now = useNow();

  const rows = committedRows(now);
  const holds = rule.check(rows);
  const askedToRollBack = new Set(steps.filter((s) => s.op.kind === 'ROLLBACK').map((s) => s.tx));
  const kickedOut = Object.values(now.txs).filter((t) => t.status === 'ABORTED' && !askedToRollBack.has(t.id)).map((t) => t.id);

  const tone = !holds ? 'border-bad text-bad' : isEnd ? 'border-good text-good' : 'border-line';
  const verdict = !holds ? 'Rule broken' : isEnd ? 'Rule held' : 'Rule';

  return (
    <div role="status" className={`rounded-xl border bg-surface px-4 py-3 ${tone}`}>
      <div className="flex flex-wrap justify-between gap-x-6">
        <p><strong className="font-semibold">{verdict}:</strong> {rule.label}</p>
        <p className="tabular-nums">Committed so far: {rule.actual(rows)}</p>
      </div>
      {isEnd && !holds && (
        <button type="button" className="mt-0.5 text-sm underline underline-offset-2"
          onClick={() => document.getElementById('fix')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>Try to fix it</button>
      )}
      {isEnd && kickedOut.length > 0 && (
        <p className="mt-0.5 text-sm text-muted">{kickedOut.join(' and ')} got rolled back. A real app would run it again.</p>
      )}
    </div>
  );
}
