import { LEVELS } from '../lib/words.ts';
import { useLabStore } from '../store/useLabStore.ts';

export function LevelPicker() {
  const level = useLabStore((s) => s.level);
  const setLevel = useLabStore((s) => s.setLevel);

  return (
    <fieldset>
      <legend className="mb-1.5 text-[13px] font-medium">Isolation level</legend>
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-sunken p-1 sm:grid-cols-4">
        {LEVELS.map((l) => (
          <label
            key={l.id}
            className="rounded-md px-2 py-1.5 text-center text-sm text-muted has-checked:bg-surface has-checked:font-medium has-checked:text-ink has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-ink"
          >
            <input type="radio" name="level" className="sr-only" checked={l.id === level} onChange={() => setLevel(l.id)} />
            {l.name}
          </label>
        ))}
      </div>
      <p className="mt-1.5 text-[13px] text-muted">{LEVELS.find((l) => l.id === level)!.means}</p>
    </fieldset>
  );
}
