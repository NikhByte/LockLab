// Which challenges this browser has solved. Storage can be blocked or full, and that's fine.
const KEY = 'locklab-solved';

export function readSolved(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function writeSolved(list: string[]): void {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* keep it for this visit only */ }
}
