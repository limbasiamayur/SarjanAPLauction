import { useEffect, useState } from 'react';
import { applyAction, createAuction, initialState, UNDOABLE } from './lib/auction.js';
import ImportScreen from './components/ImportScreen.jsx';
import AuctionScreen from './components/AuctionScreen.jsx';
import ResultsScreen from './components/ResultsScreen.jsx';
import ResetDialog from './components/ResetDialog.jsx';
import BackupBar from './components/BackupBar.jsx';
import { saveBackup } from './lib/backup.js';
import { exportResults } from './lib/excel.js';
import { ViewerControl } from './components/Reactions.jsx';
import { ShowPhotos } from './components/Avatar.jsx';
import { usePublisher } from './lib/live.js';

const STORAGE_KEY = 'apl-auction-2026';
const MAX_HISTORY = 100; // undo steps kept; more would fill the browser's storage on a big auction

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.state?.phase) return { state: saved.state, history: saved.history || [], log: saved.log || [] };
  } catch { /* ignore broken save */ }
  return { state: initialState(), history: [], log: [] };
}

export default function App({ creds = null, onLogout }) {
  // log: every action with its time. Unlike history, undo does not remove entries.
  const [{ state, history, log }, setStore] = useState(loadSaved);
  const [message, setMessage] = useState(null); // { text, kind: 'error' | 'ok' }
  const [askReset, setAskReset] = useState(false);
  // What the auctioneer has picked but not sold yet (team + price), shown to viewers.
  const [preview, setPreview] = useState(null);
  // Send every change to the live viewer page (only when logged in as admin).
  // Viewers see nothing but the logo until the auctioneer switches them on.
  const [viewersLive, setViewersLive] = useState(() => localStorage.getItem('apl-viewers-live') === '1');
  useEffect(() => { localStorage.setItem('apl-viewers-live', viewersLive ? '1' : '0'); }, [viewersLive]);
  // Player photos (Google Drive or other links) load only when switched on.
  const [photos, setPhotos] = useState(() => localStorage.getItem('apl-photos') === '1');
  useEffect(() => { localStorage.setItem('apl-photos', photos ? '1' : '0'); }, [photos]);
  const liveStatus = usePublisher(creds, state, preview, viewersLive, photos);
  const controls = { live: viewersLive, onToggle: () => setViewersLive((v) => !v), photos, onTogglePhotos: () => setPhotos((v) => !v) };

  // Save progress after every change.
  useEffect(() => {
    // If the browser's storage is full, keep the auction and drop the oldest undo steps.
    for (let keep = history.length; ; keep = Math.floor(keep / 2)) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ state, history: keep ? history.slice(-keep) : [], log }));
        return;
      } catch {
        if (!keep) {
          setMessage({ text: 'Progress could not be saved in this browser. Do not refresh the page.', kind: 'error' });
          return;
        }
      }
    }
  }, [state, history, log]);

  // A second admin tab in this browser follows this one, instead of overwriting it with old data.
  useEffect(() => {
    const sync = (e) => { if (e.key === STORAGE_KEY || e.key === null) setStore(loadSaved()); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  // Auto-hide messages.
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), message.kind === 'error' ? 5000 : 2500);
    return () => clearTimeout(t);
  }, [message]);

  const logged = (text) => [...log, { at: Date.now(), text }];
  // Some actions do not set their own text, so name them here.
  const actionText = (action, next) => {
    if (next.lastAction && next.lastAction !== state.lastAction) return next.lastAction;
    const words = action.type.toLowerCase().replaceAll('_', ' ');
    return `${words[0].toUpperCase()}${words.slice(1)}${action.round ? `: ${action.round}` : ''}`;
  };

  const dispatch = (action) => {
    const { state: next, error } = applyAction(state, action);
    if (error) {
      setMessage({ text: error, kind: 'error' });
      return false;
    }
    setStore({
      state: next,
      history: UNDOABLE.has(action.type) ? [...history, state].slice(-MAX_HISTORY) : history,
      log: UNDOABLE.has(action.type) ? logged(actionText(action, next)) : log,
    });
    setMessage(null);
    return true;
  };

  const undo = () => {
    if (!history.length) {
      setMessage({ text: 'Nothing to undo.', kind: 'error' });
      return;
    }
    const prev = history[history.length - 1];
    setStore({ state: prev, history: history.slice(0, -1), log: logged(`Undone: ${state.lastAction || 'last action'}`) });
    setMessage({ text: `Undone: ${state.lastAction || 'last action'}`, kind: 'ok' });
  };

  const start = (data) => {
    setStore({ state: createAuction(data), history: [], log: [{ at: Date.now(), text: 'Auction started' }] });
  };

  const reset = () => {
    // No backup, no delete.
    if (!saveBackup({ state, log })) {
      setAskReset(false);
      setMessage({ text: 'Backup could not be saved, so nothing was deleted. Download the Excel first.', kind: 'error' });
      return;
    }
    try {
      const stamp = new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }).replace(/[^a-zA-Z0-9]+/g, '-');
      exportResults(state, `APL Auction 2026 - Backup ${stamp}.xlsx`, { log });
    } catch { /* the copy in this browser is already saved */ }
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem('apl-auction-pick');
    localStorage.removeItem('apl-setup-step');
    setStore({ state: initialState(), history: [], log: [] });
    setAskReset(false);
  };

  const restore = (backup) => {
    setStore({ state: backup.state, history: [], log: [...(backup.log || []), { at: Date.now(), text: 'Restored from backup' }] });
  };

  return (
    <ShowPhotos.Provider value={photos}>
    <div className="min-h-dvh">
      {state.phase === 'import' && <BackupBar onRestore={restore} />}
      {state.phase === 'import' && <ImportScreen
          data={state.master}
          onLogout={onLogout}
          onLoad={(master) => setStore({ state: { ...initialState(), master }, history: [], log: [] })}
          onStart={start}
        />}
      {state.phase === 'auction' && (
        <AuctionScreen
          state={state}
          dispatch={dispatch}
          undo={undo}
          canUndo={history.length > 0}
          log={log}
          onReset={() => setAskReset(true)}
          onPreview={setPreview}
          liveStatus={liveStatus}
          viewerControl={creds && <ViewerControl inline {...controls} />}
          onLogout={onLogout}
        />
      )}
      {state.phase === 'results' && (
        <ResultsScreen log={log} state={state} dispatch={dispatch} undo={undo} canUndo={history.length > 0} onReset={() => setAskReset(true)} />
      )}

      {creds && state.phase !== 'auction' && <ViewerControl {...controls} />}

      {message && (
        <div
          className={`fixed inset-x-4 bottom-5 z-[60] mx-auto max-w-xl rounded-2xl px-5 py-4 text-center text-lg font-semibold text-white shadow-2xl sm:text-xl ${
            message.kind === 'error' ? 'bg-lose' : 'bg-navy'
          }`}
          role="alert"
        >
          {message.text}
        </div>
      )}

      {askReset && (
        <ResetDialog
          password={creds?.password}
          note={state.phase === 'results' ? ' Viewers keep seeing these final squads until a new auction is started.' : ''}
          onCancel={() => setAskReset(false)}
          onConfirm={reset}
        />
      )}
    </div>
    </ShowPhotos.Provider>
  );
}
