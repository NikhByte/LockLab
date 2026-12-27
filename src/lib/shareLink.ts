import LZString from 'lz-string';
import { LEVEL_ORDER } from '../engine/challenges.ts';
import { scenarios } from '../engine/scenarios.ts';
import type { Level, Step } from '../engine/types.ts';
import { parseSteps } from './parseStep.ts';

// Everything lives after the #, which browsers never send to a server.
export type Shared = { id: string; level: Level; steps: Step[] };

const PREFIX = '#lab=';
const MAX_LENGTH = 20_000;

export function toHash({ id, level, steps }: Shared): string {
  return PREFIX + LZString.compressToEncodedURIComponent(JSON.stringify({ v: 1, id, level, steps }));
}

// 'none' = no lab in this link, 'broken' = there was one but we can't trust it
export function fromHash(hash: string): Shared | 'none' | 'broken' {
  if (!hash.startsWith(PREFIX)) return 'none';
  if (hash.length > MAX_LENGTH) return 'broken';
  try {
    const x = JSON.parse(LZString.decompressFromEncodedURIComponent(hash.slice(PREFIX.length)) || 'null');
    const steps = parseSteps(x?.steps);
    const known = scenarios.some((s) => s.id === x?.id);
    if (x?.v !== 1 || !known || !LEVEL_ORDER.includes(x.level) || !steps) return 'broken';
    return { id: x.id, level: x.level, steps };
  } catch {
    return 'broken';
  }
}
