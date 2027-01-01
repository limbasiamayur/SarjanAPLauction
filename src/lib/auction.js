// Pure auction logic. No React here, so it can be tested with plain Node.

// Defaults, used wherever the master data leaves a purse, base price or bid step blank.
export const RULES = {
  PURSE: 10000,
  SQUAD_MAX: 8, // mentor + captain + retained + one player per round
  BASE_PRICE: 500,
};

/** Base price and bid step of a round. step 0 = the default ladder (+100, +250, +500). */
export function roundRule(state, round) {
  const r = state?.roundRules?.[round] || {};
  return { base: r.base ?? RULES.BASE_PRICE, step: r.step || 0 };
}

/** The rule that applies to a player (or to the current round when no player is given). */
export const playerRule = (state, player) => roundRule(state, player?.round || state.rounds?.[state.roundIndex]);

export const teamPurse = (state, teamId) => state.teams.find((t) => t.id === teamId)?.purse ?? RULES.PURSE;

/** Captain Round first, then Round 1, 2, 3..., then any other round names in file order. */
export function sortRounds(names) {
  const rank = (r) => (r === 'Captain Round' ? 0 : /^Round \d+$/.test(r) ? Number(r.slice(6)) : Infinity);
  return [...new Set(names.filter(Boolean))].sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b)));
}

/** Counts for a set of teams and players. Each team buys one player in every round. */
export function rulesFor({ teams = [], players = [] } = {}) {
  const buy = sortRounds(players.map((p) => p.round)).length;
  return { ...RULES, TEAMS: teams.length, PLAYERS_TO_BUY: buy, SQUAD_SIZE: buy + 1, TOTAL_PLAYERS: players.length };
}

/** Checks uploaded master data. Returns { problems (block the start), notes (information only) }. */
/** money: false skips price and purse checks, which are settled on the Round setup screen. */
export function checkData(data, { money = true } = {}) {
  const { teams, players, roundRules = {} } = data;
  const problems = [];
  const notes = [];
  const names = teams.map((t) => t.name.trim().toLowerCase());
  if (!players.length) problems.push('No players found in the Excel file.');
  if (teams.length < 2) problems.push(`At least 2 teams are needed (found ${teams.length}).`);
  if (names.some((n) => !n)) problems.push('Every team needs a team name.');
  if (new Set(names).size !== names.length) problems.push('Team names must be different.');
  const noRound = players.filter((p) => !p.round || p.round === 'Other Players').length;
  if (noRound) problems.push(`${noRound} player(s) have no category. Fill the Category column for every player.`);
  const rounds = sortRounds(players.map((p) => p.round));
  for (const r of rounds) {
    const n = players.filter((p) => p.round === r).length;
    if (teams.length >= 2 && n > teams.length)
      problems.push(`${r} has ${n} players but there are only ${teams.length} teams, and a team can buy one player per round.`);
    else if (n < teams.length) notes.push(`${r} has ${n} players for ${teams.length} teams, so some teams will have an empty slot.`);
  }
  if (!money) return { problems, notes };
  const squadMax = data.squadSize ?? RULES.SQUAD_MAX;
  for (const t of teams) {
    const held = (t.mentor ? 1 : 0) + (t.captain ? 1 : 0) + (t.retained?.length || 0);
    if (held + rounds.length > squadMax)
      problems.push(`${t.name} would have ${held + rounds.length} players (${held} already in the team + ${rounds.length} rounds), more than ${squadMax}.`);
  }
  const positive = (n) => Number.isInteger(n) && n > 0;
  for (const [r, v] of Object.entries(roundRules)) {
    if (!rounds.includes(r)) continue; // no players in it, so the rule is never used
    if (v.base !== undefined && !positive(v.base)) problems.push(`${r}: base price must be a whole number above 0.`);
    if (v.step !== undefined && !positive(v.step)) problems.push(`${r}: bid step must be a whole number above 0.`);
  }
  const needed = rounds.reduce((sum, r) => sum + roundRule({ roundRules }, r).base, 0);
  for (const t of teams) {
    if (t.purse !== undefined && !positive(t.purse)) problems.push(`${t.name}: purse must be a whole number above 0.`);
    else if ((t.purse ?? RULES.PURSE) < needed)
      problems.push(`${t.name}: purse ${t.purse ?? RULES.PURSE} is less than ${needed}, the total of all round base prices.`);
  }
  return { problems, notes };
}

