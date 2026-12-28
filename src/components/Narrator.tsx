import { ArrowLeft, ArrowRight, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { LEVEL_ORDER } from '../engine/challenges.ts';
import { neverGoesBad } from '../engine/orders.ts';
import { scenarios } from '../engine/scenarios.ts';
import { TX_IDS } from '../engine/types.ts';
import { castOf, LEVELS, PROBLEMS } from '../lib/cast.ts';
import { mineOf } from '../lib/compile.ts';
import { sameLanes } from '../lib/editSteps.ts';
import { goalOf } from '../lib/goal.ts';
import { scrollToId } from '../lib/scrollTo.ts';
import { smarterOf } from '../lib/smarter.ts';
import { list, tell } from '../lib/tell.ts';
import { useVerdict } from '../lib/useVerdict.ts';
import { useLabStore, useNow } from '../store/useLabStore.ts';
import { usePlayground } from '../store/usePlayground.ts';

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
  const { scenario, steps, level, db, history, load, setLevel, setSteps, play } = useLabStore();
  const verdict = useVerdict();
  const goal = goalOf(scenario, steps, history.at(-1)!, true);
  const setTab = usePlayground((s) => s.setTab);
  const mine = mineOf(scenario);
  const act = (change: () => void) => () => { change(); play(); scrollToId('top'); };

  const broken = goal.state === 'broken';
  // the weakest protection that would have helped, if any does
  const cure = useMemo(() => (broken ? LEVEL_ORDER.slice(LEVEL_ORDER.indexOf(level) + 1).find((l) => neverGoesBad(scenario, steps, l, undefined, db)) : undefined), [broken, scenario, steps, level, db]);
  const smarter = useMemo(() => (broken && !cure ? smarterOf(scenario, db) : null), [broken, cure, scenario, db]);

  const next = (): { label: string; onClick: () => void } | null => {
    if (cure) return { label: `Try ${LEVELS.find((l) => l.id === cure)!.name.toLowerCase()} protection`, onClick: act(() => setLevel(cure)) };
    if (smarter && !sameLanes(steps, smarter.steps)) return { label: 'Try smarter steps', onClick: act(() => setSteps(smarter.steps)) };
    if (broken) return mine ? { label: 'Change the scenario', onClick: () => { setTab('make'); requestAnimationFrame(() => scrollToId('rail')); } } : null;
    if (!verdict.safe) return { label: 'Watch it go wrong', onClick: act(() => setSteps(verdict.report.example ?? steps)) };
    const story = mine ? undefined : scenarios[scenarios.indexOf(scenario) + 1];
    return story ? { label: 'Next story', onClick: () => { load(story.id); scrollToId('top'); } } : null;
  };
  const [text, tone] = broken ? [castOf(scenario).broken, 'text-bad']
    : verdict.safe ? [`${mine ? '' : 'Fixed. '}This works no matter how the timing falls.`, 'text-good'] : ['It worked this time, but only by luck.', ''];
  const button = next();

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className={`text-lg leading-snug font-semibold ${tone}`}>{text}</p>
      {button && <button type="button" className="btn btn-main" onClick={button.onClick}>{button.label}</button>}
    </div>
  );
}

export function Narrator() {
  const { scenario, steps, cursor } = useLabStore();
  const last = useLabStore((s) => s.history.length - 1);
  const now = useNow();
  const event = now.events.at(-1);
  const names = TX_IDS.filter((id) => steps.some((s) => s.tx === id)).map((id) => castOf(scenario).actors[id].name);

  return (
    <section aria-label="Playback" data-deck
      className="z-20 flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 max-lg:fixed max-lg:inset-x-2 max-lg:bottom-[max(0.5rem,env(safe-area-inset-bottom))] max-lg:p-3 max-lg:shadow-xl lg:flex-row lg:items-start lg:justify-between lg:gap-6">
      <div role="status" className="min-w-0 flex-1 max-lg:max-h-[34dvh] max-lg:overflow-y-auto lg:min-h-21">
        <p className="text-sm text-muted tabular-nums">{cursor === 0 ? 'Ready' : `Step ${cursor} of ${last}`}</p>
        <p className="text-lg leading-snug font-medium text-balance sm:text-xl">
          {event ? tell(scenario, steps, now) : `${list(names)} are about to start. Press Next and watch.`}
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
