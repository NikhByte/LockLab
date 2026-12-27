import type { AnomalyName, Level, TxId } from '../engine/types.ts';

export const LEVELS: { id: Level; name: string; means: string }[] = [
  { id: 'READ_UNCOMMITTED', name: 'Read uncommitted', means: 'Reads see everything, even writes nobody has committed yet.' },
  { id: 'READ_COMMITTED', name: 'Read committed', means: 'Reads see committed data only, and look again for every statement.' },
  { id: 'REPEATABLE_READ', name: 'Repeatable read', means: 'Reads come from one snapshot, taken at the first statement.' },
  { id: 'SERIALIZABLE', name: 'Serializable', means: 'Reads take locks too, so the result matches some one-at-a-time order.' },
];

export const ANOMALIES: Record<AnomalyName, { name: string; means: string }> = {
  DIRTY_READ: { name: 'Dirty read', means: 'It read a value that was never committed.' },
  NON_REPEATABLE_READ: { name: 'Non-repeatable read', means: 'It read the same row twice and got two different values.' },
  PHANTOM_READ: { name: 'Phantom read', means: 'It ran the same search twice and different rows matched.' },
  LOST_UPDATE: { name: 'Lost update', means: 'It overwrote a change it never saw.' },
  WRITE_SKEW: { name: 'Write skew', means: 'Each side changed a row the other had already relied on.' },
  DEADLOCK: { name: 'Deadlock', means: 'They were waiting for each other, so one had to go.' },
};

export const TX_IDS: TxId[] = ['T1', 'T2', 'T3'];
