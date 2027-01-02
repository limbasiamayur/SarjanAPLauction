import { useEffect, useRef, useState } from 'react';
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
import { controlLost, deviceId, fetchOnlineCopy, takeControl, usePublisher } from './lib/live.js';
import { readFromDisk, saveToDisk } from './lib/store.js';
import RecoverDialog from './components/RecoverDialog.jsx';
import LoadResults from './components/LoadResults.jsx';
import ViewOnly from './components/ViewOnly.jsx';

const STORAGE_KEY = 'apl-auction-2026';
const MAX_HISTORY = 100; // undo steps kept; more would fill the browser's storage on a big auction

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.state?.phase) return { state: saved.state, history: saved.history || [], log: saved.log || [], savedAt: saved.savedAt || 0 };
  } catch { /* ignore broken save */ }
  return { state: initialState(), history: [], log: [], savedAt: 0 };
}

export default function App({ creds = null, onLogout }) {
  // log: every action with its time. Unlike history, undo does not remove entries.
  const [store, setSaved] = useState(loadSaved);
  const { state, history, log, savedAt } = store;
  // Every change is stamped, so the newest of the saved copies can be told apart.
  const setStore = (next) => setSaved({ ...next, savedAt: Date.now() });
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

  // Tells viewers the auction is over and invites them to make their own image.
  const [done, setDone] = useState(() => localStorage.getItem('apl-auction-done') === '1');
  useEffect(() => { localStorage.setItem('apl-auction-done', done ? '1' : '0'); }, [done]);

  // Whether viewers may create their own player image. On unless the auctioneer switches it off.
  const [cards, setCards] = useState(() => localStorage.getItem('apl-cards') !== '0');
  useEffect(() => { localStorage.setItem('apl-cards', cards ? '1' : '0'); }, [cards]);

  // On opening: first the crash-safe copy on this computer, then the copy online.
  // Nothing is sent online until both are checked, so old data never replaces newer data.
  const [diskChecked, setDiskChecked] = useState(false);
  const [onlineChecked, setOnlineChecked] = useState(!creds);
  const [onlineCopy, setOnlineCopy] = useState(null);
  const openedAt = useRef(savedAt);
  // True while another computer has control: this one can only watch.
  const [taken, setTaken] = useState(false);
  useEffect(() => {
    let stop = false;
    readFromDisk().then((disk) => {
      if (stop) return;
      if (disk?.state?.phase && disk.savedAt > openedAt.current) {
        openedAt.current = disk.savedAt;
        setSaved(disk);
      }
      setDiskChecked(true);
    });
    return () => { stop = true; };
  }, []);
  useEffect(() => {
    if (!diskChecked || onlineChecked || taken) return;
    let stop = false;
    let timer;
    const check = async () => {
      try {
        const data = await fetchOnlineCopy(creds);
        if (stop) return;
        if (data?.owner && data.owner !== deviceId()) { setTaken(true); return; }
        const online = data?.feed;
        if (online?.state?.phase && online.state.phase !== 'import' && online.savedAt > openedAt.current) setOnlineCopy({ ...online, undo: data.undo });
        else setOnlineChecked(true);
      } catch {
        if (!stop) timer = setTimeout(check, 3000); // no internet yet: the auction carries on
      }
    };
    check();
    return () => { stop = true; clearTimeout(timer); };
  }, [diskChecked, onlineChecked, taken, creds]);

  const liveStatus = usePublisher(onlineChecked && !taken ? creds : null, state, preview, viewersLive, photos, savedAt, log, history, done, cards);
  useEffect(() => { if (liveStatus === 'taken') setTaken(true); }, [liveStatus]);
  // Notice within a few seconds when another computer takes control.
  useEffect(() => {
    if (!creds || !onlineChecked || taken) return;
    const t = setInterval(() => { controlLost(creds).then((lost) => { if (lost) setTaken(true); }).catch(() => {}); }, 4000);
    return () => clearInterval(t);
  }, [creds, onlineChecked, taken]);
  const controls = { activity: creds && { creds, state }, live: viewersLive, onToggle: () => setViewersLive((v) => !v), photos, onTogglePhotos: () => setPhotos((v) => !v), done, cards, onToggleCards: () => setCards((v) => !v),
    // Announcing also switches the viewer page on, or nobody would see it.
    onToggleDone: () => { if (!done) setViewersLive(true); setDone(!done); } };

  // Save progress after every change.
  useEffect(() => {
    if (!diskChecked) return;
    saveToDisk({ state, history: history.slice(-10), log, savedAt }).catch(() => {});
    // If the browser's storage is full, keep the auction and drop the oldest undo steps.
    for (let keep = history.length; ; keep = Math.floor(keep / 2)) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ state, history: keep ? history.slice(-keep) : [], log, savedAt }));
        return;
      } catch {
        if (!keep) {
          setMessage({ text: 'Progress could not be saved in this browser. Do not refresh the page.', kind: 'error' });
          return;
        }
      }
    }
  }, [state, history, log, savedAt, diskChecked]);

  // A second admin tab in this browser follows this one, instead of overwriting it with old data.
  useEffect(() => {
    const sync = (e) => { if (e.key === STORAGE_KEY || e.key === null) setSaved(loadSaved()); };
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
    if (taken) return false;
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
    if (taken) return;
    if (!history.length) {
      setMessage({ text: 'Nothing to undo.', kind: 'error' });
      return;
    }
    const prev = history[history.length - 1];
    setStore({ state: prev, history: history.slice(0, -1), log: logged(`Undone: ${state.lastAction || 'last action'}`) });
    setMessage({ text: `Undone: ${state.lastAction || 'last action'}`, kind: 'ok' });
  };

  const start = (data) => {
    setDone(false);
    setStore({ state: createAuction(data), history: [], log: [{ at: Date.now(), text: 'Auction started' }] });
  };

  const reset = () => {
    if (taken) return;
    // No backup, no delete.
    if (!saveBackup({ state, log })) {
      setAskReset(false);
      setMessage({ text: 'Backup could not be saved, so nothing was deleted. Download the Excel first.', kind: 'error' });
      return;
    }
    try {
      const stamp = new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }).replace(/[^a-zA-Z0-9]+/g, '-');
      exportResults(state, `Atmiya Premier League Season 10 - Backup ${stamp}.xlsx`, { log });
    } catch { /* the copy in this browser is already saved */ }
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem('apl-auction-pick');
    localStorage.removeItem('apl-setup-step');
    setStore({ state: initialState(), history: [], log: [] });
    setDone(false);
    setAskReset(false);
  };

  const restore = (backup) => {
    setStore({ state: backup.state, history: [], log: [...(backup.log || []), { at: Date.now(), text: 'Restored from backup' }] });
  };

  // Continue from an online copy. The viewer switches come with it, so the viewer page stays as it was.
  const adopt = (copy, note, undoSteps = []) => {
    if (history.length || state.phase !== 'import') saveBackup({ state, log });
    const before = copy.log?.length ? copy.log : log;
    setStore({ state: copy.state, history: undoSteps, log: [...before, { at: Date.now(), text: note }] });
    setViewersLive(Boolean(copy.live));
    setPhotos(Boolean(copy.photos));
    setDone(Boolean(copy.done));
    setCards(copy.cards !== false);
  };
  const loadResults = ({ state: finished, log: past, file }) => {
    if (state.phase !== 'import') saveBackup({ state, log });
    setPreview(null);
    setStore({ state: finished, history: [], log: [...past, { at: Date.now(), text: `Final results loaded from ${file}` }] });
  };

  const useOnline = () => {
    adopt(onlineCopy, 'Restored from the online copy', onlineCopy.undo);
    setOnlineCopy(null);
    setOnlineChecked(true);
  };
  const take = async () => {
    const data = await takeControl(creds);
    if (!data) throw new Error('Log in again.');
    if (data.feed?.state?.phase) adopt(data.feed, 'Control taken on this computer', data.undo);
    // Carry over the team and price being bid, and drop any old pick saved on this computer.
    const bid = data.feed?.preview;
    if (bid) localStorage.setItem('apl-auction-pick', JSON.stringify({ playerId: bid.playerId, teamId: bid.teamId, price: String(bid.price) }));
    else localStorage.removeItem('apl-auction-pick');
    setPreview(bid || null);
    setAskReset(false);
    setOnlineCopy(null);
    setOnlineChecked(true);
    setTaken(false);
  };
  const keepLocal = () => {
    saveBackup({ state: onlineCopy.state, log: [] }); // the copy not chosen is not lost
    setStore({ state, history, log });
    setOnlineCopy(null);
    setOnlineChecked(true);
  };

  // Without control this computer shows the viewer page, with a button to take control.
  if (taken) return <ViewOnly log={log} onLook={() => fetchOnlineCopy(creds)} onTake={take} onLogout={onLogout} />;

  return (
    <ShowPhotos.Provider value={photos}>
    <div className="min-h-dvh">
      {state.phase === 'import' && <BackupBar onRestore={restore} />}
      {state.phase === 'import' && <LoadResults onLoad={loadResults} />}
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

      {onlineCopy && <RecoverDialog local={store} online={onlineCopy} onUseOnline={useOnline} onKeepLocal={keepLocal} />}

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
