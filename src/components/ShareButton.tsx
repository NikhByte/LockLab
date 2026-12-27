import { useState } from 'react';
import { toHash } from '../lib/shareLink.ts';
import { useLabStore } from '../store/useLabStore.ts';

export function ShareButton() {
  const [copied, setCopied] = useState(false);
  const [link, setLink] = useState('');   // only shown when copying isn't allowed

  const share = async () => {
    const { scenario, level, steps } = useLabStore.getState();
    const url = location.origin + location.pathname + toHash({ id: scenario.id, level, steps });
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
          className="field w-40 min-w-0 font-mono sm:w-72" />
      )}
      <button type="button" onClick={share} className="btn btn-line shrink-0">
        <span aria-live="polite">{copied ? 'Link copied' : 'Copy link'}</span>
      </button>
    </div>
  );
}
