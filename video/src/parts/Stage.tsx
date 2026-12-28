import { Ban, Check, CircleCheck, CircleDashed, CircleX, Hourglass, KeyRound, LoaderCircle, Lock, Target, type LucideIcon } from 'lucide-react';
import { useCurrentFrame } from 'remotion';
import { stepStatuses, type StepStatus } from '../../../src/lib/progress.ts';
import { castOf } from '../../../src/lib/cast.ts';
import { goalOf } from '../../../src/lib/goal.ts';
import { sceneOf, type Mood, type SceneActor, type SceneBlock, type SceneCell, type Wire } from '../../../src/lib/scene.ts';
import { TX_IDS, type TxId } from '../../../src/engine/types.ts';
import type { Film } from '../lib/films';
import { useLook, usePerson } from '../look';
import { ease, useSnap } from '../motion';

// The picture from the app, drawn for video: what it shows comes from sceneOf, here it only gets a place and some motion.
// People stand on top, data below, and the lines run down the outside.

export type Beat = { at: number; moment: number };
export const beatAt = (beats: Beat[], frame: number): Beat => beats.findLast((b) => frame >= b.at) ?? beats[0]!;

const MOOD: Record<Mood, LucideIcon> = { idle: CircleDashed, working: LoaderCircle, waiting: Hourglass, done: Check, cancelled: Ban, stuck: Hourglass };
const GOAL = 88, PAD = 28, ACTOR = 214, HEAD = 62, ROW = 58, BIG = 86, GAP = 22, SIDE = 104;
const TRAVEL = 10;   // frames a value takes from one end of a line to the other

const heightOf = (b: SceneBlock) => HEAD + (b.cells.length === 1 ? BIG : b.cells.length * ROW) + 18;

function GoalBar({ film, moment, since, w }: { film: Film; moment: number; since: number; w: number }) {
  const look = useLook(), snap = useSnap();
  const goal = goalOf(film.sc, film.steps, film.states[moment]!, moment === film.states.length - 1);
  const [Icon, bg, ink] = goal.state === 'broken' ? [CircleX, look.bad, look.surface] : goal.state === 'kept' ? [CircleCheck, look.good, look.surface] : [Target, look.surface, look.ink];
  // only what fits next to the rule
  const now = [goal.now, goal.now.split(' = ').at(-1)!, ''].find((text) => text.length <= (w > 800 ? 16 : 0));
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18, height: GOAL, padding: w > 700 ? '0 28px' : '0 20px', background: bg as string, color: ink as string, borderBottom: `3px solid ${goal.state === 'open' ? look.line : 'transparent'}`, fontSize: w > 700 ? 34 : 31, fontWeight: 650 }}>
      <span style={{ display: 'flex', scale: goal.state === 'open' ? 1 : 0.6 + snap(since, 0) * 0.4 }}><Icon size={42} strokeWidth={2.3} /></span>
      <span style={{ flex: 1, whiteSpace: 'nowrap' }}>{castOf(film.sc).goal}</span>
      <span style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{now}</span>
    </div>
  );
}

function ActorCard({ actor, x, y, w, t, fresh }: { actor: SceneActor; x: number; y: number; w: number; t: number; fresh: boolean }) {
  const look = useLook(), person = usePerson(actor.id), snap = useSnap();
  const Mark = MOOD[actor.mood], gone = actor.mood === 'cancelled';
  const tone = { idle: look.muted, working: look.ink, waiting: person.text, done: look.good, cancelled: look.bad, stuck: look.bad }[actor.mood];
  const note = actor.notes.at(-1), showNote = note && (!fresh || t >= TRAVEL - 2);
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: ACTOR, borderRadius: 26, border: `4px ${gone ? 'dashed' : 'solid'} ${person.hue}`, background: person.tint, padding: '22px 24px', boxShadow: actor.isActing ? `0 0 0 9px color-mix(in oklab, ${person.hue} 30%, transparent)` : 'none' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
        <div style={{ display: 'grid', placeItems: 'center', width: 66, height: 66, borderRadius: 18, background: person.hue, color: look.surface }}><actor.icon size={40} strokeWidth={2.2} /></div>
        <div style={{ fontSize: 42, fontWeight: 700, letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}>{actor.name}</div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14, fontSize: 32, fontWeight: 600, color: tone, whiteSpace: 'nowrap' }}><Mark size={32} strokeWidth={2.4} />{actor.status}</div>
      {showNote && <div style={{ marginTop: 6, fontSize: 31, fontWeight: 500, whiteSpace: 'nowrap', opacity: fresh ? ease(t, TRAVEL - 2, 6) : 1, scale: fresh ? 0.85 + snap(t, TRAVEL - 2) * 0.15 : 1, transformOrigin: 'left' }}>{note}</div>}
    </div>
  );
}

