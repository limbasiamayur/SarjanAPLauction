import { useEffect, useState } from 'react';
import ThemeToggle from './ThemeToggle.jsx';
import { ArrowRight, AlertTriangle, CheckCircle2, Crown, Upload, Download } from 'lucide-react';
import { checkData, mergeMasters, sortRounds } from '../lib/auction.js';
import { downloadPlayerTemplate, downloadTeamTemplate, parseTeamMaster, parseWorkbook, saveMasterSheet } from '../lib/excel.js';
import { PlayerAvatar, TeamBadge } from './Avatar.jsx';
import TeamMembers from './TeamMembers.jsx';
import Logo from './Logo.jsx';
import DataTable from './DataTable.jsx';
import RoundSetup from './RoundSetup.jsx';
import { TEAM_COLORS } from '../lib/theme.js';

export default function ImportScreen({ data, onLoad, onStart, onLogout }) {
  const [error, setError] = useState('');
  const [step, setStep] = useState(() => localStorage.getItem('apl-setup-step') || 'players'); // players | rounds
  useEffect(() => localStorage.setItem('apl-setup-step', step), [step]);

  // The two masters are uploaded separately; each upload replaces only its own half.
  const upload = (kind) => async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow the same file to be picked again after editing it
    if (!file) return;
    const old = { players: [], teams: [], roundRules: {}, warnings: [], ...data };
    try {
      const buf = await file.arrayBuffer();
      if (kind === 'teams') {
        const teams = parseTeamMaster(buf);
        if (!teams.length) throw new Error('empty');
        onLoad({ ...old, teams });
      } else {
        const { players, roundRules, warnings } = parseWorkbook(buf);
        if (!players.length) throw new Error('empty');
        saveMasterSheet(buf); // kept for the download with team and price
        // Keep round prices already typed in when a corrected player file is uploaded.
        onLoad({ ...old, players, warnings, roundRules: { ...old.roundRules, ...roundRules } });
      }
      setError('');
    } catch {
      setError(`Could not read any ${kind} from "${file.name}". Check it against the ${kind === 'teams' ? 'team' : 'player'} template.`);
    }
  };

  const teams = data?.teams || [];
  const merged = mergeMasters(teams, data?.players || []);
  const ready = teams.length > 0 && (data?.players || []).length > 0; // both files are in
  // One purse for every team, set on the Round setup screen.
  const auction = data && { ...data, teams: teams.map((t) => ({ ...t, purse: data.purse })), players: merged.players };
  const checked = ready ? checkData(auction, { money: false }) : { problems: [], notes: [] };
  const problems = ready ? [...merged.problems, ...checked.problems] : [];
  const warnings = data ? [...(data.warnings || []), ...(ready ? [...merged.notes, ...checked.notes] : [])] : [];
  const rounds = sortRounds(merged.players.map((p) => p.round));

  const start = () =>
    onStart({
      teams: teams.map((t) => ({ name: t.name.trim(), mentor: t.mentor.trim(), captain: t.captain.trim(), retained: t.retained, photos: t.photos, purse: data.purse })),
      players: merged.players,
      roundRules: data.roundRules,
      squadSize: data.squadSize,
    });

  if (ready && !problems.length && step === 'rounds')
    return (
      <RoundSetup
        data={auction}
        onChange={(roundRules) => onLoad({ ...data, roundRules })}
        onPurse={(purse) => onLoad({ ...data, purse })}
        onSquadSize={(squadSize) => onLoad({ ...data, squadSize })}
        onBack={() => setStep('players')}
        onStart={start}
      />
    );

  return (
    <main className="min-h-dvh">
      {onLogout && (
        <button onClick={onLogout} className="absolute right-3 top-4 z-10 min-h-11 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-paper">
          Log out
        </button>
      )}
      <ThemeToggle className="absolute left-3 top-4 z-10" />
      {/* Hero */}
      <section className="relative overflow-hidden bg-white py-8">
        <div className="streak absolute inset-x-0 top-0 h-2" />
        <div className="mx-auto flex max-w-3xl flex-col items-center px-4 text-center">
          <div className="animate-reveal"><Logo size="md" /></div>
          <h1 className="font-display mt-6 text-4xl font-extrabold leading-[1.05] text-navy2 sm:text-6xl">Player Auction 2026</h1>
          <p className="mt-3 flex items-center gap-2 text-lg text-muted">
            {ready ? (
              <><CheckCircle2 size={22} className="text-win" /> {merged.players.length} players to auction · {teams.length} teams · {rounds.length} rounds</>
            ) : 'Upload the player master and the team master to begin.'}
          </p>
          <div className="mt-5 grid w-full max-w-xl gap-3 sm:grid-cols-2">
            <MasterUpload title="Player master" count={data?.players?.length || 0} unit="players" onUpload={upload('players')} onTemplate={downloadPlayerTemplate} />
            <MasterUpload title="Team master" count={teams.length} unit="teams" onUpload={upload('teams')} onTemplate={downloadTeamTemplate} />
          </div>
          {error && (
            <div className="mt-6 flex items-center gap-3 rounded-xl bg-lose/10 px-5 py-3 text-left text-lg font-semibold text-lose">
              <AlertTriangle className="shrink-0" /> {error}
            </div>
          )}
        </div>
        <div className="streak absolute inset-x-0 bottom-0 h-1" />
      </section>

      {data && (
        <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
          {warnings.length > 0 && (
            <ul className="space-y-1 rounded-2xl border border-orange/30 bg-orange/10 px-5 py-4 text-lg text-[#9A4A0B]">
              {warnings.map((w) => (
                <li key={w} className="flex gap-2"><AlertTriangle size={20} className="mt-1 shrink-0" /> {w}</li>
              ))}
            </ul>
          )}

          {teams.length > 0 && (
          <section className="card animate-rise p-5 sm:p-6">
            <h2 className="font-display mb-4 text-2xl font-bold text-navy2">Teams</h2>
            <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,16rem),1fr))]">
              {teams.map((t, i) => (
                <div key={`${t.name}-${i}`} className="flex items-center gap-3 rounded-2xl bg-paper p-3">
                  <TeamBadge name={t.name} color={TEAM_COLORS[i % TEAM_COLORS.length]} size={42} />
                  <div className="leading-tight">
                    <div className="team-ink font-display text-lg font-bold" style={{ '--team': TEAM_COLORS[i % TEAM_COLORS.length] }}>{t.name}</div>
                    {t.mentor && (
                      <div className="flex items-start gap-1 text-sm text-muted"><Crown size={13} className="mt-0.5 shrink-0 text-orange" /> {t.mentor}</div>
                    )}
                    <TeamMembers team={t} />
                  </div>
                </div>
              ))}
            </div>
          </section>
          )}

          {merged.players.length > 0 && <PlayersByRound players={merged.players} rounds={rounds} />}

          <div className="sticky bottom-0 -mx-4 flex flex-col items-center gap-2 border-t border-line bg-white/90 px-4 py-4 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
            {problems.map((p) => (
              <div key={p} className="text-center font-semibold text-lose">{p}</div>
            ))}
            <button
              disabled={!ready || problems.length > 0}
              onClick={() => setStep('rounds')}
              className="font-display flex min-h-16 w-full max-w-md items-center justify-center gap-3 rounded-2xl bg-gradient-to-b from-[#C2570A] to-[#A94A06] text-3xl font-extrabold tracking-wide text-white shadow-[0_12px_30px_rgba(245,130,31,0.35)] transition hover:brightness-105 disabled:opacity-40"
            >
              NEXT: ROUND SETUP <ArrowRight size={30} />
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

