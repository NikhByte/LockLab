import { scenarios } from '../engine/scenarios.ts';
import { ANOMALIES } from '../lib/words.ts';
import { useLabStore } from '../store/useLabStore.ts';

export function ScenarioPicker() {
  const activeId = useLabStore((s) => s.scenario.id);
  const load = useLabStore((s) => s.load);
  const solved = useLabStore((s) => s.solved);

  return (
    <nav aria-label="Scenarios" className="-mx-4 overflow-x-auto px-4 lg:col-span-full lg:mx-0 lg:overflow-visible lg:px-0 xl:sticky xl:top-2 xl:col-span-1 xl:self-start">
      <ul className="flex gap-1 pb-1 lg:grid lg:grid-cols-6 xl:flex xl:flex-col">
        {scenarios.map((sc) => (
          <li key={sc.id} className="shrink-0 lg:shrink">
            <button
              type="button"
              onClick={() => load(sc.id)}
              aria-current={sc.id === activeId ? 'true' : undefined}
              className="h-full w-full rounded-lg border border-transparent px-3 py-2 text-left hover:bg-surface aria-[current]:border-edge aria-[current]:bg-surface"
            >
              <span className="block leading-snug font-medium max-lg:whitespace-nowrap">{sc.title}</span>
              <span className="mt-0.5 block text-sm text-muted">{ANOMALIES[sc.bug].name}{solved.some((k) => k.startsWith(`${sc.id}:`)) && ', fixed'}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
