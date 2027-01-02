import { useContext, useState } from 'react';
import { Crown, Download, Search, Users, X } from 'lucide-react';
import { pts, teamColor } from '../lib/theme.js';
import { teamStats } from '../lib/auction.js';
import { PlayerAvatar, ShowPhotos, TeamBadge } from './Avatar.jsx';
import { downloadTeamCard } from '../lib/teamCard.js';

const has = (name, q) => name.toLowerCase().includes(q);

/** Squads as they stand: mentor from the master data, captain and players as they are bought. */
function squadsOf(state) {
  return state.teams.map((t) => {
    const bought = state.players.filter((p) => p.status === 'sold' && p.soldTo === t.id);
    const bid = bought.find((p) => p.round === 'Captain Round'); // auctions saved before the team master
    return {
      team: t.name,
      mentor: t.mentor,
      money: teamStats(state, t.id),
      photos: { ...Object.fromEntries(state.players.map((p) => [p.name, p.photo])), ...t.photos },
      captain: t.captain || bid?.name || '',
      retained: t.retained || [],
      players: [...(t.retained || []), ...bought.filter((p) => p !== bid).map((p) => p.name)],
      color: teamColor(state, t.id),
      bought: bought.filter((p) => p !== bid),
    };
  });
}

/** Team squads with search and a team filter. */
export default function Squads({ state, heading = true }) {
  const [query, setQuery] = useState('');
  const [only, setOnly] = useState(null);
  const q = query.trim().toLowerCase();

  const all = squadsOf(state);
  const members = all.reduce((n, s) => n + 1 + (s.captain ? 1 : 0) + s.players.length, 0);
  const teams = all.filter((s) => !only || s.team === only).filter(
    (s) => !q || has(s.team, q) || [s.captain, s.mentor, ...s.players].some((n) => has(n, q)),
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {heading && (
          <div>
            <h2 className="font-display flex items-center gap-2 text-3xl font-extrabold text-navy2">
              <Users size={28} className="text-orange" /> Team squads
            </h2>
            <p className="mt-0.5 text-muted">
              {all.length} teams · {members} members
            </p>
          </div>
        )}
        <label className="relative w-full sm:w-80">
          <span className="sr-only">Find a player</span>
          <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a player or team"
            className="h-11 w-full rounded-xl border border-line bg-white pl-10 pr-10 text-navy2 shadow-sm outline-none placeholder:text-muted/70 focus:border-blue [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-paper hover:text-navy"
              aria-label="Clear search"
            >
              <X size={18} />
            </button>
          )}
        </label>
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        <Chip active={!only} onClick={() => setOnly(null)}>All teams</Chip>
        {all.map((s) => (
          <Chip key={s.team} active={only === s.team} color={s.color} onClick={() => setOnly(only === s.team ? null : s.team)}>
            {s.team}
          </Chip>
        ))}
      </div>

      {teams.length > 0 && (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,19rem),1fr))]">
          {teams.map((s, i) => <SquadCard key={s.team} squad={s} q={q} index={i} canDownload={state.players.length > 0} />)}
        </div>
      )}

      {!teams.length && (
        <div className="card flex flex-col items-center px-6 py-10 text-center">
          <Search size={34} className="text-muted/60" />
          <p className="font-display mt-2 text-xl font-bold text-navy2">No one called “{query.trim()}”</p>
          <button onClick={() => { setQuery(''); setOnly(null); }} className="mt-3 rounded-xl bg-navy px-4 py-2 font-semibold text-white hover:bg-navy2">
            Show all teams
          </button>
        </div>
      )}
    </section>
  );
}

