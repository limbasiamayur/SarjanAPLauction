// Figures for the Statistics screen, worked out from the sales made so far.
import { sortRounds, teamStats, roundRule } from './auction.js';

const total = (list) => list.reduce((sum, p) => sum + p.price, 0);
const top = (list) => list.reduce((best, p) => (!best || p.price > best.price ? p : best), null);
const low = (list) => list.reduce((best, p) => (!best || p.price < best.price ? p : best), null);
const average = (list) => (list.length ? Math.round(total(list) / list.length) : 0);

// "6" or "6/8" → 6. Blank or text → left out of the average.
const attended = (p) => Number.parseFloat(p.sabhaCount);

export function auctionStats(state) {
  const team = (id) => state.teams.find((t) => t.id === id)?.name || '';
  const sale = (p) => p && { player: p.name, team: team(p.soldTo), price: p.price, round: p.round };
  const sold = state.players.filter((p) => p.status === 'sold');
  const base = (p) => roundRule(state, p.round).base;
  const jump = sold.reduce((best, p) => (p.price - base(p) > (best ? best.jump : 0) ? { ...sale(p), base: base(p), jump: p.price - base(p) } : best), null);
  return {
    biggestJump: jump,
    atBase: sold.filter((p) => p.price === base(p)).length,
    sold: sold.length,
    players: state.players.length,
    spent: total(sold),
    average: average(sold),
    highest: sale(top(sold)),
    top: [...sold].sort((a, b) => b.price - a.price).slice(0, 5).map(sale),
    rounds: sortRounds(state.players.map((p) => p.round)).map((round) => {
      const list = sold.filter((p) => p.round === round);
      return {
        round,
        sold: list.length,
        players: state.players.filter((p) => p.round === round).length,
        base: roundRule(state, round).base,
        highest: sale(top(list)),
        lowest: sale(low(list)),
        average: average(list),
        spent: total(list),
      };
    }),
    teams: state.teams.map((t) => {
      const st = teamStats(state, t.id);
      const done = new Set(st.bought.map((p) => p.round));
      // Base prices of the rounds the team still has to buy in.
      const needed = sortRounds(state.players.map((p) => p.round))
        .filter((r) => !done.has(r) && state.players.some((p) => p.round === r && p.status !== 'sold'))
        .reduce((sum, r) => sum + roundRule(state, r).base, 0);
      const counts = st.bought.map(attended).filter(Number.isFinite);
      return {
        used: st.spent + st.purse ? Math.round((st.spent / (st.spent + st.purse)) * 100) : 0,
        needed,
        sabha: counts.length ? Math.round((counts.reduce((a, b) => a + b, 0) / counts.length) * 10) / 10 : null,
        id: t.id, team: t.name, bought: st.bought.length, spent: st.spent, left: st.purse, highest: sale(top(st.bought)), average: average(st.bought) };
    }),
  };
}
