import { useEffect, useState } from 'react';
import { useLabStore } from '../store/useLabStore.ts';
import { usePlayground } from '../store/usePlayground.ts';
import { fromHash } from './shareLink.ts';

// Opens the lab in the address bar, if there is one. Returns true if the link was broken.
export function openLabFromAddress(): boolean {
  const shared = fromHash(location.hash);
  if (shared === 'broken') return true;
  if (shared === 'none') return false;
  useLabStore.getState().setDb(shared.db);
  if (shared.mine) usePlayground.getState().visit(shared.mine, shared.level, shared.steps);
  else {
    usePlayground.getState().leave();
    useLabStore.getState().load(shared.id, shared.level, shared.steps);
  }
  return false;
}

export function useSharedLab(brokenAtStart: boolean): [boolean, () => void] {
  const [broken, setBroken] = useState(brokenAtStart);
  useEffect(() => {
    const onChange = () => setBroken(openLabFromAddress());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return [broken, () => setBroken(false)];
}
