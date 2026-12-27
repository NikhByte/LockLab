import type { Mine } from '../lib/mine.ts';
import { usePlayground } from '../store/usePlayground.ts';
import { FixPanel } from './FixPanel.tsx';
import { MakePanel } from './playground/MakePanel.tsx';

const tab = 'min-h-9 flex-1 rounded-lg px-3 font-semibold text-muted hover:text-ink aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-sm max-lg:min-h-11';

// Everything you can change, next to the picture. In the playground that includes the scenario itself,
// so there the panel scrolls on its own and the picture stays put (that's what height 0, at least 100% does).
export function Rail({ mine, className }: { mine: Mine | null; className: string }) {
  const making = usePlayground((s) => s.tab === 'make') && mine !== null;
  const setTab = usePlayground((s) => s.setTab);
  return (
    <aside id="rail" aria-labelledby="rail-title" className={`flex min-w-0 scroll-mt-4 flex-col gap-5 rounded-2xl border border-line bg-stage p-4 xl:gap-4 ${mine ? 'xl:h-0 xl:min-h-full' : ''} ${className}`}>
      <h2 id="rail-title" className={mine ? 'sr-only' : 'text-xl font-semibold'}>{making ? 'Make it' : 'Fix it'}</h2>
      {mine && (
        <div role="group" aria-label="Make or fix" className="flex gap-1 rounded-xl bg-sunken p-1">
          <button type="button" className={tab} aria-pressed={making} onClick={() => setTab('make')}>Make it</button>
          <button type="button" className={tab} aria-pressed={!making} onClick={() => setTab('fix')}>Fix it</button>
        </div>
      )}
      {making ? <MakePanel key={mine.id} mine={mine} /> : mine ? <div className="-mx-1 flex flex-1 flex-col gap-5 px-1 xl:min-h-0 xl:gap-4 xl:overflow-y-auto"><FixPanel /></div> : <FixPanel />}
    </aside>
  );
}
