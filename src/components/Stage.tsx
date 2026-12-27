import { Ban, Check, CircleCheck, CircleDashed, CircleX, Eye, Hourglass, LoaderCircle, Lock, Target, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { castOf } from '../lib/cast.ts';
import { goalOf } from '../lib/goal.ts';
import { sceneOf, type Mood, type SceneActor, type SceneBlock, type SceneCell } from '../lib/scene.ts';
import { scrollToId } from '../lib/scrollTo.ts';
import { list } from '../lib/tell.ts';
import { useLabStore } from '../store/useLabStore.ts';
import { Wires } from './Wires.tsx';

const MOOD: Record<Mood, { icon: LucideIcon; tone: string }> = {
  idle: { icon: CircleDashed, tone: 'text-muted' },
  working: { icon: LoaderCircle, tone: 'text-ink' },
  waiting: { icon: Hourglass, tone: 'text-tx' },
  done: { icon: Check, tone: 'text-good' },
  cancelled: { icon: Ban, tone: 'text-bad' },
  stuck: { icon: Hourglass, tone: 'text-bad' },
};

function ActorCard({ actor, looks }: { actor: SceneActor; looks: boolean }) {
  const { icon: MoodIcon, tone } = MOOD[actor.mood];
  const gone = actor.mood === 'cancelled';
  return (
    <article data-tx={actor.id} data-spot={`tx ${actor.id}`} aria-label={actor.name}
      className={`relative rounded-2xl border-2 bg-tint p-3 transition-shadow sm:p-4 roomy:p-6 ${gone ? 'border-dashed border-hue' : 'border-hue'} ${actor.isActing ? 'ring-4 ring-hue/30' : ''}`}>
      <div className="flex items-center gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl max-[23rem]:hidden roomy:size-12 bg-hue text-surface"><actor.icon className="size-5 roomy:size-7" aria-hidden="true" /></span>
        <h3 className="min-w-0 text-lg leading-tight font-semibold roomy:text-2xl">{actor.name}</h3>
      </div>
      <p className={`mt-2.5 flex items-start gap-1.5 text-sm leading-5 font-medium roomy:mt-4 roomy:text-lg roomy:leading-6 ${tone}`}>
        <MoodIcon className="mt-0.5 size-4 shrink-0 roomy:size-5" aria-hidden="true" /> {actor.status}
      </p>
      {(looks || actor.notes.length > 0) && (
        <ul className="mt-2 border-t border-hue/35 pt-2 text-sm leading-5 lg:min-h-12 roomy:mt-4 roomy:min-h-17 roomy:pt-3 roomy:text-lg roomy:leading-7" aria-label={`What ${actor.name} remembers`}>
          {actor.notes.length === 0 ? <li className="text-muted">Hasn't looked yet</li> : actor.notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}
    </article>
  );
}

function Badge({ icon: Icon, names }: { icon: LucideIcon; names: string }) {
  return <span className="ml-auto flex items-center gap-1 text-sm font-medium text-muted roomy:text-base"><Icon className="size-3.5 shrink-0" aria-hidden="true" /> {names}</span>;
}

function CellRow({ cell, big, tight, nameOf }: { cell: SceneCell; big: boolean; tight: boolean; nameOf: (ids: string[]) => string }) {
  const locked = cell.lockedBy.length > 0 && `Locked by ${nameOf(cell.lockedBy)}`;
  return (
    <li data-spot={`cell ${cell.key}`} className={`flex items-center gap-x-2 gap-y-1 rounded-lg px-3 ${big ? 'min-h-13 flex-wrap py-1 roomy:min-h-19' : tight ? 'min-h-8 lg:min-h-6.5 roomy:min-h-8' : 'min-h-8 roomy:min-h-10'} ${cell.justChanged ? 'bg-good/12' : ''}`}>
      <span className={big ? 'sr-only' : 'mr-auto text-sm text-muted roomy:text-lg'}>{cell.label}</span>
      {locked && !big && <Lock className="size-3.5 shrink-0 text-muted" aria-label={locked} />}
      {(cell.isThere || !cell.draft) && (
        <span className={`tabular-nums ${cell.isThere && !cell.draft ? '' : 'text-muted'} ${cell.isThere ? 'font-semibold' : ''} ${!big ? 'text-sm roomy:text-lg' : cell.isThere ? 'text-2xl roomy:text-4xl' : 'text-lg roomy:text-2xl'}`}>{cell.value}</span>
      )}
      {cell.draft && (
        <span data-tx={cell.draft.by} className="rounded-md border border-dashed border-hue bg-tint px-1.5 text-sm font-semibold text-tx tabular-nums roomy:px-2 roomy:text-lg">
          {cell.draft.value}<span className="font-normal"> draft</span>
        </span>
      )}
      {big && locked && <Badge icon={Lock} names={nameOf(cell.lockedBy)} />}
      {cell.readBy.length > 0 && <Badge icon={Eye} names={nameOf(cell.readBy)} />}
    </li>
  );
}

function DataCard({ block, tight, nameOf }: { block: SceneBlock; tight: boolean; nameOf: (ids: string[]) => string }) {
  const big = block.cells.length === 1;
  return (
    <article data-block={block.id} data-spot={`block ${block.id}`} aria-label={block.title} className="relative rounded-2xl border-2 border-edge bg-surface p-1.5 roomy:p-2.5">
      <header data-spot={`head ${block.id}`} className="flex min-h-8 items-center gap-2 px-3 pt-1">
        <block.icon className="size-4.5 shrink-0 text-muted roomy:size-6" aria-hidden="true" />
        <h3 className="mr-auto font-semibold roomy:text-xl">{block.title}</h3>
        {block.readBy.length > 0 && <Badge icon={Eye} names={nameOf(block.readBy)} />}
      </header>
      <ul>{block.cells.map((c) => <CellRow key={c.key} cell={c} big={big} tight={tight} nameOf={nameOf} />)}</ul>
    </article>
  );
}

function Goal() {
  const { scenario, steps, history, cursor } = useLabStore();
  const goal = goalOf(scenario, steps, history[cursor]!, cursor === history.length - 1);
  const [Icon, tone] = goal.state === 'broken' ? [CircleX, 'bg-bad text-surface'] as const
    : goal.state === 'kept' ? [CircleCheck, 'bg-good text-surface'] as const : [Target, 'bg-surface border-b border-line'] as const;
  return (
    <div data-goal={goal.state} className={`grid grid-cols-[1.25rem_minmax(0,1fr)] items-center gap-x-2 gap-y-0.5 px-4 py-2.5 sm:grid-cols-[1.25rem_minmax(0,1fr)_auto] ${tone}`}>
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      <p className="font-semibold text-balance">{castOf(scenario).goal}</p>
      <p className="font-medium tabular-nums max-sm:col-start-2">{goal.now}</p>
    </div>
  );
}

// The whole story in one picture: who is acting, the data between them, and what moves.
export function Stage() {
  const { scenario, steps, history, cursor } = useLabStore();
  const scene = useMemo(() => sceneOf(scenario, steps, history[cursor]!, history[cursor - 1]), [scenario, steps, history, cursor]);
  const nameOf = (ids: string[]) => list(ids.map((id) => scene.actors.find((a) => a.id === id)?.name ?? id));
  const looks = (id: string) => steps.some((s) => s.tx === id && ['READ', 'READ_FOR_UPDATE', 'RANGE_READ'].includes(s.op.kind));
  const tight = scene.blocks.reduce((n, b) => n + b.cells.length, 0) > 4;   // many rows, so give each a little less room
  const side = (i: number) => scene.actors.filter((_, n) => n % 2 === i);

  // On small screens the controls float over the page. Once people start, move the picture clear of them.
  const frame = useRef<HTMLElement>(null);
  useEffect(() => {
    if (cursor === 0) return;
    const deck = document.querySelector('[data-deck]')!;
    if (getComputedStyle(deck).position !== 'fixed' || deck.getBoundingClientRect().height === 0 || !frame.current) return;
    const { top, bottom } = frame.current.getBoundingClientRect();
    if (bottom > deck.getBoundingClientRect().top && top > 8) scrollToId('picture');
  }, [cursor]);

  return (
    <section ref={frame} id="picture" aria-label="Picture" className="scroll-mt-2 overflow-hidden rounded-2xl border border-line bg-stage xl:flex xl:flex-1 xl:flex-col">
      <h2 className="sr-only">What is happening</h2>
      <Goal />
      <div className={`stage-dots relative grid grid-cols-2 items-start gap-x-3 gap-y-11 p-3 sm:p-6 lg:grid-cols-[clamp(11rem,20%,19rem)_minmax(0,1fr)_clamp(11rem,20%,19rem)] lg:items-center lg:gap-x-[clamp(5.5rem,11%,13rem)] xl:flex-1 xl:content-center ${tight ? 'lg:py-4' : ''}`}>
        <Wires wires={scene.wires} moment={`${scenario.id}${cursor}`} />
        <div className="grid grid-cols-1 gap-4">{side(0).map((a) => <ActorCard key={a.id} actor={a} looks={looks(a.id)} />)}</div>
        <div className="grid grid-cols-1 gap-4 lg:order-last">{side(1).map((a) => <ActorCard key={a.id} actor={a} looks={looks(a.id)} />)}</div>
        <div className={`col-span-2 mx-6 grid gap-4 lg:col-span-1 lg:mx-auto lg:w-full lg:max-w-[38rem] ${tight ? 'lg:gap-3 roomy:gap-5' : 'lg:gap-5 roomy:gap-7'}`}>
          {scene.blocks.map((b) => <DataCard key={b.id} block={b} tight={tight} nameOf={nameOf} />)}
        </div>
      </div>
    </section>
  );
}
