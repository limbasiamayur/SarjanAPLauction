import { useEffect, useRef, useState } from 'react';
import { exportResults } from '../lib/excel.js';
import { ChevronRight, CheckCircle2, Undo2, RotateCcw, Info, Flag, Crown, Minus, Plus, Lock, BookOpen, Wallet, BarChart3, Radio, WifiOff, LogOut, Download, Ban, Repeat, Maximize2, Minimize2, Settings, Users } from 'lucide-react';
import { buyBlock, currentPlayer, lastBuyer, currentRound, ladderFloor, nextBid, playerRule, pendingInRound, roundPlayers, teamName, teamStats, rulesFor, applyAction } from '../lib/auction.js';
import { pts, teamColor } from '../lib/theme.js';
import { ConfirmDialog, Modal } from './Modal.jsx';
import Squads from './Squads.jsx';
import TeamDialog from './TeamDialog.jsx';
import EditSetupDialog from './EditSetup.jsx';
import Logo from './Logo.jsx';
import Sabha from './Sabha.jsx';
import RuleBookDialog from './RuleBook.jsx';
import RoundCounts from './RoundCounts.jsx';
import StagePhoto from './StagePhoto.jsx';
import TeamPicker from './TeamPicker.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import StatsDialog from './Stats.jsx';
import PurseBoard from './PurseBoard.jsx';
import { PlayerAvatar, TeamBadge, CricketBall } from './Avatar.jsx';
import { AnimatedNumber, RoundBanner, SoldCelebration } from './Effects.jsx';
import TeamMembers from './TeamMembers.jsx';

/** Previous valid price on the bid ladder (never below base price). */
function prevBid(amount, rule) {
  let a = rule.base;
  let prev = rule.base;
  while (a < amount) { prev = a; a = nextBid(a, rule); }
  return prev;
}

