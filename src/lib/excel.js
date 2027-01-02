import { auctionStats } from './stats.js';
import * as XLSX from 'xlsx';
import { squadSize, teamStats, RULES, roundRule } from './auction.js';

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const key = (v) => clean(v).toLowerCase().replace(/[^a-z0-9]/g, '');

/** Turn "captain", "R1", "Round-2", 3 ... into the standard round names. */
export function normalizeRound(v) {
  const k = key(v);
  if (!k) return '';
  if (k.includes('captain') || k === 'c' || k === 'cr' || k === 'round0' || k === '0') return 'Captain Round';
  const m = k.match(/(\d+)/);
  if (m) return `Round ${Number(m[1])}`;
  return clean(v);
}

const toRound = (category) => (/^captain/i.test(clean(category)) ? 'Captain Round' : clean(category));
const isRoundLabel = (v) => /^(captain(\s*round)?|round\s*[-:]?\s*\d+|r\s*\d+)$/i.test(clean(v));
/** Total and serial-number rows are not players. Only the whole word, so names such as Srikant stay. */
const isNotName = (v) => /^((grand\s*)?total|(sr|s)\.?\s*no\.?)\s*:?$/i.test(clean(v));
const isMentorWord = (v) => /mentor|retain/i.test(clean(v));

/** "8,000" → 8000. Blank → undefined, so the default applies. Text → NaN, which is reported. */
const toNumber = (v) => (clean(v) ? Number(clean(v).replace(/,/g, '')) : undefined);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Excel date cells arrive as serial numbers; typed text is kept as it is. */
function toDateText(v) {
  if (!/^\d{5}(\.\d+)?$/.test(clean(v))) return clean(v);
  const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(v)) * 86400000); // Excel's day 0
  return `${String(d.getUTCDate()).padStart(2, '0')}-${MONTHS[d.getUTCMonth()]}-${d.getUTCFullYear()}`;
}

/** A Rounds sheet (Round, Base Price, Bid Step), if present, pre-fills the Round setup screen. */
function readRoundRules(rows, into) {
  const head = rows.slice(0, 15).findIndex((r) => r.some((c) => key(c).includes('baseprice')) && r.some((c) => /round|categ/.test(key(c))));
  if (head < 0) return false;
  const keys = rows[head].map(key);
  const roundCol = keys.findIndex((k) => /round|categ/.test(k));
  const baseCol = keys.findIndex((k) => k.includes('baseprice'));
  if (keys.some((k) => k.includes('player') || k === 'name')) return false; // a players sheet
  const stepCol = keys.findIndex((k) => k.includes('step') || k.includes('increment'));
  for (const r of rows.slice(head + 1)) {
    const round = toRound(r[roundCol]);
    if (!round) continue;
    const base = toNumber(r[baseCol]);
    const step = stepCol >= 0 ? toNumber(r[stepCol]) : undefined;
    into[round] = { ...(base !== undefined && { base }), ...(step !== undefined && { step }) };
  }
  return true;
}

