import { useEffect, useState } from 'react';
import { Modal } from './Modal.jsx';
import ViewerScreen from './ViewerScreen.jsx';

const sold = (state) => (state?.players || []).filter((p) => p.status === 'sold').length;
const ago = (ms) => (ms < 60000 ? `${Math.max(1, Math.round(ms / 1000))} seconds` : `${Math.round(ms / 60000)} minutes`);

/** Entries made on this computer that never reached the server before control moved away. */
function notCarried(log, online) {
  if (!online?.length) return [];
  const there = new Set(online.map((e) => `${e.at}|${e.text}`));
  return log.filter((e) => e.at > online[0].at && !there.has(`${e.at}|${e.text}`));
}

/** An admin computer without control: it watches like a viewer and can take control back. */
export default function ViewOnly({ log, onLook, onTake, onLogout }) {
  const [missed, setMissed] = useState([]);
  const [ask, setAsk] = useState(null); // what is online, shown before taking control
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let stop = false;
    onLook().then((data) => { if (!stop) setMissed(notCarried(log, data?.feed?.log)); }).catch(() => {});
    return () => { stop = true; };
  }, []);

  const run = async (work) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch {
      setError('No connection to the server. Check the internet and try again.');
    }
    setBusy(false);
  };
  const look = () => run(async () => {
    const data = await onLook();
    if (!data) throw new Error('login');
    setAsk(data);
  });

  const online = ask?.feed;
  return (
    <>
      <ViewerScreen track={false} />
      <div className="h-56" />
      <div className="fixed inset-x-0 bottom-0 z-30 border-t-4 border-navy bg-white px-4 py-3 text-center text-navy shadow-2xl">
        <p className="font-bold">View only: another computer has control of the auction.</p>
        {missed.length > 0 && (
          <div className="mx-auto mt-2 max-h-24 max-w-xl overflow-auto rounded-xl bg-lose/10 px-3 py-2 text-left text-sm font-semibold text-lose" role="alert">
            Not carried over from this computer. Enter these again on the other one:
            <ul className="list-disc pl-5">{missed.map((e) => <li key={e.at + e.text}>{e.text}</li>)}</ul>
          </div>
        )}
        {error && <p className="mt-1 text-sm font-semibold text-lose" role="alert">{error}</p>}
        <div className="mt-2 flex flex-wrap items-center justify-center gap-4">
          <button type="button" onClick={look} disabled={busy} className="cursor-pointer rounded-xl bg-navy px-6 py-2.5 text-lg font-bold text-white disabled:opacity-60">TAKE CONTROL</button>
          {onLogout && <button type="button" onClick={onLogout} className="cursor-pointer underline">Log out</button>}
        </div>
      </div>

      {ask && (
        <Modal title="Take control here?" onClose={() => setAsk(null)}>
          {online?.state && (
            <p className="rounded-xl bg-paper px-4 py-3 text-lg font-semibold">
              {sold(online.state)} players sold{online.state.lastAction ? ` · ${online.state.lastAction}` : ''}
            </p>
          )}
          {ask.seenAgo != null && (
            <p className={`mt-3 text-lg ${ask.seenAgo > 15000 ? 'font-semibold text-lose' : ''}`}>
              The other computer last connected {ago(ask.seenAgo)} ago.{ask.seenAgo > 15000 ? ' Its latest entries may be missing: check the last sale.' : ''}
            </p>
          )}
          <p className="mt-3 text-lg">The other computer will become view-only.</p>
          {error && <p className="mt-2 font-semibold text-lose" role="alert">{error}</p>}
          <div className="mt-5 flex gap-3">
            <button type="button" onClick={() => setAsk(null)} className="min-h-14 flex-1 cursor-pointer rounded-xl border-2 border-line text-lg font-bold">CANCEL</button>
            <button type="button" onClick={() => run(onTake)} disabled={busy} className="min-h-14 flex-1 cursor-pointer rounded-xl bg-navy text-lg font-bold text-white disabled:opacity-60">
              {busy ? 'Taking control…' : 'YES, TAKE CONTROL'}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