export const UNSOLD_ROUND = 'Unsold Round';

const DEFAULT_RULE = { base: RULES.BASE_PRICE, step: 0 };

/** Next valid bid after `amount` (null = no bid yet → base price). */
export function nextBid(amount, rule = DEFAULT_RULE) {
  if (amount == null) return rule.base;
  if (rule.step) return amount + rule.step;
  if (amount < 2000) return amount + 100;
  if (amount < 5000) return amount + 250;
  return amount + 500;
}

/** True if `amount` sits on the bid ladder of the round. */
export function isValidBidAmount(amount, rule = DEFAULT_RULE) {
  let a = rule.base;
  while (a < amount) a = nextBid(a, rule);
  return a === amount;
}

/**
 * Purse position of a team. maxBid is for the current player's round: the team must keep the base
 * price of every other round it has not bought in yet.
 */
export function teamStats(state, teamId) {
  const bought = state.players.filter((p) => p.status === 'sold' && p.soldTo === teamId);
  const spent = bought.reduce((s, p) => s + p.price, 0);
  const purse = teamPurse(state, teamId) - spent;
  const slots = rulesFor(state).PLAYERS_TO_BUY - bought.length;
  const done = new Set(bought.map((p) => p.round));
  // Rounds this team still has to buy in: not bought yet, and someone is still to be sold there.
  const open = sortRounds(state.players.map((p) => p.round)).filter((r) => !done.has(r) && state.players.some((p) => p.round === r && p.status !== 'sold'));
  const now = currentPlayer(state)?.round || state.rounds?.[state.roundIndex];
  const target = open.includes(now) ? now : open[0];
  const reserve = open.filter((r) => r !== target).reduce((s, r) => s + roundRule(state, r).base, 0);
  const maxBid = slots > 0 ? purse - reserve : 0;
  return { bought, spent, purse, slots, maxBid };
}

const catKey = (c) => String(c || '').trim().toLowerCase();

/** A team may buy only ONE player per auction round (by the player's round in the Excel). */
export function roundConflict(state, teamId, player) {
  if (!player || !catKey(player.round)) return null;
  return (
    state.players.find(
      (p) => p.status === 'sold' && p.soldTo === teamId && p.id !== player.id && catKey(p.round) === catKey(player.round),
    ) || null
  );
}

/**
 * Why a team may not buy this player, or null if it may.
 * Returns { label, message } — label is the short text shown on the greyed-out team card.
 */
export function buyBlock(state, teamId, player) {
  const team = state.teams.find((t) => t.id === teamId);
  if (!team || !player) return null;
  if (teamStats(state, teamId).slots <= 0)
    return { label: 'SQUAD FULL', message: `${team.name} squad is full (${rulesFor(state).PLAYERS_TO_BUY} players bought).` };
  const r = roundConflict(state, teamId, player);
  if (r) return { label: `HAS ${player.round.toUpperCase()}: ${r.name}`, message: `${team.name} already bought a player in ${player.round} (${r.name}).` };
  return null;
}

/** Teams that are still allowed to buy this player. */
export function eligibleTeams(state, player) {
  return player ? state.teams.filter((t) => !buyBlock(state, t.id, player)) : [];
}

/** Largest valid ladder price that is <= amount (0 if below base price). */
export function ladderFloor(amount, rule = DEFAULT_RULE) {
  if (amount < rule.base) return 0;
  let a = rule.base;
  while (nextBid(a, rule) <= amount) a = nextBid(a, rule);
  return a;
}

/**
 * Last player of a round: when only ONE team may still buy, that team is picked automatically.
 * The price starts at the base price like any other player. Returns the team id or null.
 */
export function lastBuyer(state, player) {
  if (!player || player.status !== 'pending') return null;
  const teams = eligibleTeams(state, player);
  return teams.length === 1 ? teams[0].id : null;
}

