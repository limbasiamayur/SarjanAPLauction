// Run with: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as XLSX from 'xlsx';
import {
  applyAction, buyBlock, lastBuyer, roundConflict, createAuction, nextBid, isValidBidAmount, teamStats, currentRound, pendingInRound, roundCounts, RULES, rulesFor, checkData, roundRule, mergeMasters,
} from '../src/lib/auction.js';
import { parseWorkbook, parseTeamMaster, exportResults, masterRows, readMasterSheet, normalizeRound } from '../src/lib/excel.js';
import { auctionStats } from '../src/lib/stats.js';
import { buildSampleWorkbook } from '../scripts/make-sample.js';

let passed = 0;
const test = (name, fn) => {
  try { fn(); passed++; console.log('  ✓', name); }
  catch (e) { console.error('  ✗', name, '\n   ', e.message); process.exitCode = 1; }
};

// Small helper that behaves like the app: keeps an undo history.
function session(data) {
  // The app waits for the auctioneer to pick a category; the helper picks the next one, in file order.
  const open = (s) => applyAction(s, { type: 'ACTIVATE_ROUND', round: s.rounds[s.roundIndex], random: () => 0.999999 }).state;
  let state = open(createAuction(data));
  const history = [];
  return {
    get state() { return state; },
    do(type, extra = {}) {
      const r = applyAction(state, { type, ...extra });
      if (r.error) return r.error;
      if (type !== 'SELECT_TEAM') history.push(state);
      state = type === 'NEXT_ROUND' && r.state.phase === 'auction' ? open(r.state) : r.state;
      return null;
    },
    ok(type, extra) { const e = this.do(type, extra); assert.equal(e, null, `${type} failed: ${e}`); },
    undo() { state = history.pop(); },
  };
}

const sampleBuf = buildSampleWorkbook();
const data = parseWorkbook(sampleBuf);
const T = (s, i) => s.state.teams[i].id;

console.log('Bid ladder');
test('increments follow the rules', () => {
  assert.equal(nextBid(null), 500);
  assert.equal(nextBid(500), 600);
  assert.equal(nextBid(1800), 1900);
  assert.equal(nextBid(1900), 2000);
  assert.equal(nextBid(2000), 2250);
  assert.equal(nextBid(4500), 4750);
  assert.equal(nextBid(4750), 5000);
  assert.equal(nextBid(5000), 5500);
});
test('ladder validation', () => {
  assert.ok(isValidBidAmount(500) && isValidBidAmount(1900) && isValidBidAmount(2250) && isValidBidAmount(5500));
  assert.ok(!isValidBidAmount(550) && !isValidBidAmount(2100) && !isValidBidAmount(400) && !isValidBidAmount(5250));
});

console.log('Excel import');
test('sample file parsed', () => {
  assert.equal(data.players.length, 35);
  assert.equal(data.teams.length, 5);
  assert.equal(data.teams[0].name, 'Team Alpha');
  assert.equal(data.teams[0].mentor, 'Mentor 1');
  assert.equal(data.players[0].round, 'Captain Round');
  assert.equal(data.players[34].round, 'Round 6');
  assert.equal(data.players[1].followUp, 'Follow 2');
  assert.deepEqual(data.warnings, []);
});
test('round names normalised', () => {
  assert.equal(normalizeRound('captain'), 'Captain Round');
  assert.equal(normalizeRound('R1'), 'Round 1');
  assert.equal(normalizeRound('ROUND - 3'), 'Round 3');
  assert.equal(normalizeRound(6), 'Round 6');
});
test('single-sheet layout with mentors marked in category', () => {
  const rows = [['APL 2026 Player List'], [], ['Name', 'Category', 'Round', 'Team', 'Follow-up']];
  ['A', 'B', 'C', 'D', 'E'].forEach((t, i) => rows.push([`Boss ${i}`, 'Mentor', '', `Team ${t}`, '']));
  rows.push(['ROUND 1']);
  rows.push(['Ravi', 'Batsman', '', '', 'Ravi Jr']);
  rows.push(['Ravi', 'Batsman', '', '', '']); // duplicate
  rows.push(['Mohan', 'Bowler', 'captain', '', '']);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Data');
  const d = parseWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  assert.equal(d.teams.length, 5);
  assert.equal(d.teams[2].mentor, 'Boss 2');
  assert.equal(d.players.length, 2);
  assert.equal(d.players[0].round, 'Batsman');
  assert.equal(d.players[0].followUp, 'Ravi Jr');
  assert.equal(d.players[1].round, 'Bowler');
  assert.ok(d.warnings.some((w) => w.includes('Duplicate')));
});

