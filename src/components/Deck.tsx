import { useEffect } from 'react';
import { committedRows } from '../engine/mvcc.ts';
import { showView } from '../lib/showView.ts';
import { ANOMALIES } from '../lib/words.ts';
import { useLabStore, useNow } from '../store/useLabStore.ts';
import { Icon } from './Icon.tsx';

const STEP_MS = 1400;

function Controls() {
  const { cursor, playing, forward, back, reset, goTo, togglePlay, tick } = useLabStore();
  const last = useLabStore((s) => s.history.length - 1);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(tick, STEP_MS);
    return () => clearInterval(timer);
  }, [playing, tick]);

  const atStart = cursor === 0;
  const atEnd = cursor === last;
  const small = 'btn btn-icon btn-bare';

  return (
    <div className="flex items-center gap-1 p-2">
      <button type="button" className={small} onClick={reset} disabled={atStart} aria-label="Restart" title="Restart"><Icon name="restart" /></button>
      <button type="button" className={small} onClick={back} disabled={atStart} aria-label="Step back" title="Step back"><Icon name="back" /></button>
      <button type="button" className={small} onClick={togglePlay} disabled={last === 0} aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause' : 'Play'}>
        <Icon name={playing ? 'pause' : 'play'} />
      </button>
      <button type="button" className={small} onClick={() => goTo(last)} disabled={atEnd} aria-label="Run to the end" title="Run to the end"><Icon name="end" /></button>
      <button type="button" className="btn btn-main ml-1 max-sm:flex-1" onClick={forward} disabled={atEnd}>
        <span>Next<span className="max-sm:sr-only"> step</span></span> <Icon name="forward" />
      </button>
      <input type="range" min={0} max={last} value={cursor} onChange={(e) => goTo(Number(e.target.value))}
        className="mx-3 h-10 min-w-0 flex-1 accent-ink max-sm:hidden" aria-label="Move through time" />
    </div>
  );
}

function JustNow() {
  const event = useNow().events.at(-1);
  const cursor = useLabStore((s) => s.cursor);
  const last = useLabStore((s) => s.history.length - 1);

  return (
    <div className="px-4 py-2.5">
      <p className="text-sm text-muted tabular-nums">{cursor === 0 ? `${last} steps to go` : `Step ${cursor} of ${last}`}</p>
      <p className={`wrap-anywhere ${event?.deadlock ? 'font-medium text-bad' : ''}`}>
        {event ? event.text : <>Press Next step to begin<span className="hidden pointer-fine:inline">, or use the arrow keys</span>.</>}
      </p>
      {event && !event.deadlock && event.anomalies.map((a) => (   // a deadlock already explains itself
        <p key={a} className="font-medium text-bad">{ANOMALIES[a].name}. {ANOMALIES[a].means}</p>
      ))}
    </div>
  );
}

function Rule() {
  const rule = useLabStore((s) => s.scenario.invariant);
  const steps = useLabStore((s) => s.steps);
  const isEnd = useLabStore((s) => s.cursor > 0 && s.cursor === s.history.length - 1);
  const now = useNow();

  const rows = committedRows(now);
  const holds = rule.check(rows);
  const askedToRollBack = new Set(steps.filter((s) => s.op.kind === 'ROLLBACK').map((s) => s.tx));
  const kickedOut = Object.values(now.txs).filter((t) => t.status === 'ABORTED' && !askedToRollBack.has(t.id)).map((t) => t.id);

  const tone = !holds ? 'bg-bad/10 text-bad' : isEnd ? 'text-good' : '';
  const verdict = !holds ? 'Rule broken' : isEnd ? 'Rule held' : 'Rule';

  return (
    <div className={`border-t border-line px-4 py-2.5 sm:border-t-0 sm:border-l ${tone}`}>
      <p><strong className="font-semibold">{verdict}:</strong> {rule.label}</p>
      <p className={`text-sm tabular-nums ${holds ? 'text-muted' : ''}`}>Committed so far: {rule.actual(rows)}</p>
      {isEnd && kickedOut.length > 0 && (
        <p className="text-sm text-muted">{kickedOut.join(' and ')} got rolled back. A real app would run it again.</p>
      )}
      {isEnd && !holds && <button type="button" className="link text-sm" onClick={() => showView('fix')}>Fix this bug</button>}
    </div>
  );
}

// Stays on screen the whole time: what just happened and whether the rule still holds
// matter most at the exact moment you press Next.
export function Deck() {
  return (
    <section aria-label="Playback" data-deck
      className="z-20 flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-lg max-lg:fixed max-lg:inset-x-2 max-lg:bottom-[max(0.5rem,env(safe-area-inset-bottom))] max-lg:flex-col-reverse lg:sticky lg:top-2 lg:shadow-sm">
      <Controls />
      <div role="status" className="grid border-line max-lg:max-h-[38dvh] max-lg:overflow-y-auto max-lg:border-b sm:grid-cols-2 lg:min-h-29 lg:border-t">
        <JustNow />
        <Rule />
      </div>
    </section>
  );
}