export function initialState() {
  return {
    phase: 'import', // import | auction | results
    teams: [],
    players: [],
    rounds: [],
    roundRules: {}, // { 'Round 1': { base, step } }
    master: null, // uploaded teams and players, before the auction starts
    roundIndex: 0,
    active: false, // is a round live? The auctioneer picks which one
    order: null, // player ids of the live round, shuffled when it goes live
    currentPlayerId: null,
    bidding: false,
    bid: null, // { amount, teamId }
    selectedTeamId: null,
    lastAction: null,
  };
}

/** Build the auction state from imported data. */
const sameName = (n) => String(n || '').trim().toLowerCase();

/**
 * Join the two uploads. Captains are already decided, so there is no Captain Round, and anyone who is
 * a mentor, captain or retained player is not auctioned. Returns { players, problems, notes }.
 */
export function mergeMasters(teams, players) {
  const problems = [];
  const notes = [];
  const owner = new Map(); // player name -> team that already has him
  for (const t of teams) {
    if (!t.captain?.trim()) problems.push(`${t.name || 'A team'} needs a captain name.`);
    for (const name of [t.mentor, t.captain, ...(t.retained || [])].filter((n) => sameName(n))) {
      const k = sameName(name);
      if (owner.has(k)) problems.push(`${name} is listed twice in the team master (${owner.get(k)} and ${t.name}).`);
      owner.set(k, t.name);
    }
  }
  const captainRound = players.filter((p) => p.round === 'Captain Round').length;
  if (captainRound) notes.push(`${captainRound} Captain Round player(s) left out: captains come from the team master.`);
  const rest = players.filter((p) => p.round !== 'Captain Round');
  const taken = rest.filter((p) => owner.has(sameName(p.name)));
  if (taken.length) notes.push(`Not auctioned, already in a team: ${taken.map((p) => p.name).join(', ')}.`);
  return { players: rest.filter((p) => !owner.has(sameName(p.name))), problems, notes };
}

/** Everyone a team has before bidding starts, plus those bought. */
export const squadSize = (team, bought) => (team.mentor ? 1 : 0) + (team.captain ? 1 : 0) + (team.retained?.length || 0) + bought;

export function createAuction({ teams, players, roundRules = {}, squadSize }) {
  const rounds = sortRounds(players.map((p) => p.round));
  return {
    ...initialState(),
    phase: 'auction',
    squadSize: squadSize ?? RULES.SQUAD_MAX,
    rounds,
    roundRules,
    teams: teams.map((t, i) => ({ id: `t${i}`, name: t.name, mentor: t.mentor || '', captain: t.captain || '', retained: t.retained || [], photos: t.photos || {}, purse: t.purse ?? RULES.PURSE })),
    players: players.map((p, i) => ({
      id: `p${i}`,
      name: p.name,
      category: p.category || '',
      followUp: p.followUp || '',
      photo: p.photo || '',
      sabhaCount: p.sabhaCount || '',
      lastSabha: p.lastSabha || '',
      round: p.round || '',
      pool: p.round || '',
      status: 'pending',
      soldTo: null,
      price: 0,
    })),
  };
}

export const currentRound = (s) => s.rounds[s.roundIndex];
export const currentPlayer = (s) => s.players.find((p) => p.id === s.currentPlayerId) || null;
export const roundPlayers = (s) => s.players.filter((p) => p.pool === currentRound(s));
/** The live round's players in their shuffled order. */
export function orderedRound(s) {
  const at = new Map((s.order || []).map((id, i) => [id, i]));
  return roundPlayers(s).sort((a, b) => (at.get(a.id) ?? -1) - (at.get(b.id) ?? -1)); // sold before this activation come first
}
export const pendingInRound = (s) => orderedRound(s).filter((p) => p.status === 'pending');