console.log('Bidding workflow');
test('full sale updates purse, slots and max bid', () => {
  const s = session(data);
  assert.equal(currentRound(s.state), 'Captain Round');
  s.ok('NEXT_PLAYER');
  assert.equal(s.state.currentPlayerId, 'p0');
  assert.match(s.do('BID'), /START BIDDING/);
  s.ok('START_BIDDING');
  assert.match(s.do('BID'), /Select a team/);
  s.ok('SELECT_TEAM', { teamId: T(s, 0) });
  s.ok('BID');
  assert.deepEqual(s.state.bid, { amount: 500, teamId: T(s, 0) });
  assert.match(s.do('BID'), /already the highest bidder/);
  s.ok('SELECT_TEAM', { teamId: T(s, 1) });
  s.ok('BID');
  assert.equal(s.state.bid.amount, 600);
  s.ok('SOLD');
  const st = teamStats(s.state, T(s, 1));
  assert.equal(st.spent, 600);
  assert.equal(st.purse, 9400);
  assert.equal(st.slots, 6);
  assert.equal(st.maxBid, 9400 - 5 * 500);
  assert.equal(s.state.players[0].status, 'sold');
  assert.match(s.do('SOLD'), /already SOLD/);
  assert.match(s.do('UNSOLD'), /already SOLD/);
});
test('SOLD without bid is refused', () => {
  const s = session(data);
  s.ok('NEXT_PLAYER');
  assert.match(s.do('SOLD'), /No valid bid/);
  s.ok('START_BIDDING');
  assert.match(s.do('SOLD'), /No valid bid/);
});
test('cannot skip a player on stage or move round early', () => {
  const s = session(data);
  s.ok('NEXT_PLAYER');
  assert.match(s.do('NEXT_PLAYER'), /Finish/);
  assert.match(s.do('NEXT_ROUND'), /Finish/);
  s.ok('UNSOLD');
  assert.match(s.do('NEXT_ROUND'), /still waiting/);
  assert.equal(teamStats(s.state, T(s, 0)).purse, RULES.PURSE);
});
test('max bid / reserve enforced', () => {
  // Team 0 has bought 0; max bid at start = 10000 - 6*500 = 7000.
  const s = session(data);
  s.ok('NEXT_PLAYER'); s.ok('START_BIDDING');
  assert.equal(teamStats(s.state, T(s, 0)).maxBid, 7000);
  // bid war between team 0 and 1 up to 7000
  let turn = 0;
  while (true) {
    s.ok('SELECT_TEAM', { teamId: T(s, turn) });
    const e = s.do('BID');
    if (e) { assert.match(e, /Maximum allowed bid is 7000/); break; }
    turn = 1 - turn;
  }
  assert.equal(s.state.bid.amount, 7000);
  s.ok('SOLD');
  const st = teamStats(s.state, s.state.bid.teamId);
  assert.equal(st.purse, 3000);
  assert.equal(st.maxBid, 3000 - 5 * 500); // 500: must still afford 6 more at base
});

