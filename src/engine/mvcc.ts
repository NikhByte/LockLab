import type { EngineState, Tx, Version } from './types.ts';

// null = not committed (still running, or rolled back)
export function committedAt(s: EngineState, v: Version): number | null {
  if (v.by === 'SETUP') return 0;
  return s.txs[v.by]?.commitSeq ?? null;
}

export function isDead(s: EngineState, v: Version): boolean {
  return v.by !== 'SETUP' && s.txs[v.by]?.status === 'ABORTED';
}

export function isVisible(s: EngineState, tx: Tx, v: Version): boolean {
  if (isDead(s, v)) return false;                      // rolled back = never happened
  if (v.by === tx.id) return true;                     // you always see your own writes
  if (s.level === 'READ_UNCOMMITTED') return true;     // no filter at all
  const seq = committedAt(s, v);
  if (seq === null) return false;                      // someone else's draft
  if (s.level === 'REPEATABLE_READ') return seq <= (tx.snapshotSeq ?? s.commitSeq);
  return true;                                         // latest committed is fine
}

export function visibleVersion(s: EngineState, tx: Tx, key: string): Version | undefined {
  return s.versions.findLast((v) => v.key === key && isVisible(s, tx, v));
}

export function latestCommitted(s: EngineState, key: string): Version | undefined {
  return s.versions.findLast((v) => v.key === key && committedAt(s, v) !== null);
}

export function committedRows(s: EngineState): Record<string, number> {
  const rows: Record<string, number> = {};
  for (const key of new Set(s.versions.map((v) => v.key))) {
    const v = latestCommitted(s, key);
    if (v) rows[key] = v.value;
  }
  return rows;
}
