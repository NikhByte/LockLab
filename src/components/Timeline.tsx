import { useEffect, useRef, useState } from 'react';
import { waitForEdges } from '../engine/deadlock.ts';
import type { EngineState, Op, TxId } from '../engine/types.ts';
import { addStep, addTransaction, replaceOp } from '../lib/editSteps.ts';
import { MAX_STEPS } from '../lib/parseStep.ts';
import { stepStatuses } from '../lib/progress.ts';
import { toSql } from '../lib/sql.ts';
import { TX_IDS } from '../lib/words.ts';
import { useLabStore, useNow } from '../store/useLabStore.ts';
import { Icon } from './Icon.tsx';
import { StepActions } from './StepActions.tsx';
import { StepCard } from './StepCard.tsx';
import { StepForm } from './StepForm.tsx';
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
  const setSteps = useLabStore((s) => s.setSteps);
  const undo = useLabStore((s) => s.undo);
  const canUndo = useLabStore((s) => s.earlier.length > 0);
  const scenario = useLabStore((s) => s.scenario);
  const view = useLabStore((s) => s.view);
  const now = useNow();
  const [editing, setEditing] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);

  const section = useRef<HTMLElement>(null);

  const lanes = TX_IDS.filter((id) => steps.some((s) => s.tx === id));
  const missing = TX_IDS.filter((id) => !lanes.includes(id));
  const statuses = stepStatuses(now, steps);
  const edges = waitForEdges(now);
  const waitsFor = (id: TxId) => edges.filter((e) => e.from === id).map((e) => e.to);
  const currentId = now.events.at(-1)?.stepId;
  const columns = { '--lanes': Math.max(1, lanes.length) } as React.CSSProperties;

  // Follow the current step, but only while the timeline is on screen, so nobody gets
  // pulled away from the panel they are reading.
  useEffect(() => {
    const box = section.current?.getBoundingClientRect();
    if (!box || box.bottom < 0 || box.top > innerHeight) return;
    section.current?.querySelector('[aria-current="step"]')?.scrollIntoView({ block: 'nearest' });
  }, [currentId]);

  const changed = steps !== scenario.steps;
  const tucked = !editing && !changed && !canUndo;   // on small screens the edit button moves up beside the lanes
  const full = steps.length >= MAX_STEPS;

  const ops = steps.map((s) => s.op);
  const rowNames = [...new Set([...Object.keys(scenario.rows), ...ops.flatMap((op) => ('key' in op ? [op.key] : []))])];
  const groups = Object.keys(scenario.tables).filter((k) => k.endsWith(':'));
  const savedNames = (tx: TxId) => [...new Set(steps.filter((s) => s.tx === tx).flatMap((s) => ('as' in s.op && s.op.as ? [s.op.as] : [])))];

  const add = (tx: TxId) => {
    const op: Op = { kind: 'READ', key: rowNames[0] ?? 'row', as: 'value' };
    const next = addStep(steps, tx, op);
    setSteps(next);
    setOpenId(Math.max(...next.map((s) => s.id)));   // open the new one right away
  };

  return (
    <section ref={section} aria-label="Timeline" style={columns} className="relative" data-editing={editing && view === 'steps' ? '' : undefined}>
      <div className={`mb-3 flex flex-wrap items-center justify-end gap-1 ${tucked ? 'max-lg:absolute max-lg:-top-1 max-lg:right-0' : ''}`}>
        <h2 className="mr-auto text-lg font-semibold max-lg:sr-only">Steps</h2>
        {canUndo && (
          <button type="button" className="btn btn-bare" onClick={() => { undo(); setOpenId(null); }}><Icon name="undo" /> Undo</button>
        )}
        {changed && (
          <button type="button" className="btn btn-bare" onClick={() => { setSteps(scenario.steps); setOpenId(null); }}>Back to the original</button>
        )}
        <button type="button" className="btn btn-bare" aria-pressed={editing} onClick={() => { setEditing(!editing); setOpenId(null); }}>
          {!editing && <Icon name="edit" />} {editing ? 'Done editing' : <span className={tucked ? 'max-lg:sr-only' : ''}>Edit steps</span>}
        </button>
      </div>
      <div className={`mb-2 grid grid-cols-[repeat(var(--lanes),minmax(0,1fr))] gap-3 lg:pl-9 ${tucked ? 'max-lg:pr-12' : ''}`}>
        {lanes.map((id) => <LaneHeader key={id} id={id} now={now} waitsFor={waitsFor(id)} />)}
      </div>
      <ol className="flex flex-col gap-1.5">
        {steps.map((step, i) => (
          <li key={step.id} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-3 lg:grid-cols-[1.5rem_repeat(var(--lanes),minmax(0,1fr))]">
            <span className="pt-2.5 text-right font-mono text-xs text-muted">{i + 1}</span>
            <div style={{ '--col': lanes.indexOf(step.tx) + 2 } as React.CSSProperties} className="min-w-0 lg:col-start-(--col)">
              {editing && openId === step.id ? (
                <StepForm
                  step={step} rowNames={rowNames} groups={groups} savedNames={savedNames(step.tx)}
                  onSave={(op) => { setSteps(replaceOp(steps, step.id, op)); setOpenId(null); }}
                  onCancel={() => setOpenId(null)}
                />
              ) : (
                <StepCard
                  step={step}
                  line={toSql(step.op, scenario)}
                  status={statuses.get(step.id)!}
                  isCurrent={step.id === currentId}
                  waitsFor={waitsFor(step.tx)}
                  flags={now.events.filter((e) => e.stepId === step.id).flatMap((e) => e.anomalies)}
                  actions={editing && <StepActions step={step} position={i + 1} total={steps.length} onEdit={() => setOpenId(step.id)} />}
                />
              )}
            </div>
          </li>
        ))}
      </ol>
      {steps.length === 0 && <p className="text-sm text-muted">No steps yet.</p>}
      {editing && (
        <div className="mt-3 flex flex-wrap items-center gap-1 lg:pl-9">
          {lanes.map((id) => (
            <button key={id} type="button" className="btn btn-bare" disabled={full} onClick={() => add(id)}><Icon name="add" /> Step for {id}</button>
          ))}
          {missing.slice(0, 1).map((id) => (
            <button key={id} type="button" className="btn btn-bare" disabled={full} onClick={() => setSteps(addTransaction(steps, id))}><Icon name="add" /> Transaction {id}</button>
          ))}
          {full && <span className="text-xs text-muted">That's the limit of {MAX_STEPS} steps.</span>}
        </div>
      )}
    </section>
  );
}
