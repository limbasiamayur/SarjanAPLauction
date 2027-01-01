// Creates sample/Sample APL Data 2026.xlsx — a test file / template showing the expected layout.
// Usage: node scripts/make-sample.js [output path]
import * as XLSX from 'xlsx';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export function buildSampleWorkbook() {
  const rounds = ['Captain Round', 'Round 1', 'Round 2', 'Round 3', 'Round 4', 'Round 5', 'Round 6'];
  const players = [];
  let n = 1;
  rounds.forEach((r) => {
    for (let i = 0; i < 5; i++) {
      players.push({ 'Sr No': n, 'Player Name': `Sample Player ${n}`, Category: r, 'Follow Up Name': i % 2 ? `Follow ${n}` : '' });
      n++;
    }
  });
  const teams = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'].map((t, i) => ({ 'Team Name': `Team ${t}`, 'Retained Mentor': `Mentor ${i + 1}` }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(players), 'Players');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(teams), 'Teams');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const out = process.argv[2] || 'sample/Sample APL Data 2026.xlsx';
  fs.mkdirSync('sample', { recursive: true });
  fs.writeFileSync(out, buildSampleWorkbook());
  console.log('Wrote', out);
}
