import { committedAt, isDead, visibleVersion } from '../engine/mvcc.ts';
import type { EngineState, Version } from '../engine/types.ts';
import { useNow } from '../store/useLabStore.ts';
import { TxTag } from './TxTag.tsx';

function VersionCard({ v, now }: { v: Version; now: EngineState }) {
  const dead = isDead(now, v);
  const draft = !dead && committedAt(now, v) === null;
  const state = dead ? 'rolled back' : draft ? 'uncommitted' : v.by === 'SETUP' ? 'from the start' : 'committed';
  const running = Object.values(now.txs).filter((t) => t.status === 'ACTIVE' || t.status === 'BLOCKED');
  const seenBy = running.filter((t) => visibleVersion(now, t, v.key)?.id === v.id);

  return (
    <li className="min-w-0">
      <div className={`rounded-lg border bg-surface px-2.5 py-1.5 ${draft ? 'border-dashed border-muted' : 'border-line'} ${dead ? 'text-muted' : ''}`}>
        <div className="flex items-baseline justify-between gap-1">
          <span className={`font-mono font-medium ${dead ? 'line-through' : ''}`}>{v.value}</span>
          <span className="font-mono text-xs text-muted">v{v.id}</span>
        </div>
        <div className="flex items-center gap-1 text-xs text-muted">{v.by !== 'SETUP' && <TxTag id={v.by} />}{state}</div>
      </div>
      {seenBy.length > 0 && (
        <div className="mt-1 flex items-center gap-1 text-xs text-muted">
          {seenBy.map((t) => <TxTag key={t.id} id={t.id} />)} {seenBy.length > 1 ? 'see this' : 'sees this'}
        </div>
      )}
    </li>
  );
}

export function VersionsPanel() {
  const now = useNow();
  const keys = [...new Set(now.versions.map((v) => v.key))];

  return (
    <section aria-labelledby="versions-title">
      <h2 id="versions-title" className="mb-2 text-lg font-semibold">Row versions</h2>
      <ul className="flex flex-col gap-3">
        {keys.map((key) => (
          <li key={key}>
            <div className="mb-1 font-mono text-xs text-muted">{key}</div>
            <ol className="grid grid-cols-[repeat(auto-fill,minmax(8.75rem,1fr))] gap-2" aria-label={`Versions of ${key}, oldest first`}>
              {now.versions.filter((v) => v.key === key).map((v) => <VersionCard key={v.id} v={v} now={now} />)}
            </ol>
          </li>
        ))}
      </ul>
    </section>
  );
}