/** The team master: Team Name, Retained Mentor, Captain, Retained Players, Team Purse. */
export function parseTeamMaster(arrayBuffer) {
  const wb = XLSX.read(arrayBuffer, { type: 'array' });
  const teams = new Map();
  for (const sheetName of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '', blankrows: false });
    const head = rows.slice(0, 15).findIndex((r) => r.some((c) => /team|franchise/.test(key(c))) && r.some((c) => /mentor|captain/.test(key(c))));
    if (head < 0) continue;
    const keys = rows[head].map(key);
    const find = (test) => keys.findIndex(test);
    const isImage = (k) => /image|photo|pic|path|url|link|drive/.test(k);
    // The picture of a captain or retained player sits in the column right after the name.
    const imageAfter = (i) => (i >= 0 && keys.length > i + 1 && (isImage(keys[i + 1]) || !keys[i + 1]) ? i + 1 : -1);
    const mentorCol = find((k) => k.includes('mentor') && !isImage(k));
    const captainCol = find((k) => k.includes('captain') && !isImage(k));
    const captainImageCol = imageAfter(captainCol);
    const purseCol = find((k) => k.includes('purse') || k.includes('budget'));
    // One cell with names separated by commas or new lines, several "Retained Player n" columns, or both.
    const retainCols = keys.map((k, i) => (k.includes('retain') && !k.includes('mentor') && !isImage(k) ? i : -1)).filter((i) => i >= 0);
    const teamCol = find((k, i) => /team|franchise/.test(k) && !/purse|budget|captain|mentor|retain/.test(k) && !isImage(k));
    if (teamCol < 0) continue;
    let last = null;
    for (const r of rows.slice(head + 1)) {
      const name = clean(r[teamCol]);
      // A row without a team name adds more retained players to the team above it.
      const team = name ? teams.get(name.toLowerCase()) || { name, mentor: '', captain: '', retained: [], photos: {} } : last;
      if (!team) continue;
      if (mentorCol >= 0) team.mentor ||= clean(r[mentorCol]);
      if (captainCol >= 0) team.captain ||= clean(r[captainCol]);
      const purse = purseCol >= 0 ? toNumber(r[purseCol]) : undefined;
      if (purse !== undefined) team.purse = purse;
      const captainImage = captainImageCol >= 0 ? toPhotoUrl(r[captainImageCol]) : '';
      if (captainImage && clean(r[captainCol])) team.photos[clean(r[captainCol])] = captainImage;
      for (const i of retainCols) {
        const names = String(r[i] ?? '').split(/[,;\n]/).map(clean);
        // Several names in one cell take the pictures in the same order.
        const imageCol = imageAfter(i);
        const cell = imageCol >= 0 ? clean(r[imageCol]) : '';
        const images = names.length > 1 ? String(r[imageCol] ?? '').split(/[,;\n]/) : [cell];
        names.forEach((n, j) => {
          if (!n) return;
          team.retained.push(n);
          const url = toPhotoUrl(images[j]);
          if (url) team.photos[n] = url;
        });
      }
      teams.set(team.name.toLowerCase(), team);
      last = team;
    }
  }
  return [...teams.values()];
}

