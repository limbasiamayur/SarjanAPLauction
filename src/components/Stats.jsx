import { useState } from 'react';
import { Modal } from './Modal.jsx';
import DataTable from './DataTable.jsx';
import { auctionStats } from '../lib/stats.js';
import { pts } from '../lib/theme.js';

const TABS = ['Overview', 'Teams', 'Rounds', 'Players'];
const TEAM_METRICS = { Spent: 'spent', 'Purse left': 'left', 'Purse used %': 'used', 'Average price': 'average', 'Average Sabha': 'sabha' };
const ROUND_METRICS = { 'Total spent': 'spent', 'Average price': 'average', 'Highest bid': 'top' };

/** Auction figures in four views. Bars can be clicked to drill down; every table can be sorted. */
export default function StatsDialog({ state, onClose }) {
  const s = auctionStats(state);
  const [tab, setTab] = useState('Overview');
  const [team, setTeam] = useState('');
  const [round, setRound] = useState('');
  const [query, setQuery] = useState('');
  const [teamMetric, setTeamMetric] = useState('Spent');
  const [roundMetric, setRoundMetric] = useState('Total spent');

  const name = (id) => state.teams.find((t) => t.id === id)?.name || '';
  const sales = state.players
    .filter((p) => p.status === 'sold')
    .map((p) => ({ id: p.id, player: p.name, team: name(p.soldTo), round: p.round, price: p.price }));
  const rounds = s.rounds.map((r) => ({ ...r, top: r.highest?.price ?? 0 }));
  const openTeam = (t) => { setTeam(t); setTab('Teams'); };

  const q = query.trim().toLowerCase();
  const shown = sales.filter((x) => (!team || x.team === team) && (!round || x.round === round) && (!q || x.player.toLowerCase().includes(q)));

  return (
    <Modal title="Statistics" onClose={onClose} wide="xl">
      <div role="tablist" aria-label="Statistics views" className="mb-5 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`min-h-11 rounded-full px-5 font-semibold ${tab === t ? 'bg-navy text-white' : 'bg-paper text-navy hover:brightness-95'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'Overview' && (
        <>
          <dl className="grid gap-3 sm:grid-cols-3">
            <Figure label="Highest bid" value={s.highest ? pts(s.highest.price) : '—'} note={s.highest ? `${s.highest.team} for ${s.highest.player}` : 'No sale yet'} />
            <Figure label="Players sold" value={`${s.sold} / ${s.players}`} />
            <Figure label="Total spent" value={pts(s.spent)} />
            <Figure label="Average price" value={s.sold ? pts(s.average) : '—'} />
            <Figure label="Biggest jump over base" value={s.biggestJump ? `+${pts(s.biggestJump.jump)}` : '—'} note={s.biggestJump ? `${s.biggestJump.player}: ${pts(s.biggestJump.base)} → ${pts(s.biggestJump.price)} (${s.biggestJump.team})` : 'No sale above base yet'} />
            <Figure label="Sold at base price" value={s.atBase} />
          </dl>
          <Heading>Spent by team</Heading>
          <Bars rows={s.teams.map((t) => ({ label: t.team, value: t.spent }))} onPick={openTeam} hint="Select a bar to see that team." />
          <Heading>Top 5 buys</Heading>
          <Sales label="Top 5 buys" rows={[...sales].sort((a, b) => b.price - a.price).slice(0, 5)} />
        </>
      )}

      {tab === 'Teams' && (
        <>
          <Select label="Compare teams by" value={teamMetric} onChange={setTeamMetric} options={Object.keys(TEAM_METRICS)} />
          <Bars
            rows={s.teams.map((t) => ({ label: t.team, value: t[TEAM_METRICS[teamMetric]] ?? 0 }))}
            picked={team}
            onPick={(t) => setTeam(team === t ? '' : t)}
            hint="Select a bar to see that team's players; select it again to clear."
          />
          {team && (
            <>
              <Heading>{team}: players bought</Heading>
              <Sales label={`${team} players`} rows={sales.filter((x) => x.team === team)} />
            </>
          )}
          <Heading>All teams</Heading>
          <DataTable
            label="Team statistics"
            rows={s.teams}
            rowKey={(t) => t.id}
            columns={[
              { label: 'Team', value: (t) => t.team },
              { label: 'Bought', value: (t) => t.bought },
              { label: 'Spent', value: (t) => t.spent, cell: (t) => pts(t.spent) },
              { label: 'Used', value: (t) => t.used, cell: (t) => `${t.used}%` },
              { label: 'Left', value: (t) => t.left, cell: (t) => <b>{pts(t.left)}</b> },
              { label: 'Still needed', value: (t) => t.needed, cell: (t) => pts(t.needed) },
              { label: 'Costliest', value: (t) => t.highest?.price, cell: (t) => (t.highest ? <Two top={pts(t.highest.price)} sub={t.highest.player} /> : '—') },
              { label: 'Average', value: (t) => (t.bought ? t.average : null), cell: (t) => (t.bought ? pts(t.average) : '—') },
              { label: 'Avg Sabha', value: (t) => t.sabha, cell: (t) => t.sabha ?? '—' },
            ]}
          />
          <p className="mt-3 text-sm text-muted">Still needed = base prices of the rounds the team has yet to buy in. Avg Sabha counts bought players only.</p>
        </>
      )}

      {tab === 'Rounds' && (
        <>
          <Select label="Compare rounds by" value={roundMetric} onChange={setRoundMetric} options={Object.keys(ROUND_METRICS)} />
          <Bars
            rows={rounds.map((r) => ({ label: r.round, value: r[ROUND_METRICS[roundMetric]] }))}
            picked={round}
            onPick={(r) => setRound(round === r ? '' : r)}
            hint="Select a bar to see that round's sales; select it again to clear."
          />
          {round && (
            <>
              <Heading>{round}: sales</Heading>
              <Sales label={`${round} sales`} rows={sales.filter((x) => x.round === round)} />
            </>
          )}
          <Heading>All rounds</Heading>
          <DataTable
            label="Round statistics"
            rows={rounds}
            rowKey={(r) => r.round}
            columns={[
              { label: 'Round', value: (r) => r.round },
              { label: 'Sold', value: (r) => r.sold, cell: (r) => `${r.sold} / ${r.players}` },
              { label: 'Base', value: (r) => r.base, cell: (r) => pts(r.base) },
              { label: 'Highest', value: (r) => r.highest?.price, cell: (r) => (r.highest ? <Two top={pts(r.highest.price)} sub={`${r.highest.team} · ${r.highest.player}`} /> : '—') },
              { label: 'Lowest', value: (r) => r.lowest?.price, cell: (r) => (r.lowest ? pts(r.lowest.price) : '—') },
              { label: 'Average', value: (r) => (r.sold ? r.average : null), cell: (r) => (r.sold ? <Two top={pts(r.average)} sub={`${r.average >= r.base ? '+' : '−'}${pts(Math.abs(r.average - r.base))} vs base`} /> : '—') },
              { label: 'Total', value: (r) => r.spent, cell: (r) => pts(r.spent) },
            ]}
          />
        </>
      )}

      {tab === 'Players' && (
        <>
          <div className="mb-3 flex flex-wrap items-end gap-3">
            <label className="text-sm font-semibold text-muted">
              Player
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name" className="mt-1 block h-11 rounded-xl border-2 border-line bg-white px-3 text-base text-navy2" />
            </label>
            <Select label="Team" value={team} onChange={setTeam} options={state.teams.map((t) => t.name)} all="All teams" />
            <Select label="Round" value={round} onChange={setRound} options={s.rounds.map((r) => r.round)} all="All rounds" />
            <p className="ml-auto text-navy2" role="status"><b>{shown.length}</b> sold · <b>{pts(shown.reduce((sum, x) => sum + x.price, 0))}</b> spent</p>
          </div>
          <Sales label="All sales" rows={shown} />
        </>
      )}
    </Modal>
  );
}

