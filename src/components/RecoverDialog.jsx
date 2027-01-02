import { Modal } from './Modal.jsx';

const sold = (state) => (state.players || []).filter((p) => p.status === 'sold').length;
const time = (at) => (at ? new Date(at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true }) : 'no saved time');

/** The online copy is newer than this computer's: the auctioneer picks which one to carry on with. */
export default function RecoverDialog({ local, online, onUseOnline, onKeepLocal }) {
  const last = online.state.lastAction;
  return (
    // Closing by mistake must not choose for the auctioneer, so this dialog cannot be closed.
    <Modal title="Newer data found online">
      <dl className="mb-6 space-y-3 text-lg text-navy2">
        <div className="rounded-xl bg-paper px-4 py-3">
          <dt className="font-bold">Online copy: {sold(online.state)} players sold</dt>
          <dd className="text-base text-muted">{time(online.savedAt)}{last ? ` · ${last}` : ''}</dd>
        </div>
        <div className="rounded-xl bg-paper px-4 py-3">
          <dt className="font-bold">This computer: {sold(local.state)} players sold</dt>
          <dd className="text-base text-muted">{time(local.savedAt)}</dd>
        </div>
      </dl>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button onClick={onKeepLocal} className="font-display min-h-14 flex-1 rounded-xl border-2 border-line text-xl font-bold text-navy hover:bg-paper">
          KEEP THIS COMPUTER&apos;S
        </button>
        <button onClick={onUseOnline} className="font-display min-h-14 flex-1 rounded-xl bg-navy text-xl font-bold text-white hover:bg-navy2">
          USE ONLINE COPY
        </button>
      </div>
    </Modal>
  );
}
