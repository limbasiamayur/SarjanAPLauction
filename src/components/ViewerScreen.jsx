import { useEffect, useRef, useState } from 'react';
import { Crown, Radio, WifiOff, Trophy, Gavel, Users, Wallet, BarChart3, Share2 } from 'lucide-react';
import { playerRule, currentPlayer, currentRound, pendingInRound, teamName, teamStats, rulesFor, sortRounds, mergeMasters } from '../lib/auction.js';
import { PlayersByRound } from './ImportScreen.jsx';
import { pts, teamColor } from '../lib/theme.js';
import { useLiveFeed } from '../lib/live.js';
import Logo from './Logo.jsx';
import Sabha from './Sabha.jsx';
import Squads from './Squads.jsx';
import RoundCounts from './RoundCounts.jsx';
import StagePhoto from './StagePhoto.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import StatsDialog from './Stats.jsx';
import PurseBoard from './PurseBoard.jsx';
import { Modal } from './Modal.jsx';
import { PhotoOnClick, ShowPhotos, PlayerAvatar, TeamBadge, CricketBall } from './Avatar.jsx';
import { AnimatedNumber, RoundBanner, SoldCelebration } from './Effects.jsx';
import { ReactionBar } from './Reactions.jsx';
import TeamMembers from './TeamMembers.jsx';
import CardMaker from './CardMaker.jsx';
import { countVisit } from '../lib/track.js';

/** Read-only live page for participants. Polls the feed the auctioneer publishes. */
/** track is off on the admin's view-only screen, so the admin is not counted as a viewer. */
export default function ViewerScreen({ track = true }) {
  const { feed, error } = useLiveFeed();
  useEffect(() => (track ? countVisit() : undefined), [track]);
  return (
    <PhotoOnClick.Provider value>
      <ShowPhotos.Provider value={Boolean(feed?.photos)}>
        <Viewer feed={feed} error={error} track={track} />
      </ShowPhotos.Provider>
    </PhotoOnClick.Provider>
  );
}