function MasterUpload({ title, count, unit, onUpload, onTemplate }) {
  return (
    <div className="rounded-2xl border border-line bg-paper p-4">
      <div className="font-display text-xl font-bold text-navy2">{title}</div>
      <div className="mb-3 text-sm text-muted">{count ? `${count} ${unit} loaded` : 'Not uploaded yet'}</div>
      <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-navy px-4 font-semibold text-white hover:bg-navy2">
        <Upload size={20} /> {count ? 'Upload again' : 'Upload'}
        <input type="file" aria-label={`Upload ${title}`} accept=".xlsx,.xls,.csv" onChange={onUpload} className="sr-only" />
      </label>
      <button onClick={onTemplate} className="mt-2 flex min-h-10 w-full items-center justify-center gap-2 text-sm font-semibold text-navy underline">
        <Download size={16} /> Download template
      </button>
    </div>
  );
}

/** All players of the master file; every column can be sorted (also used on the viewer page). */
export function PlayersByRound({ players, rounds }) {
  return (
    <section className="card animate-rise p-5 sm:p-6">
      <h2 className="font-display mb-4 text-2xl font-bold text-navy2">Players by round</h2>
      <DataTable
        label="Players"
        rows={players.filter((p) => rounds.includes(p.round))}
        rowKey={(p) => p.name}
        columns={[
          { label: 'Player', value: (p) => p.name, cell: (p) => <span className="flex items-center gap-2"><PlayerAvatar src={p.photo} name={p.name} category={p.category} size={30} />{p.name}</span> },
          { label: 'Round', value: (p) => p.round },
          { label: 'Sabha (Nov-Dec, of 9)', value: (p) => (Number.isNaN(Number.parseFloat(p.sabhaCount)) ? null : Number.parseFloat(p.sabhaCount)), cell: (p) => p.sabhaCount || '—' },
          { label: 'Last attended', value: (p) => Date.parse(p.lastSabha) || null, cell: (p) => p.lastSabha || '—' },
          { label: 'Follow-up', value: (p) => p.followUp },
        ]}
      />
    </section>
  );
}
