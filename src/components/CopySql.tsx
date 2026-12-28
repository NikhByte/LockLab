import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { DATABASES } from '../lib/cast.ts';
import { sqlScript } from '../lib/sqlScript.ts';
import { useLabStore } from '../store/useLabStore.ts';

// The scenario as statements to paste into a real database.
export function CopySql() {
  const { scenario, steps, level, db } = useLabStore();
  const [copied, setCopied] = useState(false);
  const [shown, setShown] = useState(false);
  const sql = sqlScript(scenario, steps, level, db);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setShown(true);   // copying isn't allowed here, so show it to select by hand
    }
  };

  return (
    <div className="mb-5">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-line" onClick={copy}>
          {copied ? <Check className="size-4.5" aria-hidden="true" /> : <Copy className="size-4.5" aria-hidden="true" />} <span aria-live="polite">{copied ? 'SQL copied' : 'Copy as SQL'}</span>
        </button>
        <button type="button" className="btn btn-bare" aria-expanded={shown} onClick={() => setShown(!shown)}>{shown ? 'Hide the script' : 'Show the script'}</button>
        <p className="text-sm text-muted">For {DATABASES[db].name}, with one window per person.</p>
      </div>
      {shown && <pre tabIndex={0} aria-label="SQL script" className="mt-3 max-h-96 overflow-auto rounded-xl border border-line bg-surface p-4 font-mono text-sm leading-6">{sql}</pre>}
    </div>
  );
}
