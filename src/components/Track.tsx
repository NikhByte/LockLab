import { Check, CircleX, Eye, ListChecks, Lock, Minus, Pencil, Play, Plus, type LucideIcon } from 'lucide-react';
import { TX_IDS, type Op } from '../engine/types.ts';
import { castOf } from '../lib/cast.ts';
import { stepStatuses, type StepStatus } from '../lib/progress.ts';
import { useLabStore, useNow } from '../store/useLabStore.ts';

function look(op: Op, isNew: boolean): { icon: LucideIcon; word: string } {
  switch (op.kind) {
    case 'BEGIN': return { icon: Play, word: 'Start' };
    case 'READ': return { icon: Eye, word: 'Look' };
    case 'READ_FOR_UPDATE': return { icon: Lock, word: 'Lock' };
    case 'RANGE_READ': return { icon: ListChecks, word: 'Count' };
    case 'WRITE': return isNew ? { icon: Plus, word: 'Add' } : { icon: Pencil, word: 'Change' };
    case 'INCREMENT': return op.by < 0 ? { icon: Minus, word: 'Take' } : { icon: Plus, word: 'Add' };
    case 'COMMIT': return { icon: Check, word: 'Finish' };
    case 'ROLLBACK': return { icon: CircleX, word: 'Fail' };
  }
}

const TONE: Record<StepStatus, string> = {
  pending: 'border-edge bg-surface text-muted',
  done: 'border-hue bg-hue text-surface',
  skipped: 'border-hue bg-surface text-tx',
  waiting: 'border-dashed border-hue bg-tint text-tx',
  killed: 'border-bad bg-bad text-surface',
  dropped: 'border-dashed border-line bg-transparent text-muted opacity-60',
};
const SAYS: Record<StepStatus, string> = {
  pending: 'still to come', done: 'done', skipped: 'did nothing', waiting: 'waiting', killed: 'cancelled here', dropped: 'never happened',
};

// Who did what, in which order. One lane each, time runs to the right.
export function Track() {
  const { scenario, steps, history, goTo } = useLabStore();
  const now = useNow();
  const statuses = stepStatuses(now, steps);
  const currentId = now.events.at(-1)?.stepId;
  const { actors } = castOf(scenario);
  const lanes = TX_IDS.filter((id) => steps.some((s) => s.tx === id));
  const momentOf = (stepId: number) => history.findLastIndex((h) => h.events.at(-1)?.stepId === stepId);

  return (
    <section aria-label="Order of events" className="overflow-x-auto rounded-2xl border border-line bg-surface px-3 py-2 sm:px-4">
      {/* long stories scroll sideways on small screens, so the dots never pile up */}
      <div style={{ minWidth: `${steps.length * 2}rem` }}>
      {lanes.map((id) => (
        <div key={id} data-tx={id} className="flex items-center gap-3">
          <h3 className="w-24 shrink-0 text-sm font-semibold text-tx max-sm:sr-only">{actors[id].name}</h3>
          <ol className="relative grid flex-1 auto-cols-fr grid-flow-col before:absolute before:inset-x-0 before:top-6 before:h-px before:bg-edge/60">
            {steps.map((step, i) => {
              if (step.tx !== id) return <li key={step.id} aria-hidden="true" />;
              const { icon: Icon, word } = look(step.op, 'key' in step.op && !(step.op.key in scenario.rows));
              const status = statuses.get(step.id)!;
              const target = momentOf(step.id);
              return (
                <li key={step.id} className="relative flex justify-center">
                  <button type="button" disabled={target < 0} onClick={() => goTo(target)} title={`${actors[id].name}: ${word}, ${SAYS[status]}`}
                    aria-label={`Step ${i + 1}, ${actors[id].name}: ${word}, ${SAYS[status]}`} aria-current={step.id === currentId ? 'step' : undefined}
                    className="group flex min-h-16 min-w-0 flex-col items-center gap-0.5 rounded-lg px-0.5 pt-1.5 disabled:opacity-100 max-sm:min-h-11">
                    <span className={`grid size-8 place-items-center rounded-full border-2 group-aria-[current]:ring-4 group-aria-[current]:ring-hue/35 group-enabled:group-hover:ring-4 group-enabled:group-hover:ring-hue/25 max-sm:size-7 ${TONE[status]}`}>
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className={`text-xs max-sm:hidden ${status === 'pending' || status === 'dropped' ? 'text-muted' : ''}`}>{word}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
      </div>
    </section>
  );
}
