import type { AnomalyName, TxId } from '../engine/types.ts';

// Database words, for the part of the screen that shows the real SQL.
export const TERMS: Record<AnomalyName, string> = {
  DIRTY_READ: 'Dirty read',
  NON_REPEATABLE_READ: 'Non-repeatable read',
  PHANTOM_READ: 'Phantom read',
  LOST_UPDATE: 'Lost update',
  WRITE_SKEW: 'Write skew',
  DEADLOCK: 'Deadlock',
};

export const TX_IDS: TxId[] = ['T1', 'T2', 'T3'];
