import { useEffect, useRef, useState } from 'react';
import ThemeToggle from './ThemeToggle.jsx';
import { BarChart3, Download, Users, Undo2, RotateCcw, Repeat, Crown, CheckCircle2, AlertTriangle, Trophy } from 'lucide-react';
import { teamStats, squadSize, rulesFor } from '../lib/auction.js';
import { exportMaster, exportResults } from '../lib/excel.js';
import { pts, teamColor } from '../lib/theme.js';
import { ConfirmDialog, Modal } from './Modal.jsx';
import Squads from './Squads.jsx';
import { PlayerAvatar, TeamBadge } from './Avatar.jsx';
import StatsDialog from './Stats.jsx';
import Logo from './Logo.jsx';
import { burst } from './Effects.jsx';

export default function ResultsScreen({ log, state, dispatch, undo, canUndo, onReset }) {
  const [askReauction, setAskReauction] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [squadsOpen, setSquadsOpen] = useState(false);
  const unsold = state.players.filter((p) => p.status === 'unsold');
  const openSlots = state.teams.some((t) => teamStats(state, t.id).slots > 0);
  const totalSpent = state.teams.reduce((s, t) => s + teamStats(state, t.id).spent, 0);

  // One big celebration when the results first appear.
  const fired = useRef(false);
  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    burst(['#4CC3DE', '#3A86D4', '#E9488A', '#F5821F', '#263A80'], true);
  }, []);

  return (
    <div className="min-h-dvh pb-12">
      <header className="relative bg-white">
        <div className="streak h-2" />
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 gap-y-4 px-4 py-5 sm:px-6">
          <Logo size="md" />
          <div className="flex items-center gap-3">
            <Trophy size={44} className="animate-pop text-orange" />
            <div>
              <h1 className="font-display text-4xl font-extrabold leading-none text-navy2 sm:text-5xl">Final squads</h1>
              <p className="mt-1 text-muted">{state.players.filter((p) => p.status === 'sold').length} players sold · {pts(totalSpent)} points spent</p>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <ThemeToggle />
            <button onClick={() => setSquadsOpen(true)} className="flex min-h-11 items-center gap-2 rounded-xl border-2 border-line px-4 font-semibold text-navy hover:bg-paper">
              <Users size={18} /> Team squads
            </button>
            <button onClick={() => setStatsOpen(true)} className="flex min-h-11 items-center gap-2 rounded-xl border-2 border-line px-4 font-semibold text-navy hover:bg-paper">
              <BarChart3 size={18} /> Statistics
            </button>
            <button onClick={undo} disabled={!canUndo} className="flex min-h-11 items-center gap-2 rounded-xl border-2 border-line px-4 font-semibold text-navy hover:bg-paper disabled:opacity-30">
              <Undo2 size={18} /> Undo
            </button>
            <button onClick={onReset} className="flex min-h-11 items-center gap-2 rounded-xl px-4 font-semibold text-muted hover:bg-lose/10 hover:text-lose">
              <RotateCcw size={18} /> Reset auction
            </button>
          </div>
        </div>
        <div className="border-b border-line" />
      </header>

      {statsOpen && <StatsDialog state={state} onClose={() => setStatsOpen(false)} />}
      {squadsOpen && (
        <Modal title="Team squads" onClose={() => setSquadsOpen(false)} wide="xl">
          <Squads state={state} heading={false} />
        </Modal>
      )}

      <main className="mx-auto max-w-[1440px] px-4 pt-6 sm:px-6">
        <div className="mb-6 flex flex-wrap justify-center gap-3">
          <button
            onClick={() => exportMaster(state)}
            className="font-display flex min-h-16 items-center gap-3 rounded-2xl bg-gradient-to-b from-[#C2570A] to-[#A94A06] px-8 text-2xl font-extrabold tracking-wide text-white shadow-[0_12px_30px_rgba(245,130,31,0.35)] transition hover:brightness-105 sm:text-3xl"
          >
            <Download size={30} /> DOWNLOAD MASTER EXCEL
          </button>
          <button onClick={() => exportResults(state, undefined, { log })} className="flex min-h-16 items-center gap-2 rounded-2xl border-2 border-line bg-white px-5 text-lg font-semibold text-navy hover:bg-paper">
            <Download size={20} /> Full report
          </button>
          {unsold.length > 0 && openSlots && (
            <button
              onClick={() => setAskReauction(true)}
              className="font-display flex min-h-16 items-center gap-3 rounded-2xl bg-navy px-6 text-2xl font-bold text-white hover:bg-navy2"
            >
              <Repeat size={26} /> Re-auction {unsold.length} unsold
            </button>
          )}
        </div>

        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,16.5rem),1fr))]">
          {state.teams.map((t, ti) => {
            const st = teamStats(state, t.id);
            const color = teamColor(state, t.id);
            const complete = st.slots === 0;
            return (
              <article key={t.id} className="card relative animate-rise overflow-hidden p-5 pt-6" style={{ animationDelay: `${ti * 0.1}s` }}>
                <div className="absolute inset-x-0 top-0 h-2" style={{ background: color }} />
                <div className="flex items-center gap-3">
                  <TeamBadge name={t.name} color={color} size={50} />
                  <h2 className="team-ink font-display text-2xl font-extrabold leading-tight text-balance" style={{ '--team': color }}>{t.name}</h2>
                </div>
                <div className={`mt-2 flex items-center gap-1.5 text-sm font-semibold ${complete ? 'text-win' : 'text-lose'}`}>
                  {complete ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                  {complete ? `Squad complete · ${squadSize(t, st.bought.length)} members` : `${st.slots} slot(s) empty`}
                </div>

                <ol className="mt-4 space-y-1">
                  {t.mentor && (
                    <li className="flex items-center gap-2 rounded-xl bg-paper px-2 py-1.5">
                    <PlayerAvatar name={t.mentor} category="captain" jersey={color} size={34} />
                    <span className="flex-1 font-bold leading-tight text-navy2">{t.mentor}</span>
                    <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-[#B4560C]"><Crown size={13} /> Mentor</span>
                  </li>
                  )}
                  {[...(t.captain ? [[t.captain, 'Captain']] : []), ...(t.retained || []).map((n) => [n, 'Retained'])].map(([name, role]) => (
                    <li key={name} className="flex items-center gap-2 px-2 py-1">
                      <PlayerAvatar src={t.photos?.[name]} name={name} category={role === 'Captain' ? 'captain' : ''} jersey={color} size={34} />
                      <span className="flex-1 leading-tight text-navy2">{name}</span>
                      <span className="shrink-0 text-xs font-semibold text-[#B4560C]">{role}</span>
                    </li>
                  ))}
                  {st.bought.map((p) => (
                    <li key={p.id} className="flex items-center gap-2 px-2 py-1">
                      <PlayerAvatar src={p.photo} name={p.name} category={p.category} jersey={color} size={34} />
                      <span className="flex-1 leading-tight text-navy2">{p.name}</span>
                      <span className="font-display num shrink-0 font-bold text-navy">{pts(p.price)}</span>
                    </li>
                  ))}
                  {Array.from({ length: st.slots }).map((_, i) => (
                    <li key={`e${i}`} className="px-2 py-1 text-muted">— empty slot —</li>
                  ))}
                </ol>

                <div className="mt-4 grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-xl bg-paper py-2">
                    <div className="text-xs text-muted">Spent</div>
                    <div className="font-display num text-2xl font-extrabold text-navy2">{pts(st.spent)}</div>
                  </div>
                  <div className="rounded-xl bg-paper py-2">
                    <div className="text-xs text-muted">Purse left</div>
                    <div className="font-display num text-2xl font-extrabold text-navy2">{pts(st.purse)}</div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {unsold.length > 0 && (
          <section className="card mt-6 p-5">
            <h2 className="font-display mb-3 text-2xl font-bold text-lose">Unsold players ({unsold.length})</h2>
            <div className="flex flex-wrap gap-2">
              {unsold.map((p) => (
                <span key={p.id} className="flex items-center gap-2 rounded-xl bg-paper px-3 py-1.5 text-navy2">
                  <PlayerAvatar src={p.photo} name={p.name} category={p.category} size={28} /> {p.name} <span className="text-sm text-muted">· {p.round}</span>
                </span>
              ))}
            </div>
          </section>
        )}
      </main>

      {askReauction && (
        <ConfirmDialog
          title="Re-auction unsold players?"
          confirmText="YES, START"
          onCancel={() => setAskReauction(false)}
          onConfirm={() => { dispatch({ type: 'REAUCTION_UNSOLD' }); setAskReauction(false); }}
        >
          {unsold.length} unsold player(s) will be put up for auction again in an extra &quot;Unsold Round&quot;.
        </ConfirmDialog>
      )}
    </div>
  );
}