console.log('Full auction + undo');
test('sell all 35 players, all squads complete, no overspend', () => {
  const s = session(data);
  for (let r = 0; r < 7; r++) {
    for (let i = 0; i < 5; i++) {
      s.ok('NEXT_PLAYER'); s.ok('START_BIDDING');
      // team i opens, team (i+1)%5 raises a few times
      // The next team opens the bidding; team 0 already owns this category when i === 4.
      if (i < 4) { s.ok('SELECT_TEAM', { teamId: T(s, i + 1) }); s.ok('BID'); }
      else assert.match(s.do('SELECT_TEAM', { teamId: T(s, 0) }), r === 6 ? /full/ : /already bought a player in/);
      s.ok('SELECT_TEAM', { teamId: T(s, i) }); s.ok('BID');
      s.ok('SOLD');
    }
    s.ok('NEXT_ROUND');
  }
  assert.equal(s.state.phase, 'results');
  for (const [idx, t] of s.state.teams.entries()) {
    const st = teamStats(s.state, t.id);
    assert.equal(st.spent, idx < 4 ? 7 * 600 : 7 * 500);
    assert.equal(st.bought.length, 7);
    assert.equal(st.slots, 0);
    assert.ok(st.spent <= RULES.PURSE);
  }
  // Team full → cannot bid. Re-auction not possible (no unsold).
  assert.match(s.do('REAUCTION_UNSOLD'), /no unsold/);

  // Export
  const file = path.join(os.tmpdir(), `apl-test-${Date.now()}.xlsx`);
  const wb = exportResults(s.state, file);
  assert.ok(fs.existsSync(file));
  assert.deepEqual(wb.SheetNames.slice(0, 5), ['Master', 'Team Squads', 'Purse Summary', 'Unsold Players', 'All Players']);
  assert.equal(wb.SheetNames.length, 18); // master, 4 summaries, 5 teams, 4 statistics, 4 saved data
  const summary = XLSX.utils.sheet_to_json(wb.Sheets['Purse Summary']);
  assert.equal(summary[0]['Total Spent'], 4200);
  assert.equal(summary[0]['Remaining Purse'], 5800);
  assert.equal(summary[0].Status, 'Complete');
  fs.unlinkSync(file);

  // Undo the finish, then undo the last sale: purse and squad restored.
  s.undo();
  assert.equal(s.state.phase, 'auction');
  const before = teamStats(s.state, T(s, 4)).purse;
  s.undo(); // undo SOLD
  assert.equal(teamStats(s.state, T(s, 4)).purse, before + 500);
  assert.equal(teamStats(s.state, T(s, 4)).bought.length, 6);
  assert.equal(s.state.players[34].status, 'pending');
  assert.equal(s.state.bid.amount, 500);
  s.undo(); // undo the bid
  assert.equal(s.state.bid, null);
  s.undo(); s.undo(); // undo START_BIDDING and NEXT_PLAYER
  assert.equal(s.state.currentPlayerId, 'p33');
});
test('full squad cannot be selected', () => {
  const s = session(data);
  // Team 0 buys the first player of every round (7 players, 7 different categories).
  for (let r = 0; r < 7; r++) {
    s.ok('NEXT_PLAYER'); s.ok('START_BIDDING');
    s.ok('SELECT_TEAM', { teamId: T(s, 0) }); s.ok('BID'); s.ok('SOLD');
    if (r < 6) {
      for (let i = 1; i < 5; i++) { s.ok('NEXT_PLAYER'); s.ok('UNSOLD'); }
      s.ok('NEXT_ROUND');
    }
  }
  assert.equal(teamStats(s.state, T(s, 0)).purse, 6500);
  s.ok('NEXT_PLAYER'); s.ok('START_BIDDING');
  assert.match(s.do('SELECT_TEAM', { teamId: T(s, 0) }), /full/);
});
test('unsold players can be re-auctioned at the end', () => {
  const s = session(data);
  for (let r = 0; r < 7; r++) {
    for (let i = 0; i < 5; i++) {
      s.ok('NEXT_PLAYER');
      if (r === 6 && i === 4) { s.ok('UNSOLD'); continue; }
      s.ok('START_BIDDING'); s.ok('SELECT_TEAM', { teamId: T(s, i) }); s.ok('BID'); s.ok('SOLD');
    }
    s.ok('NEXT_ROUND');
  }
  assert.equal(s.state.phase, 'results');
  s.ok('REAUCTION_UNSOLD');
  assert.equal(currentRound(s.state), 'Unsold Round');
  s.ok('NEXT_PLAYER'); s.ok('START_BIDDING'); s.ok('SELECT_TEAM', { teamId: T(s, 4) }); s.ok('BID'); s.ok('SOLD');
  s.ok('NEXT_ROUND');
  assert.equal(s.state.phase, 'results');
  assert.equal(teamStats(s.state, T(s, 4)).slots, 0);
  assert.equal(s.state.players[34].round, 'Round 6');
});

