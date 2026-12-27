import { waitForEdges } from '../engine/deadlock.ts';
import type { TxId } from '../engine/types.ts';
import { TX_IDS } from '../lib/words.ts';
import { useLabStore, useNow } from '../store/useLabStore.ts';

const R = 24;
const SPOTS: Record<number, { x: number; y: number }[]> = {
  2: [{ x: 90, y: 34 }, { x: 270, y: 34 }],
  3: [{ x: 90, y: 40 }, { x: 270, y: 40 }, { x: 180, y: 140 }],
};

export function WaitForGraph() {
  const now = useNow();
  const steps = useLabStore((s) => s.steps);
  const present = TX_IDS.filter((id) => steps.some((s) => s.tx === id));
  const ids = present.length > 2 ? TX_IDS : present.length === 2 ? present : TX_IDS.slice(0, 2);
  const spots = SPOTS[ids.length]!;
  const spot = (id: TxId) => spots[ids.indexOf(id)]!;

  // The loop is already broken by the time we get here, so draw the one saved in the event.
  const deadlock = now.events.at(-1)?.deadlock;
  const edges = deadlock?.edges ?? waitForEdges(now);
  const inLoop = (from: TxId, to: TxId) => {
    const loop = deadlock?.cycle;
    return loop !== undefined && loop[(loop.indexOf(from) + 1) % loop.length] === to && loop.includes(from);
  };
  const summary = deadlock
    ? `Deadlock. ${deadlock.victims.join(' and ')} got rolled back to break the loop.`
    : edges.length > 0 ? edges.map((e) => `${e.from} is waiting for ${e.to}`).join(', ') + '.' : 'Nobody is waiting.';

  return (
    <section aria-labelledby="graph-title">
      <h2 id="graph-title" className="mb-2 text-lg font-semibold">Who waits for whom</h2>
      <p className={`${deadlock ? 'font-medium text-bad' : 'text-muted'}`}>{summary}</p>
      <svg viewBox={`0 0 360 ${ids.length === 2 ? 68 : 180}`} className="mt-2 w-full max-w-sm" aria-hidden="true">
        <defs>
          {['calm', 'loop'].map((kind) => (
            <marker key={kind} id={`tip-${kind}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 0L10 5L0 10z" className={kind === 'loop' ? 'fill-bad' : 'fill-muted'} />
            </marker>
          ))}
        </defs>
        {edges.map(({ from, to }) => {
          const a = spot(from), b = spot(to);
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
          const side = 9;   // nudge sideways, or T1->T2 and T2->T1 would sit on top of each other
          const reach = Math.sqrt(R * R - side * side) + 5;
          const hot = inLoop(from, to);
          return (
            <line key={from + to} markerEnd={`url(#tip-${hot ? 'loop' : 'calm'})`}
              x1={a.x + ux * reach - uy * side} y1={a.y + uy * reach + ux * side}
              x2={b.x - ux * reach - uy * side} y2={b.y - uy * reach + ux * side}
              className={hot ? 'stroke-bad' : 'stroke-muted'} strokeWidth={hot ? 2.5 : 1.5} strokeDasharray={hot ? undefined : '5 4'} />
          );
        })}
        {ids.map((id) => {
          const gone = now.txs[id]?.status === 'ABORTED';
          return (
            <g key={id} data-tx={id}>
              <circle cx={spot(id).x} cy={spot(id).y} r={R} className="fill-surface stroke-tx" strokeWidth={2} strokeDasharray={gone ? '3 4' : undefined} />
              <text x={spot(id).x} y={spot(id).y + 5} textAnchor="middle" className="fill-ink font-mono text-sm font-semibold">{id}</text>
            </g>
          );
        })}
      </svg>
    </section>
  );
}
