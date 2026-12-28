import { passes, type AnomalyName, type Db, type EngineState, type LabEvent, type Level, type Lock, type Op, type ReadRecord, type Step, type Tx, type TxId, type Version } from './types.ts';
import { committedAt, isDead, latestCommitted, visibleVersion } from './mvcc.ts';
import { acquire, blockers, covers, release, releaseAll } from './locks.ts';
import { findCycle, waitForEdges } from './deadlock.ts';
import { checkLostUpdate, checkRead, checkWriteSkew } from './anomalies.ts';

export function createState(rows: Record<string, number>, steps: Step[], level: Level, db: Db = 'postgres'): EngineState {
  return {
    db, level, todo: steps, txs: {}, held: [], queue: [], reads: [], commitSeq: 0, events: [],
    versions: Object.entries(rows).map(([key, value], i) => ({ id: i + 1, key, value, by: 'SETUP' })),
  };
}

// Which lock does this op need? null = none.
function lockFor(level: Level, tx: TxId, op: Op): Lock | null {
  switch (op.kind) {
    case 'WRITE': case 'INCREMENT': case 'READ_FOR_UPDATE':
      return { tx, key: op.key, mode: 'X' };                 // at EVERY level
    case 'READ':
      return level === 'SERIALIZABLE' ? { tx, key: op.key, mode: 'S' } : null;
    case 'RANGE_READ':
      return level === 'SERIALIZABLE' ? { tx, key: op.prefix + '*', mode: 'S' } : null;
    default:
      return null;
  }
}

const newest = (s: EngineState, key: string) => s.versions.findLast((v) => v.key === key && !isDead(s, v));
const lastFinal = (s: EngineState, tx: Tx, key: string) => s.versions.findLast((v) => v.key === key && (v.by === tx.id || committedAt(s, v) !== null));

function abort(s: EngineState, tx: Tx): void {
  tx.status = 'ABORTED';
  releaseAll(s, tx.id);
  s.todo = s.todo.filter((st) => st.tx !== tx.id);
}

function origin(s: EngineState, reader: Tx, v: Version): string {
  if (v.by === 'SETUP') return 'there from the start';
  if (v.by === reader.id) return 'its own write';
  return committedAt(s, v) === null ? `${v.by}'s uncommitted write` : `committed by ${v.by}`;
}

export function step(prev: EngineState): EngineState {
  return prev.todo.length === 0 ? prev : advance(structuredClone(prev));   // prev is safe, advance only touches the copy
}