console.log('Quick sale (team + final price)');
test('SELL validates price and updates purse', () => {
  const s = session(data);
  assert.match(s.do('SELL', { teamId: T(s, 0), amount: 500 }), /NEXT PLAYER/);
  s.ok('NEXT_PLAYER');
  assert.match(s.do('SELL', { teamId: null, amount: 500 }), /Select the winning team/);
  assert.match(s.do('SELL', { teamId: T(s, 0), amount: '' }), /Enter the final price/);
  assert.match(s.do('SELL', { teamId: T(s, 0), amount: 400 }), /below base price/);
  assert.match(s.do('SELL', { teamId: T(s, 0), amount: 550 }), /not a valid price/);
  assert.match(s.do('SELL', { teamId: T(s, 0), amount: 2100 }), /not a valid price/);
  assert.match(s.do('SELL', { teamId: T(s, 0), amount: 7500 }), /at most 7000/);
  s.ok('SELL', { teamId: T(s, 0), amount: 7000 });
  let st = teamStats(s.state, T(s, 0));
  assert.equal(st.purse, 3000);
  assert.equal(st.maxBid, 500);
  assert.equal(s.state.players[0].status, 'sold');
  assert.match(s.do('SELL', { teamId: T(s, 1), amount: 500 }), /already SOLD/);
  // category rule applies to quick sale
  s.ok('NEXT_PLAYER');
  assert.match(s.do('SELL', { teamId: T(s, 0), amount: 500 }), /already bought a player in Captain Round/);
  s.ok('SELL', { teamId: T(s, 1), amount: 2250 });
  assert.equal(teamStats(s.state, T(s, 1)).purse, 7750);
  // undo reverses the sale
  s.undo();
  assert.equal(teamStats(s.state, T(s, 1)).purse, 10000);
  assert.equal(s.state.players[1].status, 'pending');
});
test('full auction with quick sales only', () => {
  const s = session(data);
  for (let r = 0; r < 7; r++) {
    for (let i = 0; i < 5; i++) { s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: T(s, (i + r) % 5), amount: 1000 }); }
    s.ok('NEXT_ROUND');
  }
  assert.equal(s.state.phase, 'results');
  for (const t of s.state.teams) assert.equal(teamStats(s.state, t.id).purse, 3000);
});

console.log('One player per round');
test('team cannot buy two players from the same round', () => {
  // Round 1 has players of different categories, so only the round rule can block here.
  const teams = ['A', 'B', 'C', 'D', 'E'].map((n) => ({ name: 'Team ' + n, mentor: 'M' + n }));
  const players = [
    { name: 'P1', category: 'Batsman', round: 'Round 1' },
    { name: 'P2', category: 'Bowler', round: 'Round 1' },
    { name: 'P3', category: 'Keeper', round: 'Round 2' },
  ];
  const s = session({ teams, players });
  s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: 't0', amount: 500 });
  s.ok('NEXT_PLAYER');
  assert.match(s.do('SELL', { teamId: 't0', amount: 500 }), /already bought a player in Round 1 \(P1\)/);
  assert.equal(buyBlock(s.state, 't0', s.state.players[1]).label, 'HAS ROUND 1: P1');
  s.ok('SELL', { teamId: 't1', amount: 500 });
  s.ok('NEXT_ROUND');
  s.ok('NEXT_PLAYER');
  assert.equal(roundConflict(s.state, 't0', s.state.players[2]), null);
  s.ok('SELL', { teamId: 't0', amount: 500 }); // new round: allowed again
});

test('same category in several rounds never blocks teams (real-data layout)', () => {
  // Like the real APL file: "Bhagat" in Round 1 AND Round 2, "AllRounder" in three rounds.
  const cats = ['Bowler', 'Bhagat', 'Bhagat', 'Bowler', 'AllRounder', 'Batsman', 'AllRounder'];
  const rounds = ['Captain Round', 'Round 1', 'Round 2', 'Round 3', 'Round 4', 'Round 5', 'Round 6'];
  const players = [];
  rounds.forEach((round, r) => { for (let i = 0; i < 5; i++) players.push({ name: `P${r}-${i}`, category: cats[r], round }); });
  const teams = ['A', 'B', 'C', 'D', 'E'].map((n) => ({ name: 'Team ' + n, mentor: 'M' + n }));
  const s = session({ teams, players });
  for (let r = 0; r < 7; r++) {
    for (let i = 0; i < 5; i++) {
      s.ok('NEXT_PLAYER');
      const p = s.state.players.find((x) => x.id === s.state.currentPlayerId);
      // At the start of every round all 5 teams must be able to buy.
      if (i === 0) assert.equal(s.state.teams.filter((t) => !buyBlock(s.state, t.id, p)).length, 5, `${p.round} blocked`);
      s.ok('SELL', { teamId: T(s, (i + r) % 5), amount: i === 4 ? 1000 : 500 });
    }
    s.ok('NEXT_ROUND');
  }
  assert.equal(s.state.phase, 'results');
  for (const t of s.state.teams) assert.equal(teamStats(s.state, t.id).bought.length, 7);
});

