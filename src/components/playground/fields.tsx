import { useId, useState } from 'react';
import type { Unit } from '../../lib/mine.ts';
import { isNumber } from '../../lib/parseStep.ts';

export function Labelled({ label, children, className = '' }: { label: string; children: (id: string) => React.ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="mb-1 block text-sm text-muted">{label}</label>
      {children(id)}
    </div>
  );
}

export function TextField({ label, value, max, onChange, className }: { label: string; value: string; max: number; onChange: (v: string) => void; className?: string }) {
  return (
    <Labelled label={label} className={className}>
      {(id) => <input id={id} className="field" value={value} maxLength={max} autoComplete="off" onChange={(e) => onChange(e.target.value.replace(/\p{Cc}/gu, ''))} />}
    </Labelled>
  );
}

// Keeps whatever is typed, and passes it on once it is a whole number.
export function NumberField({ label, value, min = 0, onChange, className }: { label: string; value: number; min?: number; onChange: (v: number) => void; className?: string }) {
  const [typed, setTyped] = useState<string | null>(null);   // null = just show the real value
  const read = (text: string) => (text.trim() === '' ? NaN : Number(text.replace(/[,₹\s]/g, '')));
  const isFine = (n: number) => isNumber(n) && n >= min;
  const wrong = typed !== null && !isFine(read(typed));
  return (
    <Labelled label={label} className={className}>
      {(id) => <>
        <input id={id} className="field tabular-nums" inputMode="numeric" autoComplete="off" value={typed ?? String(value)}
          aria-invalid={wrong || undefined} aria-describedby={wrong ? `${id}-error` : undefined}
          onChange={(e) => { setTyped(e.target.value); const n = read(e.target.value); if (isFine(n)) onChange(n); }}
          onBlur={() => setTyped(null)} />
        {wrong && <p id={`${id}-error`} role="alert" className="mt-1 text-sm font-medium text-bad">Use a whole number, {min} or more.</p>}
      </>}
    </Labelled>
  );
}

export function Pick<T extends string>({ label, value, options, onChange, className }: {
  label: string; value: T; options: { id: T; name: string; off?: boolean }[]; onChange: (v: T) => void; className?: string;
}) {
  return (
    <Labelled label={label} className={className}>
      {(id) => (
        <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value as T)}>
          {options.map((o) => <option key={o.id} value={o.id} disabled={o.off}>{o.name}</option>)}
        </select>
      )}
    </Labelled>
  );
}

// A value of whatever kind the data is: a number, or yes and no.
export function ValueField({ label, unit, value, onChange, className }: { label: string; unit: Unit; value: number; onChange: (v: number) => void; className?: string }) {
  if (unit !== 'yesno') return <NumberField label={unit === 'money' ? `${label} (₹)` : label} value={value} onChange={onChange} className={className} />;
  return <Pick label={label} value={value >= 1 ? '1' : '0'} options={[{ id: '1', name: 'Yes' }, { id: '0', name: 'No' }]} onChange={(v) => onChange(Number(v))} className={className} />;
}
