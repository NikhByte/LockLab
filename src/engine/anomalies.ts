import type { AnomalyName, EngineState, ReadRecord, Tx, TxId, Version } from './types.ts';
import { committedAt, isDead } from './mvcc.ts';
import { covers } from './locks.ts';

const versionById = (s: EngineState, id: number) => s.versions.find((v) => v.id === id)!;

// Call BEFORE pushing `now` into s.reads
export function checkRead(s: EngineState, tx: Tx, now: ReadRecord): AnomalyName[] {
  const found = new Set<AnomalyName>();
  const seenNow = Object.values(now.seen).map((id) => versionById(s, id));

  if (seenNow.some((v) => v.by !== tx.id && committedAt(s, v) === null)) found.add('DIRTY_READ');

  for (const old of s.reads.filter((r) => r.tx === tx.id)) {
    for (const v of seenNow) {
      const before = old.seen[v.key];
      if (before !== undefined && before !== v.id && v.by !== tx.id) found.add('NON_REPEATABLE_READ');
    }
    if (now.range && old.range === now.range && old.min === now.min) {
      // rows I changed myself don't count, that's not a ghost, that's me
      const mine = new Set(s.versions.filter((v) => v.by === tx.id).map((v) => v.key));
      const matches = (r: ReadRecord) => Object.values(r.seen)
        .map((id) => versionById(s, id))
        .filter((v) => v.value >= r.min && !mine.has(v.key))
        .map((v) => v.key).sort().join();
      if (matches(old) !== matches(now)) found.add('PHANTOM_READ');
    }
  }
  return [...found];
}

// Call BEFORE pushing the new version
export function checkLostUpdate(s: EngineState, tx: Tx, key: string): AnomalyName[] {
  const current: Version | undefined = s.versions.findLast((v) => v.key === key && !isDead(s, v));
  if (!current || current.by === tx.id) return [];
  const lastRead = s.reads.findLast((r) => r.tx === tx.id && r.seen[key] !== undefined);
  if (!lastRead) return [];
  return lastRead.seen[key] !== current.id ? ['LOST_UPDATE'] : [];
}

// Did `reader` look at something and miss the version `writer` made of it?
function missed(s: EngineState, reader: TxId, writer: TxId): boolean {
  return s.versions.filter((v) => v.by === writer).some((v) =>
    s.reads.some((r) => {
      if (r.tx !== reader) return false;
      const looked = r.seen[v.key] !== undefined || (r.range !== null && covers(r.range, v.key));
      return looked && (r.seen[v.key] ?? -1) < v.id;
    }));
}

// Call right AFTER tx commits
export function checkWriteSkew(s: EngineState, tx: Tx): AnomalyName[] {
  const keysOf = (id: TxId) => s.versions.filter((v) => v.by === id).map((v) => v.key);
  const mine = keysOf(tx.id);
  const skew = Object.values(s.txs).some((other) =>
    other.id !== tx.id && other.status === 'COMMITTED' &&
    !keysOf(other.id).some((k) => mine.includes(k)) &&      // different rows
    missed(s, tx.id, other.id) && missed(s, other.id, tx.id)); // both missed each other
  return skew ? ['WRITE_SKEW'] : [];
}
