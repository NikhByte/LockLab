import type { Step } from '../engine/types.ts';
import { moveStep, removeStep } from '../lib/editSteps.ts';
import { useLabStore } from '../store/useLabStore.ts';
import { Icon } from './Icon.tsx';

const small = 'grid size-8 place-items-center rounded-md hover:bg-sunken';

export function StepActions({ step, position, total, onEdit }: { step: Step; position: number; total: number; onEdit: () => void }) {
  const steps = useLabStore((s) => s.steps);
  const setSteps = useLabStore((s) => s.setSteps);

  const move = (by: -1 | 1) => {
    setSteps(moveStep(steps, step.id, by));
    // the card just moved, so bring keyboard focus along with it
    requestAnimationFrame(() => document.getElementById(`move-${step.id}-${by}`)?.focus());
  };

  return (
    <div className="mt-1 -ml-2 flex text-muted">
      <button type="button" id={`move-${step.id}--1`} className={small} disabled={position === 1} onClick={() => move(-1)} aria-label={`Move step ${position} earlier`} title="Move earlier"><Icon name="up" /></button>
      <button type="button" id={`move-${step.id}-1`} className={small} disabled={position === total} onClick={() => move(1)} aria-label={`Move step ${position} later`} title="Move later"><Icon name="down" /></button>
      <button type="button" className={small} onClick={onEdit} aria-label={`Edit step ${position}`} title="Edit"><Icon name="edit" /></button>
      <button type="button" className={small} onClick={() => setSteps(removeStep(steps, step.id))} aria-label={`Delete step ${position}`} title="Delete"><Icon name="remove" /></button>
    </div>
  );
}