function Viewer({ feed, error, track }) {
  const state = feed?.state || null;
  const preview = feed?.preview || null;

  // Celebrate new sales and new rounds (not on the first load).
  const [sale, setSale] = useState(null);
  const [banner, setBanner] = useState(null);
  const [squadsOpen, setSquadsOpen] = useState(false);
  // A link ending in ?card opens the card maker straight away, for announcements.
  const [cardOpen, setCardOpen] = useState(() => new URLSearchParams(window.location.search).has('card'));
  const [purseOpen, setPurseOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const prev = useRef(null);
  useEffect(() => {
    if (!state || state.phase === 'import') { prev.current = null; return; }
    const before = prev.current;
    prev.current = { sold: new Set(state.players.filter((p) => p.status === 'sold').map((p) => p.id)), round: state.active !== false ? state.rounds[state.roundIndex] : null };
    if (!before) return;
    const fresh = state.players.find((p) => p.status === 'sold' && !before.sold.has(p.id));
    if (fresh) {
      const team = state.teams.find((t) => t.id === fresh.soldTo);
      if (team) setSale({ key: fresh.id, player: fresh, team, price: fresh.price, color: teamColor(state, team.id) });
    }
    const now = prev.current.round;
    if (state.phase === 'auction' && now && now !== before.round) setBanner(now);
  }, [state]);

  if (!feed?.live || !state) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-white px-6 text-center">
        <Logo size="xl" />
        <p className="text-xl font-semibold text-navy">{error ? 'Reconnecting…' : 'The live auction will appear here soon.'}</p>
      </div>
    );
  }

  if (state.phase === 'import') {
    return (
<PreAuction master={state.master} />
    );
  }

  const results = state.phase === 'results';
  const cardsOn = feed.cards !== false;
  const player = currentPlayer(state);
  const round = currentRound(state);
  const sold = state.players.filter((p) => p.status === 'sold').length;
  const live = !results && player && player.status === 'pending';
  const pv = live && preview && preview.playerId === player.id ? preview : null;
  const pvTeam = pv?.teamId ? state.teams.find((t) => t.id === pv.teamId) : null;
  const soldColor = player?.status === 'sold' ? teamColor(state, player.soldTo) : null;
  const lot = state.players.filter((p) => p.status === 'sold').length + (player?.status === 'pending' ? 1 : 0); // lots come up in shuffled order

  return (
    <div className="min-h-dvh pb-10">
      <header className="z-30 sm:sticky sm:top-0 border-b border-line bg-white/90 backdrop-blur">
        {results && <h1 className="sr-only">Final squads</h1>}
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo size="header" />
            <div className="hidden border-l border-line pl-3 leading-tight sm:block">
              <div className="font-display text-lg font-bold text-navy">Player Auction</div>
              <div className="text-sm text-muted">Season 10</div>
            </div>
          </div>
          <div className="flex flex-1 basis-64 flex-wrap items-center gap-x-6 gap-y-2">
            {results ? (
              <span className="font-display flex items-center gap-2 text-2xl font-bold text-navy"><Trophy className="text-orange" /> Final squads</span>
            ) : (
              <div className="min-w-[10rem]">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-display text-xl font-bold text-navy">{state.active === false ? 'No category live' : round}</span>
                  {state.active !== false && <span className="text-sm text-muted">{state.roundIndex + 1}/{state.rounds.length}</span>}
                </div>
                <div className="mt-1 flex gap-1">
                  {state.rounds.map((r, i) => (
                    <span key={r} className={`h-1.5 flex-1 rounded-full ${i < state.roundIndex ? 'bg-navy' : i === state.roundIndex ? 'streak' : 'bg-line'}`} />
                  ))}
                </div>
              </div>
            )}
            <div className="leading-tight">
              <div className="text-xs font-semibold text-muted">Sold</div>
              <div className="font-display num text-xl font-bold text-navy">{sold}/{state.players.length}</div>
            </div>
            {!results && state.active !== false && <RoundCounts state={state} />}
          </div>
          <nav aria-label="Viewer menu" className="flex w-full flex-wrap items-center justify-between gap-x-2 sm:w-auto sm:gap-x-4">
            <ThemeToggle />
            <button onClick={() => setStatsOpen(true)} className="flex min-h-10 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-navy hover:bg-paper">
              <BarChart3 size={18} /> Stats
            </button>
            <button onClick={() => setPurseOpen(true)} className="flex min-h-10 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-navy hover:bg-paper">
              <Wallet size={18} /> Purse
            </button>
            <button onClick={() => setSquadsOpen(true)} className="flex min-h-10 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-navy hover:bg-paper">
              <Users size={18} /> Squads
            </button>
            <span className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ${error ? 'bg-lose/10 text-lose' : 'bg-win/10 text-win'}`}>
              {error ? <WifiOff size={16} /> : <Radio size={16} className="animate-pulse" />} {error ? 'Reconnecting' : 'LIVE'}
            </span>
          </nav>
        </div>
        <div className="streak h-1" />
      </header>

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 pt-5 sm:px-6">
        {feed.done ? <AuctionOver onMake={cardsOn ? () => setCardOpen(true) : null} /> : cardsOn && (
          <button onClick={() => setCardOpen(true)} className={MAKE_BUTTON}>
            <Share2 size={26} /> Make my player card
          </button>
        )}
        {cardsOn && cardOpen && <CardMaker state={state} counted={track} onClose={() => setCardOpen(false)} />}
        {!results && !feed.done && (
          <section className="card relative overflow-hidden @container" aria-live="polite">
            <div className="h-2" style={{ background: soldColor || undefined }}>{!soldColor && <div className="streak h-full" />}</div>
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_70%_at_0%_100%,rgba(76,195,222,0.10),transparent_70%),radial-gradient(50%_60%_at_100%_0%,rgba(233,72,138,0.08),transparent_70%)]" />
            {player ? (
              <div key={player.id} className="relative flex animate-reveal flex-col gap-5 p-5 sm:p-7">
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  <span className="rounded-full bg-navy px-3 py-1 text-white">Lot {lot} of {state.players.length}</span>
                  <span className="rounded-full bg-paper px-3 py-1 text-navy">{player.round || round}</span>
                  {player.category && player.category.toLowerCase() !== player.round.toLowerCase() && <span className="rounded-full bg-orange/15 px-3 py-1 text-[#B4560C]">{player.category}</span>}
                </div>
                <div className="flex flex-col items-center gap-6 text-center @xl:flex-row @xl:text-left">
                  <StagePhoto player={player} soldColor={soldColor} />
                  <div className="w-full">
                    <h1 className="font-display text-[clamp(2.2rem,8.5cqi,5rem)] font-extrabold leading-[1.02] text-balance break-words text-navy2">{player.name}</h1>
                    <Sabha player={player} big className="mt-3" />
                    {player.followUp && <p className="mt-2 text-lg text-muted">Follow-up: <b className="text-navy">{player.followUp}</b></p>}
                  </div>
                </div>

                <ReactionBar playerId={player.id} counts={feed.reactions} />

                {player.status === 'unsold' ? (
                  <div className="rounded-2xl border-2 border-lose px-5 py-4 text-center font-display text-3xl font-extrabold text-lose">UNSOLD</div>
                ) : player.status === 'sold' ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4 text-white" style={{ background: soldColor }}>
                    <span className="flex items-center gap-3">
                      <TeamBadge name={teamName(state, player.soldTo)} color="#ffffff33" size={44} />
                      <span className="leading-tight">
                        <span className="block text-xs font-bold tracking-widest">SOLD TO</span>
                        <span className="font-display block text-2xl font-bold">{teamName(state, player.soldTo)}</span>
                      </span>
                    </span>
                    <span className="font-display num text-4xl font-extrabold">{pts(player.price)}</span>
                  </div>
                ) : (
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4 text-white transition-colors"
                    style={{ background: pvTeam ? teamColor(state, pvTeam.id) : '#263A80' }}
                  >
                    <span className="flex items-center gap-3 leading-tight">
                      <Gavel size={30} className="shrink-0 animate-pulse" />
                      <span>
                        <span className="block text-xs font-bold tracking-widest">CURRENT BID</span>
                        <span className="font-display block text-2xl font-bold">{pvTeam ? pvTeam.name : 'Bidding open'}</span>
                      </span>
                    </span>
                    <span className="font-display num text-5xl font-extrabold">{pts(pv?.price || playerRule(state, player).base)}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="relative flex flex-col items-center px-6 py-12 text-center">
                <CricketBall size={64} className="animate-float" />
                <h1 className="font-display mt-4 text-5xl font-extrabold text-navy2">{state.active === false ? 'Waiting' : round}</h1>
                <p className="mt-2 text-lg text-muted">
                  {state.active === false ? 'The auctioneer is choosing the next category…' : pendingInRound(state).length ? 'Next player coming up…' : 'Round complete. Next round coming up…'}
                </p>
              </div>
            )}
          </section>
        )}

        <section>
          {!results && <h2 className="font-display mb-3 text-2xl font-bold text-navy">Teams</h2>}
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,16rem),1fr))]">
            {state.teams.map((t) => <TeamCard key={t.id} state={state} team={t} highlight={pvTeam?.id === t.id} />)}
          </div>
        </section>
      </main>

      <p className="sr-only" role="status">{state.lastAction}</p>
      {sale && <SoldCelebration key={sale.key} sale={sale} onClose={() => setSale(null)} />}
      {banner && <RoundBanner text={banner} onDone={() => setBanner(null)} />}
      {statsOpen && <StatsDialog state={state} onClose={() => setStatsOpen(false)} />}
      {purseOpen && <PurseBoard state={state} onClose={() => setPurseOpen(false)} />}
      {squadsOpen && (
        <Modal title="Team squads" onClose={() => setSquadsOpen(false)} wide="xl">
          <Squads state={state} heading={false} />
        </Modal>
      )}
    </div>
  );
}

const MAKE_BUTTON = 'font-display flex min-h-16 w-full cursor-pointer items-center justify-center gap-3 rounded-2xl bg-gradient-to-b from-[#C2570A] to-[#A94A06] px-4 text-2xl font-extrabold text-white shadow-lg hover:brightness-105';

const STEPS = [
  ['Tap “Create my image”', 'and type your name. Captains can do it too.'],
  ['Pick your style', 'choose a background, and add your own photo if you like. It stays only on your phone.'],
  ['Tap “Share to WhatsApp”', 'then choose “My status” or a group.'],
  ['For your profile picture', 'choose “For profile photo”, download it, then set it in WhatsApp.'],
];

/** Shown once the auctioneer announces the end: the message, the button and how to use it. */
function AuctionOver({ onMake }) {
  return (
    <section className="card overflow-hidden" role="status">
      <div className="streak h-2" />
      <div className="mx-auto max-w-2xl space-y-5 p-5 text-center sm:p-8">
        <h1 className="font-display text-3xl font-extrabold text-navy2 sm:text-4xl">🏆 The auction is over!</h1>
        <p className="text-lg text-muted">All teams are ready.{onMake && ' Create your own Atmiya Premier League Season 10 image and post it on WhatsApp.'}</p>
        {onMake && (<>
        <button onClick={onMake} className={MAKE_BUTTON}><Share2 size={26} /> Create my image</button>
        <div className="text-left">
          <h2 className="font-display mb-2 text-xl font-bold text-navy">How to do it</h2>
          <ol className="space-y-3">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="flex gap-3 rounded-xl bg-paper p-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-navy font-bold text-white">{i + 1}</span>
                <span className="text-navy2"><b>{title}</b>, {text}</span>
              </li>
            ))}
          </ol>
        </div>
        </>)}
      </div>
    </section>
  );
}

function TeamCard({ state, team, highlight }) {
  const st = teamStats(state, team.id);
  const color = teamColor(state, team.id);
  return (
    <div className="card relative overflow-hidden p-4 pt-5" style={highlight ? { outline: `3px solid ${color}`, outlineOffset: 2 } : undefined}>
      <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: color }} />
      <div className="flex items-center gap-3">
        <TeamBadge name={team.name} color={color} size={44} />
        <div>
          <div className="team-ink font-display text-xl font-bold leading-tight" style={{ '--team': color }}>{team.name}</div>
          {team.mentor && (
            <div className="flex items-start gap-1 text-sm text-muted"><Crown size={13} className="mt-0.5 shrink-0 text-orange" /> {team.mentor}</div>
          )}
          <TeamMembers team={team} />
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 border-y border-line py-2.5 text-center">
        <Mini label="Purse" value={<AnimatedNumber value={st.purse} />} />
        <Mini label="Max bid" value={st.slots > 0 ? pts(st.maxBid) : '—'} accent />
        <Mini label="Bought" value={`${st.bought.length}/${rulesFor(state).PLAYERS_TO_BUY}`} />
      </div>
      <ul className="mt-2 space-y-1">
        {st.bought.map((p) => (
          <li key={p.id} className="flex items-center gap-2 text-sm">
            <PlayerAvatar src={p.photo} name={p.name} category={p.category} jersey={color} size={26} />
            <span className="flex-1 leading-tight text-navy2">{p.name}</span>
            <span className="num font-semibold text-navy">{pts(p.price)}</span>
          </li>
        ))}
        {Array.from({ length: st.slots }).map((_, i) => (
          <li key={i} className="flex items-center gap-2 text-sm text-line">
            <span className="h-[26px] w-[26px] rounded-full border-2 border-dashed border-line" /> <span className="text-muted">Open slot</span>
          </li>
        ))}
      </ul>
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

/** Before the auction starts: teams and players from the master data the auctioneer uploaded. */
function PreAuction({ master }) {
  const upcoming = master ? mergeMasters(master.teams || [], master.players || []).players : [];
  return (
    <div className="min-h-dvh pb-10">
      <section className="relative overflow-hidden bg-white py-8">
        <div className="streak absolute inset-x-0 top-0 h-2" />
        <div className="mx-auto flex max-w-3xl flex-col items-center px-4 text-center">
          <Logo size="lg" />
        </div>
        <div className="streak absolute inset-x-0 bottom-0 h-1" />
      </section>
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        {master ? (
          <>
            <Squads state={{ teams: (master.teams || []).map((t, i) => ({ ...t, id: `t${i}` })), players: [] }} />
            <PlayersByRound players={upcoming} rounds={sortRounds(upcoming.map((p) => p.round))} />
          </>
        ) : (
          <p className="text-center text-xl text-muted">The teams and players will appear here once the auctioneer uploads them.</p>
        )}
      </main>
    </div>
  );
}
