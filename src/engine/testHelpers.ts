import type { EngineState, Level, Lock, Tx, TxId } from './types.ts';

export function makeTx(id: TxId, extra: Partial<Tx> = {}): Tx {
  return { id, status: 'ACTIVE', beganAt: Number(id[1]), snapshotSeq: null, commitSeq: null, notes: {}, ...extra };
}

export function makeState(level: Level, extra: Partial<EngineState> = {}): EngineState {
  return {
    db: 'postgres', level, todo: [], versions: [], held: [], queue: [], reads: [], commitSeq: 0, events: [],
    txs: { T1: makeTx('T1'), T2: makeTx('T2'), T3: makeTx('T3'), T4: makeTx('T4') },
    ...extra,
  };
}

export const lock = (tx: TxId, key: string, mode: Lock['mode']): Lock => ({ tx, key, mode });
