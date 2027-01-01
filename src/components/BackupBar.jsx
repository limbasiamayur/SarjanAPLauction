import { useState } from 'react';
import { History } from 'lucide-react';
import { ConfirmDialog } from './Modal.jsx';
import { listBackups } from '../lib/backup.js';

const when = (at) => new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const sold = (b) => (b.state.players || []).filter((p) => p.status === 'sold').length;

/** Shown on the import screen after a reset: bring the auction back. */
export default function BackupBar({ onRestore }) {
  const [backups] = useState(listBackups);
  const [pick, setPick] = useState(null);
  if (!backups.length) return null;
  return (
    <div className="border-b border-orange/30 bg-orange/10 px-4 py-3">
      <ul className="mx-auto max-w-6xl space-y-2">
        {backups.map((b) => (
          <li key={b.at} className="flex flex-wrap items-center gap-3 text-lg text-navy">
            <History size={20} className="shrink-0" />
            <span>Backup from <b>{when(b.at)}</b> ({sold(b)} players sold)</span>
            <button onClick={() => setPick(b)} className="min-h-11 rounded-xl border-2 border-line bg-white px-4 font-semibold text-navy hover:bg-paper">
              Restore
            </button>
          </li>
        ))}
      </ul>
      {pick && (
        <ConfirmDialog title="Restore this auction?" confirmText="RESTORE" onCancel={() => setPick(null)} onConfirm={() => onRestore(pick)}>
          The auction of <b>{when(pick.at)}</b> comes back. Anything loaded on this screen now is replaced.
        </ConfirmDialog>
      )}
    </div>
  );
}