export default function AuctionScreen({ state, dispatch, undo, canUndo, onReset, onPreview, log, liveStatus = 'off', onLogout, viewerControl }) {
  const [confirm, setConfirm] = useState(null); // 'sold' | 'finish'
  const [teamInfo, setTeamInfo] = useState(null);
  // Quick-sale entry for the player on stage. Ignored once a different player is on stage.
  // Saved as well, so a refresh keeps the team and price picked before pressing SOLD.
  const [entry, setEntry] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('apl-auction-pick'));
      if (saved) return saved;
    } catch { /* ignore broken save */ }
    return { playerId: null, teamId: null, price: '' };
  });
  useEffect(() => {
    try { localStorage.setItem('apl-auction-pick', JSON.stringify(entry)); } catch { /* storage full */ }
  }, [entry]);
  const [sale, setSale] = useState(null); // SOLD celebration
  const [flash, setFlash] = useState({ teamId: null, n: 0 }); // glow on the buying team's card
  const [banner, setBanner] = useState(null); // "Round 2" banner
  const [rulesOpen, setRulesOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [purseOpen, setPurseOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [squadsOpen, setSquadsOpen] = useState(false);
  // "Fit screen": player and Bought-by panel in one view, without scrolling.
  const [fit, setFit] = useState(() => localStorage.getItem('apl-fit') === 'yes');
  const toggleFit = () => {
    localStorage.setItem('apl-fit', fit ? 'no' : 'yes');
    setFit(!fit);
    window.scrollTo(0, 0);
  };

  const player = currentPlayer(state);
  const round = currentRound(state);
  const pendingRound = pendingInRound(state);
  const roundList = roundPlayers(state);
  const sold = state.players.filter((p) => p.status === 'sold').length;
  const live = player && player.status === 'pending';
  const rule = playerRule(state, player); // base price and bid step of this round
  const active = state.active !== false; // a category is live
  const roundDone = active && !live && pendingRound.length === 0;
  const allDone = state.players.every((p) => p.status === 'sold');
  const noneWaiting = !state.players.some((p) => p.status === 'pending');
  const unsoldHere = active ? roundList.filter((p) => p.status === 'unsold').length : 0;
  const openRounds = state.rounds.filter((r) => state.players.some((p) => p.pool === r && p.status !== 'sold'));
  const done = state.rounds.length - openRounds.length;

  const typed = live && entry.playerId === player.id ? entry : { teamId: null, price: '' };
  // Last player of a round: only one team may still buy, so it is picked automatically.
  const onlyTeam = live ? lastBuyer(state, player) : null;
  const current = onlyTeam ? { ...typed, teamId: onlyTeam } : typed;
  const team = state.teams.find((t) => t.id === current.teamId) || null;
  const teamSt = team ? teamStats(state, team.id) : null;
  // The price is never typed: it starts at the base price and moves only along the bid steps.
  const price = live ? (current.price !== '' ? Number(current.price) : rule.base) : 0;

  // Highest price allowed right now: the selected team's max bid, or (no team yet) the best max bid
  // among teams that are allowed to buy this player.
  const eligibleMax = live
    ? Math.max(0, ...state.teams
        .filter((t) => !buyBlock(state, t.id, player))
        .map((t) => teamStats(state, t.id).maxBid))
    : 0;
  const maxAllowed = teamSt ? teamSt.maxBid : eligibleMax;
  const topPrice = ladderFloor(maxAllowed, rule); // highest valid ladder price within the limit

  let priceError = '';
  if (live) {
    if (teamSt && price > teamSt.maxBid) priceError = `${team.name} can pay at most ${pts(teamSt.maxBid)}`;
    else if (!teamSt && price > eligibleMax) priceError = `No team can pay more than ${pts(eligibleMax)}`;
  }
  const canSell = live && team && price > 0 && !priceError;
  const canRaise = live && topPrice > 0 && nextBid(price, rule) <= topPrice;
  const canLower = live && price > rule.base;

  const stepPrice = (dir) => {
    // Next / previous price on the bid steps, never above the highest allowed price.
    const next = dir > 0 ? Math.min(nextBid(price, rule), topPrice || nextBid(price, rule)) : prevBid(price, rule);
    setEntry({ ...current, playerId: player.id, price: String(next) });
  };

  // Tell the live viewer page which team / price is being set right now.
  const previewTeam = live ? current.teamId : null;
  const previewPlayer = live ? player.id : null;
  useEffect(() => {
    onPreview?.(previewPlayer ? { playerId: previewPlayer, teamId: previewTeam, price } : null);
  }, [onPreview, previewPlayer, previewTeam, price]);

  // Show a banner when a category goes live.
  const liveRound = active ? round : null;
  const lastRound = useRef(liveRound);
  useEffect(() => {
    if (liveRound && liveRound !== lastRound.current) setBanner(liveRound);
    lastRound.current = liveRound;
  }, [liveRound]);

  const selectTeam = (t) => {
    // A blocked team can't be selected; the rejected SELL shows the reason (squad full / same round).
    if (buyBlock(state, t.id, player)) return dispatch({ type: 'SELL', teamId: t.id, amount: rule.base });
    // Keep the price, but bring it down to this team's limit if it is higher.
    const limit = ladderFloor(teamStats(state, t.id).maxBid, rule);
    setEntry({ ...current, playerId: player.id, teamId: t.id, price: String(Math.min(price, limit)) });
  };
  const onTeamCardClick = (t) => (live ? selectTeam(t) : setTeamInfo(t));

  const sell = () => {
    const done = { player, team, price, color: teamColor(state, team.id) };
    if (dispatch({ type: 'SELL', teamId: team.id, amount: price })) {
      setEntry({ playerId: null, teamId: null, price: '' });
      setSale({ ...done, key: player.id });
      setFlash((f) => ({ teamId: team.id, n: f.n + 1 }));
    }
    setConfirm(null);
  };

  const lot = state.players.filter((p) => p.status === 'sold').length + (player?.status === 'pending' ? 1 : 0); // lots come up in shuffled order
  const soldColor = player?.status === 'sold' ? teamColor(state, player.soldTo) : null;
  const hint = !live
    ? null
    : onlyTeam && !priceError
      ? <>Last player of the round goes to <b>{team.name}</b>. Check the price, then press <b>SOLD</b>.</>
      : !team ? 'Pick the team that bought this player.'
        : priceError ? null
          : <>Set the price with <b>−</b> / <b>+</b>, then press <b>SOLD</b>.</>;

  return (
    <div className={fit ? 'flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden' : 'min-h-dvh pb-10'}>
      {/* ── Top bar ── */}
      <header className="z-30 sm:sticky sm:top-0 border-b border-line bg-white/90 backdrop-blur">
        <h1 className="sr-only">Player auction</h1>
        <p className="sr-only" role="status">{state.lastAction}</p>
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo size="sm" />
            <div className="hidden border-l border-line pl-3 leading-tight sm:block">
              <div className="font-display text-lg font-bold text-navy">Player Auction</div>
              <div className="text-sm text-muted">Season 10</div>
            </div>
          </div>

          <div className="flex flex-[1_1_34rem] flex-wrap items-center gap-x-6 gap-y-2">
            <div className="min-w-[11rem]">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-display text-xl font-bold text-navy">{active ? round : 'No category live'}</span>
                <span className="text-sm text-muted">{done} of {state.rounds.length} done</span>
              </div>
              <div className="mt-1 flex gap-1">
                {state.rounds.map((r, i) => (
                  <span
                    key={r}
                    title={r}
                    className={`h-1.5 flex-1 rounded-full ${!openRounds.includes(r) ? 'bg-navy' : active && i === state.roundIndex ? 'streak' : 'bg-line'}`}
                  />
                ))}
              </div>
            </div>
            <Stat label="Sold" value={`${sold}/${state.players.length}`} />
            {active && <RoundCounts state={state} />}
          </div>

          <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
          <LivePill status={liveStatus} />
          {viewerControl}
          <button
            onClick={toggleFit}
            aria-pressed={fit}
            aria-label={fit ? 'Exit fit screen' : 'Fit to screen'}
            title="Show the player and the Bought by panel in one screen"
            className={`flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold ${fit ? 'bg-navy text-white' : 'text-navy hover:bg-paper'}`}
          >
            {fit ? <Minimize2 size={18} /> : <Maximize2 size={18} />} <span className="hidden md:inline">{fit ? 'Exit fit' : 'Fit screen'}</span>
          </button>
          <ThemeToggle />
          <button
            onClick={() => exportResults(state, 'Atmiya Premier League Season 10 - Progress.xlsx', { log, pick: live ? { teamId: current.teamId, price } : null })}
            aria-label="Download Excel"
            title="Download everything so far as Excel"
            className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-paper"
          >
            <Download size={18} /> <span className="hidden md:inline">Excel</span>
          </button>
          <button
            onClick={() => setSquadsOpen(true)}
            aria-label="Team squads"
            className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-paper"
          >
            <Users size={18} /> <span className="hidden md:inline">Squads</span>
          </button>
          <button
            onClick={() => setStatsOpen(true)}
            aria-label="Statistics"
            className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-paper"
          >
            <BarChart3 size={18} /> <span className="hidden md:inline">Stats</span>
          </button>
          <button
            onClick={() => setPurseOpen(true)}
            className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-paper"
          >
            <Wallet size={18} /> <span className="hidden md:inline">Purse</span>
          </button>
          <button
            onClick={() => setSetupOpen(true)}
            aria-label="Round setup"
            title="Change purse, base price and bid step"
            className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-paper"
          >
            <Settings size={18} /> <span className="hidden md:inline">Setup</span>
          </button>
          <button
            onClick={() => setRulesOpen(true)}
            className=" flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-paper"
          >
            <BookOpen size={18} /> <span className="hidden md:inline">Rule book</span>
          </button>
          <button
            onClick={onReset}
            className=" flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-muted hover:bg-lose/10 hover:text-lose"
          >
            <RotateCcw size={18} /> <span className="hidden md:inline">Reset auction</span>
          </button>
          {onLogout && (
            <button onClick={onLogout} title="Log out" aria-label="Log out" className="flex min-h-11 items-center rounded-xl px-2 text-muted hover:bg-paper hover:text-navy">
              <LogOut size={18} />
            </button>
          )}
          </div>
        </div>
        <div className="streak h-1" />
      </header>

      <main className={fit ? 'flex w-full min-h-0 flex-1 flex-col px-3 py-3' : 'mx-auto max-w-[1440px] space-y-6 px-4 pt-5 sm:px-6'}>
        <div className={`grid gap-4 ${fit ? 'min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,34rem)] lg:grid-rows-1' : 'lg:grid-cols-[minmax(0,1fr)_minmax(22rem,30rem)]'}`}>
          {/* ── Player on stage ── */}
          <section className={`card relative flex flex-col overflow-hidden @container ${fit ? 'min-h-0 lg:overflow-y-auto' : ''}`} aria-live="polite">
            <div className="h-2" style={{ background: soldColor || undefined }} >{!soldColor && <div className="streak h-full" />}</div>
            {/* soft brand backdrop so the stage never looks empty */}
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_70%_at_0%_100%,rgba(76,195,222,0.10),transparent_70%),radial-gradient(50%_60%_at_100%_0%,rgba(233,72,138,0.08),transparent_70%)]" />
            <img src="/apl-logo.png" alt="" aria-hidden className="pointer-events-none absolute -bottom-6 -right-6 w-[38%] max-w-sm opacity-[0.07] mix-blend-multiply" />
            {player ? (
              <div key={player.id} className={`relative flex flex-1 animate-reveal flex-col ${fit ? 'gap-3 p-4' : 'gap-5 p-5 sm:p-7'}`}>
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  <span className="rounded-full bg-navy px-3 py-1 text-white">Lot {lot} of {state.players.length}</span>
                  <span className="rounded-full bg-paper px-3 py-1 text-navy">{player.round || round}</span>
                  {player.category && player.category.toLowerCase() !== player.round.toLowerCase() && <span className="rounded-full bg-orange/15 px-3 py-1 text-[#B4560C]">{player.category}</span>}
                </div>

                <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center @xl:flex-row @xl:justify-start @xl:text-left">
                  <StagePhoto player={player} soldColor={soldColor} compact={fit} />
                  <div className="flex w-full min-w-0 flex-col gap-4">
                    <h2 className={`font-display font-extrabold leading-[1.02] text-balance break-words text-navy2 ${fit ? 'text-[clamp(2rem,min(7cqi,8vh),4.5rem)]' : 'text-[clamp(2.2rem,min(8.5cqi,10vh),5rem)]'}`}>
                      {player.name}
                    </h2>
                    <Sabha player={player} big />
                  </div>
                </div>

                {/* Info strip */}
                <div className="grid gap-3 @lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.2fr)]">
                  <Tile label="Base price" value={pts(rule.base)} />
                  <Tile label="Follow-up" value={player.followUp || '—'} />
                  {player.status === 'sold' ? (
                    <div className="flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-white" style={{ background: soldColor }}>
                      <span className="flex items-center gap-2">
                        <TeamBadge name={teamName(state, player.soldTo)} color="#ffffff33" size={36} />
                        <span className="leading-tight">
                          <span className="block text-xs font-bold tracking-widest">SOLD TO</span>
                          <span className="font-display block text-xl font-bold">{teamName(state, player.soldTo)}</span>
                        </span>
                      </span>
                      <span className="font-display num text-3xl font-extrabold">{pts(player.price)}</span>
                    </div>
                  ) : live ? (
                    <div
                      className="flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-white transition-colors"
                      style={{ background: team ? teamColor(state, team.id) : '#263A80' }}
                    >
                      <span className="leading-tight">
                        <span className="block text-xs font-bold tracking-widest">CURRENT PRICE</span>
                        <span className="font-display block text-lg font-bold">{team ? team.name : 'Pick a team'}</span>
                      </span>
                      <span className="font-display num text-4xl font-extrabold">{pts(price)}</span>
                    </div>
                  ) : (
                    <Tile label="Status" value={player.status === 'unsold' ? 'Unsold' : '—'} />
                  )}
                </div>
              </div>
            ) : (
              <div className="relative flex flex-1 animate-reveal flex-col items-center justify-center px-6 py-14 text-center">
                <CricketBall size={76} className="animate-float" />
                <h2 className="font-display mt-5 text-5xl font-extrabold text-navy2 sm:text-6xl">{active ? round : allDone ? 'Auction complete' : 'Choose a category'}</h2>
                <p className="mt-3 max-w-md text-lg text-muted">
                  {allDone
                    ? 'Every player has been auctioned. Finish the auction to see the final squads.'
                    : !active
                      ? 'Pick which category goes live. Its players are shuffled into a random order.'
                      : roundDone ? (unsoldHere ? `${unsoldHere} unsold player${unsoldHere === 1 ? '' : 's'} can be auctioned again.` : `All ${roundList.length} players in this category are sold.`)
                        : `${pendingRound.length} player${pendingRound.length === 1 ? '' : 's'} waiting. Bring the next one on stage.`}
                </p>
              </div>
            )}
          </section>

          {/* ── Auctioneer controls (no inner scrolling) ── */}
          <aside className={`board flex flex-col ${fit ? 'min-h-0 lg:overflow-y-auto' : ''}`}>
            <div className={`flex flex-1 flex-col gap-4 p-4 sm:p-5 short:gap-2.5 short:pb-2 ${fit ? 'fit-panel min-h-0 !gap-2 !p-3' : ''}`}>
            {live ? (
              <>
                <div className={fit ? 'flex min-h-0 flex-1 flex-col' : ''}>
                  <div className="mb-2 flex items-baseline justify-between short:mb-1">
                    <h3 className="font-display text-xl font-bold">Bought by</h3>
                    {onlyTeam && <span className="flex items-center gap-1 text-sm text-white/70"><Lock size={14} /> Only one team left</span>}
                  </div>
                  <TeamPicker state={state} player={player} selected={current.teamId} onSelect={selectTeam} fill={fit} />
                </div>

                <div>
                  <h3 className="font-display mb-2 text-lg font-bold short:mb-1 short:text-base">Final price</h3>
                    <div className="flex items-stretch gap-2">
                      <button onClick={() => stepPrice(-1)} disabled={!canLower} className="grid w-16 place-items-center rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30" aria-label="Lower price">
                        <Minus size={28} />
                      </button>
                      <output
                        id="final-price"
                        aria-label="Final price"
                        className="font-display num flex min-h-16 flex-1 items-center justify-center rounded-xl bg-white text-5xl short:min-h-13 short:text-4xl font-extrabold text-navy2"
                      >
                        {pts(price)}
                      </output>
                      <button onClick={() => stepPrice(1)} disabled={!canRaise} className="grid w-16 place-items-center rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30" aria-label="Raise price">
                        <Plus size={28} />
                      </button>
                    </div>
                  <p className={`mt-1.5 min-h-5 text-center text-sm short:mt-1 short:text-xs ${priceError ? 'font-semibold text-[#FFB4B4]' : 'price-note text-white/65'}`}>
                    {priceError || `Steps follow the rules · highest allowed ${pts(topPrice)}`}
                  </p>
                </div>
              </>
            ) : !active || roundDone ? (
              <>
                <p className="text-white/75">{allDone ? 'All categories are complete.' : roundDone ? `${round}: everyone has been called.` : 'No category is live.'}</p>
                {unsoldHere > 0 && roundDone && (
                  <button onClick={() => dispatch({ type: 'REAUCTION_ROUND' })} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-white font-display text-xl font-extrabold text-navy2">
                    <Repeat size={22} /> Auction {unsoldHere} unsold again
                  </button>
                )}
                {!allDone && <RoundPicker label="Make a category live:" rounds={openRounds.filter((r) => !active || r !== round)} dispatch={dispatch} />}
                {noneWaiting && !allDone && (
                  <button onClick={() => setConfirm('finish')} className="min-h-10 self-center rounded-xl border-2 border-white/25 px-4 text-sm font-semibold hover:bg-white/10">
                    Finish with unsold players
                  </button>
                )}
              </>
            ) : (
              <>
                <p className="text-white/75">
                  {player?.status === 'sold' ? `${player.name} is sold. ` : ''}
                  {pendingRound.length} player{pendingRound.length === 1 ? '' : 's'} left in {round}.
                </p>
                <button onClick={() => dispatch({ type: 'DEACTIVATE_ROUND' })} className="min-h-10 self-center rounded-xl border-2 border-white/25 px-4 text-sm font-semibold hover:bg-white/10">
                  Make {round} inactive
                </button>
              </>
            )}
            </div>

            {/* Main button + UNDO. On phones this bar sticks to the bottom of the screen. */}
            <div className="sticky bottom-0 rounded-b-[1.25rem] border-t border-white/10 bg-navy2/95 p-4 backdrop-blur sm:px-5 lg:static lg:bg-transparent short:pt-3 short:pb-3">
              <div className="flex flex-wrap gap-2">
                {live ? (
                  <>
                    <BigButton onClick={() => setConfirm('sold')} disabled={!canSell} icon={CheckCircle2}>SOLD</BigButton>
                    <button
                      onClick={() => setConfirm('unsold')}
                      className="font-display flex min-h-14 flex-[1_0_auto] items-center justify-center gap-2 rounded-2xl border-2 border-white/40 px-3 text-xl sm:flex-none font-extrabold hover:bg-white/10"
                    >
                      <Ban size={22} /> UNSOLD
                    </button>
                  </>
                ) : allDone ? (
                  <BigButton icon={Flag} onClick={() => setConfirm('finish')}>FINISH</BigButton>
                ) : (
                  <BigButton icon={ChevronRight} disabled={!active || roundDone} onClick={() => dispatch({ type: 'NEXT_PLAYER' })}>NEXT PLAYER</BigButton>
                )}
                <button
                  onClick={undo}
                  disabled={!canUndo}
                  aria-label="UNDO"
                  title="Undo the last action"
                  className="flex w-24 shrink-0 flex-col items-center justify-center rounded-2xl border-2 border-white/25 font-display text-base font-bold hover:bg-white/10 disabled:opacity-30"
                >
                  <Undo2 size={24} /> UNDO
                </button>
              </div>
              {live && hint && <p className="mt-2 text-center text-sm text-white/75 short:text-xs">{hint}</p>}
            </div>
          </aside>
        </div>

        {/* ── Teams ── */}
        <section className={fit ? 'hidden' : ''}>
          <h2 className="font-display mb-3 text-2xl font-bold text-navy">Teams</h2>
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,15rem),1fr))]">
            {state.teams.map((t) => {
              const st = teamStats(state, t.id);
              const color = teamColor(state, t.id);
              const on = live && current.teamId === t.id;
              const block = live ? buyBlock(state, t.id, player) : null;
              const tooExpensive = live && price > 0 && !block && price > st.maxBid;
              return (
                <div
                  key={t.id}
                  // Mouse shortcut only: keyboard users pick a team in the panel and open a squad with (i).
                  onClick={() => onTeamCardClick(t)}
                  className={`card relative cursor-pointer overflow-hidden p-4 pt-5 transition hover:-translate-y-0.5 ${block ? 'opacity-50 grayscale' : ''}`}
                  style={on ? { outline: `3px solid ${color}`, outlineOffset: 2 } : undefined}
                >
                  <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: color }} />
                  {flash.teamId === t.id && (
                    <div key={flash.n} className="pointer-events-none absolute inset-0 animate-flash rounded-[1.25rem]" style={{ '--flash': color }} />
                  )}
                  <button
                    onClick={(e) => { e.stopPropagation(); setTeamInfo(t); }}
                    className="absolute right-2 top-3 grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-paper hover:text-navy"
                    aria-label={`Show ${t.name} squad`}
                  >
                    <Info size={20} />
                  </button>

                  <div className="flex items-center gap-3 pr-8">
                    <TeamBadge name={t.name} color={color} size={44} />
                    <div>
                      <div className="team-ink font-display text-xl font-bold leading-tight text-balance" style={{ '--team': color }}>{t.name}</div>
                      {t.mentor && (
                        <div className="flex items-start gap-1 text-sm text-muted">
                          <Crown size={13} className="shrink-0 text-orange" /> <span className="leading-tight">{t.mentor}</span>
                        </div>
                      )}
                      <TeamMembers team={t} />
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1">
                    {st.bought.map((p) => (
                      <PlayerAvatar key={p.id} src={p.photo} name={p.name} category={p.category} jersey={color} size={28} />
                    ))}
                    {Array.from({ length: st.slots }).map((_, i) => (
                      <span key={i} className="h-7 w-7 rounded-full border-2 border-dashed border-line" />
                    ))}
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
                    <Mini label="Purse" value={<AnimatedNumber value={st.purse} />} />
                    <Mini label="Max bid" value={st.slots > 0 ? <AnimatedNumber value={st.maxBid} /> : '—'} accent />
                    <Mini label="Bought" value={`${st.bought.length}/${rulesFor(state).PLAYERS_TO_BUY}`} />
                  </div>

                  {(on || block || tooExpensive) && (
                    <div
                      className={`mt-3 truncate rounded-lg px-2 py-1 text-center text-xs font-bold ${on ? 'text-white' : tooExpensive ? 'bg-lose text-white' : 'bg-paper text-muted'}`}
                      style={on ? { background: color } : undefined}
                    >
                      {on ? 'SELECTED' : block ? block.label : `CANNOT PAY ${pts(price)}`}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {confirm === 'sold' && canSell && (
        <ConfirmDialog title="Confirm sale" confirmText="YES, SOLD" onCancel={() => setConfirm(null)} onConfirm={sell}>
          Sell <b>{player.name}</b> to <b className="team-ink" style={{ '--team': teamColor(state, team.id) }}>{team.name}</b> for <b>{pts(price)}</b> points?
        </ConfirmDialog>
      )}
      {confirm === 'unsold' && live && (
        <ConfirmDialog title="Mark unsold" confirmText="YES, UNSOLD" onCancel={() => setConfirm(null)} onConfirm={() => { dispatch({ type: 'UNSOLD' }); setConfirm(null); }}>
          Mark <b>{player.name}</b> as unsold? This player can be auctioned again after everyone in {round} has been called.
        </ConfirmDialog>
      )}
      {confirm === 'finish' && (
        <ConfirmDialog
          title="Finish auction?"
          confirmText="SHOW RESULTS"
          onCancel={() => setConfirm(null)}
          onConfirm={() => { dispatch({ type: 'FINISH' }); setConfirm(null); }}
        >
          {allDone ? 'All rounds are complete.' : `${state.players.filter((p) => p.status === 'unsold').length} player(s) are still unsold.`} Show the final squads?
        </ConfirmDialog>
      )}
      {teamInfo && <TeamDialog state={state} team={teamInfo} onClose={() => setTeamInfo(null)} />}
      {sale && <SoldCelebration key={sale.key} sale={sale} onClose={() => setSale(null)} />}
      {statsOpen && <StatsDialog state={state} onClose={() => setStatsOpen(false)} />}
      {squadsOpen && (
        <Modal title="Team squads" onClose={() => setSquadsOpen(false)} wide="xl">
          <Squads state={state} heading={false} />
        </Modal>
      )}
      {purseOpen && <PurseBoard state={state} onClose={() => setPurseOpen(false)} />}
      {setupOpen && (
        <EditSetupDialog
          state={state}
          onClose={() => setSetupOpen(false)}
          onSave={(change) => {
            const problem = applyAction(state, { type: 'UPDATE_SETUP', ...change }).error;
            if (problem) return problem;
            dispatch({ type: 'UPDATE_SETUP', ...change });
            setEntry({ playerId: null, teamId: null, price: '' }); // the picked price may no longer be on the steps
            setSetupOpen(false);
            return null;
          }}
        />
      )}

      {rulesOpen && <RuleBookDialog state={state} onClose={() => setRulesOpen(false)} />}
      {banner && <RoundBanner text={banner} onDone={() => setBanner(null)} />}
    </div>
  );
}

function LivePill({ status }) {
  const look = {
    live: ['bg-win/10 text-win', 'LIVE', true],
    sending: ['bg-paper text-muted', 'Connecting…', false],
    error: ['bg-lose/10 text-lose', 'Offline – retrying', false],
    denied: ['bg-lose/10 text-lose', 'Log in again', false],
    off: ['bg-paper text-muted', 'Not broadcasting', false],
  }[status] || ['bg-paper text-muted', status, false];
  return (
    <span
      className={`ml-auto flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ${look[0]}`}
      title="Live viewer page status. The auction keeps working even when this is offline."
    >
      {look[2] ? <Radio size={16} className="animate-pulse" /> : <WifiOff size={16} />}
      <span className="hidden sm:inline">{look[1]}</span>
    </span>
  );
}

function Stat({ label, value }) {
  return (
    <div className="leading-tight">
      <div className="text-xs font-semibold text-muted">{label}</div>
      <div className="font-display num text-xl font-bold text-navy">{value}</div>
    </div>
  );
}

function Tile({ label, value }) {
  return (
    <div className="rounded-2xl border border-line bg-white/80 px-4 py-3 leading-tight">
      <div className="text-xs font-bold tracking-widest text-muted uppercase">{label}</div>
      <div className="font-display mt-1 text-2xl font-bold text-navy break-words">{value}</div>
    </div>
  );
}

function Mini({ label, value, accent }) {
  return (
    <div>
      <div className="text-xs text-muted">{label}</div>
      <div className={`font-display num text-lg font-bold ${accent ? 'text-[#C2410C]' : 'text-navy2'}`}>{value}</div>
    </div>
  );
}

function BigButton({ children, icon: Icon, ...props }) {
  return (
    <button
      {...props}
      className="font-display flex min-h-16 flex-[1_1_11rem] items-center justify-center gap-3 rounded-2xl bg-gradient-to-b from-[#C2570A] to-[#A94A06] px-4 text-3xl font-extrabold tracking-wide text-white shadow-[0_10px_24px_rgba(245,130,31,0.35)] transition hover:brightness-105 active:scale-[0.98] disabled:bg-none disabled:bg-white/10 disabled:text-white/35 disabled:shadow-none disabled:active:scale-100"
    >
      {Icon && <Icon size={30} className="shrink-0" />}
      {children}
    </button>
  );
}

/** Buttons to run any remaining round next. */
function RoundPicker({ label, rounds, dispatch }) {
  return (
    <div className="mt-3 text-center">
      <div className="mb-2 text-sm text-white/65">{label}</div>
      <div className="flex flex-wrap justify-center gap-2">
        {rounds.map((r) => (
          <button key={r} onClick={() => dispatch({ type: 'ACTIVATE_ROUND', round: r })} className="min-h-10 rounded-xl border-2 border-white/25 px-3 text-sm font-semibold hover:bg-white/10">
            {r}
          </button>
        ))}
      </div>
    </div>
  );
}
