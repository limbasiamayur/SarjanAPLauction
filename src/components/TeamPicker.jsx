import { useState } from 'react';
import { Search } from 'lucide-react';
import { buyBlock, teamStats } from '../lib/auction.js';
import { pts, teamColor } from '../lib/theme.js';
import { TeamBadge } from './Avatar.jsx';

/** "Bought by": every team with its captain, searchable by either name. Enter picks the only match. */
export default function TeamPicker({ state, player, selected, onSelect, fill = false }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const teams = state.teams.filter((t) => `${t.name} ${t.captain}`.toLowerCase().includes(q));
  const choose = (t) => { onSelect(t); setQuery(''); };
  const onKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const open = teams.filter((t) => !buyBlock(state, t.id, player));
    if (q && open.length === 1) choose(open[0]);
  };
  return (
    <div className={fill ? 'flex min-h-0 flex-1 flex-col' : ''}>
      <label className="relative mb-2 block shrink-0">
        <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/60" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label="Search team or captain"
          placeholder="Search team or captain"
          className="h-11 w-full rounded-xl border-2 border-white/20 bg-white/10 pl-10 pr-3 text-base text-white placeholder:text-white/60"
        />
      </label>
      <div className={`grid auto-rows-max content-start gap-2 ${fill ? 'min-h-14 flex-1 overflow-y-auto pr-1 [grid-template-columns:repeat(auto-fill,minmax(min(100%,9.5rem),1fr))]' : '[grid-template-columns:repeat(auto-fill,minmax(min(100%,10rem),1fr))]'}`}>
        {teams.map((t) => {
          const block = buyBlock(state, t.id, player);
          const on = selected === t.id;
          return (
            <button
              key={t.id}
              onClick={() => choose(t)}
              aria-pressed={on}
              title={block ? block.message : undefined}
              className={`flex items-center gap-2 rounded-xl border-2 px-2 ${fill ? 'min-h-14 py-0.5' : 'min-h-16 py-1.5'} text-left transition ${
                on ? 'border-white bg-white text-navy2 shadow-lg' : block ? 'border-transparent bg-white/5 opacity-40' : 'border-white/15 bg-white/10 hover:bg-white/20'
              }`}
            >
              <TeamBadge name={t.name} color={teamColor(state, t.id)} size={30} />
              <span className="flex-1 leading-tight">
                <span className="block text-base font-bold">{t.name}</span>
                <span className="block text-sm">{t.captain}</span>
                <span className={`num block text-xs ${on ? 'text-muted' : 'text-white/65'}`}>
                  {block ? block.label : `max ${pts(teamStats(state, t.id).maxBid)}`}
                </span>
              </span>
            </button>
          );
        })}
        {!teams.length && <p className="text-sm text-white/75">No team or captain matches.</p>}
      </div>
    </div>
  );
}
