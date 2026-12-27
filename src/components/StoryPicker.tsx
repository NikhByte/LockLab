import { ArrowLeftRight, Banknote, CircleCheck, ClipboardList, CreditCard, Stethoscope, Tag, type LucideIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { scenarios } from '../engine/scenarios.ts';
import { useLabStore } from '../store/useLabStore.ts';

const ICONS: Record<string, LucideIcon> = {
  'lost-update': Banknote, 'dirty-read': CreditCard, 'non-repeatable': Tag, phantom: ClipboardList, 'write-skew': Stethoscope, deadlock: ArrowLeftRight,
};

export function StoryPicker() {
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
    <nav ref={row} aria-label="Stories" className="relative -mx-4 overflow-x-auto px-4 lg:mx-0 lg:overflow-visible lg:px-0">
      <ul className="flex gap-2 pb-1 lg:grid lg:grid-cols-6">
        {scenarios.map((sc) => {
          const Icon = ICONS[sc.id]!;
          const fixed = solved.includes(sc.id);
          return (
            <li key={sc.id} className="shrink-0 lg:shrink">
              <button type="button" onClick={() => load(sc.id)} aria-current={sc.id === activeId ? 'true' : undefined}
                className="flex h-full min-h-11 w-full items-center gap-2 rounded-xl border border-line px-3 py-1.5 text-left leading-snug font-medium hover:border-edge hover:bg-surface aria-[current]:border-ink aria-[current]:bg-surface max-lg:whitespace-nowrap">
                {fixed ? <CircleCheck className="size-5 shrink-0 text-good" aria-label="Fixed:" /> : <Icon className="size-5 shrink-0 text-muted" aria-hidden="true" />}
                {sc.title}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
