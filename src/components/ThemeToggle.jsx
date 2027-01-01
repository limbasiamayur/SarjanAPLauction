import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { isDark, setDark } from '../lib/theme.js';

export default function ThemeToggle({ className = '' }) {
  const [dark, set] = useState(isDark);
  const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
  return (
    <button
      onClick={() => { setDark(!dark); set(!dark); }}
      aria-label={label}
      title={label}
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-navy hover:bg-paper ${className}`}
    >
      {dark ? <Sun size={20} /> : <Moon size={20} />}
    </button>
  );
}
