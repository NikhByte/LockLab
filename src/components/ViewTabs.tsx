import { showView, type View } from '../lib/showView.ts';
import { useLabStore } from '../store/useLabStore.ts';

const VIEWS: { id: View; name: string }[] = [
  { id: 'steps', name: 'Steps' },
  { id: 'inside', name: 'Inside the database' },
  { id: 'fix', name: 'Fix it' },
];

// Phones and tablets only. Wide screens have room for everything at once.
export function ViewTabs() {
  const view = useLabStore((s) => s.view);
  return (
    <div role="group" aria-label="Show" className="sticky top-0 z-10 -mx-4 flex gap-1 border-b border-line bg-bg px-4 lg:hidden">
      {VIEWS.map((v) => (
        <button key={v.id} type="button" aria-pressed={v.id === view} onClick={() => showView(v.id)}
          className="btn -mb-px flex-auto rounded-none border-b-2 border-transparent px-2 text-muted aria-pressed:border-ink aria-pressed:text-ink">
          {v.name}
        </button>
      ))}
    </div>
  );
}
