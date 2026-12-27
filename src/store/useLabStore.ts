import { create } from 'zustand';
import { createState, runAll } from '../engine/scheduler.ts';
import { scenarios, type Scenario } from '../engine/scenarios.ts';
import type { EngineState, Level, Step } from '../engine/types.ts';
import type { View } from '../lib/showView.ts';
import { readSolved, writeSolved } from '../lib/solved.ts';

type LabStore = {
  scenario: Scenario;
  steps: Step[];            // starts as scenario.steps, the user can change it
  earlier: Step[][];        // what undo goes back to, newest last
  level: Level;
  history: EngineState[];   // every state from start to finish, already computed
  cursor: number;           // the one on screen
  playing: boolean;
  view: View;               // which part small screens show
  solved: string[];         // 'lost-update:level', 'lost-update:steps', ...
  load: (id: string, level?: Level, steps?: Step[]) => void;
  setLevel: (level: Level) => void;
  setSteps: (steps: Step[]) => void;
  undo: () => void;
  forward: () => void;
  back: () => void;
  goTo: (cursor: number) => void;
  reset: () => void;
  togglePlay: () => void;
  tick: () => void;
  markSolved: (key: string) => void;
  setView: (view: View) => void;
};

const film = (scenario: Scenario, steps: Step[], level: Level) => ({
  scenario, steps, level, playing: false,
  history: runAll(createState(scenario.rows, steps, level)),
});

const first = scenarios[0]!;

export const useLabStore = create<LabStore>()((set, get) => {
  const last = () => get().history.length - 1;
  const goTo = (n: number) => set({ cursor: Math.max(0, Math.min(n, last())), playing: false });

  return {
    ...film(first, first.steps, first.startLevel),
    cursor: 0,
    earlier: [],
    view: 'steps',
    solved: readSolved(),

    load: (id, level, steps) => {
      const sc = scenarios.find((s) => s.id === id) ?? first;
      set({ ...film(sc, steps ?? sc.steps, level ?? sc.startLevel), cursor: 0, earlier: [] });
    },
    setLevel: (level) => {
      // At the end? Stay at the end, so flipping the level shows the new ending right away.
      const wasAtEnd = get().cursor > 0 && get().cursor === last();
      const next = film(get().scenario, get().steps, level);
      set({ ...next, cursor: wasAtEnd ? next.history.length - 1 : 0 });
    },
    setSteps: (steps) => {
      if (steps === get().steps) return;
      set({ ...film(get().scenario, steps, get().level), cursor: 0, earlier: [...get().earlier, get().steps] });
    },
    undo: () => {
      const before = get().earlier.at(-1);
      if (before) set({ ...film(get().scenario, before, get().level), cursor: 0, earlier: get().earlier.slice(0, -1) });
    },

    forward: () => goTo(get().cursor + 1),
    back: () => goTo(get().cursor - 1),
    goTo,
    reset: () => goTo(0),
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
    setView: (view) => set({ view }),
  };
});

export const useNow = (): EngineState => useLabStore((s) => s.history[s.cursor]!);