function shuffle(list, random = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** Sold, unsold and still-to-be-auctioned players of the current round. */
export function roundCounts(s) {
  const list = roundPlayers(s);
  const count = (status) => list.filter((p) => p.status === status).length;
  return { total: list.length, sold: count('sold'), unsold: count('unsold'), waiting: count('pending') };
}

/** Puts a round's unsold players back in the queue. */
const requeue = (players, round) => players.map((p) => (p.pool === round && p.status === 'unsold' ? { ...p, status: 'pending' } : p));

export const teamName = (s, id) => s.teams.find((t) => t.id === id)?.name || '';

/**
 * Apply one action. Returns { state, error }. When error is set, state is unchanged.
 */
export function applyAction(state, action) {
  const fail = (error) => ({ state, error });
  const ok = (next, lastAction) => ({ state: { ...next, lastAction: lastAction ?? next.lastAction }, error: null });
  const player = currentPlayer(state);

  switch (action.type) {
    case 'NEXT_PLAYER': {
      if (state.phase !== 'auction') return fail('Auction is not running.');
      if (state.active === false) return fail('Choose which category is live first.');
      if (player && player.status === 'pending')
        return fail(`Finish ${player.name} first: mark SOLD or UNSOLD.`);
      const next = pendingInRound(state)[0];
      if (!next) return fail(`No players left in ${currentRound(state)}. Click NEXT ROUND.`);
      return ok(
        { ...state, currentPlayerId: next.id, bidding: false, bid: null, selectedTeamId: null },
        `Next player: ${next.name}`,
      );
    }

    case 'START_BIDDING': {
      if (!player) return fail('Click NEXT PLAYER first.');
      if (player.status !== 'pending') return fail(`${player.name} is already ${player.status.toUpperCase()}.`);
      if (state.bidding) return fail('Bidding has already started.');
      return ok({ ...state, bidding: true, bid: null, selectedTeamId: null }, `Bidding started for ${player.name}`);
    }

    case 'SELECT_TEAM': {
      if (!state.bidding) return fail('Click START BIDDING first.');
      const team = state.teams.find((t) => t.id === action.teamId);
      if (!team) return fail('Unknown team.');
      const block = buyBlock(state, team.id, player);
      if (block) return fail(block.message);
      return { state: { ...state, selectedTeamId: team.id }, error: null };
    }

    case 'BID': {
      if (!player || player.status !== 'pending') return fail('No player is up for auction.');
      if (!state.bidding) return fail('Click START BIDDING first.');
      if (!state.selectedTeamId) return fail('Select a team card first.');
      const team = state.teams.find((t) => t.id === state.selectedTeamId);
      const stats = teamStats(state, team.id);
      if (stats.slots <= 0) return fail(`${team.name} has already bought ${rulesFor(state).PLAYERS_TO_BUY} players.`);
      const block = buyBlock(state, team.id, player);
      if (block) return fail(block.message);
      if (state.bid && state.bid.teamId === team.id)
        return fail(`${team.name} is already the highest bidder. Select another team.`);
      const rule = playerRule(state, player);
      const amount = nextBid(state.bid?.amount ?? null, rule);
      if (amount < rule.base) return fail('Bid is below base price.');
      if (amount > stats.maxBid)
        return fail(`${team.name} cannot bid ${amount}. Maximum allowed bid is ${stats.maxBid}.`);
      return ok({ ...state, bid: { amount, teamId: team.id } }, `${team.name} bids ${amount}`);
    }

    case 'SOLD': {
      if (!player) return fail('No player selected.');
      if (player.status !== 'pending') return fail(`${player.name} is already ${player.status.toUpperCase()}.`);
      if (!state.bid) return fail('No valid bid yet. A team must bid before SOLD.');
      const { amount, teamId } = state.bid;
      const team = state.teams.find((t) => t.id === teamId);
      const stats = teamStats(state, teamId);
      const rule = playerRule(state, player);
      if (amount < rule.base || !isValidBidAmount(amount, rule)) return fail('Invalid bid amount.');
      if (stats.slots <= 0) return fail(`${team.name} squad is already full.`);
      const block = buyBlock(state, teamId, player);
      if (block) return fail(block.message);
      if (amount > stats.maxBid) return fail(`${team.name} cannot afford ${amount}.`);
      if (amount > stats.purse) return fail(`${team.name} would exceed its purse of ${teamPurse(state, teamId)} points.`);
      const players = state.players.map((p) =>
        p.id === player.id ? { ...p, status: 'sold', soldTo: teamId, price: amount } : p,
      );
      return ok(
        { ...state, players, bidding: false, selectedTeamId: null },
        `${player.name} SOLD to ${team.name} for ${amount}`,
      );
    }

    case 'SELL': {
      // Quick sale: auctioneer enters the winning team and the final price directly.
      if (!player) return fail('Click NEXT PLAYER first.');
      if (player.status !== 'pending') return fail(`${player.name} is already ${player.status.toUpperCase()}.`);
      const team = state.teams.find((t) => t.id === action.teamId);
      if (!team) return fail('Select the winning team first.');
      const amount = Number(action.amount);
      if (!Number.isFinite(amount) || amount <= 0) return fail('Enter the final price.');
      const rule = playerRule(state, player);
      if (amount < rule.base) return fail(`Price cannot be below base price ${rule.base}.`);
      if (!isValidBidAmount(amount, rule)) {
        const steps = rule.step ? `${rule.step} from ${rule.base}` : '100 up to 1,900, 250 up to 4,750, then 500';
        return fail(`${amount} is not a valid price. Use steps of ${steps}.`);
      }
      const stats = teamStats(state, team.id);
      if (stats.slots <= 0) return fail(`${team.name} squad is already full.`);
      const block = buyBlock(state, team.id, player);
      if (block) return fail(block.message);
      if (amount > stats.maxBid) return fail(`${team.name} can pay at most ${stats.maxBid}.`);
      if (amount > stats.purse) return fail(`${team.name} would exceed its purse of ${teamPurse(state, team.id)} points.`);
      const players = state.players.map((p) =>
        p.id === player.id ? { ...p, status: 'sold', soldTo: team.id, price: amount } : p,
      );
      return ok(
        { ...state, players, bidding: false, bid: null, selectedTeamId: null },
        `${player.name} SOLD to ${team.name} for ${amount}`,
      );
    }

    case 'UNSOLD': {
      if (!player) return fail('No player selected.');
      if (player.status !== 'pending') return fail(`${player.name} is already ${player.status.toUpperCase()}.`);
      const players = state.players.map((p) =>
        p.id === player.id ? { ...p, status: 'unsold', soldTo: null, price: 0 } : p,
      );
      return ok({ ...state, players, bidding: false, bid: null, selectedTeamId: null }, `${player.name} UNSOLD`);
    }

    case 'UPDATE_SETUP': {
      if (state.phase !== 'auction') return fail('Auction is not running.');
      const { roundRules = {}, purse } = action;
      const positive = (n) => Number.isInteger(n) && n > 0;
      if (!positive(purse)) return fail('Purse must be a whole number above 0.');
      for (const [r, v] of Object.entries(roundRules)) {
        if (v.base !== undefined && !positive(v.base)) return fail(`${r}: base price must be a whole number above 0.`);
        if (v.step !== undefined && !positive(v.step)) return fail(`${r}: bid step must be a whole number above 0.`);
      }
      const next = { ...state, roundRules, teams: state.teams.map((t) => ({ ...t, purse })), bid: null };
      // Every team must still afford the base price of each round it has yet to buy in.
      const rounds = sortRounds(next.players.map((p) => p.round));
      for (const t of next.teams) {
        const mine = next.players.filter((p) => p.status === 'sold' && p.soldTo === t.id);
        const left = purse - mine.reduce((s, p) => s + p.price, 0);
        const need = rounds
          .filter((r) => !mine.some((p) => p.round === r) && next.players.some((p) => p.round === r && p.status !== 'sold'))
          .reduce((s, r) => s + roundRule(next, r).base, 0);
        if (left < need) return fail(`${t.name} would have ${left} points left but needs ${need} for the remaining rounds.`);
      }
      return ok(next, 'Round setup changed');
    }

    case 'ACTIVATE_ROUND': {
      if (state.phase !== 'auction') return fail('Auction is not running.');
      if (player && player.status === 'pending') return fail(`Finish ${player.name} first.`);
      if (state.active !== false && pendingInRound(state).length)
        return fail(`${currentRound(state)} is live. Make it inactive first.`);
      const waiting = (r) => state.players.filter((p) => p.pool === r && p.status !== 'sold'); // unsold players come back
      if (!state.rounds.includes(action.round) || !waiting(action.round).length) return fail(`No players left in ${action.round}.`);
      // Rounds already called keep their place; the one going live is listed after them.
      const done = state.rounds.filter((r) => r !== action.round && !state.players.some((p) => p.pool === r && p.status === 'pending'));
      const rounds = [...done, action.round, ...state.rounds.filter((r) => r !== action.round && !done.includes(r))];
      const order = shuffle(waiting(action.round).map((p) => p.id), action.random);
      return ok({ ...state, players: requeue(state.players, action.round), rounds, roundIndex: done.length, active: true, order, currentPlayerId: null, bidding: false, bid: null, selectedTeamId: null }, `${action.round} is live`);
    }

    case 'DEACTIVATE_ROUND': {
      if (state.active === false) return fail('No category is live.');
      if (player && player.status === 'pending') return fail(`Finish ${player.name} first.`);
      return ok({ ...state, active: false, order: null, currentPlayerId: null, bidding: false, bid: null, selectedTeamId: null }, `${currentRound(state)} is inactive`);
    }

    case 'NEXT_ROUND': {
      if (player && player.status === 'pending') return fail(`Finish ${player.name} first.`);
      const left = pendingInRound(state).length;
      if (left > 0) return fail(`${left} player(s) still waiting in ${currentRound(state)}.`);
      const base = { ...state, active: false, order: null, currentPlayerId: null, bidding: false, bid: null, selectedTeamId: null };
      if (state.roundIndex >= state.rounds.length - 1)
        return ok({ ...base, phase: 'results' }, 'Auction finished');
      return ok({ ...base, roundIndex: state.roundIndex + 1 }, `Moved to ${state.rounds[state.roundIndex + 1]}`);
    }

    case 'REAUCTION_ROUND': {
      if (state.phase !== 'auction' || state.active === false) return fail('No category is live.');
      const round = currentRound(state);
      if (pendingInRound(state).length) return fail(`Auction the remaining players in ${round} first.`);
      const again = roundPlayers(state).filter((p) => p.status === 'unsold');
      if (!again.length) return fail(`There are no unsold players in ${round}.`);
      const order = shuffle(again.map((p) => p.id), action.random);
      return ok({ ...state, players: requeue(state.players, round), order, currentPlayerId: null, bidding: false, bid: null, selectedTeamId: null }, `${round}: unsold players are up again`);
    }

    case 'FINISH': {
      if (state.phase !== 'auction') return fail('Auction is not running.');
      if (state.players.some((p) => p.status === 'pending')) return fail('Some players have not been auctioned yet.');
      return ok({ ...state, phase: 'results', active: false, order: null, currentPlayerId: null, bidding: false, bid: null, selectedTeamId: null }, 'Auction finished');
    }

    case 'REAUCTION_UNSOLD': {
      const unsold = state.players.filter((p) => p.status === 'unsold');
      if (!unsold.length) return fail('There are no unsold players.');
      const rounds = state.rounds.includes(UNSOLD_ROUND) ? state.rounds : [...state.rounds, UNSOLD_ROUND];
      const players = state.players.map((p) =>
        p.status === 'unsold' ? { ...p, status: 'pending', pool: UNSOLD_ROUND } : p,
      );
      return ok(
        { ...state, phase: 'auction', rounds, roundIndex: rounds.indexOf(UNSOLD_ROUND), active: true, order: shuffle(unsold.map((p) => p.id), action.random), players, currentPlayerId: null, bidding: false, bid: null, selectedTeamId: null },
        'Re-auction of unsold players started',
      );
    }

    default:
      return fail(`Unknown action ${action.type}`);
  }
}

/** Actions that are recorded in the UNDO history. */
export const UNDOABLE = new Set(['NEXT_PLAYER', 'START_BIDDING', 'BID', 'SOLD', 'SELL', 'UNSOLD', 'ACTIVATE_ROUND', 'DEACTIVATE_ROUND', 'NEXT_ROUND', 'REAUCTION_UNSOLD', 'REAUCTION_ROUND', 'FINISH', 'UPDATE_SETUP']);