console.log('Last player of a round: only one team, base price');
test('last player goes to the only remaining team at the base price', () => {
  const s = session(data);
  for (let i = 0; i < 4; i++) {
    s.ok('NEXT_PLAYER');
    assert.equal(lastBuyer(s.state, s.state.players[i]), null); // more than one team can still buy
    s.ok('SELL', { teamId: T(s, i), amount: 700 });
  }
  s.ok('NEXT_PLAYER');
  assert.equal(lastBuyer(s.state, s.state.players[4]), T(s, 4));
  assert.match(s.do('SELL', { teamId: T(s, 0), amount: 500 }), /already bought a player in Captain Round/);
  s.ok('SELL', { teamId: T(s, 4), amount: 500 });
  assert.equal(teamStats(s.state, T(s, 4)).purse, 9500);
});

console.log('Counts from master data');
const make = (teamCount, roundCount) => ({
  teams: Array.from({ length: teamCount }, (_, i) => ({ name: `Team ${i}`, mentor: `M${i}` })),
  players: Array.from({ length: teamCount * roundCount }, (_, i) => ({ name: `P${i}`, round: `Round ${Math.floor(i / teamCount) + 1}` })),
});
test('any number of teams and rounds can be auctioned', () => {
  for (const [t, r] of [[2, 3], [8, 5], [12, 10]]) {
    const d = make(t, r);
    assert.deepEqual(checkData({ ...d, squadSize: 20 }), { problems: [], notes: [] });
    const s = session(d);
    assert.equal(rulesFor(s.state).PLAYERS_TO_BUY, r);
    for (let round = 0; round < r; round++) {
      for (let i = 0; i < t; i++) { s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: T(s, i), amount: i === t - 1 ? 1000 : 500 }); }
      s.ok('NEXT_ROUND');
    }
    assert.equal(s.state.phase, 'results');
    for (const team of s.state.teams) assert.equal(teamStats(s.state, team.id).slots, 0);
  }
});
test('bad master data is reported', () => {
  const d = make(3, 2);
  d.players.push({ name: 'Extra', round: 'Round 1' });
  assert.ok(checkData(d).problems.some((p) => p.includes('Round 1 has 4 players')));
  assert.ok(checkData({ teams: [], players: [] }).problems.length >= 2);
});

console.log('Purse, base price, bid step and sabha from Excel');
test('round-wise base price and step, team purse, sabha fields', () => {
  const wb = XLSX.utils.book_new();
  const add = (n, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n);
  add('Players', [
    ['Player Name', 'Category', 'Auction Round', 'Total Sabha Attended (Last 8)', 'Last Sabha Attended Date'],
    ['A', 'Captain Round', '', 6, 46383], ['B', 'Captain Round', '', 0, '20-Dec-2026'],
    ['C', 'Round 1', '', 8, ''], ['D', 'Round 1', '', '', ''],
  ]);
  add('Teams', [['Team Name', 'Retained Mentor', 'Team Purse'], ['T1', 'M1', '8,000'], ['T2', 'M2', '']]);
  add('Rounds', [['Round', 'Base Price', 'Bid Step'], ['Captain Round', 1000, 300], ['Round 1', 700, '']]);
  const d = parseWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  assert.equal(d.players.length, 4);
  assert.equal(d.players[0].sabhaCount, '6');
  assert.equal(d.players[0].lastSabha, '27-Dec-2026');
  assert.equal(d.players[1].sabhaCount, '0');
  assert.deepEqual(d.teams.map((t) => t.purse), [8000, undefined]);
  assert.deepEqual(checkData(d).problems, []);
  const s = session(d);
  assert.deepEqual(roundRule(s.state, 'Round 1'), { base: 700, step: 0 });
  assert.equal(s.state.players[0].lastSabha, '27-Dec-2026');
  s.ok('NEXT_PLAYER');
  assert.equal(teamStats(s.state, 't0').maxBid, 7300); // 8000 - 700 kept for Round 1
  assert.equal(teamStats(s.state, 't1').maxBid, 9300);
  assert.match(s.do('SELL', { teamId: 't0', amount: 900 }), /below base price 1000/);
  assert.match(s.do('SELL', { teamId: 't0', amount: 1100 }), /steps of 300/);
  s.ok('SELL', { teamId: 't0', amount: 1600 });
  s.ok('NEXT_PLAYER');
  assert.equal(lastBuyer(s.state, s.state.players[1]), 't1');
  s.ok('SELL', { teamId: 't1', amount: 1900 });
  s.ok('NEXT_ROUND'); s.ok('NEXT_PLAYER'); s.ok('START_BIDDING'); s.ok('SELECT_TEAM', { teamId: 't0' }); s.ok('BID');
  assert.equal(s.state.bid.amount, 700);
  assert.equal(teamStats(s.state, 't0').maxBid, 6400);
});
test('purse too small for the round base prices is reported', () => {
  const d = make(2, 2);
  d.teams[0].purse = 600;
  assert.ok(checkData(d).problems.some((p) => p.includes('less than 1000')));
});

