import { useEffect, useState } from 'react';
import { useLabStore } from '../store/useLabStore.ts';
import { fromHash } from './shareLink.ts';

// Opens the lab in the address bar, now and whenever the address changes. Returns true if the link was broken.
export function openLabFromAddress(): boolean {
  const shared = fromHash(location.hash);
  if (shared === 'broken') return true;
  if (shared !== 'none') useLabStore.getState().load(shared.id, shared.level, shared.steps);
  return false;
}

export function useSharedLab(): [boolean, () => void] {
  const [broken, setBroken] = useState(openLabFromAddress);
  useEffect(() => {
    const onChange = () => setBroken(openLabFromAddress());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return [broken, () => setBroken(false)];
}
