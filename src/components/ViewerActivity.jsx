import { useCallback, useEffect, useState } from 'react';
import { Copy, Download } from 'lucide-react';
import { Modal } from './Modal.jsx';
import { buildReport, downloadActivity, pendingText } from '../lib/activityReport.js';
import { CARD_ACTIONS } from '../lib/activity.js';

function Figure({ label, value }) {
  return (
    <div className="rounded-xl bg-paper px-3 py-3 text-center">
      <div className="num font-display text-3xl font-extrabold text-navy2">{value}</div>
      <div className="text-sm font-semibold text-muted">{label}</div>
    </div>
  );
}

const heading = 'mb-2 text-lg font-bold';
const button = 'flex cursor-pointer items-center gap-2 rounded-xl border-2 border-line px-4 py-2 font-bold hover:bg-paper';

/** One bar for every 5 minutes. Tap or point at a bar to read it. */
function Timeline({ times }) {
  const [at, setAt] = useState(null);
  if (!times.length) return <p className="text-muted">No viewers yet.</p>;
  const max = Math.max(1, ...times.map((t) => t.n));
  const shown = times.find((t) => t.at === at) || times.reduce((a, b) => (b.n > a.n ? b : a));
  return (
    <div>
      <p className="mb-1 text-sm font-semibold" role="status">{shown.time}: <span className="num">{shown.n}</span> watching{at === null ? ' (highest)' : ''}</p>
      <div className="flex h-28 items-end gap-px border-b-2 border-line" onPointerLeave={() => setAt(null)}>
        {times.map((t) => (
          <button key={t.at} type="button" aria-label={`${t.time}: ${t.n} watching`} onPointerEnter={() => setAt(t.at)} onClick={() => setAt(t.at)} className="flex h-full min-w-0 max-w-6 flex-1 cursor-pointer items-end">
            <span className={`block w-full rounded-t ${t.at === shown.at ? 'bg-orange' : 'bg-blue'}`} style={{ height: `${(t.n / max) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-sm text-muted"><span>{times[0].time}</span>{times.length > 1 && <span>{times[times.length - 1].time}</span>}</div>
    </div>
  );
}

/** Admin only: how many people are watching and what they do. Counts only, never names of viewers. */
export default function ViewerActivity({ creds, state, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [sure, setSure] = useState(false);
  const [copied, setCopied] = useState('');

  const load = useCallback(async (type = 'report') => {
    try {
      const r = await fetch('/api/stats', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...creds, type }) });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body.error || `Could not load (${r.status}).`);
      setData(body);
      setError('');
    } catch (e) {
      setError(e.message === 'Failed to fetch' ? 'No internet connection.' : e.message);
    }
  }, [creds]);
  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  const report = data && buildReport(data, state);
  const copyPending = async () => {
    try {
      await navigator.clipboard.writeText(pendingText(report));
      setCopied('Copied');
    } catch {
      setCopied('Could not copy. Use the Excel file instead.');
    }
  };

  return (
    <Modal title="Viewer activity" onClose={onClose} wide>
      {error && <p className="mb-3 rounded-xl bg-lose/10 px-3 py-2 font-semibold text-lose" role="alert">{error}</p>}
      {!report ? !error && <p className="py-8 text-center text-muted">Loading…</p> : (
        <div className="space-y-5 text-navy2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <Figure label="Watching now" value={report.watching} />
            <Figure label="Highest at once" value={report.peak} />
            <Figure label="Total visitors" value={report.visitors} />
            <Figure label="Avg. minutes watched" value={report.minutes.toFixed(1)} />
            <Figure label="Came by image link" value={report.link} />
          </div>

          <section>
            <h3 className={heading}>Viewers over time</h3>
            <Timeline times={report.times} />
            {report.peakAt && <p className="mt-1 text-sm text-muted">Peak: {report.peakAt}</p>}
          </section>

          <section>
            <h3 className={heading}>Devices and browsers</h3>
            {report.visitors ? (
              <div className="grid gap-3 sm:grid-cols-3">
                {report.devices.map((g) => (
                  <div key={g.title} className="rounded-xl bg-paper px-3 py-2">
                    <div className="text-sm font-bold text-muted">{g.title}</div>
                    {g.rows.map(([name, n]) => <div key={name} className="flex justify-between gap-2"><span className="font-semibold">{name}</span><b className="num">{n}</b></div>)}
                  </div>
                ))}
              </div>
            ) : <p className="text-muted">No visitors yet.</p>}
          </section>

          <section>
            <h3 className={heading}>Player images</h3>
            <div className="grid grid-cols-3 gap-2">
              <Figure label="Created" value={report.totals.created} />
              <Figure label="Downloaded" value={report.totals.downloaded} />
              <Figure label="Shared" value={report.totals.shared} />
            </div>
            {report.styles.length > 0 && (
              <table className="mt-3 w-full text-left">
                <thead><tr className="text-sm text-muted"><th className="py-1">Style (most popular first)</th><th className="text-right">Created</th><th className="text-right">Downloaded</th><th className="text-right">Shared</th></tr></thead>
                <tbody>
                  {report.styles.map((s) => (
                    <tr key={s.id} className="border-t border-line">
                      <td className="py-1.5 font-semibold">{s.label}</td>
                      {CARD_ACTIONS.map((a) => <td key={a} className="num text-right">{s[a]}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {report.players.length > 0 && (
              <div className="mt-3">
                <p className="font-semibold"><span className="num">{report.done}</span> of <span className="num">{report.players.length}</span> players have a downloaded or shared image.</p>
                {report.pending.length > 0 && (
                  <>
                    <details className="mt-1">
                      <summary className="cursor-pointer font-semibold underline">See {report.pending.length} pending</summary>
                      <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded-xl bg-paper px-3 py-2 font-sans">{pendingText(report)}</pre>
                    </details>
                    <button onClick={copyPending} className={`${button} mt-2`}><Copy size={18} /> Copy pending list</button>
                    {copied && <p className="mt-1 text-sm font-semibold" role="status">{copied}</p>}
                  </>
                )}
              </div>
            )}
          </section>

          <section>
            <h3 className={heading}>Reactions: <span className="num">{report.reactions}</span></h3>
            {report.reactions ? (
              <>
                <p className="mb-2 flex flex-wrap gap-4 text-xl">{report.emojis.map(([e, n]) => <span key={e}>{e} <b className="num text-base">{n}</b></span>)}</p>
                <ol className="space-y-1">
                  {report.reacted.slice(0, 10).map((p, i) => (
                    <li key={p.id} className="flex flex-wrap justify-between gap-x-3 border-t border-line py-1.5">
                      <span className="font-semibold">{i + 1}. {p.name}</span>
                      <span className="flex gap-3">{Object.entries(p.emojis).sort((a, b) => b[1] - a[1]).map(([e, n]) => <span key={e}>{e} <span className="num">{n}</span></span>)}<b className="num">= {p.total}</b></span>
                    </li>
                  ))}
                </ol>
              </>
            ) : <p className="text-muted">No reactions yet.</p>}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <button onClick={() => downloadActivity(report)} className={button}><Download size={18} /> Download Excel</button>
            <span className="text-sm text-muted">Updates every 15 seconds.</span>
            {sure ? (
              <span className="flex gap-2">
                <button onClick={() => setSure(false)} className="cursor-pointer rounded-xl border-2 border-line px-4 py-2 font-bold">CANCEL</button>
                <button onClick={() => { setSure(false); setCopied(''); load('reset'); }} className="cursor-pointer rounded-xl bg-lose px-4 py-2 font-bold text-white">YES, CLEAR</button>
              </span>
            ) : <button onClick={() => setSure(true)} className="cursor-pointer text-sm font-semibold underline">Clear counts</button>}
          </div>
        </div>
      )}
    </Modal>
  );
}