function CellRow({ cell, big, t, fresh }: { cell: SceneCell; big: boolean; t: number; fresh: boolean }) {
  const look = useLook(), snap = useSnap(), by = usePerson(cell.draft?.by ?? 'T1');
  const pop = fresh ? snap(t, TRAVEL - 3) : 1;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, height: big ? BIG : ROW, padding: '0 20px', borderRadius: 16, background: cell.justChanged ? `color-mix(in oklab, ${look.good} ${Math.round(24 - 10 * ease(t, 6, 14))}%, transparent)` : cell.isKey && cell.value !== 'Free' ? look.sunken : 'transparent' }}>
      {!big && <span style={{ display: 'flex', alignItems: 'center', gap: 12, marginRight: 'auto', fontSize: 33, color: look.muted, whiteSpace: 'nowrap' }}>{cell.isKey && <KeyRound size={32} color={look.ink} strokeWidth={2.4} />}{cell.label}</span>}
      {(cell.isThere || !cell.draft) && <span style={{ fontSize: big ? (cell.isThere ? 58 : 42) : 34, fontWeight: cell.isThere ? 700 : 500, color: cell.isThere && !cell.draft ? look.ink : look.muted, fontVariantNumeric: 'tabular-nums' }}>{cell.value}</span>}
      {cell.draft && pop > 0 && <span style={{ padding: '4px 16px', borderRadius: 14, border: `3px dashed ${by.hue}`, background: by.tint, color: by.text, fontSize: big ? 38 : 32, fontWeight: 700, scale: 0.6 + pop * 0.4, whiteSpace: 'nowrap' }}>{cell.draft.value} <span style={{ fontWeight: 500 }}>draft</span></span>}
      {cell.lockedBy.length > 0 && <span style={{ marginLeft: big ? 'auto' : 0, display: 'flex', color: look.muted }}><Lock size={big ? 40 : 32} strokeWidth={2.4} /></span>}
    </div>
  );
}

function DataCard({ block, x, y, w, t, fresh }: { block: SceneBlock; x: number; y: number; w: number; t: number; fresh: Set<string> }) {
  const look = useLook();
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: heightOf(block), borderRadius: 26, border: `4px solid ${look.edge}`, background: look.surface, padding: '4px 6px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, height: HEAD, padding: '0 20px', fontSize: 36, fontWeight: 700 }}><block.icon size={38} color={look.muted} strokeWidth={2.2} />{block.title}</div>
      {block.cells.map((c) => <CellRow key={c.key} cell={c} big={block.cells.length === 1} t={t} fresh={fresh.has(c.key)} />)}
    </div>
  );
}

type Point = { x: number; y: number };
const LABEL: Partial<Record<Wire['kind'], LucideIcon>> = { wait: Hourglass, stuck: Hourglass, final: Check, undone: Ban };

