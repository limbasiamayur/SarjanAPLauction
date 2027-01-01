// Visual helpers: team colours and stable per-name variation for avatars.

// Distinct team colours that read well on white and sit with the APL brand.
export const TEAM_COLORS = ['#1D4ED8', '#B8440A', '#6D28D9', '#0B6E87', '#BE2A5E', '#3F6C0B', '#9A4A07', '#BE123C', '#0F766E', '#4338CA', '#A21CAF', '#475569'];

export function teamColor(state, teamId) {
  const i = state.teams.findIndex((t) => t.id === teamId);
  return i < 0 ? '#64748B' : TEAM_COLORS[i % TEAM_COLORS.length];
}

/** Small stable hash so the same name always gets the same avatar. */
export function hash(str) {
  let h = 2166136261;
  for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function initials(name, max = 2) {
  return String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase())
    .filter((c, i, a) => i === 0 || i === a.length - 1) // first + last name
    .slice(0, max)
    .join('');
}

export const pts = (n) => Number(n).toLocaleString('en-IN');

/** Light is the default; the choice is remembered in this browser. */
export const isDark = () => document.documentElement.classList.contains('dark');
export function setDark(on) {
  document.documentElement.classList.toggle('dark', on);
  try { localStorage.setItem('apl-theme', on ? 'dark' : 'light'); } catch { /* storage full */ }
}
export function loadTheme() {
  try { if (localStorage.getItem('apl-theme') === 'dark') document.documentElement.classList.add('dark'); } catch { /* no storage */ }
}
