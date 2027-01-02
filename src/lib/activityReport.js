// Turns the raw counts from the server into what the admin panel and the Excel file show.
import * as XLSX from 'xlsx';
import { BACKGROUNDS, cardPeople } from './playerCard.js';
import { CARD_ACTIONS } from './activity.js';

const SLOT_MS = 300000;
const clock = (at) => new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
const day = (at) => new Date(at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

export function buildReport(data, state) {
  const count = (action, style) => data.cards?.[`${action}:${style}`] || 0;
  const styles = BACKGROUNDS.filter((b) => CARD_ACTIONS.some((a) => count(a, b.id)))
    .map((b) => ({ id: b.id, label: b.label, ...Object.fromEntries(CARD_ACTIONS.map((a) => [a, count(a, b.id)])) }))
    .sort((a, b) => (b.downloaded + b.shared) - (a.downloaded + a.shared) || b.created - a.created);
  const totals = Object.fromEntries(CARD_ACTIONS.map((a) => [a, styles.reduce((sum, s) => sum + s[a], 0)]));

  // Viewers over time: the last 12 hours that have anything, with quiet gaps shown as zero.
  const marks = Object.keys(data.timeline || {}).map(Number).sort((a, b) => a - b);
  const times = [];
  if (marks.length) {
    const end = marks[marks.length - 1];
    const from = marks.find((t) => t >= end - 12 * 3600000);
    for (let t = from; t <= end; t += SLOT_MS) times.push({ at: t, time: clock(t), day: day(t), n: data.timeline[t] || 0 });
  }
  const top = marks.reduce((best, t) => (!best || data.timeline[t] > data.timeline[best] ? t : best), 0);

  // Players whose image has been downloaded or shared, and who is still pending. Mentors are not players.
  const saved = new Set(data.made || []);
  const players = state?.teams && state?.players ? cardPeople(state).filter((p) => p.role !== 'Mentor') : [];
  const pending = players.filter((p) => !saved.has(p.key));

  const byPlayer = {};
  const emojis = {};
  for (const [field, n] of Object.entries(data.reacted || {})) {
    if (n <= 0) continue;
    const cut = field.lastIndexOf(':');
    const id = field.slice(0, cut);
    const emoji = field.slice(cut + 1);
    byPlayer[id] ||= { id, name: state?.players?.find((p) => String(p.id) === id)?.name || `Player ${id}`, total: 0, emojis: {} };
    byPlayer[id].total += n;
    byPlayer[id].emojis[emoji] = n;
    emojis[emoji] = (emojis[emoji] || 0) + n;
  }
  const reacted = Object.values(byPlayer).sort((a, b) => b.total - a.total);

  const devices = [['type', 'Device'], ['os', 'System'], ['browser', 'Browser']].map(([kind, title]) => ({
    title,
    rows: Object.entries(data.devices || {}).filter(([f]) => f.startsWith(`${kind}:`)).map(([f, n]) => [f.slice(kind.length + 1), n]).sort((a, b) => b[1] - a[1]),
  }));

  return {
    watching: data.watching, peak: data.peak, visitors: data.visitors, link: data.link || 0,
    peakAt: top ? `${clock(top)}, ${day(top)}` : '',
    minutes: data.visitors ? (data.watchedMs || 0) / data.visitors / 60000 : 0,
    times, styles, totals, devices, players, pending, done: players.length - pending.length,
    emojis: Object.entries(emojis).sort((a, b) => b[1] - a[1]), reacted,
    reactions: reacted.reduce((sum, p) => sum + p.total, 0),
  };
}

/** The pending list as text, team wise, ready to paste into WhatsApp. Names only. */
export function pendingText(report) {
  const teams = [...new Set(report.pending.map((p) => p.team))];
  return teams.map((t) => [`*${t}*`, ...report.pending.filter((p) => p.team === t).map((p, i) => `${i + 1}. ${p.name}`)].join('\n')).join('\n\n');
}

export function activityWorkbook(report) {
  const book = XLSX.utils.book_new();
  const sheet = (name, rows) => {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = rows[0].map((_, i) => ({ wch: Math.min(45, Math.max(12, ...rows.map((r) => String(r[i] ?? '').length + 2))) }));
    XLSX.utils.book_append_sheet(book, ws, name);
  };
  sheet('Summary', [
    ['Measure', 'Value'],
    ['Total visitors', report.visitors],
    ['Highest watching at once', report.peak],
    ['Time of the peak', report.peakAt],
    ['Average watching time (minutes)', Number(report.minutes.toFixed(1))],
    ['Came through the image maker link', report.link],
    ['Images created', report.totals.created],
    ['Images downloaded', report.totals.downloaded],
    ['Images shared', report.totals.shared],
    ['Players with a saved or shared image', report.done],
    ['Players pending', report.pending.length],
    ['Reactions', report.reactions],
  ]);
  sheet('Viewers over time', [['Date', 'Time', 'Most watching'], ...report.times.map((t) => [t.day, t.time, t.n])]);
  sheet('Devices', [['Type', 'Name', 'Visitors'], ...report.devices.flatMap((g) => g.rows.map(([name, n]) => [g.title, name, n]))]);
  sheet('Image styles', [['Style', 'Created', 'Downloaded', 'Shared'], ...report.styles.map((s) => [s.label, s.created, s.downloaded, s.shared])]);
  const saved = new Set(report.pending.map((p) => p.key));
  sheet('Player images', [['Team', 'Player', 'Image saved or shared'], ...report.players.map((p) => [p.team, p.name, saved.has(p.key) ? 'Pending' : 'Yes'])]);
  sheet('Reactions', [['Player', 'Total', ...report.emojis.map(([e]) => e)], ...report.reacted.map((p) => [p.name, p.total, ...report.emojis.map(([e]) => p.emojis[e] || 0)])]);
  return book;
}

export const downloadActivity = (report) => XLSX.writeFile(activityWorkbook(report), 'Atmiya Premier League Season 10 - Viewer activity.xlsx');
