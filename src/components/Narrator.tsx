import { ArrowLeft, ArrowRight, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect } from 'react';
import { LEVEL_ORDER, rewrites } from '../engine/challenges.ts';
import { scenarios } from '../engine/scenarios.ts';
import { castOf, LEVELS, PROBLEMS } from '../lib/cast.ts';
import { goalOf } from '../lib/goal.ts';
import { scrollToId } from '../lib/scrollTo.ts';
import { tell } from '../lib/tell.ts';
import { useVerdict } from '../lib/useVerdict.ts';
import { useLabStore, useNow } from '../store/useLabStore.ts';

const STEP_MS = 1800;

function Controls() {
  const { cursor, playing, forward, back, reset, togglePlay, tick } = useLabStore();
  const last = useLabStore((s) => s.history.length - 1);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(tick, STEP_MS);
    return () => clearInterval(timer);
  }, [playing, tick]);

  return (
    <div className="flex items-center gap-1.5">
      <button type="button" className="btn btn-icon btn-bare" onClick={reset} disabled={cursor === 0} aria-label="Start over" title="Start over"><RotateCcw className="size-5" aria-hidden="true" /></button>
      <button type="button" className="btn btn-icon btn-bare" onClick={togglePlay} disabled={last === 0} aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause' : 'Play'}>
        {playing ? <Pause className="size-5" aria-hidden="true" /> : <Play className="size-5" aria-hidden="true" />}
      </button>
      <button type="button" className="btn btn-line max-sm:btn-icon" onClick={back} disabled={cursor === 0} aria-label="Back"><ArrowLeft className="size-5" aria-hidden="true" /><span className="max-sm:hidden">Back</span></button>
      <button type="button" className="btn btn-main max-lg:flex-1" onClick={forward} disabled={cursor === last}>Next <ArrowRight className="size-5" aria-hidden="true" /></button>
    </div>
  );
}

// After the last step: how it ended, and the one thing worth doing next.
function Ending() {
  const { scenario, steps, level, history, load, setLevel, setSteps, play } = useLabStore();
  const verdict = useVerdict();
  const goal = goalOf(scenario, steps, history.at(-1)!, true);
  const stronger = LEVEL_ORDER[LEVEL_ORDER.indexOf(level) + 1];
  const next = scenarios[scenarios.indexOf(scenario) + 1];
  const act = (change: () => void) => () => { change(); play(); scrollToId('top'); };

  const [text, tone, label, onClick]: [string, string, string | null, () => void] =
    goal.state === 'broken' && (scenario.bug === 'DEADLOCK' || !stronger)
      ? [castOf(scenario).broken, 'text-bad', 'Try smarter steps', act(() => setSteps(rewrites[scenario.id]!.solution))]
      : goal.state === 'broken'
        ? [castOf(scenario).broken, 'text-bad', `Try ${LEVELS.find((l) => l.id === stronger)!.name.toLowerCase()} protection`, act(() => setLevel(stronger!))]
        : verdict.safe
          ? ['Fixed. This works no matter how the timing falls.', 'text-good', next ? 'Next story' : null, () => { load(next!.id); scrollToId('top'); }]
          : ['It worked this time, but only by luck.', '', 'Watch it go wrong', act(() => setSteps(verdict.report.example ?? steps))];

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className={`text-lg leading-snug font-semibold ${tone}`}>{text}</p>
      {label && <button type="button" className="btn btn-main" onClick={onClick}>{label}</button>}
    </div>
  );
}

export function Narrator() {
  const { scenario, steps, cursor } = useLabStore();
  const last = useLabStore((s) => s.history.length - 1);
  const now = useNow();
  const event = now.events.at(-1);
  const names = Object.values(castOf(scenario).actors).slice(0, 2).map((a) => a.name);

  return (
    <section aria-label="Playback" data-deck
      className="z-20 flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 max-lg:fixed max-lg:inset-x-2 max-lg:bottom-[max(0.5rem,env(safe-area-inset-bottom))] max-lg:p-3 max-lg:shadow-xl lg:flex-row lg:items-start lg:justify-between lg:gap-6">
      <div role="status" className="min-w-0 flex-1 max-lg:max-h-[34dvh] max-lg:overflow-y-auto lg:min-h-21">
        <p className="text-sm text-muted tabular-nums">{cursor === 0 ? 'Ready' : `Step ${cursor} of ${last}`}</p>
        <p className="text-lg leading-snug font-medium text-balance sm:text-xl">
          {event ? tell(scenario, steps, now) : `${names.join(' and ')} are about to start. Press Next and watch.`}
        </p>
        {event && !event.deadlock && event.anomalies.map((a) => (
          <p key={a} className="mt-1 text-bad"><span className="font-semibold">{PROBLEMS[a].what}</span> <span className="text-sm">The name for this is a {PROBLEMS[a].term}.</span></p>
        ))}
        {event?.deadlock && <p className="mt-1 text-sm text-bad">The name for this is a deadlock.</p>}
        {cursor > 0 && cursor === last && <Ending />}
      </div>
      <Controls />
    </section>
  );
}
