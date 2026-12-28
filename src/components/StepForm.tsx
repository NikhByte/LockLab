import { useId, useRef, useState } from 'react';
import type { Op, Step } from '../engine/types.ts';
import { formToOp, KINDS, opToForm, type Kind, type OpForm, type Problem } from '../lib/opForm.ts';

type Props = {
  step: Step;
  rowNames: string[];     // suggestions only, any name works
  groups: string[];       // 'orders:' and friends
  savedNames: string[];   // what this transaction has saved so far
  onSave: (op: Op) => void;
  onCancel: () => void;
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0 text-sm">
      <span className="mb-0.5 block text-muted">{label}</span>
      {children}
    </label>
  );
}

export function StepForm({ step, rowNames, groups, savedNames, onSave, onCancel }: Props) {
  const [form, setForm] = useState<OpForm>(() => ({ ...opToForm(step.op) }));
  const [problem, setProblem] = useState<Problem | null>(null);
  const formBox = useRef<HTMLFormElement>(null);
  const listId = useId();

  const set = (change: Partial<OpForm>) => { setForm((f) => ({ ...f, ...change })); setProblem(null); };
  const wrong = (field: keyof OpForm) => (problem?.fields.includes(field)
    ? { name: field, 'aria-invalid': true, 'aria-describedby': `${listId}-error` } : { name: field });
  const text = (field: keyof OpForm, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input {...wrong(field)} className="field font-mono" value={form[field]} onChange={(e) => set({ [field]: e.target.value })} autoComplete="off" spellCheck={false} {...extra} />
  );
  const number = (field: keyof OpForm, extra = {}) => text(field, { inputMode: 'numeric', ...extra });
  const row = <Field label="Row">{text('key', { list: listId })}</Field>;
  const names = (current: string) => [...new Set([...savedNames, ...(current ? [current] : [])])];

  const runIt = <>
    <Field label="Run it">
      <select className="field" value={form.guardNote} onChange={(e) => set({ guardNote: e.target.value })}>
        <option value="">always</option>
        {names(form.guardNote).map((n) => <option key={n} value={n}>only if {n} is</option>)}
      </select>
    </Field>
    {form.guardNote && <>
      <Field label="Compared">
        <select className="field" value={form.bound} onChange={(e) => set({ bound: e.target.value as OpForm['bound'] })}>
          <option value="atLeast">at least</option>
          <option value="atMost">at most</option>
        </select>
      </Field>
      <Field label="This much">{number('atLeast')}</Field>
    </>}
  </>;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = formToOp(form);
    if (result.op) onSave(result.op);
    else {
      setProblem(result.problem);
      formBox.current?.querySelector<HTMLElement>(`[name="${result.problem.fields[0]}"]`)?.focus();
    }
  };

  return (
    <form ref={formBox} onSubmit={submit} data-tx={step.tx} aria-label={`Edit a step of ${step.tx}`} className="rounded-lg border border-hue bg-surface p-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="col-span-2">
          <Field label="What it does">
            <select className="field" value={form.kind} onChange={(e) => set({ kind: e.target.value as Kind })}>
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
            <select {...wrong('prefix')} className="field" value={form.prefix} onChange={(e) => set({ prefix: e.target.value })}>
              {[...new Set(['', form.prefix, ...groups])].map((g) => <option key={g} value={g}>{g || 'Pick one'}</option>)}
            </select>
          </Field>
          <Field label="With a value of at least">{number('min')}</Field>
          <Field label="Save the count as">{text('as')}</Field>
        </>}

        {form.kind === 'WRITE' && <>
          <div className="col-span-2">{row}</div>
          <Field label="New value">
            <select className="field" value={form.valueFrom} onChange={(e) => set({ valueFrom: e.target.value })}>
              <option value="">a number</option>
              {names(form.valueFrom).map((n) => <option key={n} value={n}>{n} plus</option>)}
            </select>
          </Field>
          <Field label={form.valueFrom ? 'Add (or -subtract)' : 'Number'}>{number('value')}</Field>
          {runIt}
        </>}

        {form.kind === 'INCREMENT' && <>
          {row}
          <Field label="Add (or -subtract)">{number('by')}</Field>
          <Field label="Only if at least">{number('min', { placeholder: 'any value' })}</Field>
          <Field label="Save rows changed as">{text('as', { placeholder: 'optional' })}</Field>
          {runIt}
        </>}
      </div>

      <datalist id={listId}>{rowNames.map((n) => <option key={n} value={n} />)}</datalist>
      {problem && <p id={`${listId}-error`} role="alert" className="mt-2 text-sm font-medium text-bad">{problem.error}</p>}
      <div className="mt-3 flex gap-2">
        <button type="submit" className="btn btn-line">Save step</button>
        <button type="button" onClick={onCancel} className="btn btn-bare">Cancel</button>
      </div>
    </form>
  );
}