function Line({ wire, from, to, t, isNew, chip, rest }: { wire: Wire; from: Point; to: Point; t: number; isNew: boolean; chip: boolean; rest: number }) {
  const look = useLook(), person = usePerson(wire.tx), snap = useSnap(), frame = useCurrentFrame();
  const dir = Math.sign(to.x - from.x), r = 30, down = to.y - from.y, side = Math.abs(to.x - from.x), whole = down + side;
  const d = `M ${from.x} ${from.y} V ${to.y - r} Q ${from.x} ${to.y} ${from.x + dir * r} ${to.y} H ${to.x}`;
  const color = { idle: look.line, look: person.hue, change: person.hue, hold: person.hue, wait: person.hue, stuck: look.bad, final: look.good, undone: look.bad }[wire.kind];
  const dashed = wire.kind === 'wait' || wire.kind === 'stuck' || wire.kind === 'undone';
  const grow = isNew && !dashed ? ease(t, 0, TRAVEL) : 1;

  // a value on its way: towards the person when looking, towards the data when changing
  const at = (p: number): Point => (p * whole <= down ? { x: from.x, y: from.y + p * whole } : { x: from.x + dir * (p * whole - down), y: to.y });
  const moving = isNew && (wire.kind === 'look' || wire.kind === 'change') && t < TRAVEL + 1;
  const p = wire.kind === 'look' ? 1 - ease(t, 0, TRAVEL) : ease(t, 0, TRAVEL);
  const dot = at(p), Icon = LABEL[wire.kind];
  const bubble = { position: 'absolute', display: 'flex', alignItems: 'center', gap: 10, height: 58, padding: '0 20px', borderRadius: 40, border: `4px solid ${color}`, background: look.surface, color: wire.kind === 'wait' ? person.text : color, fontSize: 32, fontWeight: 700, whiteSpace: 'nowrap' } as const;
  return {
    line: <path key={`${wire.tx}${wire.to}`} d={d} fill="none" stroke={color} strokeWidth={wire.kind === 'idle' ? 4 : 8} strokeLinecap="round" pathLength={dashed ? undefined : 1}
      strokeDasharray={dashed ? '4 20' : grow < 1 ? `${grow} 1` : undefined} strokeDashoffset={dashed ? -frame * 1.4 : 0} />,
    chip: moving ? <div key={`moving ${wire.tx}${wire.to}`} style={{ ...bubble, left: dot.x, top: dot.y, translate: '-50% -50%', zIndex: 5 }}>{wire.label}</div>
      : chip && Icon ? <div key={`label ${wire.tx}${wire.to}`} style={{ ...bubble, [dir > 0 ? 'left' : 'right']: dir > 0 ? from.x - 30 : undefined, ...(dir < 0 && { right: undefined, left: from.x + 30, translate: '-100% -50%' }), ...(dir > 0 && { translate: '0% -50%' }), top: rest, scale: 0.6 + snap(isNew ? t : 99, 0) * 0.4, zIndex: 5 }}><Icon size={32} strokeWidth={2.6} />{wire.label}</div> : null,
  };
}

export function Stage({ film, beats, w, h, bare = false }: { film: Film; beats: Beat[]; w: number; h: number; bare?: boolean }) {
  const frame = useCurrentFrame(), look = useLook();
  const { at, moment } = beatAt(beats, frame), t = frame - at;
  const before = beats[beats.findIndex((b) => b.at === at) - 1]?.moment;
  const scene = sceneOf(film.sc, film.steps, film.states[moment]!, film.states[moment - 1]);
  const earlier = before === undefined ? null : sceneOf(film.sc, film.steps, film.states[before]!, film.states[before - 1]);

  const top = bare ? 0 : GOAL, aw = (w - 2 * PAD - 36) / 2, blocksH = scene.blocks.reduce((n, b) => n + heightOf(b), 0) + GAP * (scene.blocks.length - 1);
  const free = h - top - 2 * PAD - ACTOR - blocksH, gap = Math.max(72, Math.min(free * 0.72, 170)), shift = Math.max(0, (free - gap) / 2);
  const ay = top + PAD + shift, by = ay + ACTOR + gap;
  const left = (id: TxId) => TX_IDS.indexOf(id) % 2 === 0;
  const spots = scene.blocks.map((block, i) => ({ block, y: by + scene.blocks.slice(0, i).reduce((n, b) => n + heightOf(b) + GAP, 0) }));
  const heightAt = (to: string): number => {
    for (const { block, y: from } of spots) {
      if (block.id === to) return from + HEAD / 2;
      const i = block.cells.findIndex((c) => c.key === to);
      if (i >= 0) return from + HEAD + 4 + (block.cells.length === 1 ? BIG / 2 : (i + 0.5) * ROW);
    }
    return by;
  };
  const cellsOf = (blocks: SceneBlock[]) => new Map(blocks.flatMap((b) => b.cells.map((c) => [c.key, c] as const)));
  const old = cellsOf(earlier?.blocks ?? []);
  const fresh = new Set([...cellsOf(scene.blocks)].filter(([k, c]) => c.draft && old.get(k)?.draft?.value !== c.draft.value).map(([k]) => k));

  const chipped = new Set<TxId>();
  const lines = scene.wires.toSorted((p, q) => Number(p.kind !== 'idle') - Number(q.kind !== 'idle')).map((wire) => {
    const isNew = earlier?.wires.find((x) => x.tx === wire.tx && x.to === wire.to)?.kind !== wire.kind || wire.kind === 'look' || wire.kind === 'change';
    const chip = LABEL[wire.kind] !== undefined && wire.label !== '' && !chipped.has(wire.tx);
    if (chip) chipped.add(wire.tx);
    const l = left(wire.tx), x = l ? PAD + 38 : w - PAD - 38;
    return Line({ wire, from: { x, y: ay + ACTOR }, to: { x: l ? SIDE + PAD : w - SIDE - PAD, y: heightAt(wire.to) }, t, isNew, chip, rest: ay + ACTOR + gap / 2 });
  });

  return (
    <div style={{ position: 'relative', width: w, height: h, borderRadius: 34, overflow: 'hidden', border: `3px solid ${look.line}`, background: look.stage, backgroundImage: `radial-gradient(${look.line} 2px, transparent 2.5px)`, backgroundSize: '40px 40px' }}>
      {!bare && <GoalBar film={film} moment={moment} since={t} w={w} />}
      <svg width={w} height={h} style={{ position: 'absolute', inset: 0 }}>{lines.map((l) => l.line)}</svg>
      {scene.actors.map((a) => <ActorCard key={a.id} actor={a} x={left(a.id) ? PAD : w - PAD - aw} y={ay} w={aw} t={t} fresh={(earlier?.actors.find((o) => o.id === a.id)?.notes.length ?? 0) !== a.notes.length} />)}
      {spots.map((s) => <DataCard key={s.block.id} block={s.block} x={SIDE + PAD} y={s.y} w={w - 2 * (SIDE + PAD)} t={t} fresh={fresh} />)}
      {lines.map((l) => l.chip)}
    </div>
  );
}

