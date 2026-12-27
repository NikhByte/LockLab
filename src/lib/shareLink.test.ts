import LZString from 'lz-string';
import { expect, test } from 'vitest';
import { scenarios } from '../engine/scenarios.ts';
import { fromHash, toHash } from './shareLink.ts';

const pack = (x: unknown) => '#lab=' + LZString.compressToEncodedURIComponent(JSON.stringify(x));
const good = { v: 1, id: 'deadlock', level: 'SERIALIZABLE', steps: [] };

test('every scenario survives the round trip', () => {
  for (const { id, steps, startLevel: level } of scenarios) expect(fromHash(toHash({ id, level, steps }))).toEqual({ id, level, steps });
});

test('links stay short enough to paste anywhere', () => {
  for (const { id, steps, startLevel: level } of scenarios) expect(toHash({ id, level, steps }).length < 1000).toBe(true);
});

test('a page without a lab in the link is not an error', () => {
  expect(fromHash('')).toBe('none');
  expect(fromHash('#fix')).toBe('none');
});

test.each([
  ['cut in half', toHash({ id: 'lost-update', level: 'READ_COMMITTED', steps: scenarios[3]!.steps }).slice(0, 60)],
  ['nonsense', '#lab=%%%not-a-lab'],
  ['empty', '#lab='],
  ['huge', '#lab=' + 'A'.repeat(50_000)],
  ['wrong version', pack({ ...good, v: 2 })],
  ['unknown scenario', pack({ ...good, id: 'nope' })],
  ['unknown level', pack({ ...good, level: 'YOLO' })],
  ['bad steps', pack({ ...good, steps: [{ tx: 'T1', op: { kind: 'READ' } }] })],
  ['not even an object', pack(null)],
])('a broken link is spotted: %s', (_, hash) => {
  expect(fromHash(hash)).toBe('broken');
});
