import type { Op } from '../engine/types.ts';
import { isName, isNumber, parseOp } from './parseStep.ts';

export type Kind = Op['kind'];

export const KINDS: { id: Kind; name: string }[] = [
  { id: 'BEGIN', name: 'Begin' },
  { id: 'READ', name: 'Read a row' },
  { id: 'READ_FOR_UPDATE', name: 'Read a row and lock it' },
  { id: 'RANGE_READ', name: 'Count rows' },
  { id: 'WRITE', name: 'Write a row' },
  { id: 'INCREMENT', name: 'Add or subtract in one go' },
  { id: 'COMMIT', name: 'Commit' },
  { id: 'ROLLBACK', name: 'Roll back' },
];

// Everything is text while typing. Fields that don't fit the chosen kind are kept,
// so switching kinds back and forth doesn't lose anything.
export type OpForm = {
  kind: Kind;
  key: string;
  prefix: string;
  as: string;
  min: string;
  by: string;
  valueFrom: string;   // '' = a plain number, otherwise the saved name to start from
  value: string;       // the number itself, or what to add to the saved one
  guardNote: string;   // '' = always run
  atLeast: string;
};

export function opToForm(op: Op): OpForm {
  const form: OpForm = {
    kind: op.kind, key: '', prefix: '', as: '', min: '', by: '', valueFrom: '', value: '0', guardNote: '', atLeast: '1',
  };
  if ('key' in op) form.key = op.key;
  if ('as' in op) form.as = op.as ?? '';
  if ('min' in op) form.min = op.min === undefined ? '' : String(op.min);
  if (op.kind === 'RANGE_READ') form.prefix = op.prefix;
  if (op.kind === 'INCREMENT') form.by = String(op.by);
  if (op.kind === 'WRITE') {
    form.valueFrom = typeof op.value === 'number' ? '' : op.value.note;
    form.value = String(typeof op.value === 'number' ? op.value : op.value.plus);
    if (op.onlyIf) { form.guardNote = op.onlyIf.note; form.atLeast = String(op.onlyIf.atLeast); }
  }
  return form;
}

const num = (text: string) => (text.trim() === '' ? NaN : Number(text));

function build(f: OpForm): unknown {
  const as = f.as.trim(), key = f.key.trim();
  switch (f.kind) {
    case 'READ': case 'READ_FOR_UPDATE': return { kind: f.kind, key, as };
    case 'RANGE_READ': return { kind: f.kind, prefix: f.prefix.trim(), min: num(f.min), as };
    case 'INCREMENT': return {
      kind: f.kind, key, by: num(f.by), ...(f.min.trim() && { min: num(f.min) }), ...(as && { as }),
    };
    case 'WRITE': return {
      kind: f.kind, key,
      value: f.valueFrom ? { note: f.valueFrom, plus: num(f.value) } : num(f.value),
      ...(f.guardNote && { onlyIf: { note: f.guardNote, atLeast: num(f.atLeast) } }),
    };
    default: return { kind: f.kind };
  }
}

function whatIsWrong(f: OpForm): string {
  const names = { READ: [f.key, f.as], READ_FOR_UPDATE: [f.key, f.as], RANGE_READ: [f.prefix, f.as], WRITE: [f.key], INCREMENT: [f.key] };
  if ((names[f.kind as keyof typeof names] ?? []).some((n) => !n.trim())) return 'Fill in every name.';
  const numbers = { RANGE_READ: [f.min], WRITE: [f.value, ...(f.guardNote ? [f.atLeast] : [])], INCREMENT: [f.by, ...(f.min.trim() ? [f.min] : [])] };
  if ((numbers[f.kind as keyof typeof numbers] ?? []).some((n) => !isNumber(num(n)))) return 'Use whole numbers up to a billion.';
  return isName(f.key.trim()) || f.kind === 'RANGE_READ'
    ? 'Names start with a letter and use only letters, digits, _ - and :'
    : 'Row names start with a letter and use only letters, digits, _ - and :';
}

export function formToOp(f: OpForm): { op: Op; error?: undefined } | { op?: undefined; error: string } {
  const op = parseOp(build(f));
  return op ? { op } : { error: whatIsWrong(f) };
}
