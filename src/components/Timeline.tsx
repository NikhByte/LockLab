import { waitForEdges } from '../engine/deadlock.ts';
import type { EngineState, TxId } from '../engine/types.ts';
import { stepStatuses } from '../lib/progress.ts';
import { toSql } from '../lib/sql.ts';
import { TX_IDS } from '../lib/words.ts';
import { useLabStore, useNow } from '../store/useLabStore.ts';
import { StepCard } from './StepCard.tsx';
import { TxTag } from './TxTag.tsx';

const STATUS_WORD = { ACTIVE: 'running', BLOCKED: 'waiting', COMMITTED: 'committed', ABORTED: 'rolled back' } as const;

function LaneHeader({ id, now, waitsFor }: { id: TxId; now: EngineState; waitsFor: TxId[] }) {
  const tx = now.txs[id];
  const word = !tx ? 'not started' : tx.status === 'BLOCKED' ? `waiting for ${waitsFor.join(' and ')}` : STATUS_WORD[tx.status];
  const notes = Object.entries(tx?.notes ?? {});
  return (
    <div data-tx={id} className="min-w-0 border-t-2 border-tx pt-2">
      <div className="flex items-center gap-2 text-sm"><TxTag id={id} /> {word}</div>
      <p className="mt-0.5 min-h-5 truncate font-mono text-xs leading-5 text-muted">
        {notes.map(([name, value]) => `${name} = ${value}`).join(', ')}
      </p>
    </div>
  );
}

export function Timeline() {
  const steps = useLabStore((s) => s.steps);
  const scenario = useLabStore((s) => s.scenario);
  const now = useNow();

  const lanes = TX_IDS.filter((id) => steps.some((s) => s.tx === id));
  const statuses = stepStatuses(now, steps);
  const edges = waitForEdges(now);
  const waitsFor = (id: TxId) => edges.filter((e) => e.from === id).map((e) => e.to);
  const currentId = now.events.at(-1)?.stepId;
  const columns = { '--lanes': lanes.length } as React.CSSProperties;

  return (
    <section aria-label="Timeline" style={columns}>
      <div className="mb-2 grid grid-cols-[repeat(var(--lanes),minmax(0,1fr))] gap-3 lg:pl-9">
        {lanes.map((id) => <LaneHeader key={id} id={id} now={now} waitsFor={waitsFor(id)} />)}
      </div>
      <ol className="flex flex-col gap-1.5">
        {steps.map((step, i) => (
          <li key={step.id} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-3 lg:grid-cols-[1.5rem_repeat(var(--lanes),minmax(0,1fr))]">
            <span className="pt-2.5 text-right font-mono text-xs text-muted">{i + 1}</span>
            <div style={{ '--col': lanes.indexOf(step.tx) + 2 } as React.CSSProperties} className="min-w-0 lg:col-start-(--col)">
              <StepCard
                step={step}
                line={toSql(step.op, scenario)}
                status={statuses.get(step.id)!}
                isCurrent={step.id === currentId}
                waitsFor={waitsFor(step.tx)}
                flags={now.events.filter((e) => e.stepId === step.id).flatMap((e) => e.anomalies)}
              />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
