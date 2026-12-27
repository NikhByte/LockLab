import type { Step } from '../engine/types.ts';
import { moveStep, removeStep } from '../lib/editSteps.ts';
import { useLabStore } from '../store/useLabStore.ts';
import { ChevronDown, ChevronUp, Pencil, X } from 'lucide-react';

const small = 'btn btn-icon btn-bare';

// Without onEdit only the order can change.
export function StepActions({ step, position, total, onEdit }: { step: Step; position: number; total: number; onEdit?: () => void }) {
  const steps = useLabStore((s) => s.steps);
  const setSteps = useLabStore((s) => s.setSteps);

  const move = (by: -1 | 1) => {
    setSteps(moveStep(steps, step.id, by));
    // the card just moved, so bring keyboard focus along with it
    requestAnimationFrame(() => document.getElementById(`move-${step.id}-${by}`)?.focus());
  };

  return (
    <div className="mt-1 -ml-2 flex text-muted">
      <button type="button" id={`move-${step.id}--1`} className={small} disabled={position === 1} onClick={() => move(-1)} aria-label={`Move step ${position} earlier`} title="Move earlier"><ChevronUp className="size-5" aria-hidden="true" /></button>
      <button type="button" id={`move-${step.id}-1`} className={small} disabled={position === total} onClick={() => move(1)} aria-label={`Move step ${position} later`} title="Move later"><ChevronDown className="size-5" aria-hidden="true" /></button>
      {onEdit && <>
      <button type="button" className={small} onClick={onEdit} aria-label={`Edit step ${position}`} title="Edit"><Pencil className="size-4.5" aria-hidden="true" /></button>
      <button type="button" className={small} onClick={() => setSteps(removeStep(steps, step.id))} aria-label={`Delete step ${position}`} title="Delete"><X className="size-5" aria-hidden="true" /></button>
      </>}
    </div>
  );
}
