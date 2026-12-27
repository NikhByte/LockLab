import { LEVELS } from '../lib/words.ts';
import { useLabStore } from '../store/useLabStore.ts';

export function LevelPicker() {
  const level = useLabStore((s) => s.level);
  const setLevel = useLabStore((s) => s.setLevel);

  return (
    <fieldset>
      <legend className="mb-2">
        <span className="font-medium">Isolation level.</span>{' '}
        <span className="text-muted">{LEVELS.find((l) => l.id === level)!.means}</span>
      </legend>
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-sunken p-1 sm:grid-cols-4">
        {LEVELS.map((l) => (
          <label
            key={l.id}
            className="relative grid min-h-10 place-items-center rounded-md border border-transparent px-1 text-center text-sm text-muted xl:text-base hover:text-ink has-checked:border-edge has-checked:bg-surface has-checked:font-medium has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink max-sm:min-h-11"
          >
            <input type="radio" name="level" className="absolute -inset-px cursor-pointer appearance-none rounded-md outline-none" checked={l.id === level} onChange={() => setLevel(l.id)} />
            {l.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
