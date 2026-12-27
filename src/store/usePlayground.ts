import { create } from 'zustand';
import type { Level, Step } from '../engine/types.ts';
import { compile } from '../lib/compile.ts';
import type { Mine } from '../lib/mine.ts';
import { MAX_SAVED, readMine, writeMine } from '../lib/savedMine.ts';
import { useLabStore } from './useLabStore.ts';

export type Tab = 'make' | 'fix';

type Playground = {
  isOpen: boolean;          // false = the stories are on screen
  saved: Mine[];
  draft: Mine | null;       // the one being worked on, null = still picking where to start
  isGuest: boolean;         // came from a link and isn't kept yet
  earlier: Mine[];          // what undo goes back to, newest last
  removed: Mine | null;     // the last one deleted, in case that was a mistake
  tab: Tab;

  enter: () => void;
  leave: () => void;
  pick: () => void;
  start: (make: Omit<Mine, 'id'>) => void;
  open: (id: string) => void;
  visit: (mine: Mine, level: Level, steps: Step[]) => void;
  keep: () => void;
  change: (next: Mine) => void;
  undo: () => void;
  copy: () => void;
  remove: () => void;
  bringBack: () => void;
  setTab: (tab: Tab) => void;
};

const newId = () => `mine-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const usePlayground = create<Playground>()((set, get) => {
  const lab = () => useLabStore.getState();
  let lastStory = lab().scenario.id;

  // The picture always shows the draft, even a half-finished one.
  const show = (mine: Mine, level?: Level, steps?: Step[]) => lab().open(compile(mine), level, steps);
  const save = (saved: Mine[]) => { writeMine(saved); return saved; };
  const edit = (next: Mine, earlier: Mine[]) => {
    const { saved, isGuest } = get();
    // changing somebody else's scenario makes it yours
    const mine = isGuest ? { ...next, id: newId() } : next;
    const list = saved.some((m) => m.id === mine.id) ? saved.map((m) => (m.id === mine.id ? mine : m)) : [...saved, mine];
    set({ draft: mine, isGuest: false, earlier, saved: save(list.slice(-MAX_SAVED)) });
    show(mine, lab().level);
  };
  const put = (mine: Mine, tab: Tab) => {
    set({ isOpen: true, draft: mine, isGuest: false, earlier: [], removed: null, tab, saved: save([...get().saved, mine].slice(-MAX_SAVED)) });
    show(mine);
  };

  return {
    isOpen: false,
    saved: readMine(),
    draft: null,
    isGuest: false,
    earlier: [],
    removed: null,
    tab: 'make',

    enter: () => {
      if (get().isOpen) return;
      lastStory = lab().scenario.id;
      const mine = get().draft ?? get().saved.at(-1) ?? null;
      set({ isOpen: true, draft: mine, removed: null });
      if (mine) show(mine);
    },
    leave: () => {
      if (!get().isOpen) return;
      set({ isOpen: false, removed: null });
      lab().load(lastStory);
    },
    pick: () => set({ isOpen: true, draft: null, isGuest: false, earlier: [], removed: null }),
    start: (make) => put({ id: newId(), ...structuredClone(make) }, 'make'),
    open: (id) => {
      const mine = get().saved.find((m) => m.id === id);
      if (!mine) return;
      set({ draft: mine, isGuest: false, earlier: [], removed: null });
      show(mine);
    },
    visit: (mine, level, steps) => {
      // following your own link just opens your own copy
      const own = get().saved.some((m) => JSON.stringify(m) === JSON.stringify(mine));
      set({ isOpen: true, draft: mine, isGuest: !own, earlier: [], removed: null, tab: 'fix' });
      show(mine, level, steps);
    },
    keep: () => {
      const { draft, isGuest, tab } = get();
      if (draft && isGuest) put({ ...draft, id: newId() }, tab);
    },
    change: (next) => { const { draft, earlier } = get(); if (draft) edit(next, [...earlier.slice(-49), draft]); },
    undo: () => { const before = get().earlier.at(-1); if (before) edit(before, get().earlier.slice(0, -1)); },
    copy: () => {
      const { draft } = get();
      if (draft) put({ ...structuredClone(draft), id: newId(), name: `${draft.name.slice(0, 33)} (copy)` }, 'make');
    },
    remove: () => {
      const { draft, saved } = get();
      if (!draft) return;
      const left = save(saved.filter((m) => m.id !== draft.id)), next = left.at(-1) ?? null;
      set({ saved: left, draft: next, isGuest: false, earlier: [], removed: draft });
      if (next) show(next);
    },
    bringBack: () => { const { removed, tab } = get(); if (removed) put(removed, tab); },
    setTab: (tab) => set({ tab }),
  };
});