console.log('Separate team master');
test('team master: captain and retained players are free and not auctioned', () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['Team Name', 'Retained Mentor', 'Captain Name', 'Retained Players', 'Team Purse'],
    ['T1', 'M1', 'C1', 'R1, R2', 9000], ['', '', '', 'R3', ''], ['T2', 'M2', 'C2', '', ''],
  ]), 'Teams');
  const teams = parseTeamMaster(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  assert.deepEqual(teams.map((t) => [t.name, t.mentor, t.captain, t.retained, t.purse]), [['T1', 'M1', 'C1', ['R1', 'R2', 'R3'], 9000], ['T2', 'M2', 'C2', [], undefined]]);
  const players = [
    { name: 'C1', round: 'Captain Round' }, { name: 'r2 ', round: 'Round 1' },
    { name: 'A', round: 'Round 1' }, { name: 'B', round: 'Round 1' },
  ];
  const m = mergeMasters(teams, players);
  assert.deepEqual(m.problems, []);
  assert.deepEqual(m.players.map((p) => p.name), ['A', 'B']);
  const s = session({ teams, players: m.players });
  assert.deepEqual(s.state.rounds, ['Round 1']);
  assert.equal(teamStats(s.state, 't0').purse, 9000);
  assert.equal(s.state.teams[0].captain, 'C1');
  assert.ok(mergeMasters([{ name: 'X', mentor: 'M' }], []).problems[0].includes('needs a captain'));
});

test('master download keeps every uploaded column and adds team and price, team by team', () => {
  const ws = XLSX.utils.aoa_to_sheet([
    ['Player Name', 'Category', 'Mobile', 'Last Sabha Attended Date'],
    ['a', 'R-one', '98200', new Date(2026, 11, 27)],
    ['b', 'R-one', '98201', '20-Dec-2026'],
    ['Cap A', 'R-one', '98202', ''],
  ], { cellDates: true });
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Players');
  const master = readMasterSheet(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  assert.equal(master.rows[0]['Last Sabha Attended Date'], '27-Dec-2026');
  const s = session({ teams: [{ name: 'A', captain: 'Cap A', retained: ['Old A'] }, { name: 'B', captain: 'Cap B' }], players: [{ name: 'a', round: 'R-one' }, { name: 'b', round: 'R-one' }] });
  s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: 't1', amount: 500 });
  const { header, rows } = masterRows(s.state, master);
  assert.deepEqual(header.slice(-3), ['Last Sabha Attended Date', 'Team', 'Bought Price']);
  assert.deepEqual(rows.map((r) => [r['Player Name'], r.Team, r['Bought Price']]), [['Cap A', 'A', 'Captain'], ['Old A', 'A', 'Retained'], ['Cap B', 'B', 'Captain'], ['a', 'B', 500], ['b', '', 'Not auctioned']]);
  assert.equal(rows[0].Mobile, '98202');
});

