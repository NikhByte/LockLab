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
  bound: 'atLeast' | 'atMost';
  atLeast: string;     // the number itself, whichever way it is compared
};

export function opToForm(op: Op): OpForm {
  const form: OpForm = {
    kind: op.kind, key: '', prefix: '', as: '', min: '', by: '', valueFrom: '', value: '0', guardNote: '', bound: 'atLeast', atLeast: '1',
  };
  if ('key' in op) form.key = op.key;
  if ('as' in op) form.as = op.as ?? '';
  if ('min' in op) form.min = op.min === undefined ? '' : String(op.min);
  if (op.kind === 'RANGE_READ') form.prefix = op.prefix;
  if (op.kind === 'INCREMENT') form.by = String(op.by);
  if (op.kind === 'WRITE') {
    form.valueFrom = typeof op.value === 'number' ? '' : op.value.note;
    form.value = String(typeof op.value === 'number' ? op.value : op.value.plus);
  }
  if ('onlyIf' in op && op.onlyIf) { form.guardNote = op.onlyIf.note; form.bound = op.onlyIf.atMost === undefined ? 'atLeast' : 'atMost'; form.atLeast = String(op.onlyIf.atMost ?? op.onlyIf.atLeast); }
  return form;
}

const num = (text: string) => (text.trim() === '' ? NaN : Number(text));

function build(f: OpForm): unknown {
  const as = f.as.trim(), key = f.key.trim();
  const guard = f.guardNote && { onlyIf: { note: f.guardNote, [f.bound]: num(f.atLeast) } };
  switch (f.kind) {
    case 'READ': case 'READ_FOR_UPDATE': return { kind: f.kind, key, as };
    case 'RANGE_READ': return { kind: f.kind, prefix: f.prefix.trim(), min: num(f.min), as };
    case 'INCREMENT': return {
      kind: f.kind, key, by: num(f.by), ...(f.min.trim() && { min: num(f.min) }), ...(as && { as }), ...guard,
    };
    case 'WRITE': return {
      kind: f.kind, key,
      value: f.valueFrom ? { note: f.valueFrom, plus: num(f.value) } : num(f.value),
      ...guard,
    };
    default: return { kind: f.kind };
  }
}

type Field = keyof OpForm;
export type Problem = { error: string; fields: Field[] };

function whatIsWrong(f: OpForm): Problem {
  const names: Field[] = f.kind === 'RANGE_READ' ? ['prefix', 'as']
    : f.kind === 'READ' || f.kind === 'READ_FOR_UPDATE' ? ['key', 'as'] : ['key'];
  const guard: Field[] = f.guardNote ? ['atLeast'] : [];
  const numbers: Field[] = f.kind === 'RANGE_READ' ? ['min']
    : f.kind === 'WRITE' ? ['value', ...guard]
      : f.kind === 'INCREMENT' ? ['by', ...(f.min.trim() ? ['min' as const] : []), ...guard] : [];

  const empty = names.filter((n) => !f[n].trim());
  if (empty.length > 0) return { error: 'Fill in every name.', fields: empty };
  const notNumbers = numbers.filter((n) => !isNumber(num(f[n])));
  if (notNumbers.length > 0) return { error: 'Use whole numbers up to a billion.', fields: notNumbers };

  const all: Field[] = f.kind === 'INCREMENT' && f.as.trim() ? [...names, 'as'] : names;
  return { error: 'Names start with a letter and use only letters, digits, _ - and :', fields: all.filter((n) => !isName(f[n].trim())) };
}

export function formToOp(f: OpForm): { op: Op; problem?: undefined } | { op?: undefined; problem: Problem } {
  const op = parseOp(build(f));
  return op ? { op } : { problem: whatIsWrong(f) };
}
