import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';

type Theme = 'light' | 'dark';

// Light unless somebody chose dark, whatever their device is set to.
const current = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
const BAR: Record<Theme, string> = { light: '#e9e7e2', dark: '#0a0d14' };   // the browser's own bar on phones

export function ThemeButton() {
  const [theme, setTheme] = useState(current);
  const next: Theme = theme === 'dark' ? 'light' : 'dark';

  const flip = () => {
    document.documentElement.dataset.theme = next;   // index.html reads the saved choice before the first paint
    document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = BAR[next];
    try { localStorage.setItem('locklab-theme', next); } catch { /* fine, it lasts for this visit */ }
    setTheme(next);
  };

  return (
    <button type="button" onClick={flip} className="btn btn-bare max-sm:btn-icon">
      {next === 'dark' ? <Moon className="size-5" aria-hidden="true" /> : <Sun className="size-5" aria-hidden="true" />}
      <span className="max-sm:sr-only">{next === 'dark' ? 'Dark mode' : 'Light mode'}</span>
    </button>
  );
}
