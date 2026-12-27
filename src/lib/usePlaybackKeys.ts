import { useEffect } from 'react';
import { useLabStore } from '../store/useLabStore.ts';

// Arrow keys step, space plays. Stay out of the way when a control already uses the key.
export function usePlaybackKeys(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !(e.target instanceof Element)) return;
      if (e.target.closest('input, select, textarea')) return;
      const { forward, back, togglePlay } = useLabStore.getState();
      if (e.key === 'ArrowRight') forward();
      else if (e.key === 'ArrowLeft') back();
      else if (e.key === ' ' && !e.target.closest('button, summary, a')) togglePlay();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