// Who did what, in which order.
const WORD: Record<string, string> = { BEGIN: 'Start', READ: 'Look', READ_FOR_UPDATE: 'Lock', RANGE_READ: 'Count', WRITE: 'Change', INCREMENT: 'Add', COMMIT: 'Finish', ROLLBACK: 'Fail' };
export const TRACK_LANE = 128;
export function Track({ film, moment, w }: { film: Film; moment: number; w: number }) {
  const look = useLook(), now = film.states[moment]!, statuses = stepStatuses(now, film.steps), current = now.events.at(-1)?.stepId;
  const lanes = TX_IDS.filter((id) => film.steps.some((s) => s.tx === id)), cell = (w - 60) / film.steps.length;
  return (
    <div style={{ position: 'relative', width: w, height: lanes.length * TRACK_LANE + 36, borderRadius: 28, border: `3px solid ${look.line}`, background: look.surface }}>
      {lanes.map((id, lane) => <div key={id} style={{ position: 'absolute', left: 30, right: 30, top: 18 + lane * TRACK_LANE + 42, height: 4, background: look.line }} />)}
      {film.steps.map((s, i) => <Dot key={s.id} tx={s.tx} x={30 + (i + 0.5) * cell} y={18 + lanes.indexOf(s.tx) * TRACK_LANE + 44} status={statuses.get(s.id)!} word={s.op.kind === 'WRITE' && !(s.op.key in film.sc.rows) ? 'Add' : WORD[s.op.kind]!} current={s.id === current} />)}
    </div>
  );
}
function Dot({ tx, x, y, status, word, current }: { tx: TxId; x: number; y: number; status: StepStatus; word: string; current: boolean }) {
  const look = useLook(), person = usePerson(tx), done = status === 'done';
  return (
    <div style={{ position: 'absolute', left: x, top: y - 28, translate: '-50% 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <div style={{ width: 56, height: 56, borderRadius: 40, border: `5px ${status === 'waiting' ? 'dashed' : 'solid'} ${done || status === 'waiting' ? person.hue : look.edge}`, background: done ? person.hue : look.surface, boxShadow: current ? `0 0 0 9px color-mix(in oklab, ${person.hue} 35%, transparent)` : 'none' }} />
      <div style={{ fontSize: 26, fontWeight: 600, color: done ? look.ink : look.muted }}>{word}</div>
    </div>
  );
}
