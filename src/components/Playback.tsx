import { useEffect } from 'react';
import { useLabStore } from '../store/useLabStore.ts';
import { Icon } from './Icon.tsx';

const STEP_MS = 1100;
const quiet = 'grid size-10 place-items-center rounded-lg hover:bg-sunken';

export function Playback() {
  const { cursor, playing, forward, back, reset, goTo, togglePlay, tick } = useLabStore();
  const last = useLabStore((s) => s.history.length - 1);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(tick, STEP_MS);
    return () => clearInterval(timer);
  }, [playing, tick]);

  const atStart = cursor === 0;
  const atEnd = cursor === last;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-surface p-2 max-xl:fixed max-xl:inset-x-2 max-xl:bottom-2 max-xl:z-10 max-xl:shadow-lg xl:sticky xl:top-2 xl:z-10">
      <div className="flex items-center gap-0.5">
        <button type="button" className={quiet} onClick={reset} disabled={atStart} aria-label="Restart" title="Restart"><Icon name="restart" /></button>
        <button type="button" className={quiet} onClick={back} disabled={atStart} aria-label="Step back" title="Step back"><Icon name="back" /></button>
        <button type="button" className={quiet} onClick={togglePlay} disabled={last === 0} aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause' : 'Play'}>
          <Icon name={playing ? 'pause' : 'play'} />
        </button>
        <button type="button" className={quiet} onClick={() => goTo(last)} disabled={atEnd} aria-label="Run to the end" title="Run to the end"><Icon name="end" /></button>
      </div>
      <button type="button" onClick={forward} disabled={atEnd}
        className="flex h-10 items-center gap-1 rounded-lg bg-ink pr-2.5 pl-4 font-medium text-bg hover:opacity-90">
        Next step <Icon name="forward" />
      </button>
      <label className="flex min-w-40 flex-1 items-center gap-3 px-2 text-[13px] text-muted">
        <input type="range" min={0} max={last} value={cursor} onChange={(e) => goTo(Number(e.target.value))}
          className="w-full accent-ink" aria-label="Move through time" />
        <span className="shrink-0 tabular-nums">{cursor} of {last}</span>
      </label>
      <span className="hidden pr-2 text-[13px] text-muted 2xl:block">← → to step, space to play</span>
    </div>
  );
}
