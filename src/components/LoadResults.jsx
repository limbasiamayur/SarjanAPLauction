import { useState } from 'react';
import { FileCheck2 } from 'lucide-react';
import { ConfirmDialog } from './Modal.jsx';
import { keepMaster, parseResults } from '../lib/results.js';
import { pts } from '../lib/theme.js';

/** On the first screen: put a finished auction back from its downloaded Excel. */
export default function LoadResults({ onLoad }) {
  const [found, setFound] = useState(null);
  const [error, setError] = useState('');
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const buf = await file.arrayBuffer();
      setFound({ ...parseResults(buf), buf, file: file.name });
    } catch (err) {
      setError(`Could not load "${file.name}". ${err.message}`);
    }
  };
  return (
    <div className="border-b border-line bg-paper px-4 py-3 text-center">
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-2 border-line bg-white px-4 font-semibold text-navy focus-within:ring-4 hover:bg-paper">
        <FileCheck2 size={20} /> Load final results (Excel)
        <input type="file" accept=".xlsx,.xls" onChange={pick} className="sr-only" />
      </label>
      {error && <p className="mt-2 font-semibold text-lose" role="alert">{error}</p>}
      {found && (
        <ConfirmDialog
          title="Load these final results?"
          confirmText="LOAD RESULTS"
          onCancel={() => setFound(null)}
          onConfirm={() => { keepMaster(found.buf); onLoad(found); }}
        >
          <b>{found.summary.teams} teams</b>, <b>{found.summary.sold} of {found.summary.players} players sold</b>, <b>{pts(found.summary.spent)}</b> spent.
          Viewers see these results once the viewer page is switched on.
        </ConfirmDialog>
      )}
    </div>
  );
}
