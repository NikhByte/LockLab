import { parseMine, type Mine } from './mine.ts';

// Scenarios people made, kept in this browser. Storage can be blocked, full or edited by hand, and that's fine.
const KEY = 'locklab-mine';
export const MAX_SAVED = 30;

export function readMine(): Mine[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.map(parseMine).filter((m) => m !== null).slice(0, MAX_SAVED) : [];
  } catch {
    return [];
  }
}

export function writeMine(list: Mine[]): void {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* keep them for this visit only */ }
}