function Sales({ label, rows }) {
  return (
    <DataTable
      label={label}
      rows={rows}
      rowKey={(x) => x.id}
      empty="No sale yet."
      columns={[
        { label: 'Player', value: (x) => x.player },
        { label: 'Team', value: (x) => x.team },
        { label: 'Round', value: (x) => x.round },
        { label: 'Price', value: (x) => x.price, cell: (x) => pts(x.price) },
      ]}
    />
  );
}

/** Horizontal bars in one colour, largest first, each labelled with its value. */
function Bars({ rows, picked, onPick, hint }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <>
      <ul className="space-y-1">
        {[...rows].sort((a, b) => b.value - a.value).map((r) => (
          <li key={r.label}>
            <button
              onClick={() => onPick(r.label)}
              aria-pressed={picked === r.label}
              title={`${r.label}: ${pts(r.value)}`}
              className={`grid w-full grid-cols-[minmax(5rem,10rem)_1fr_4.5rem] items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-paper ${picked === r.label ? 'bg-paper ring-2 ring-blue' : ''}`}
            >
              <span className="truncate font-semibold text-navy2">{r.label}</span>
              <span className="block h-4"><span className="block h-full rounded-r bg-blue transition-[width]" style={{ width: `${(r.value / max) * 100}%` }} /></span>
              <span className="num text-right font-bold text-navy2">{pts(r.value)}</span>
            </button>
          </li>
        ))}
      </ul>
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
    </>
  );
}

function Select({ label, value, onChange, options, all }) {
  return (
    <label className="mb-2 inline-block text-sm font-semibold text-muted">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 block h-11 rounded-xl border-2 border-line bg-white px-3 text-base text-navy2">
        {all && <option value="">{all}</option>}
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
}

const Heading = ({ children }) => <h3 className="font-display mb-2 mt-6 text-2xl font-bold text-navy">{children}</h3>;

const Two = ({ top, sub }) => (<><b>{top}</b><span className="block text-sm text-muted">{sub}</span></>);

function Figure({ label, value, note }) {
  return (
    <div className="rounded-2xl bg-paper p-4">
      <dt className="text-sm font-semibold text-muted">{label}</dt>
      <dd className="font-display num text-3xl font-extrabold text-navy2">{value}</dd>
      {note && <dd className="text-sm text-muted">{note}</dd>}
    </div>
  );
}