function SquadCard({ squad, q, index, canDownload }) {
  const { team, captain, mentor, retained, players, color, photos, money } = squad;
  return (
    <article className="card flex animate-rise flex-col overflow-hidden" style={{ animationDelay: `${index * 60}ms` }}>
      <header
        className="relative overflow-hidden px-4 py-4 text-white"
        style={{ background: `linear-gradient(135deg, ${color} 0%, ${color}e6 55%, ${color}b3 100%)` }}
      >
        <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-12 right-14 h-24 w-24 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-3">
          <TeamBadge name={team} color="#ffffff40" size={46} />
          <div className="leading-tight">
            <h3 className="font-display text-2xl font-bold"><Hl text={team} q={q} /></h3>
            <div className="text-sm font-semibold opacity-85">{players.length + (mentor ? 1 : 0) + (captain ? 1 : 0)} member{players.length || captain ? 's' : ''}</div>
          </div>
        </div>
      </header>

      <dl className="grid grid-cols-3 gap-2 px-3 pt-3 text-center">
        {[['Purse left', money.purse], ['Spent', money.spent], ['Max bid', money.slots > 0 ? money.maxBid : null]].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-paper px-1 py-2">
            <dt className="text-xs font-semibold text-muted">{label}</dt>
            <dd className="num font-display text-xl font-bold text-navy2">{value === null ? '—' : pts(value)}</dd>
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-2 gap-2 p-3 pb-1">
        {captain && <Leader role="Captain" name={captain} src={photos[captain]} color={color} q={q} />}
        {mentor && <Leader role="Mentor" name={mentor} color={color} q={q} />}
      </div>

      <ol className="p-2 pt-1">
        {players.map((n, i) => (
          <li
            key={n}
            className={`flex items-center gap-2.5 rounded-xl px-2 py-1.5 ${q && has(n, q) ? 'bg-orange/15' : i % 2 ? '' : 'bg-paper/70'}`}
          >
            <span className="team-ink num w-5 shrink-0 text-right text-sm font-bold" style={{ '--team': color }}>{i + 1}</span>
            <PlayerAvatar src={photos[n]} name={n} jersey={color} size={32} />
            <span className="leading-tight text-navy2"><Hl text={n} q={q} /></span>
            {retained.includes(n) && <span className="ml-auto text-xs font-semibold text-[#B4560C]">Retained</span>}
          </li>
        ))}
      </ol>

      {canDownload && <DownloadImage squad={squad} />}
    </article>
  );
}

function DownloadImage({ squad }) {
  const showPhotos = useContext(ShowPhotos);
  const [status, setStatus] = useState(''); // '', 'busy' or 'failed'
  const download = async () => {
    setStatus('busy');
    try {
      await downloadTeamCard(squad, showPhotos);
      setStatus('');
    } catch {
      setStatus('failed');
    }
  };
  return (
    <button
      onClick={download}
      disabled={status === 'busy'}
      aria-label={`Download ${squad.team} as an image`}
      className="mx-3 mb-3 mt-auto flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-line font-semibold text-navy hover:bg-paper disabled:opacity-60"
    >
      <Download size={18} />
      {status === 'busy' ? 'Creating image…' : status === 'failed' ? 'Could not create, try again' : 'Download image'}
    </button>
  );
}

function Leader({ role, name, src, color, q }) {
  const captain = role === 'Captain';
  return (
    <div
      className={`flex flex-col items-center gap-1 rounded-2xl px-2 py-3 text-center ${q && has(name, q) ? 'ring-2 ring-orange' : ''}`}
      style={{ background: `${color}12`, border: `1px solid ${color}33` }}
    >
      <div className="relative">
        <PlayerAvatar src={src} name={name} category={captain ? 'captain' : ''} jersey={color} size={54} />
        <span
          className="absolute -bottom-0.5 -right-1 grid h-6 w-6 place-items-center rounded-full border-2 border-white text-xs font-extrabold text-white"
          style={{ background: captain ? color : '#F5821F' }}
          aria-hidden="true"
        >
          {captain ? 'C' : <Crown size={12} />}
        </span>
      </div>
      <span className="team-ink text-[0.68rem] font-bold uppercase tracking-[0.14em]" style={{ '--team': color }}>{role}</span>
      <span className="text-sm font-semibold leading-tight text-navy2"><Hl text={name} q={q} /></span>
    </div>
  );
}

function Chip({ active, color = '#263A80', onClick, children }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex min-h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap transition-colors ${
        active ? 'border-transparent text-white shadow-sm' : 'border-line bg-white text-navy hover:bg-paper'
      }`}
      style={active ? { background: color } : undefined}
    >
      {!active && color !== '#263A80' && <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />}
      {children}
    </button>
  );
}

/** Text with the searched part marked. */
function Hl({ text, q }) {
  const i = q ? text.toLowerCase().indexOf(q) : -1;
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-orange/30 px-0.5 text-inherit">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}
