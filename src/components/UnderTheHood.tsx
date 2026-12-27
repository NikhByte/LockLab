import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { LEVELS } from '../lib/cast.ts';
import { mineOf } from '../lib/compile.ts';
import { useLabStore } from '../store/useLabStore.ts';
import { CopySql } from './CopySql.tsx';
import { LocksPanel } from './LocksPanel.tsx';
import { Timeline } from './Timeline.tsx';
import { VersionsPanel } from './VersionsPanel.tsx';

// For people who want the real thing: the SQL, the locks, every version, and the editor.
export function UnderTheHood() {
  const [open, setOpen] = useState(false);
  const level = useLabStore((s) => s.level);
  const id = useLabStore((s) => s.scenario.id);
  const made = useLabStore((s) => mineOf(s.scenario) !== undefined);
  return (
    <section aria-label="Under the hood" className="rounded-2xl border border-line">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-14 w-full xl:min-h-12 items-center gap-3 rounded-2xl px-4 py-2 text-left hover:bg-stage">
        <span className="min-w-0 flex-1 xl:flex xl:items-baseline xl:gap-3">
          <span className="block font-semibold">Look under the hood</span>
          <span className="block text-sm text-muted">{made ? 'The real SQL to copy, the locks, and the order of the steps' : 'The real SQL, the locks, and an editor to change the steps'}</span>
        </span>
        <ChevronDown className={`size-5 shrink-0 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="border-t border-line p-4">
          {made && <CopySql />}
          <p className="mb-4">This protection is called <strong className="font-semibold">{LEVELS.find((l) => l.id === level)!.term}</strong> in SQL. Each lane below is one transaction.</p>
          <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <Timeline key={id} />
            <div className="flex flex-col gap-6"><LocksPanel /><VersionsPanel /></div>
          </div>
        </div>
      )}
    </section>
  );
}
