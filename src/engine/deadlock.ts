import type { Edge, EngineState, TxId } from './types.ts';
import { blockers } from './locks.ts';

export function waitForEdges(s: EngineState): Edge[] {
  return s.queue.flatMap((q) => blockers(s, q).map((to) => ({ from: q.tx, to })));
}

export function findCycle(edges: Edge[], start: TxId): TxId[] | null {
  const walk = (node: TxId, path: TxId[]): TxId[] | null => {
    for (const { to } of edges.filter((e) => e.from === node)) {
      if (to === start) return path;          // back where we began = deadlock
      if (path.includes(to)) continue;        // a loop, but not through us
      const found = walk(to, [...path, to]);
      if (found) return found;
    }
    return null;
  };
  return walk(start, [start]);
}
