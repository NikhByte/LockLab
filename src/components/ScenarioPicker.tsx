import { scenarios } from '../engine/scenarios.ts';
import { ANOMALIES } from '../lib/words.ts';
import { useLabStore } from '../store/useLabStore.ts';

export function ScenarioPicker() {
  const activeId = useLabStore((s) => s.scenario.id);
  const load = useLabStore((s) => s.load);
  const solved = useLabStore((s) => s.solved);

  return (
    <nav aria-label="Scenarios" className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:overflow-visible lg:px-0">
      <ul className="flex gap-1 pb-1 lg:flex-col">
        {scenarios.map((sc) => (
          <li key={sc.id} className="shrink-0">
            <button
              type="button"
              onClick={() => load(sc.id)}
              aria-current={sc.id === activeId ? 'true' : undefined}
              className="w-full rounded-lg px-3 py-2 text-left hover:bg-surface aria-[current]:bg-surface aria-[current]:shadow-sm"
            >
              <span className="block font-medium whitespace-nowrap">{sc.title}</span>
              <span className="block text-[13px] text-muted">{ANOMALIES[sc.bug].name}{solved.some((k) => k.startsWith(`${sc.id}:`)) && ', fixed'}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
