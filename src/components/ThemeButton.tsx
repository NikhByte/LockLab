import { useState } from 'react';

type Theme = 'light' | 'dark';

const current = (): Theme => {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === 'light' || chosen === 'dark') return chosen;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

export function ThemeButton() {
  const [theme, setTheme] = useState(current);
  const next: Theme = theme === 'dark' ? 'light' : 'dark';

  const flip = () => {
    document.documentElement.dataset.theme = next;   // index.html reads the saved choice before the first paint
    try { localStorage.setItem('locklab-theme', next); } catch { /* fine, it lasts for this visit */ }
    setTheme(next);
  };

  return (
    <button type="button" onClick={flip} className="h-9 rounded-lg px-3 text-sm font-medium hover:bg-sunken">
      {next === 'dark' ? 'Dark mode' : 'Light mode'}
    </button>
  );
}