/** A web link is used as it is. A file name or a computer path becomes a file in public/photos. */
export function toPhotoUrl(value) {
  const v = clean(value).replace(/^"|"$/g, '');
  if (!v) return '';
  // A Google Drive share link is turned into a direct, resized image (the file must be "Anyone with the link").
  const drive = v.match(/^https?:\/\/drive\.google\.com\/(?:file\/(?:u\/\d+\/)?d\/|(?:open|uc|thumbnail)\?(?:[^#]*&)?id=)([\w-]{10,})/i);
  if (drive) return `https://drive.google.com/thumbnail?id=${drive[1]}&sz=w800`;
  if (/^(https?:|data:)/i.test(v)) return v;
  return '/photos/' + encodeURIComponent(v.split(/[\\/]/).pop());
}

/** Work out which column holds what, from a header row. */
function mapColumns(row) {
  const cols = {};
  row.forEach((cell, i) => {
    const k = key(cell);
    if (!k) return;
    if (k.includes('follow')) cols.followUp ??= i;
    else if (k.includes('image') || k.includes('photo')) cols.image ??= i;
    else if (k.includes('sabha') || k.includes('attend')) {
      if (k.includes('date') || (k.includes('lastsabha') && !k.includes('total'))) cols.lastSabha ??= i;
      else cols.sabhaCount ??= i;
    } else if (k.includes('purse') || k.includes('budget')) cols.purse ??= i;
    else if (k.includes('mentor') || k.includes('retain')) cols.mentor ??= i;
    else if (k.includes('team') || k.includes('franchise')) cols.team ??= i;
    else if (k.includes('round')) cols.round ??= i;
    else if (k.includes('categ') || k === 'role' || k === 'type' || k === 'grade' || k === 'skill') cols.category ??= i;
    else if (k.includes('player') || k === 'name' || k === 'playername' || k === 'fullname') cols.name ??= i;
  });
  return cols;
}

function findHeader(rows) {
  let best = { index: -1, cols: {}, score: 0 };
  rows.slice(0, 15).forEach((row, index) => {
    const cols = mapColumns(row);
    const score = Object.keys(cols).length;
    if (score > best.score) best = { index, cols, score };
  });
  return best;
}

/**
 * Read the workbook and return { teams:[{name,mentor}], players:[{name,category,followUp,round}], warnings:[] }.
 * Works with a players sheet plus (optionally) a separate teams/mentors sheet.
 */
export function parseWorkbook(arrayBuffer) {
  const wb = XLSX.read(arrayBuffer, { type: 'array' });
  const teams = new Map(); // name -> {name, mentor}
  const players = [];
  const looseMentors = []; // mentors without a team
  const warnings = [];
  const roundRules = {};

  const addTeam = (name, mentor, purse) => {
    name = clean(name);
    if (!name) return;
    const t = teams.get(name.toLowerCase()) || { name, mentor: '' };
    if (mentor && !t.mentor) t.mentor = clean(mentor);
    const amount = toNumber(purse);
    if (amount !== undefined) t.purse = amount;
    teams.set(name.toLowerCase(), t);
  };

  for (const sheetName of wb.SheetNames) {
    const rows = XLSX.utils
      .sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '', blankrows: false })
      .map((r) => r.map(clean));
    if (!rows.length) continue;
    if (readRoundRules(rows, roundRules)) continue;
    const { index, cols } = findHeader(rows);
    if (index < 0) continue;
    const body = rows.slice(index + 1);
    const sheetIsTeams = /team|mentor|franchise/i.test(sheetName);

    // A sheet listing teams (Team + Mentor, no player names, or explicitly a teams sheet).
    if (cols.team !== undefined && (cols.name === undefined || (sheetIsTeams && cols.mentor !== undefined))) {
      for (const r of body) addTeam(r[cols.team], cols.mentor !== undefined ? r[cols.mentor] : cols.name !== undefined ? r[cols.name] : '', cols.purse !== undefined ? r[cols.purse] : '');
      continue;
    }
    // A mentors-only sheet (Mentor column, no team column): remember names for pairing.
    if (cols.name === undefined && cols.mentor !== undefined) {
      for (const r of body) if (r[cols.mentor]) looseMentors.push(r[cols.mentor]);
      continue;
    }
    if (cols.name === undefined) continue;

    for (const r of body) {
      const filled = r.filter(Boolean);
      if (filled.length === 1 && isRoundLabel(filled[0])) continue; // old "ROUND 1" heading rows
      const name = r[cols.name];
      if (!name || isNotName(name)) continue;
      const category = cols.category !== undefined ? r[cols.category] : '';
      const roundRaw = cols.round !== undefined ? r[cols.round] : '';
      const team = cols.team !== undefined ? r[cols.team] : '';
      const mentorCell = cols.mentor !== undefined ? r[cols.mentor] : '';

      // Retained mentors: marked by category/round, or a mentor column with a yes/team value.
      const mentorFlag = isMentorWord(category) || isMentorWord(roundRaw) || /^(yes|y|true|retained|mentor)$/i.test(mentorCell);
      if (mentorFlag) {
        if (team) addTeam(team, name);
        else looseMentors.push(name);
        continue;
      }
      // A players sheet that also carries a "Team" + "Mentor" pair on the same row.
      if (team && mentorCell && cols.mentor !== undefined) addTeam(team, mentorCell);

      players.push({
        name,
        category,
        followUp: cols.followUp !== undefined ? r[cols.followUp] : '',
        photo: cols.image !== undefined ? toPhotoUrl(r[cols.image]) : '',
        sabhaCount: cols.sabhaCount !== undefined ? r[cols.sabhaCount] : '',
        lastSabha: cols.lastSabha !== undefined ? toDateText(r[cols.lastSabha]) : '',
        round: toRound(category), // each category is one auction round
      });
    }
  }

  // "Bowler" and "bowler" are the same round.
  const spelled = new Map();
  for (const p of players) {
    const k = p.round.toLowerCase();
    if (!spelled.has(k)) spelled.set(k, p.round);
    p.round = spelled.get(k);
  }

  // Pair mentors without a team to teams without a mentor, in order.
  const teamList = [...teams.values()];
  const needMentor = teamList.filter((t) => !t.mentor);
  needMentor.forEach((t, i) => { if (looseMentors[i]) t.mentor = looseMentors[i]; });
  // Mentors listed but no teams at all: create placeholders so the auctioneer can type names.
  if (!teamList.length) looseMentors.forEach((m, i) => teamList.push({ name: '', mentor: m }));

  // Remove duplicate player names (same player listed twice).
  const seen = new Set();
  const unique = [];
  for (const p of players) {
    const k = p.name.toLowerCase();
    if (seen.has(k)) { warnings.push(`Duplicate player "${p.name}" ignored.`); continue; }
    seen.add(k);
    unique.push(p);
  }

  unique.filter((p) => !p.round).forEach((p) => { p.round = 'Other Players'; });

  return { teams: teamList, players: unique, roundRules, warnings };
}

const MASTER_KEY = 'apl-master-sheet';
const MASTER_HEADER = ['Player Name', 'Category', 'Follow Up Name', 'Image', 'Sabha Attended (Nov-Dec, of 9)', 'Last Sabha Attended Date'];

/** The uploaded player master as it is, every column included, for the download after the auction. */
export function readMasterSheet(arrayBuffer) {
  const wb = XLSX.read(arrayBuffer, { type: 'array', cellDates: true });
  const out = { header: [], nameCol: '', categoryCol: '', rows: [] };
  for (const sheetName of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '', blankrows: false });
    const { index, cols } = findHeader(rows);
    if (index < 0 || cols.name === undefined || (/team|mentor|franchise/i.test(sheetName) && cols.team !== undefined)) continue;
    const titles = rows[index].map(clean);
    titles.forEach((t) => { if (t && !out.header.includes(t)) out.header.push(t); });
    out.nameCol ||= titles[cols.name];
    if (cols.category !== undefined) out.categoryCol ||= titles[cols.category];
    for (const r of rows.slice(index + 1)) {
      const name = clean(r[cols.name]);
      if (!name || isNotName(name) || (r.filter(clean).length === 1 && isRoundLabel(name))) continue;
      const row = {};
      titles.forEach((t, i) => {
        if (!t) return;
        // Dates as text, so they read the same after being saved in the browser.
        row[t] = r[i] instanceof Date ? toDateText(String((r[i].getTime() + 43200000) / 86400000 + 25569)) : r[i];
      });
      row[out.nameCol] = name;
      out.rows.push(row);
    }
  }
  return out;
}

