// Reads the Excel downloaded after an auction and rebuilds the finished auction from it.
import * as XLSX from 'xlsx';
import { createAuction } from './auction.js';
import { saveMasterSheet, toPhotoUrl } from './excel.js';

const text = (v) => String(v ?? '').trim();

export function parseResults(arrayBuffer) {
  const wb = XLSX.read(arrayBuffer, { type: 'array' });
  const rows = (name) => (wb.Sheets[name] ? XLSX.utils.sheet_to_json(wb.Sheets[name], { defval: '' }) : []);
  const teamRows = rows('Team Master');
  const playerRows = rows('All Players');
  if (!teamRows.length || !playerRows.length) throw new Error('This is not a results Excel downloaded from this app.');

  // Pictures of captains and retained players are only in the Master sheet.
  const photoOf = new Map(rows('Master').map((r) => [text(r['Player Name']), toPhotoUrl(r.Image)]));
  const teams = teamRows.map((r) => {
    const team = {
      name: text(r['Team Name']), captain: text(r['Captain Name']), mentor: text(r.Mentor), purse: Number(r.Purse),
      retained: text(r['Retained Players']).split(',').map(text).filter(Boolean), photos: {},
    };
    for (const n of [team.captain, team.mentor, ...team.retained]) if (n && photoOf.get(n)) team.photos[n] = photoOf.get(n);
    return team;
  });

  const players = playerRows.map((r) => ({
    name: text(r.Player), category: text(r.Category), followUp: text(r['Follow-up']),
    photo: text(r.Image).startsWith('(') ? '' : toPhotoUrl(r.Image),
    sabhaCount: text(r['Sabha Attended (Nov-Dec, of 9)']), lastSabha: text(r['Last Sabha Attended']),
    round: text(r.Round).replace(/ \(re-auction\)$/, ''),
  }));

  const roundRules = {};
  for (const r of rows('Round Setup')) {
    roundRules[text(r.Round)] = { base: Number(r['Base Price']), ...(Number(r['Bid Step']) && { step: Number(r['Bid Step']) }) };
  }
  const squadSize = Number(rows('Auction Setup').find((r) => r.Setting === 'Max players per team')?.Value) || undefined;

  const state = createAuction({ teams, players, roundRules, squadSize });
  state.players.forEach((p, i) => {
    const r = playerRows[i];
    const status = text(r.Status).toUpperCase();
    if (status === 'SOLD') {
      const team = state.teams.find((t) => t.name === text(r.Team));
      if (!team) throw new Error(`Team "${text(r.Team)}" of ${p.name} is not in the Team Master sheet.`);
      Object.assign(p, { status: 'sold', soldTo: team.id, price: Number(r['Sold Price']) });
    } else if (status === 'UNSOLD') p.status = 'unsold';
  });
  state.phase = 'results';
  state.roundIndex = state.rounds.length - 1;
  state.active = false;

  // The activity log comes back too, so the next download still has it. Times look like 1/1/2027, 9:41:23 pm.
  const log = rows('Activity Log').map((r) => {
    const m = text(r.Time).match(/(\d+)\/(\d+)\/(\d+),?\s+(\d+):(\d+):(\d+)\s*([ap])/i);
    const at = m ? new Date(m[3], m[2] - 1, m[1], (Number(m[4]) % 12) + (m[7].toLowerCase() === 'p' ? 12 : 0), m[5], m[6]).getTime() : Date.now();
    return { at, text: text(r.Action) };
  });

  const sold = state.players.filter((p) => p.status === 'sold');
  return { state, log, summary: { teams: state.teams.length, players: state.players.length, sold: sold.length, spent: sold.reduce((s, p) => s + p.price, 0) } };
}

/** Keeps the Master sheet's own columns for the next download (Team and Bought Price are added again then). */
export function keepMaster(arrayBuffer) {
  const wb = XLSX.read(arrayBuffer, { type: 'array' });
  if (!wb.Sheets.Master) return;
  const master = XLSX.utils.sheet_to_json(wb.Sheets.Master, { defval: '' }).map(({ Team, 'Bought Price': price, ...rest }) => rest);
  const out = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(out, XLSX.utils.json_to_sheet(master), 'Master');
  saveMasterSheet(XLSX.write(out, { type: 'array', bookType: 'xlsx' }));
}
