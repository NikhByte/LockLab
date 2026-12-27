import LZString from 'lz-string';
import { LEVEL_ORDER } from '../engine/challenges.ts';
import { scenarios } from '../engine/scenarios.ts';
import type { Level, Step } from '../engine/types.ts';
import { parseMine, problemsIn, type Mine } from './mine.ts';
import { parseSteps } from './parseStep.ts';

// Everything lives after the #, which browsers never send to a server.
// A link holds either one of the stories (id) or a whole scenario somebody made (mine).
export type Shared = { level: Level; steps: Step[] } & ({ id: string; mine?: undefined } | { id?: undefined; mine: Mine });

const PREFIX = '#lab=';
const MAX_LENGTH = 20_000;

export function toHash({ id, mine, level, steps }: Shared): string {
  const what = mine ? { v: 2, mine } : { v: 1, id };
  return PREFIX + LZString.compressToEncodedURIComponent(JSON.stringify({ ...what, level, steps }));
}

// 'none' = no lab in this link, 'broken' = there was one but we can't trust it
export function fromHash(hash: string): Shared | 'none' | 'broken' {
  if (!hash.startsWith(PREFIX)) return 'none';
  if (hash.length > MAX_LENGTH) return 'broken';
  try {
    const x = JSON.parse(LZString.decompressFromEncodedURIComponent(hash.slice(PREFIX.length)) || 'null');
    const steps = parseSteps(x?.steps), level: Level = x?.level;
    if (!steps || !LEVEL_ORDER.includes(level)) return 'broken';
    if (x.v === 1) return scenarios.some((s) => s.id === x.id) ? { id: x.id, level, steps } : 'broken';
    const mine = x.v === 2 ? parseMine(x.mine) : null;
    return mine && problemsIn(mine).length === 0 ? { mine, level, steps } : 'broken';
  } catch {
    return 'broken';
  }
}
