import { committedAt, isDead, latestCommitted } from '../engine/mvcc.ts';
import { waitForEdges } from '../engine/deadlock.ts';
import type { Scenario } from '../engine/scenarios.ts';
import { TX_IDS, type EngineState, type Op, type Step, type TxId } from '../engine/types.ts';
import { boardOf, castOf, type Actor, type Block, type Cell } from './cast.ts';
import { list } from './tell.ts';

// Everything the big picture needs to know about one moment. No drawing in here.

export type Mood = 'idle' | 'working' | 'waiting' | 'done' | 'cancelled' | 'stuck';
export type SceneActor = Actor & { id: TxId; mood: Mood; status: string; notes: string[]; isActing: boolean };

export type SceneCell = Cell & {
  value: string;                                      // what everyone agrees on
  isThere: boolean;
  draft: { by: TxId; value: string } | null;          // changed, but not final
  lockedBy: TxId[];                                   // nobody else may touch it
  readBy: TxId[];                                     // others may look, but not change it
  justChanged: boolean;
};
export type SceneBlock = Omit<Block, 'cells'> & { cells: SceneCell[]; readBy: TxId[] };

// A line between an actor and a piece of data. 'to' is a cell key, or a block id ending in ':'.
export type WireKind = 'idle' | 'look' | 'change' | 'hold' | 'wait' | 'stuck' | 'final' | 'undone';
export type Wire = { tx: TxId; to: string; kind: WireKind; label: string };

export type Scene = { actors: SceneActor[]; blocks: SceneBlock[]; wires: Wire[] };

const targetOf = (op: Op): string | null => ('key' in op ? op.key : 'prefix' in op ? op.prefix : null);
const plainKey = (lockKey: string) => lockKey.replace(/\*$/, '');

export function sceneOf(sc: Scenario, steps: Step[], now: EngineState, before: EngineState | undefined): Scene {
  const cast = castOf(sc);
  const event = now.events.at(-1);
  const op = steps.find((s) => s.id === event?.stepId)?.op;
  const target = op ? targetOf(op) : null;

  // By the time a deadlock is on screen the loser has already let go. Show the moment they were stuck.
  const loop = event?.deadlock?.cycle ?? [];
  const locks = event?.deadlock && before ? before : now;
  const waits = [...locks.queue.map((l) => ({ tx: l.tx, to: plainKey(l.key) })),
    ...(event?.deadlock && target ? [{ tx: event.tx!, to: target }] : [])];

  const ids = TX_IDS.filter((id) => steps.some((s) => s.tx === id));
  const edges = waitForEdges(now);
  const gaveUp = (id: TxId) => steps.some((s) => s.tx === id && s.op.kind === 'ROLLBACK');

  const actors = ids.map((id): SceneActor => {
    const tx = now.txs[id];
    const waitsFor = edges.filter((e) => e.from === id).map((e) => cast.actors[e.to].the);
    const [mood, status]: [Mood, string] = loop.includes(id)
      ? (tx?.status === 'ABORTED' ? ['cancelled', 'Stuck, then cancelled'] : ['stuck', 'Stuck'])
      : !tx ? ['idle', 'Not started']
        : tx.status === 'BLOCKED' ? ['waiting', `Waiting for ${list(waitsFor)}`]
          : tx.status === 'COMMITTED' ? ['done', 'Finished']
            : tx.status === 'ABORTED' ? ['cancelled', gaveUp(id) ? 'Failed' : 'Cancelled'] : ['working', 'Working'];
    const notes = Object.entries(tx?.notes ?? {}).map(([name, value]) => cast.notes[name]?.(value) ?? `${name}: ${value}`);
    return { ...cast.actors[id], id, mood, status, notes, isActing: event?.tx === id };
  });

  const blocks = boardOf(sc, steps).map((b): SceneBlock => ({
    ...b,
    readBy: locks.held.filter((l) => l.key === `${b.id}*`).map((l) => l.tx),
    cells: b.cells.map((c): SceneCell => {
      const real = latestCommitted(now, c.key);
      const draft = now.versions.findLast((v) => v.key === c.key && !isDead(now, v) && committedAt(now, v) === null);
      const held = locks.held.filter((l) => l.key === c.key);
      return {
        ...c,
        value: c.isKey ? (held.length > 0 ? `With ${list(held.map((l) => cast.actors[l.tx].name))}` : 'Free') : real ? c.show(real.value) : c.empty,
        isThere: real !== undefined,
        draft: draft && draft.by !== 'SETUP' ? { by: draft.by, value: c.show(draft.value) } : null,
        lockedBy: c.isKey ? [] : held.filter((l) => l.mode === 'X').map((l) => l.tx),
        readBy: held.filter((l) => l.mode === 'S').map((l) => l.tx),
        justChanged: real !== undefined && before !== undefined && latestCommitted(before, c.key)?.id !== real.id,
      };
    }),
  }));

  const wires = ids.flatMap((tx) => {
    const targets = [...new Set(steps.filter((s) => s.tx === tx).flatMap((s) => targetOf(s.op) ?? []))];
    return targets.map((to): Wire => {
      const wire = (kind: WireKind, label = ''): Wire => ({ tx, to, kind, label });
      const mine = event?.tx === tx && event.kind === 'OK' && target === to;
      if (waits.some((w) => w.tx === tx && w.to === to)) return loop.includes(tx) ? wire('stuck', 'Waiting') : wire('wait', 'Waiting');
      if (loop.includes(tx) && locks.held.some((l) => l.tx === tx && plainKey(l.key) === to)) return wire('stuck');

      const show = blocks.flatMap((b) => b.cells).find((c) => c.key === to)?.show ?? String;
      if (mine && op && 'as' in op && op.as && op.kind !== 'INCREMENT') return wire('look', show(now.txs[tx]!.notes[op.as] ?? 0));
      if (mine && op?.kind === 'INCREMENT') return wire('change', `${op.by < 0 ? '-' : '+'}${show(Math.abs(op.by))}`);
      if (mine) return wire('change', show(now.versions.at(-1)!.value));

      const wrote = now.versions.some((v) => v.by === tx && v.key === to);
      if (wrote && event?.tx === tx && now.txs[tx]!.status === 'COMMITTED' && event.kind === 'OK') return wire('final', 'Final');
      if (wrote && now.txs[tx]!.status === 'ABORTED' && before?.txs[tx]?.status !== 'ABORTED') return wire('undone', 'Undone');
      return locks.held.some((l) => l.tx === tx && plainKey(l.key) === to) ? wire('hold') : wire('idle');
    });
  });

  return { actors, blocks, wires };
}
