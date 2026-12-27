import { usePlayground } from '../../store/usePlayground.ts';

const item = 'min-h-9 rounded-lg px-4 font-medium text-muted hover:text-ink aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-sm max-lg:min-h-11 max-lg:flex-1';

export function PlaceSwitch() {
  const isOpen = usePlayground((s) => s.isOpen);
  const enter = usePlayground((s) => s.enter);
  const leave = usePlayground((s) => s.leave);
  return (
    <div role="group" aria-label="Where to be" className="flex gap-1 rounded-xl bg-sunken p-1 max-lg:order-last max-lg:col-span-full">
      <button type="button" className={item} aria-pressed={!isOpen} onClick={leave}>Stories</button>
      <button type="button" className={item} aria-pressed={isOpen} onClick={enter}>My playground</button>
    </div>
  );
}
