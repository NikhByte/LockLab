import { TX_IDS, type Check, type Op, type Step, type TxId } from '../engine/types.ts';

// Steps can come from the edit form or from a link somebody pasted. Neither is trusted:
// build a clean copy from known fields, or return null.

export const MAX_STEPS = 60;
const LIMIT = 1_000_000_000;

type Loose = Record<string, unknown>;
const isObject = (x: unknown): x is Loose => typeof x === 'object' && x !== null && !Array.isArray(x);

export const isName = (x: unknown): x is string =>
  typeof x === 'string' && /^[A-Za-z][\w:-]{0,30}$/.test(x) && !(x in Object.prototype);
export const isNumber = (x: unknown): x is number =>
  typeof x === 'number' && Number.isInteger(x) && Math.abs(x) <= LIMIT;

// The app's own check around a change. undefined = always run, null = there is one but it's broken.
function parseGuard(x: unknown): { onlyIf?: Check } | null {
  if (x === undefined) return {};
  if (!isObject(x) || !isName(x.note)) return null;
  if (isNumber(x.atLeast) && x.atMost === undefined) return { onlyIf: { note: x.note, atLeast: x.atLeast } };
  return isNumber(x.atMost) && x.atLeast === undefined ? { onlyIf: { note: x.note, atMost: x.atMost } } : null;
}

const isTx = (x: unknown): x is TxId => (TX_IDS as readonly unknown[]).includes(x);

export function parseOp(x: unknown): Op | null {
  if (!isObject(x)) return null;
  const { kind, key, as, prefix, min, by, value, onlyIf } = x;
  switch (kind) {
    case 'BEGIN': case 'COMMIT': case 'ROLLBACK':
      return { kind };

    case 'READ': case 'READ_FOR_UPDATE':
      return isName(key) && isName(as) ? { kind, key, as } : null;

    case 'RANGE_READ':
      return isName(prefix) && isNumber(min) && isName(as) ? { kind, prefix, min, as } : null;

    case 'INCREMENT': {
      if (!isName(key) || !isNumber(by)) return null;
      if (min !== undefined && !isNumber(min)) return null;
      if (as !== undefined && !isName(as)) return null;
      const guard = parseGuard(onlyIf);
      return guard && { kind, key, by, ...(min !== undefined && { min }), ...(as !== undefined && { as }), ...guard };
    }

    case 'WRITE': {
      if (!isName(key)) return null;
      const cleanValue = isNumber(value) ? value
        : isObject(value) && isName(value.note) && isNumber(value.plus) ? { note: value.note, plus: value.plus } : null;
      const guard = parseGuard(onlyIf);
      return cleanValue === null || !guard ? null : { kind, key, value: cleanValue, ...guard };
    }

    default:
      return null;
  }
}

// Ids are handed out again here, so a link can't smuggle in duplicates.
export function parseSteps(x: unknown): Step[] | null {
  if (!Array.isArray(x) || x.length > MAX_STEPS) return null;
  const steps: Step[] = [];
  for (const raw of x) {
    const op = isObject(raw) ? parseOp(raw.op) : null;
    const tx = isObject(raw) ? raw.tx : null;
    if (!op || !isTx(tx)) return null;
    steps.push({ id: steps.length + 1, tx, op });
  }
  return steps;
}
