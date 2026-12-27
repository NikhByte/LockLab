import { useId, useState } from 'react';
import type { Op, Step } from '../engine/types.ts';
import { formToOp, KINDS, opToForm, type Kind, type OpForm } from '../lib/opForm.ts';

type Props = {
  step: Step;
  rowNames: string[];     // suggestions only, any name works
  groups: string[];       // 'orders:' and friends
  savedNames: string[];   // what this transaction has saved so far
  onSave: (op: Op) => void;
  onCancel: () => void;
};

const box = 'h-9 w-full rounded-md border border-line bg-bg px-2 font-mono text-[13px]';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0 text-[13px]">
      <span className="mb-0.5 block text-muted">{label}</span>
      {children}
    </label>
  );
}

export function StepForm({ step, rowNames, groups, savedNames, onSave, onCancel }: Props) {
  const [form, setForm] = useState<OpForm>(() => ({ ...opToForm(step.op) }));
  const [error, setError] = useState('');
  const listId = useId();

  const set = (change: Partial<OpForm>) => { setForm((f) => ({ ...f, ...change })); setError(''); };
  const text = (field: keyof OpForm, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input className={box} value={form[field]} onChange={(e) => set({ [field]: e.target.value })} autoComplete="off" spellCheck={false} {...extra} />
  );
  const number = (field: keyof OpForm, extra = {}) => text(field, { inputMode: 'numeric', ...extra });
  const row = <Field label="Row">{text('key', { list: listId })}</Field>;
  const names = (current: string) => [...new Set([...savedNames, ...(current ? [current] : [])])];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = formToOp(form);
    if (result.op) onSave(result.op);
    else setError(result.error);
  };

  return (
    <form onSubmit={submit} data-tx={step.tx} aria-label={`Edit a step of ${step.tx}`} className="rounded-lg border border-tx bg-surface p-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="col-span-2">
          <Field label="What it does">
            <select className={box} value={form.kind} onChange={(e) => set({ kind: e.target.value as Kind })}>
              {KINDS.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
            </select>
          </Field>
        </div>

        {(form.kind === 'READ' || form.kind === 'READ_FOR_UPDATE') && <>
          {row}
          <Field label="Save it as">{text('as')}</Field>
        </>}

        {form.kind === 'RANGE_READ' && <>
          <Field label="Group">
            <select className={box} value={form.prefix} onChange={(e) => set({ prefix: e.target.value })}>
              {[...new Set(['', form.prefix, ...groups])].map((g) => <option key={g} value={g}>{g || 'Pick one'}</option>)}
            </select>
          </Field>
          <Field label="With a value of at least">{number('min')}</Field>
          <Field label="Save the count as">{text('as')}</Field>
        </>}

        {form.kind === 'WRITE' && <>
          <div className="col-span-2">{row}</div>
          <Field label="New value">
            <select className={box} value={form.valueFrom} onChange={(e) => set({ valueFrom: e.target.value })}>
              <option value="">a number</option>
              {names(form.valueFrom).map((n) => <option key={n} value={n}>{n} plus</option>)}
            </select>
          </Field>
          <Field label={form.valueFrom ? 'Add (or -subtract)' : 'Number'}>{number('value')}</Field>
          <Field label="Run it">
            <select className={box} value={form.guardNote} onChange={(e) => set({ guardNote: e.target.value })}>
              <option value="">always</option>
              {names(form.guardNote).map((n) => <option key={n} value={n}>only if {n} is</option>)}
            </select>
          </Field>
          {form.guardNote && <Field label="At least">{number('atLeast')}</Field>}
        </>}

        {form.kind === 'INCREMENT' && <>
          {row}
          <Field label="Add (or -subtract)">{number('by')}</Field>
          <Field label="Only if at least">{number('min', { placeholder: 'any value' })}</Field>
          <Field label="Save rows changed as">{text('as', { placeholder: 'optional' })}</Field>
        </>}
      </div>

      <datalist id={listId}>{rowNames.map((n) => <option key={n} value={n} />)}</datalist>
      {error && <p role="alert" className="mt-2 text-[13px] text-bad">{error}</p>}
      <div className="mt-3 flex gap-2 text-sm">
        <button type="submit" className="h-8 rounded-md bg-ink px-3 font-medium text-bg hover:opacity-90">Save step</button>
        <button type="button" onClick={onCancel} className="h-8 rounded-md px-3 hover:bg-sunken">Cancel</button>
      </div>
    </form>
  );
}