export function saveMasterSheet(arrayBuffer) {
  try { localStorage.setItem(MASTER_KEY, JSON.stringify(readMasterSheet(arrayBuffer))); } catch { /* storage full: the download is rebuilt from the players */ }
}
function savedMasterSheet() {
  try { return JSON.parse(localStorage.getItem(MASTER_KEY)); } catch { return null; }
}

/**
 * The player master with two more columns, Team and Bought Price, listed team by team
 * (captain, retained players, then purchases), followed by everyone without a team.
 */
export function masterRows(state, master = savedMasterSheet()) {
  const uploaded = master?.rows?.length ? master : null;
  const nameCol = uploaded?.nameCol || 'Player Name';
  const categoryCol = uploaded ? uploaded.categoryCol || 'Category' : 'Category';
  const header = [...(uploaded?.header || MASTER_HEADER)];
  if (!header.includes(categoryCol)) header.push(categoryCol);
  const teamCol = header.includes('Team') ? 'Auction Team' : 'Team';
  const priceCol = 'Bought Price';
  header.push(teamCol, priceCol);

  const same = (v) => clean(v).toLowerCase();
  const source = new Map();
  for (const r of uploaded?.rows || []) if (!source.has(same(r[nameCol]))) source.set(same(r[nameCol]), r);
  const fromPlayer = (p) => ({
    'Player Name': p.name, Category: p.category, 'Follow Up Name': p.followUp, Image: p.photo?.startsWith('data:') ? '' : p.photo,
    'Sabha Attended (Nov-Dec, of 9)': p.sabhaCount, 'Last Sabha Attended Date': p.lastSabha,
  });

  const used = new Set();
  const listed = new Set(); // uploaded rows already written
  const out = [];
  const add = (name, fallback, team, price) => {
    const k = same(name);
    used.add(k);
    if (source.has(k)) listed.add(source.get(k));
    out.push({ ...(source.get(k) || fallback), [teamCol]: team, [priceCol]: price });
  };
  for (const t of state.teams) {
    const member = (name, role) => {
      if (!name) return;
      const photo = t.photos?.[name];
      add(name, { [nameCol]: name, [categoryCol]: role, ...(photo && !photo.startsWith('data:') && header.includes('Image') && { Image: photo }) }, t.name, role);
    };
    member(t.captain, 'Captain');
    (t.retained || []).forEach((n) => member(n, 'Retained'));
    member(t.mentor, 'Mentor');
    for (const p of teamStats(state, t.id).bought) add(p.name, fromPlayer(p), t.name, p.price);
  }
  for (const p of state.players) if (p.status !== 'sold') add(p.name, fromPlayer(p), '', p.status === 'unsold' ? 'Unsold' : 'Not auctioned');
  for (const r of uploaded?.rows || []) {
    if (listed.has(r)) continue;
    out.push({ ...r, [teamCol]: '', [priceCol]: used.has(same(r[nameCol])) ? 'Repeated name, not auctioned' : 'Not auctioned' });
  }
  return { header, rows: out };
}

