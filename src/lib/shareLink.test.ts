import LZString from 'lz-string';
import { expect, test } from 'vitest';
import { scenarios } from '../engine/scenarios.ts';
import { compile } from './compile.ts';
import { fromHash, toHash } from './shareLink.ts';
import { templates } from './templates.ts';

const pack = (x: unknown) => '#lab=' + LZString.compressToEncodedURIComponent(JSON.stringify(x));
const good = { v: 1, id: 'deadlock', level: 'SERIALIZABLE', steps: [] };

test('every scenario survives the round trip', () => {
  for (const { id, steps, startLevel: level } of scenarios) expect(fromHash(toHash({ id, db: 'postgres', level, steps }))).toEqual({ id, db: 'postgres', level, steps });
});

test('links stay short enough to paste anywhere', () => {
  for (const { id, steps, startLevel: level } of scenarios) expect(toHash({ id, db: 'postgres', level, steps }).length < 1000).toBe(true);
});

test('a scenario somebody made travels whole, and still fits in a link', () => {
  for (const { id, make } of templates) {
    const mine = { id, ...make }, { steps } = compile(mine);
    const hash = toHash({ mine, db: 'mysql', level: 'READ_COMMITTED', steps });
    // step ids are handed out again on the way in
    expect(fromHash(hash)).toEqual({ mine, db: 'mysql', level: 'READ_COMMITTED', steps: steps.map((s, i) => ({ ...s, id: i + 1 })) });
    expect(hash.length < 2000).toBe(true);
  }
});

test('links from before there was a choice of database still open', () => {
  expect(fromHash(pack(good))).toEqual({ id: 'deadlock', db: 'postgres', level: 'SERIALIZABLE', steps: [] });
});

test('a page without a lab in the link is not an error', () => {
  expect(fromHash('')).toBe('none');
  expect(fromHash('#fix')).toBe('none');
});

test.each([
  ['cut in half', toHash({ id: 'lost-update', db: 'postgres', level: 'READ_COMMITTED', steps: scenarios[0]!.steps }).slice(0, 60)],
  ['nonsense', '#lab=%%%not-a-lab'],
  ['empty', '#lab='],
  ['huge', '#lab=' + 'A'.repeat(50_000)],
  ['wrong version', pack({ ...good, v: 3 })],
  ['a made scenario that is missing', pack({ ...good, v: 2 })],
  ['a made scenario that is unfinished', pack({ ...good, v: 2, mine: { id: 'x', ...templates[0]!.make, people: templates[0]!.make.people.map((p) => ({ ...p, actions: [] })) } })],
  ['unknown scenario', pack({ ...good, id: 'nope' })],
  ['unknown database', pack({ ...good, db: 'excel' })],
  ['unknown level', pack({ ...good, level: 'YOLO' })],
  ['bad steps', pack({ ...good, steps: [{ tx: 'T1', op: { kind: 'READ' } }] })],
  ['not even an object', pack(null)],
])('a broken link is spotted: %s', (_, hash) => {
  expect(fromHash(hash)).toBe('broken');
});
