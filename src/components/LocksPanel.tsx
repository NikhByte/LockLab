import type { Lock } from '../engine/types.ts';
import { useNow } from '../store/useLabStore.ts';
import { TxTag } from './TxTag.tsx';

const WORD: Record<Lock['mode'], string> = { S: 'shared', X: 'exclusive' };

function Row({ lock, waiting, verb }: { lock: Lock; waiting?: boolean; verb: string }) {
  return (
    <li className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm ${waiting ? 'border-dashed border-muted text-muted' : 'border-line bg-surface'}`}>
      <TxTag id={lock.tx} />
      <span>{verb}</span>
      <span><b className="font-mono font-semibold">{lock.mode}</b> <span className="text-muted">({WORD[lock.mode]})</span></span>
      <span className="ml-auto truncate font-mono text-xs">{lock.key}</span>
    </li>
  );
}

export function LocksPanel() {
  const { held, queue, txs } = useNow();
  return (
    <section aria-labelledby="locks-title" className="lg:min-h-28">
      <h2 id="locks-title" className="mb-2 text-lg font-semibold">Locks</h2>
      {held.length + queue.length === 0
        ? <p className="text-sm text-muted">Nobody holds a lock right now.</p>
        : (
          <ul className="flex flex-col gap-1.5">
            {held.map((l) => <Row key={`h${l.tx}${l.mode}${l.key}`} lock={l} verb="holds" />)}
            {queue.map((l) => <Row key={`q${l.tx}`} lock={l} waiting verb={txs[l.tx]?.status === 'BLOCKED' ? 'waits for' : 'is next for'} />)}
          </ul>
        )}
    </section>
  );
}
