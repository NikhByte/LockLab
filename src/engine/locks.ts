import type { EngineState, Lock, TxId } from './types.ts';

// 'doctors:*' covers 'doctors:alice', 'doctors:bob' and any future 'doctors:whoever'
export function covers(pattern: string, key: string): boolean {
  return pattern === key || (pattern.endsWith('*') && key.startsWith(pattern.slice(0, -1)));
}

function conflicts(a: Lock, b: Lock): boolean {
  if (a.tx === b.tx) return false;
  if (a.mode === 'S' && b.mode === 'S') return false;
  return covers(a.key, b.key) || covers(b.key, a.key);
}

// Who is stopping this request? Empty list = you can have the lock.
export function blockers(s: EngineState, want: Lock): TxId[] {
  const inFront: Lock[] = [];
  const alreadyInside = s.held.some((l) => l.tx === want.tx && covers(l.key, want.key));
  if (!alreadyInside) {
    for (const q of s.queue) {
      if (q.tx === want.tx) break;   // only people AHEAD of me count
      inFront.push(q);
    }
  }
  const bad = [...s.held, ...inFront].filter((l) => conflicts(l, want));
  return [...new Set(bad.map((l) => l.tx))];
}

export function acquire(s: EngineState, want: Lock): boolean {
  if (blockers(s, want).length > 0) {
    if (!s.queue.some((q) => q.tx === want.tx)) s.queue.push(want);
    return false;
  }
  s.queue = s.queue.filter((q) => q.tx !== want.tx);
  const have = s.held.some(
    (l) => l.tx === want.tx && l.key === want.key && (l.mode === 'X' || l.mode === want.mode),
  );
  if (!have) s.held.push(want);
  return true;
}

export function releaseAll(s: EngineState, tx: TxId): void {
  s.held = s.held.filter((l) => l.tx !== tx);
  s.queue = s.queue.filter((l) => l.tx !== tx);
  wakeUp(s);
}

export function release(s: EngineState, tx: TxId, key: string): void {
  s.held = s.held.filter((l) => l.tx !== tx || l.key !== key);
  wakeUp(s);
}

function wakeUp(s: EngineState): void {
  for (const q of s.queue) {
    const waiter = s.txs[q.tx];
    if (waiter && blockers(s, q).length === 0) waiter.status = 'ACTIVE';
  }
}
