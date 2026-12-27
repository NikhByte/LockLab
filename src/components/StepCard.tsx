import type { AnomalyName, Step, TxId } from '../engine/types.ts';
import type { StepStatus } from '../lib/progress.ts';
import type { SqlLine } from '../lib/sql.ts';
import { ANOMALIES } from '../lib/words.ts';
import { SqlText } from './SqlText.tsx';
import { TxTag } from './TxTag.tsx';

type Props = {
  step: Step;
  line: SqlLine;
  status: StepStatus;
  isCurrent: boolean;
  waitsFor: TxId[];
  flags: AnomalyName[];
  actions?: React.ReactNode;
};

const NOTE: Partial<Record<StepStatus, string>> = {
  skipped: 'Changed nothing',
  killed: 'Rolled back here',
  dropped: 'Never ran',
};

export function StepCard({ step, line, status, isCurrent, waitsFor, flags, actions }: Props) {
  const idle = status === 'pending' || status === 'dropped';
  const note = status === 'waiting' ? `Waiting for ${waitsFor.join(' and ')}` : NOTE[status];

  return (
    <div
      data-tx={step.tx}
      data-status={status}
      aria-current={isCurrent ? 'step' : undefined}
      className={[
        'scroll-mt-20 scroll-mb-72 rounded-lg border px-3 py-2 lg:scroll-mt-52 lg:scroll-mb-6',
        idle ? 'border-dashed border-line text-muted' : 'border-line bg-surface',
        isCurrent && 'border-solid !border-tx ring-1 ring-tx',
        status === 'waiting' && 'border-dashed !border-tx',
      ].filter(Boolean).join(' ')}
    >
      <div className="flex items-start gap-2">
        <span className="lg:hidden"><TxTag id={step.tx} /></span>
        <div className={`min-w-0 flex-1 ${status === 'dropped' ? 'line-through' : ''}`}>
          {line.guard && <div className="font-mono text-sm leading-5.5 text-muted">{line.guard}</div>}
          <SqlText sql={line.sql} />
          {line.saves && <div className="font-mono text-sm leading-5.5 text-muted">saved as {line.saves}</div>}
        </div>
      </div>
      {(note || flags.length > 0) && (
        <div className="mt-1 flex flex-wrap gap-x-3 text-sm font-medium">
          {note && <span className={status === 'waiting' ? 'text-tx' : status === 'killed' ? 'text-bad' : 'text-muted'}>{note}</span>}
          {flags.map((f) => <span key={f} className="text-bad">{ANOMALIES[f].name}</span>)}
        </div>
      )}
      {actions}
    </div>
  );
}
