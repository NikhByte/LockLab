import { beforeEach, expect, test } from 'vitest';
import { committedRows } from '../engine/mvcc.ts';
import { useLabStore } from './useLabStore.ts';

const lab = () => useLabStore.getState();
const now = () => lab().history[lab().cursor]!;
const end = () => lab().goTo(Infinity);

beforeEach(() => lab().load('lost-update'));

test('forward ten and back five is the same as forward five', () => {
  for (let i = 0; i < 5; i++) lab().forward();
  const five = now();
  for (let i = 0; i < 5; i++) lab().forward();
  for (let i = 0; i < 5; i++) lab().back();
  expect(now()).toEqual(five);
});

test('the cursor stops at both ends', () => {
  lab().back();
  expect(lab().cursor).toBe(0);
  end();
  const last = lab().cursor;
  lab().forward();
  expect(lab().cursor).toBe(last);
});

test('changing the level at the end shows the new ending', () => {
  end();
  expect(lab().scenario.invariant.check(committedRows(now()))).toBe(false);
  lab().setLevel('REPEATABLE_READ');
  expect(lab().cursor).toBe(lab().history.length - 1);
  expect(lab().scenario.invariant.check(committedRows(now()))).toBe(true);
});

test('changing the level midway starts over', () => {
  lab().forward();
  lab().setLevel('SERIALIZABLE');
  expect(lab().cursor).toBe(0);
});

test('play runs to the end, stops, and starts over when pressed again', () => {
  lab().togglePlay();
  for (let i = 0; i < 50; i++) lab().tick();
  expect(lab().cursor).toBe(lab().history.length - 1);
  expect(lab().playing).toBe(false);
  lab().togglePlay();
  expect(lab().cursor).toBe(0);
});

test('an unknown scenario falls back to the first one', () => {
  lab().load('nope');
  expect(lab().scenario.id).toBe('lost-update');
});

test('a solved challenge is remembered once', () => {
  lab().markSolved('lost-update:level');
  lab().markSolved('lost-update:level');
  expect(lab().solved.filter((k) => k === 'lost-update:level')).toHaveLength(1);
});

test('undo steps back through edits, and a new scenario starts clean', () => {
  lab().load('lost-update');
  const original = lab().steps;
  lab().setSteps(original.slice(1));
  lab().setSteps(original.slice(2));
  lab().undo();
  expect(lab().steps).toHaveLength(original.length - 1);
  lab().undo();
  expect(lab().steps).toBe(original);
  lab().undo();   // nothing left, nothing happens
  expect(lab().steps).toBe(original);

  lab().setSteps(original.slice(1));
  lab().load('deadlock');
  expect(lab().earlier).toEqual([]);
});
