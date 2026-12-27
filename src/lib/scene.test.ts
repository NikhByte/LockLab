import { expect, test } from 'vitest';
import { createState, runAll } from '../engine/scheduler.ts';
import { deadlock, lostUpdate, phantom, type Scenario } from '../engine/scenarios.ts';
import type { Level } from '../engine/types.ts';
import { sceneOf } from './scene.ts';

function at(sc: Scenario, level: Level, n: number) {
  const film = runAll(createState(sc.rows, sc.steps, level));
  return sceneOf(sc, sc.steps, film[n]!, film[n - 1]);
}
const busy = (scene: ReturnType<typeof at>) => scene.wires.filter((w) => w.kind !== 'idle');

test('at the start every line is idle and nobody has done anything', () => {
  const scene = at(lostUpdate, 'READ_COMMITTED', 0);
  expect(busy(scene)).toEqual([]);
  expect(scene.actors.map((a) => a.status)).toEqual(['Not started', 'Not started']);
  expect(scene.blocks[0]!.cells[0]).toMatchObject({ value: '₹5,000', draft: null, lockedBy: [] });
});

test('looking brings the value over, and the actor remembers it', () => {
  const scene = at(lostUpdate, 'READ_COMMITTED', 3);
  expect(busy(scene)).toEqual([{ tx: 'T1', to: 'balance', kind: 'look', label: '₹5,000' }]);
  expect(scene.actors[0]).toMatchObject({ notes: ['Saw ₹5,000'], isActing: true });
});

test('a change shows as a draft next to the real value, with a lock', () => {
  const scene = at(lostUpdate, 'READ_COMMITTED', 5);
  expect(scene.blocks[0]!.cells[0]).toMatchObject({ value: '₹5,000', draft: { by: 'T1', value: '₹0' }, lockedBy: ['T1'] });
  expect(busy(scene)).toEqual([{ tx: 'T1', to: 'balance', kind: 'change', label: '₹0' }]);
});

test('finishing makes it real', () => {
  const scene = at(lostUpdate, 'READ_COMMITTED', 7);
  expect(scene.blocks[0]!.cells[0]).toMatchObject({ value: '₹0', draft: null, lockedBy: [], justChanged: true });
  expect(busy(scene).map((w) => w.kind)).toEqual(['final', 'final']);
});

test('a deadlock shows the whole loop, even though it is already broken', () => {
  const scene = at(deadlock, 'READ_COMMITTED', 6);
  expect(scene.wires.map((w) => w.kind)).toEqual(['stuck', 'stuck', 'stuck', 'stuck']);
  expect(scene.wires.filter((w) => w.label === 'Waiting')).toHaveLength(2);
  expect(scene.actors.map((a) => a.mood)).toEqual(['stuck', 'cancelled']);
  expect(scene.blocks.map((b) => b.cells[0]!.lockedBy)).toEqual([['T1'], ['T2']]);
});

test('waiting is drawn between the right two, and says for whom', () => {
  const scene = at(deadlock, 'READ_COMMITTED', 5);
  expect(scene.actors[0]).toMatchObject({ mood: 'waiting', status: 'Waiting for Transfer 2' });
  expect(scene.wires).toContainEqual({ tx: 'T1', to: 'accounts:B', kind: 'wait', label: 'Waiting' });
});

test('looking at a whole list points at the list', () => {
  const scene = at(phantom, 'SERIALIZABLE', 2);
  expect(busy(scene)).toEqual([{ tx: 'T1', to: 'orders:', kind: 'look', label: '2' }]);
  expect(scene.blocks[0]!.readBy).toEqual(['T1']);
});
