import { useLabStore } from '../store/useLabStore.ts';

// Small screens show one of these at a time. Wide screens show all of them.
export type View = 'steps' | 'inside' | 'fix';

export function showView(view: View): void {
  useLabStore.getState().setView(view);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // wait a frame, because the view may still be hidden
  requestAnimationFrame(() => {
    document.getElementById(view)?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  });
}
