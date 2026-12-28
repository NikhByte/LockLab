import { useState } from 'react';
import { mineOf } from '../lib/compile.ts';
import { problemsIn } from '../lib/mine.ts';
import { toHash } from '../lib/shareLink.ts';
import { useLabStore } from '../store/useLabStore.ts';

export function ShareButton() {
  const [copied, setCopied] = useState(false);
  const [link, setLink] = useState('');   // only shown when copying isn't allowed

  const mine = useLabStore((s) => mineOf(s.scenario));
  const unfinished = mine !== undefined && problemsIn(mine).length > 0;

  const share = async () => {
    const { scenario, db, level, steps } = useLabStore.getState(), mine = mineOf(scenario);
    const url = location.origin + location.pathname + toHash(mine ? { mine, db, level, steps } : { id: scenario.id, db, level, steps });
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setLink(url);
    }
  };

  return (
    <div className="flex min-w-0 items-center gap-2">
      {link && (
        <input readOnly value={link} aria-label="Link to this lab" autoFocus onFocus={(e) => e.target.select()} onBlur={() => setLink('')}
          className="field w-72 font-mono max-sm:absolute max-sm:inset-x-4 max-sm:top-18 max-sm:z-30 max-sm:w-auto" />
      )}
      <button type="button" onClick={share} disabled={unfinished} title={unfinished ? 'Finish the scenario first' : undefined} className="btn btn-line shrink-0">
        <span aria-live="polite">{copied ? 'Link copied' : 'Copy link'}</span>
      </button>
    </div>
  );
}
