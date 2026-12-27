import { FlaskConical, Plus } from 'lucide-react';
import { usePlayground } from '../../store/usePlayground.ts';

const card = 'flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 py-1.5 font-medium whitespace-nowrap hover:border-edge hover:bg-surface aria-[current]:border-ink aria-[current]:bg-surface';

function Notice({ text, action, onClick }: { text: string; action: string; onClick: () => void }) {
  return (
    <p role="status" className="mt-2 flex flex-wrap items-center gap-x-3 rounded-xl border border-line bg-surface px-4 py-2">
      {text} <button type="button" className="link" onClick={onClick}>{action}</button>
    </p>
  );
}

export function MineRow() {
  const { saved, draft, isGuest, removed, open, pick, keep, bringBack } = usePlayground();
  if (saved.length === 0 && !draft && !removed) return null;
  return (
    <div>
      <nav aria-label="My scenarios" className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
        <ul className="flex gap-2 pb-1">
          {saved.map((m) => (
            <li key={m.id}>
              <button type="button" className={card} aria-current={m.id === draft?.id ? 'true' : undefined} onClick={() => open(m.id)}>
                <FlaskConical className="size-5 shrink-0 text-muted" aria-hidden="true" /> {m.name.trim() || 'No name yet'}
              </button>
            </li>
          ))}
          <li>
            <button type="button" className={card} aria-current={draft ? undefined : 'true'} onClick={pick}>
              <Plus className="size-5 shrink-0" aria-hidden="true" /> New scenario
            </button>
          </li>
        </ul>
      </nav>
      {isGuest && <Notice text="This one came from a link." action="Keep a copy" onClick={keep} />}
      {removed && <Notice text={`Deleted ${removed.name.trim() || 'the scenario'}.`} action="Bring it back" onClick={bringBack} />}
    </div>
  );
}