test('names starting with Sr are players; total and serial-number rows are not', () => {
  const ws = XLSX.utils.aoa_to_sheet([['Player Name', 'Category'], ['Srikant', 'Bat'], ['Sreenath', 'Bat'], ['Sr No', 'x'], ['Total', 'x']]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Players');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  assert.deepEqual(parseWorkbook(buf).players.map((p) => p.name), ['Srikant', 'Sreenath']);
  assert.equal(readMasterSheet(buf).rows.length, 2);
});
test('a repeated name stays in the master; the final unsold round is shuffled', () => {
  const master = { header: ['Player Name', 'Category'], nameCol: 'Player Name', categoryCol: 'Category', rows: [{ 'Player Name': 'X', Category: 'one' }, { 'Player Name': 'X', Category: 'two' }] };
  const s = session({ teams: [{ name: 'A', captain: 'a' }, { name: 'B', captain: 'b' }], players: [{ name: 'X', round: 'one' }, { name: 'Y', round: 'one' }] });
  assert.equal(masterRows(s.state, master).rows.filter((r) => r['Player Name'] === 'X').length, 2);
  for (let i = 0; i < 2; i++) { s.ok('NEXT_PLAYER'); s.ok('UNSOLD'); }
  s.ok('FINISH');
  s.ok('REAUCTION_UNSOLD', { random: () => 0 });
  assert.deepEqual(s.state.order, ['p1', 'p0']);
});

console.log(`\n${passed} tests passed${process.exitCode ? ', SOME FAILED' : ''}`);

test('team master with only team, captain and retained columns', async () => {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Team Name', 'Captain Name', 'Retained Players'], ['T1', 'C1', 'R1, R2']]), 'Teams');
  const teams = parseTeamMaster(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  assert.deepEqual([teams[0].name, teams[0].captain, teams[0].retained], ['T1', 'C1', ['R1', 'R2']]);
  assert.deepEqual(mergeMasters(teams, []).problems, []);
});

test('max bid keeps the base price of the other rounds; rounds run in any order', () => {
  const teams = ['A', 'B'].map((name) => ({ name, captain: 'C' + name, retained: ['R' + name], purse: 50000 }));
  const players = [1, 2, 3, 4, 5, 6].flatMap((r) => [0, 1].map((i) => ({ name: `P${r}${i}`, round: 'Cat ' + r })));
  const roundRules = Object.fromEntries([1, 2, 3, 4, 5, 6].map((r) => ['Cat ' + r, { base: r === 1 ? 5000 : 3000 }]));
  assert.deepEqual(checkData({ teams, players, roundRules }).problems, []);
  const s = session({ teams, players, roundRules });
  s.ok('NEXT_PLAYER');
  assert.equal(teamStats(s.state, 't0').maxBid, 35000);
  s.undo();
  s.ok('DEACTIVATE_ROUND');
  s.ok('ACTIVATE_ROUND', { round: 'Cat 3' });
  assert.equal(currentRound(s.state), 'Cat 3');
  s.ok('NEXT_PLAYER');
  assert.equal(teamStats(s.state, 't0').maxBid, 33000); // 50000 - 5000 - 4 x 3000
  s.ok('SELL', { teamId: 't0', amount: 3000 });
  assert.match(s.do('ACTIVATE_ROUND', { round: 'Cat 1' }), /Make it inactive first/);
  s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: 't1', amount: 6000 });
  s.ok('ACTIVATE_ROUND', { round: 'Cat 1' });
  assert.deepEqual(s.state.rounds.slice(0, 2), ['Cat 3', 'Cat 1']);
  assert.equal(s.state.roundIndex, 1);
  assert.ok(checkData({ teams, players, roundRules, squadSize: 7 }).problems[0].includes('more than 7'));
});

test('a category goes live only when picked, in a random order that stays until it is inactive', () => {
  const teams = ['A', 'B', 'C', 'D'].map((name) => ({ name, captain: 'C' + name }));
  const players = ['p1', 'p2', 'p3', 'p4'].map((name) => ({ name, round: 'Bowler' }));
  let state = createAuction({ teams, players });
  assert.match(applyAction(state, { type: 'NEXT_PLAYER' }).error, /Choose which category/);
  state = applyAction(state, { type: 'ACTIVATE_ROUND', round: 'Bowler', random: () => 0 }).state;
  const order = state.order;
  assert.deepEqual(order, ['p1', 'p2', 'p3', 'p0']);
  assert.deepEqual(pendingInRound(state).map((p) => p.id), order);
  state = applyAction(state, { type: 'NEXT_PLAYER' }).state;
  assert.equal(state.currentPlayerId, 'p1');
  state = applyAction(state, { type: 'SELL', teamId: 't0', amount: 500 }).state;
  assert.deepEqual(state.order, order); // unchanged while live
  state = applyAction(state, { type: 'DEACTIVATE_ROUND' }).state;
  assert.equal(state.order, null);
  state = applyAction(state, { type: 'ACTIVATE_ROUND', round: 'Bowler' }).state;
  assert.deepEqual([...state.order].sort(), ['p0', 'p2', 'p3']); // only the unsold are shuffled again
});

