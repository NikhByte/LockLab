import { useEffect, useRef } from 'react';
import { scenarios } from '../engine/scenarios.ts';
import { ANOMALIES } from '../lib/words.ts';
import { useLabStore } from '../store/useLabStore.ts';
import { Icon } from './Icon.tsx';

export function ScenarioPicker() {
  const activeId = useLabStore((s) => s.scenario.id);
  const load = useLabStore((s) => s.load);
  const solved = useLabStore((s) => s.solved);
  const row = useRef<HTMLElement>(null);

  // On phones the list scrolls sideways. Bring the open one into view, also when a link opened it.
  useEffect(() => {
    const box = row.current, item = box?.querySelector<HTMLElement>('[aria-current]');
    if (box && item) box.scrollTo({ left: item.offsetLeft - (box.clientWidth - item.offsetWidth) / 2 });
  }, [activeId]);

  return (
    <nav ref={row} aria-label="Scenarios" className="relative -mx-4 overflow-x-auto px-4 lg:col-span-full lg:mx-0 lg:overflow-visible lg:px-0 xl:sticky xl:top-2 xl:col-span-1 xl:self-start">
      <ul className="flex gap-1 pb-1 lg:grid lg:grid-cols-6 xl:flex xl:flex-col">
        {scenarios.map((sc) => (
          <li key={sc.id} className="shrink-0 lg:shrink">
            <button
              type="button"
              onClick={() => load(sc.id)}
              aria-current={sc.id === activeId ? 'true' : undefined}
              className="h-full w-full rounded-lg border border-transparent px-3 py-2 text-left xl:px-2.5 hover:bg-surface aria-[current]:border-edge aria-[current]:bg-surface"
            >
              <span className="block leading-snug font-medium max-lg:whitespace-nowrap">{sc.title}</span>
              <span className="mt-0.5 flex items-center gap-1 text-sm text-muted">
                {ANOMALIES[sc.bug].name}
                {solved.some((k) => k.startsWith(`${sc.id}:`)) && (
                  <span className="text-good" title="You fixed this one"><Icon name="check" /><span className="sr-only">, fixed</span></span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
