import { create } from 'zustand';
import { createState, runAll } from '../engine/scheduler.ts';
import { scenarios, type Scenario } from '../engine/scenarios.ts';
import type { Db, EngineState, Level, Step } from '../engine/types.ts';
import { sameSteps } from '../lib/editSteps.ts';
import { readSolved, writeSolved } from '../lib/solved.ts';

type LabStore = {
  scenario: Scenario;
  steps: Step[];            // starts as scenario.steps, the user can change it
  earlier: Step[][];        // what undo goes back to, newest last
  level: Level;
  db: Db;                   // whose rules apply. Stays the same from story to story
  history: EngineState[];   // every state from start to finish, already computed
  cursor: number;           // the one on screen
  playing: boolean;
  solved: string[];         // ids of the stories this browser has fixed
  load: (id: string, level?: Level, steps?: Step[]) => void;
  open: (scenario: Scenario, level?: Level, steps?: Step[]) => void;
  setLevel: (level: Level) => void;
  setDb: (db: Db) => void;
  setSteps: (steps: Step[]) => void;
  undo: () => void;
  forward: () => void;
  back: () => void;
  goTo: (cursor: number) => void;
  reset: () => void;
  play: () => void;         // from the start
  togglePlay: () => void;
  tick: () => void;
  markSolved: (key: string) => void;
};

const film = (scenario: Scenario, steps: Step[], level: Level, db: Db) => ({
  scenario, steps, level, db, playing: false,
  history: runAll(createState(scenario.rows, steps, level, db)),
});

const first = scenarios[0]!;

export const useLabStore = create<LabStore>()((set, get) => {
  const last = () => get().history.length - 1;
  const goTo = (n: number) => set({ cursor: Math.max(0, Math.min(n, last())), playing: false });

  // The same steps under other rules. At the end? Stay at the end, so the new ending shows right away.
  const retake = (level: Level, db: Db) => {
    const wasAtEnd = get().cursor > 0 && get().cursor === last();
    const next = film(get().scenario, get().steps, level, db);
    set({ ...next, cursor: wasAtEnd ? next.history.length - 1 : 0 });
  };

  return {
    ...film(first, first.steps, first.startLevel, 'postgres'),
    cursor: 0,
    earlier: [],
    solved: readSolved(),

    load: (id, level, steps) => get().open(scenarios.find((s) => s.id === id) ?? first, level, steps),
    open: (sc, level = sc.startLevel, steps = sc.steps) => {
      // steps that came through a link are a copy, so spot when nothing was changed
      const chosen = sameSteps(steps, sc.steps) ? sc.steps : steps;
      set({ ...film(sc, chosen, level, get().db), cursor: 0, earlier: [] });
    },
    setLevel: (level) => retake(level, get().db),
    setDb: (db) => retake(get().level, db),
    setSteps: (steps) => {
      if (steps === get().steps) return;
      set({ ...film(get().scenario, steps, get().level, get().db), cursor: 0, earlier: [...get().earlier, get().steps] });
    },
    undo: () => {
      const before = get().earlier.at(-1);
      if (before) set({ ...film(get().scenario, before, get().level, get().db), cursor: 0, earlier: get().earlier.slice(0, -1) });
    },

    forward: () => goTo(get().cursor + 1),
    back: () => goTo(get().cursor - 1),
    goTo,
    reset: () => goTo(0),
    play: () => set({ cursor: 0, playing: last() > 0 }),
    togglePlay: () => set((s) => ({
      playing: !s.playing,
      cursor: !s.playing && s.cursor === last() ? 0 : s.cursor,   // play at the end starts over
    })),
    tick: () => {
      const { playing, cursor } = get();
      if (!playing) return;
      set({ cursor: Math.min(cursor + 1, last()), playing: cursor + 1 < last() });
    },
    markSolved: (key) => {
      if (get().solved.includes(key)) return;
      const solved = [...get().solved, key];
      writeSolved(solved);
      set({ solved });
    },
  };
});

export const useNow = (): EngineState => useLabStore((s) => s.history[s.cursor]!);
