export const TX_IDS = ['T1', 'T2', 'T3', 'T4'] as const;
export type TxId = (typeof TX_IDS)[number];
export type Level =
  | 'READ_UNCOMMITTED' | 'READ_COMMITTED' | 'REPEATABLE_READ' | 'SERIALIZABLE';

// The two follow the same idea with different rules. Every difference is marked in scheduler.ts.
export const DBS = ['postgres', 'mysql'] as const;
export type Db = (typeof DBS)[number];

// The app's own check on something it saved earlier.
export type Check = { note: string } & ({ atLeast: number; atMost?: undefined } | { atMost: number; atLeast?: undefined });

export const passes = (check: Check, notes: Record<string, number>): boolean => {
  const value = notes[check.note] ?? 0;
  return check.atMost === undefined ? value >= check.atLeast : value <= check.atMost;
};

export type Op =
  | { kind: 'BEGIN' }
  | { kind: 'READ'; key: string; as: string }
  | { kind: 'READ_FOR_UPDATE'; key: string; as: string }
  | { kind: 'RANGE_READ'; prefix: string; min: number; as: string }
  | { kind: 'WRITE'; key: string;
      value: number | { note: string; plus: number };
      onlyIf?: Check }
  | { kind: 'INCREMENT'; key: string; by: number; min?: number; as?: string;
      onlyIf?: Check }
  | { kind: 'COMMIT' }
  | { kind: 'ROLLBACK' };

export type Step = { id: number; tx: TxId; op: Op };

export type Version = { id: number; key: string; value: number; by: TxId | 'SETUP' };

export type Tx = {
  id: TxId;
  status: 'ACTIVE' | 'BLOCKED' | 'COMMITTED' | 'ABORTED';
  beganAt: number;               // bigger = younger
  snapshotSeq: number | null;    // only REPEATABLE_READ uses this
  commitSeq: number | null;      // filled in at COMMIT
  notes: Record<string, number>; // what the app code remembers from its reads
};

export type Lock = { tx: TxId; key: string; mode: 'S' | 'X' };

export type ReadRecord = {
  tx: TxId;
  range: string | null;          // 'doctors:*' for a range read, null for a normal read
  min: number;
  seen: Record<string, number>;  // key -> version id this read got back
};

export type AnomalyName =
  | 'DIRTY_READ' | 'NON_REPEATABLE_READ' | 'PHANTOM_READ'
  | 'LOST_UPDATE' | 'WRITE_SKEW' | 'DEADLOCK';

export type Edge = { from: TxId; to: TxId }; // from is waiting for to

export type LabEvent = {
  stepId: number | null; // which step caused this, null when nobody could move
  tx: TxId | null;
  kind: 'OK' | 'SKIPPED' | 'BLOCKED' | 'ABORTED' | 'STUCK';
  text: string;
  anomalies: AnomalyName[];
  // The victim is gone by the time the state is shown, so the loop is saved here.
  deadlock?: { edges: Edge[]; cycle: TxId[]; victims: TxId[] };
};

export type EngineState = {
  db: Db;
  level: Level;
  todo: Step[];
  versions: Version[];           // append-only, so newest is always last
  txs: Partial<Record<TxId, Tx>>;
  held: Lock[];
  queue: Lock[];
  reads: ReadRecord[];
  commitSeq: number;             // goes up by 1 on every COMMIT
  events: LabEvent[];
};