function masterSheet(state, master) {
  const { header, rows } = masterRows(state, master);
  const ws = XLSX.utils.json_to_sheet(rows, { header });
  ws['!cols'] = header.map((h) => ({ wch: Math.min(40, Math.max(h.length, ...rows.map((r) => String(r[h] ?? '').length)) + 2) }));
  return ws;
}

/** Only the master sheet. */
export function exportMaster(state, fileName = 'Atmiya Premier League Season 10 - Master.xlsx', { master } = {}) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, masterSheet(state, master), 'Master');
  XLSX.writeFile(wb, fileName);
  return wb;
}

/** Build and download the final results workbook. */
export function exportResults(state, fileName = 'Atmiya Premier League Season 10 - Final Results.xlsx', { log = [], pick = null, master } = {}) {
  const wb = XLSX.utils.book_new();
  const roundOf = (p) => p.round + (p.pool !== p.round ? ' (re-auction)' : '');

  // The uploaded master with team and price comes first.
  XLSX.utils.book_append_sheet(wb, masterSheet(state, master), 'Master');

  // 1. All squads in one sheet.
  const squads = [];
  for (const t of state.teams) {
    const st = teamStats(state, t.id);
    if (t.mentor) squads.push({ Team: t.name, Role: 'Mentor (retained)', Player: t.mentor, Category: 'Mentor', Round: '-', 'Sold Price': 0 });
    if (t.captain) squads.push({ Team: t.name, Role: 'Captain', Player: t.captain, Category: 'Captain', Round: '-', 'Sold Price': 0 });
    (t.retained || []).forEach((n) => squads.push({ Team: t.name, Role: 'Retained', Player: n, Category: 'Retained', Round: '-', 'Sold Price': 0 }));
    st.bought.forEach((p) =>
      squads.push({ Team: t.name, Role: 'Purchased', Player: p.name, Category: p.category, Round: roundOf(p), 'Sold Price': p.price }),
    );
    squads.push({});
  }
  XLSX.utils.book_append_sheet(wb, sheet(squads), 'Team Squads');

  // 2. Purse summary.
  const summary = state.teams.map((t) => {
    const st = teamStats(state, t.id);
    return {
      Team: t.name,
      Mentor: t.mentor,
      Captain: t.captain || '',
      'Retained Players': (t.retained || []).join(', '),
      'Players Purchased': st.bought.length,
      'Squad Size (all members)': squadSize(t, st.bought.length),
      'Total Spent': st.spent,
      'Remaining Purse': st.purse,
      Status: st.slots === 0 ? 'Complete' : `Incomplete (${st.slots} slot(s) empty)`,
    };
  });
  XLSX.utils.book_append_sheet(wb, sheet(summary), 'Purse Summary');

  // 3. Unsold / not auctioned.
  const unsold = state.players
    .filter((p) => p.status !== 'sold')
    .map((p) => ({ Player: p.name, Category: p.category, Round: p.round, Status: p.status === 'unsold' ? 'Unsold' : 'Not auctioned' }));
  XLSX.utils.book_append_sheet(wb, sheet(unsold.length ? unsold : [{ Player: 'No unsold players' }]), 'Unsold Players');

  // 4. Complete player list.
  const all = state.players.map((p) => ({
    Player: p.name, Category: p.category, 'Follow-up': p.followUp, Image: p.photo?.startsWith('data:') ? '(picture stored in the app)' : p.photo,
    'Sabha Attended (Nov-Dec, of 9)': p.sabhaCount, 'Last Sabha Attended': p.lastSabha, Round: roundOf(p),
    Status: p.status.toUpperCase(), Team: p.soldTo ? state.teams.find((t) => t.id === p.soldTo)?.name : '',
    'Sold Price': p.status === 'sold' ? p.price : '',
  }));
  XLSX.utils.book_append_sheet(wb, sheet(all), 'All Players');

  // 5. One sheet per team.
  const used = new Set(['Master', 'Team Squads', 'Purse Summary', 'Unsold Players', 'All Players']);
  state.teams.forEach((t, i) => {
    const st = teamStats(state, t.id);
    const rows = [
      ...(t.mentor ? [{ '#': 'M', Player: t.mentor, Category: 'Mentor (retained)', Round: '-', 'Sold Price': 0 }] : []),
      ...(t.captain ? [{ '#': 'C', Player: t.captain, Category: 'Captain', Round: '-', 'Sold Price': 0 }] : []),
      ...(t.retained || []).map((n) => ({ '#': 'R', Player: n, Category: 'Retained', Round: '-', 'Sold Price': 0 })),
      ...st.bought.map((p, j) => ({ '#': j + 1, Player: p.name, Category: p.category, Round: roundOf(p), 'Sold Price': p.price })),
      {},
      { Player: 'Total Spent', 'Sold Price': st.spent },
      { Player: 'Remaining Purse', 'Sold Price': st.purse },
    ];
    let name = (t.name || `Team ${i + 1}`).replace(/[\\/?*[\]:]/g, '').slice(0, 31) || `Team ${i + 1}`;
    while (used.has(name)) name = `${name.slice(0, 28)} ${i + 1}`;
    used.add(name);
    XLSX.utils.book_append_sheet(wb, sheet(rows), name);
  });

  // 6. Statistics, the same figures as the Statistics screen.
  const stats = auctionStats(state);
  const add = (title, rows) => {
    let name = title;
    while (used.has(name)) name = `${title} (stats)`;
    used.add(name);
    XLSX.utils.book_append_sheet(wb, sheet(rows.length ? rows : [{ Note: 'No sales' }]), name);
  };
  const jump = stats.biggestJump;
  add('Auction Summary', [
    { Figure: 'Players sold', Value: `${stats.sold} of ${stats.players}` },
    { Figure: 'Total spent', Value: stats.spent },
    { Figure: 'Average price', Value: stats.average },
    { Figure: 'Highest bid', Value: stats.highest ? `${stats.highest.price} (${stats.highest.team} for ${stats.highest.player})` : '' },
    { Figure: 'Biggest jump over base', Value: jump ? `${jump.jump} (${jump.player}, ${jump.team})` : '' },
    { Figure: 'Sold at base price', Value: stats.atBase },
  ]);
  add('Top 5 Buys', stats.top.map((x, i) => ({ Rank: i + 1, Player: x.player, Team: x.team, Round: x.round, Price: x.price })));
  add('Round Statistics', stats.rounds.map((r) => ({
    Round: r.round, Sold: r.sold, Players: r.players, 'Base Price': r.base,
    'Highest Bid': r.highest?.price ?? '', 'Highest Bid Team': r.highest?.team ?? '', 'Highest Bid Player': r.highest?.player ?? '',
    Lowest: r.lowest?.price ?? '', Average: r.sold ? r.average : '', Total: r.spent,
  })));
  add('Team Statistics', stats.teams.map((t) => ({
    Team: t.team, Bought: t.bought, Spent: t.spent, 'Purse Used %': t.used, 'Purse Left': t.left, 'Still Needed': t.needed,
    'Costliest Buy': t.highest?.price ?? '', 'Costliest Player': t.highest?.player ?? '', Average: t.bought ? t.average : '', 'Avg Sabha (bought)': t.sabha ?? '',
  })));

  // 7. Everything else the app has saved. The admin password is deliberately left out.
  const name = (id) => state.players.find((p) => p.id === id)?.name || '';
  add('Auction Setup', [
    { Setting: 'Stage', Value: state.phase === 'results' ? 'Finished' : 'In progress' },
    { Setting: 'Max players per team', Value: state.squadSize ?? RULES.SQUAD_MAX },
    { Setting: 'Live category', Value: state.phase === 'auction' && state.active !== false ? state.rounds[state.roundIndex] : '' },
    { Setting: 'Player on stage', Value: state.phase === 'auction' ? name(state.currentPlayerId) : '' },
    { Setting: 'Order in the live category', Value: state.phase === 'auction' && state.active !== false ? (state.order || []).map(name).join(', ') : '' },
    { Setting: 'Team picked, not yet sold', Value: pick?.teamId ? state.teams.find((t) => t.id === pick.teamId)?.name : '' },
    { Setting: 'Price picked, not yet sold', Value: pick?.teamId ? pick.price : '' },
  ]);
  add('Round Setup', state.rounds.map((r) => {
    const { base, step } = roundRule(state, r);
    return { Round: r, 'Base Price': base, 'Bid Step': step || 'Standard' };
  }));
  add('Team Master', state.teams.map((t) => ({
    'Team Name': t.name, 'Captain Name': t.captain, 'Retained Players': (t.retained || []).join(', '), Mentor: t.mentor, Purse: t.purse ?? RULES.PURSE,
  })));
  add('Activity Log', log.map((e, i) => ({ '#': i + 1, Time: new Date(e.at).toLocaleString('en-IN', { hour12: true }), Action: e.text })));

  XLSX.writeFile(wb, fileName);
  return wb;
}

function sheet(rows) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const headers = Object.keys(rows.find((r) => Object.keys(r).length) || {});
  ws['!cols'] = headers.map((h) => ({ wch: Math.max(h.length, ...rows.map((r) => String(r[h] ?? '').length)) + 2 }));
  return ws;
}

function writeTemplate(sheetName, rows, fileName) {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = rows[0].map((h) => ({ wch: h.length + 6 }));
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, fileName);
}

export function downloadPlayerTemplate() {
  writeTemplate('Players', [MASTER_HEADER], 'Atmiya Premier League Season 10 player master template.xlsx');
}

export function downloadTeamTemplate() {
  writeTemplate('Teams', [['Team Name', 'Captain Name', 'Captain Image', 'Retained Player', 'Retained Player Image']], 'Atmiya Premier League Season 10 team master template.xlsx');
}