// Changes s itself.
function advance(s: EngineState): EngineState {
  // 1. pick the first step whose tx isn't blocked
  const next = s.todo.find((st) => s.txs[st.tx]?.status !== 'BLOCKED');
  const say = (
    tx: TxId | null, kind: LabEvent['kind'], text: string,
    anomalies: AnomalyName[] = [], deadlock?: LabEvent['deadlock'],
  ) => {
    s.events.push({ stepId: next?.id ?? null, tx, kind, text, anomalies, ...(deadlock && { deadlock }) });
    return s;
  };
  if (!next) {
    return say(null, 'STUCK', 'Everyone left is waiting. Did someone forget to COMMIT?');
  }
  const { op } = next;
  const tx: Tx = (s.txs[next.tx] ??= {
    id: next.tx, status: 'ACTIVE', beganAt: Object.keys(s.txs).length + 1,
    snapshotSeq: null, commitSeq: null, notes: {},
  });
  const finish = () => { s.todo = s.todo.filter((st) => st.id !== next.id); };
  const tooLow = (op: Extract<Op, { kind: 'INCREMENT' }>, now: number) => {
    finish();
    if (op.as) tx.notes[op.as] = 0;
    return say(tx.id, 'SKIPPED', `${tx.id} updates 0 rows: ${op.key} is ${now}, needs at least ${op.min}.`);
  };

  if (tx.status === 'COMMITTED' || tx.status === 'ABORTED') {
    finish();
    return say(tx.id, 'SKIPPED', `${tx.id} is already finished, so this step does nothing.`);
  }

  // 2. app-side "if" check: runs in your code, so it happens before the DB is even asked
  if ((op.kind === 'WRITE' || op.kind === 'INCREMENT') && op.onlyIf && !passes(op.onlyIf, tx.notes)) {
    finish();
    return say(tx.id, 'SKIPPED', `${tx.id} skips the write to ${op.key}: its check on "${op.onlyIf.note}" failed.`);
  }

  // 3. RR takes its photo at the first real statement, not at BEGIN. MySQL waits for the first plain read.
  const takesPhoto = s.db === 'mysql' ? op.kind === 'READ' || op.kind === 'RANGE_READ' : !['BEGIN', 'COMMIT', 'ROLLBACK'].includes(op.kind);
  if (s.level === 'REPEATABLE_READ' && takesPhoto) tx.snapshotSeq ??= s.commitSeq;

  // PostgreSQL first looks for the row without locking it. Too low already? Then there is nothing to change or to wait for.
  const hasWaited = s.queue.some((q) => q.tx === tx.id);
  if (op.kind === 'INCREMENT' && op.min !== undefined && s.db === 'postgres' && s.level !== 'SERIALIZABLE' && !hasWaited) {
    const seen = (s.level === 'READ_UNCOMMITTED' ? lastFinal(s, tx, op.key) : visibleVersion(s, tx, op.key))?.value ?? 0;
    if (seen < op.min) return tooLow(op, seen);
  }

  // 4. get the lock, or wait
  const want = lockFor(s.level, tx.id, op);
  const hadIt = want !== null && s.held.some((l) => l.tx === tx.id && l.mode === 'X' && l.key === want.key);
  if (want && !acquire(s, want)) {
    tx.status = 'BLOCKED';
    const edges = waitForEdges(s);
    const firstCycle = findCycle(edges, tx.id);
    if (firstCycle) {
      const victims: TxId[] = [];
      const stories: string[] = [];
      let cycle: TxId[] | null = firstCycle;
      while (cycle) {              // one wait can close two loops at once, so keep checking
        const victim = cycle.map((id) => s.txs[id]!).reduce((a, b) => (b.beganAt > a.beganAt ? b : a));
        stories.push(`${[...cycle, tx.id].join(' waits for ')}. ${victim.id} is the youngest, so it gets rolled back.`);
        victims.push(victim.id);
        abort(s, victim);
        cycle = findCycle(waitForEdges(s), tx.id);
      }
      return say(tx.id, 'ABORTED', `Deadlock: ${stories.join(' Then: ')}`, ['DEADLOCK'], { edges, cycle: firstCycle, victims });
    }
    return say(tx.id, 'BLOCKED', `${tx.id} wants ${want.mode === 'S' ? 'a shared' : 'an exclusive'} lock on ${want.key} but has to wait for ${blockers(s, want).join(', ')}.`);
  }

  // 5. RR on PostgreSQL: did someone commit a newer version after my photo? MySQL doesn't check, and changes the newest one.
  if (s.level === 'REPEATABLE_READ' && s.db === 'postgres' && want) {
    const newest = latestCommitted(s, want.key);
    if (newest && newest.by !== tx.id && committedAt(s, newest)! > tx.snapshotSeq!) {
      abort(s, tx);
      return say(tx.id, 'ABORTED', `${tx.id} can't touch ${want.key}: ${newest.by} changed it after ${tx.id}'s snapshot. Serialization failure, retry the whole thing.`);
    }
  }

  // 6. actually do the thing
  finish();
  const addVersion = (key: string, value: number) =>
    s.versions.push({ id: s.versions.length + 1, key, value, by: tx.id });

  switch (op.kind) {
    case 'BEGIN':
      return say(tx.id, 'OK', `${tx.id} begins.`);

    case 'READ': case 'READ_FOR_UPDATE': {
      // on MySQL a locking read always gets the newest row, even when the photo shows an older one
      const v = op.kind === 'READ_FOR_UPDATE' && s.db === 'mysql' ? newest(s, op.key) : visibleVersion(s, tx, op.key);
      tx.notes[op.as] = v?.value ?? 0;
      const rec: ReadRecord = { tx: tx.id, range: null, min: 0, seen: v ? { [op.key]: v.id } : {} };
      const bad = checkRead(s, tx, rec);
      s.reads.push(rec);
      return say(tx.id, 'OK', v ? `${tx.id} reads ${op.key} = ${v.value} (v${v.id}, ${origin(s, tx, v)}).` : `${tx.id} finds no ${op.key}.`, bad);
    }

    case 'RANGE_READ': {
      const keys = new Set(s.versions.map((v) => v.key).filter((k) => covers(op.prefix + '*', k)));
      const vs = [...keys].map((k) => visibleVersion(s, tx, k)).filter((v) => v !== undefined);
      const count = vs.filter((v) => v.value >= op.min).length;
      tx.notes[op.as] = count;
      const rec: ReadRecord = { tx: tx.id, range: op.prefix + '*', min: op.min,
        seen: Object.fromEntries(vs.map((v) => [v.key, v.id])) };
      const bad = checkRead(s, tx, rec);
      s.reads.push(rec);
      return say(tx.id, 'OK', `${tx.id} counts ${count} ${count === 1 ? 'row' : 'rows'} in ${op.prefix}* with a value of at least ${op.min}.`, bad);
    }

    case 'WRITE': {
      const value = typeof op.value === 'number' ? op.value : (tx.notes[op.value.note] ?? 0) + op.value.plus;
      const bad = checkLostUpdate(s, tx, op.key);
      addVersion(op.key, value);
      return say(tx.id, 'OK', `${tx.id} writes ${op.key} = ${value} (not committed yet).`, bad);
    }

    case 'INCREMENT': {
      // re-reads the newest row AFTER getting the lock, so it can't be stale
      const now = newest(s, op.key)?.value ?? 0;
      if (op.min !== undefined && now < op.min) {
        // up to RC, MySQL lets go of a row it locked but didn't change, unless it had to wait for it
        if (s.db === 'mysql' && !hadIt && !hasWaited && (s.level === 'READ_UNCOMMITTED' || s.level === 'READ_COMMITTED')) release(s, tx.id, op.key);
        return tooLow(op, now);
      }
      if (op.as) tx.notes[op.as] = 1;
      addVersion(op.key, now + op.by);
      return say(tx.id, 'OK', `${tx.id} changes ${op.key} from ${now} to ${now + op.by} (not committed yet).`);
    }

    case 'COMMIT':
      tx.status = 'COMMITTED';
      tx.commitSeq = ++s.commitSeq;
      releaseAll(s, tx.id);
      return say(tx.id, 'OK', `${tx.id} commits. Its writes are now real.`, checkWriteSkew(s, tx));

    case 'ROLLBACK':
      abort(s, tx);
      return say(tx.id, 'ABORTED', `${tx.id} rolls back. Its writes are dead.`);
  }
}

const isOver = (s: EngineState) => s.todo.length === 0 || s.events.at(-1)?.kind === 'STUCK';

// Every state from start to finish. The UI just moves an index over this array.
export function runAll(start: EngineState): EngineState[] {
  const history = [start];
  while (true) {
    const last = history.at(-1)!;
    if (isOver(last)) return history;
    history.push(step(last));
  }
}

// Only the last state, for when thousands of orders have to be tried. Same rules, one copy.
export function runToEnd(start: EngineState): EngineState {
  const s = structuredClone(start);
  while (!isOver(s)) advance(s);
  return s;
}
