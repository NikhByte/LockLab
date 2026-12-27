import { beforeEach, expect, test } from 'vitest';
import { mineOf } from '../lib/compile.ts';
import type { Mine } from '../lib/mine.ts';
import { blank, templates } from '../lib/templates.ts';
import { useLabStore } from './useLabStore.ts';
import { usePlayground } from './usePlayground.ts';

const pg = () => usePlayground.getState();
const lab = () => useLabStore.getState();
const seat = templates[0]!.make;
const rename = (name: string): Mine => ({ ...pg().draft!, name });

beforeEach(() => {
  pg().leave();
  usePlayground.setState({ saved: [], draft: null, earlier: [], removed: null, isGuest: false, tab: 'make' });
  lab().load('phantom');
});

test('starting from a template saves it and shows it', () => {
  pg().enter();
  expect(pg().draft).toBeNull();   // nothing saved yet, so pick a start
  pg().start(seat);
  expect(pg().saved).toHaveLength(1);
  expect(lab().scenario.title).toBe('The last seat');
  expect(mineOf(lab().scenario)).toEqual(pg().draft);
});

test('leaving goes back to the story you came from, coming back opens your scenario again', () => {
  pg().enter();
  pg().start(seat);
  pg().leave();
  expect(lab().scenario.id).toBe('phantom');
  pg().enter();
  expect(lab().scenario.title).toBe('The last seat');
});

test('changes show right away, keep the protection, and can be undone', () => {
  pg().start(seat);
  lab().setLevel('SERIALIZABLE');
  pg().change(rename('Cinema'));
  expect([lab().scenario.title, lab().level, pg().saved[0]!.name]).toEqual(['Cinema', 'SERIALIZABLE', 'Cinema']);
  pg().undo();
  expect(lab().scenario.title).toBe('The last seat');
  pg().undo();   // nothing left
  expect(pg().saved).toHaveLength(1);
});

test('a half-finished scenario still has a picture', () => {
  pg().start({ ...blank, people: blank.people.map((p) => ({ ...p, name: '' })) });
  expect(lab().history.length).toBeGreaterThan(1);
});

test('deleting can be taken back', () => {
  pg().start(seat);
  pg().start({ ...seat, name: 'Second' });
  pg().remove();
  expect([pg().saved.length, lab().scenario.title, pg().removed?.name]).toEqual([1, 'The last seat', 'Second']);
  pg().bringBack();
  expect([pg().saved.length, lab().scenario.title]).toEqual([2, 'Second']);
});

test('a scenario from a link is a guest until you keep or change it', () => {
  const mine: Mine = { id: 'theirs', ...seat };
  pg().visit(mine, 'REPEATABLE_READ', lab().steps);
  expect([pg().isGuest, pg().saved.length, lab().level]).toEqual([true, 0, 'REPEATABLE_READ']);
  pg().change(rename('Mine now'));
  expect([pg().isGuest, pg().saved.length]).toEqual([false, 1]);
  expect(pg().draft!.id).not.toBe('theirs');
});

test('a copy is separate from the original', () => {
  pg().start(seat);
  pg().copy();
  pg().change(rename('Changed'));
  expect(pg().saved.map((m) => m.name)).toEqual(['The last seat', 'Changed']);
});