test('statistics: highest bid overall, per round and per team', () => {
  const teams = ['A', 'B'].map((name) => ({ name, captain: 'C' + name }));
  const players = ['a', 'b', 'c', 'd'].map((name, i) => ({ name, round: i < 2 ? 'R-one' : 'R-two' }));
  const s = session({ teams, players });
  s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: 't0', amount: 900 });
  s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: 't1', amount: 1000 });
  const x = auctionStats(s.state);
  assert.deepEqual([x.highest.team, x.highest.price, x.spent, x.average], ['B', 1000, 1900, 950]);
  assert.deepEqual([x.rounds[0].highest.player, x.rounds[0].lowest.price, x.rounds[1].highest], ['b', 900, null]);
  assert.deepEqual([x.teams[0].spent, x.teams[0].left], [900, RULES.PURSE - 900]);
});

test('statistics: extra figures and their Excel sheets', () => {
  const teams = ['A', 'B'].map((name) => ({ name, captain: 'C' + name }));
  const players = ['a', 'b', 'c', 'd'].map((name, i) => ({ name, round: i < 2 ? 'R-one' : 'R-two', sabhaCount: i ? '6/8' : '7' }));
  const s = session({ teams, players });
  s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: 't0', amount: 900 });
  const x = auctionStats(s.state);
  assert.deepEqual([x.biggestJump.jump, x.atBase], [900 - RULES.BASE_PRICE, 0]);
  assert.deepEqual([x.teams[0].needed, x.teams[0].used, x.teams[0].sabha], [RULES.BASE_PRICE, 9, 7]);
  assert.deepEqual([x.teams[1].needed, x.teams[1].sabha], [RULES.BASE_PRICE * 2, null]);
});

test('unsold players are counted and can be auctioned again in the same round', () => {
  const teams = ['A', 'B'].map((name) => ({ name, captain: 'C' + name }));
  const players = ['a', 'b', 'c', 'd'].map((name, i) => ({ name, round: i < 2 ? 'R-one' : 'R-two' }));
  const s = session({ teams, players });
  s.ok('NEXT_PLAYER'); s.ok('UNSOLD');
  assert.match(s.do('REAUCTION_ROUND'), /remaining players/);
  s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: 't0', amount: 500 });
  assert.deepEqual(roundCounts(s.state), { total: 2, sold: 1, unsold: 1, waiting: 0 });
  assert.match(s.do('FINISH'), /not been auctioned/);
  s.ok('REAUCTION_ROUND');
  assert.deepEqual(roundCounts(s.state), { total: 2, sold: 1, unsold: 0, waiting: 1 });
  s.ok('NEXT_PLAYER'); s.ok('UNSOLD');
  s.ok('DEACTIVATE_ROUND');
  s.ok('ACTIVATE_ROUND', { round: 'R-two' });
  s.ok('DEACTIVATE_ROUND');
  s.ok('ACTIVATE_ROUND', { round: 'R-one' }); // the unsold player comes back
  assert.deepEqual([roundCounts(s.state).waiting, s.state.rounds.length], [1, 2]);
});

test('team master: the column after captain and retained player holds the picture', () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['Team Name', 'Captain Name', 'Captain Image', 'Retained Player', 'Retained Player Image'],
    ['A', 'Cap A', 'https://drive.google.com/file/d/abcdefghijkl/view', 'Ret A', 'https://example.com/r.jpg'],
    ['B', 'Cap B', '', 'Ret B', ''],
  ]), 'Teams');
  const [a, b] = parseTeamMaster(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  assert.deepEqual(a.retained, ['Ret A']);
  assert.equal(a.photos['Cap A'], 'https://drive.google.com/thumbnail?id=abcdefghijkl&sz=w800');
  assert.equal(a.photos['Ret A'], 'https://example.com/r.jpg');
  assert.deepEqual(b.photos, {});
});

test('round setup can be changed while the auction runs, without leaving a team short', () => {
  const s = createAuction({
    teams: [{ name: 'A', captain: 'x', purse: 5000 }, { name: 'B', captain: 'y', purse: 5000 }],
    players: ['p1', 'p2'].map((name) => ({ name, round: 'Bat' })),
  });
  const ok = applyAction(s, { type: 'UPDATE_SETUP', purse: 8000, roundRules: { Bat: { base: 1000, step: 200 } } });
  assert.equal(ok.error, null);
  assert.equal(ok.state.teams[0].purse, 8000);
  assert.equal(ok.state.roundRules.Bat.base, 1000);
  const short = applyAction(s, { type: 'UPDATE_SETUP', purse: 900, roundRules: { Bat: { base: 1000 } } });
  assert.match(short.error, /needs 1000/);
  assert.equal(short.state, s);
});

