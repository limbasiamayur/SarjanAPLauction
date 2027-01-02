import { useState } from 'react';
import { useLiveFeed } from '../lib/live.js';
import { voterId } from '../lib/track.js';
import ViewerActivity from './ViewerActivity.jsx';

const EMOJIS = ['👏', '🔥', '😍', '😮', '😂', '🎉'];

/** Viewer buttons: one reaction per player, it can be changed. */
export function ReactionBar({ playerId, counts = {} }) {
  const [mine, setMine] = useState(() => localStorage.getItem(`apl-react-${playerId}`) || '');
  const [busy, setBusy] = useState(false);
  const pick = async (emoji) => {
    if (busy || emoji === mine) return;
    setBusy(true);
    try {
      const r = await fetch('/api/react', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ playerId, voter: voterId(), emoji }) });
      if (r.ok) { setMine(emoji); localStorage.setItem(`apl-react-${playerId}`, emoji); }
    } catch { /* offline: the viewer can tap again */ }
    setBusy(false);
  };
  return (
    <div className="flex flex-wrap justify-center gap-2" aria-label="React to this player">
      {EMOJIS.map((e) => (
        <button key={e} onClick={() => pick(e)} aria-pressed={mine === e} className={`flex min-h-12 min-w-14 cursor-pointer items-center justify-center gap-1 rounded-full border-2 px-3 text-2xl ${mine === e ? 'border-orange bg-orange/15' : 'border-line bg-paper'}`}>
          {e}{counts[e] > 0 && <span className="num text-sm font-bold text-navy">{counts[e]}</span>}
        </button>
      ))}
    </div>
  );
}

/** Auctioneer's floating bar: switch the viewer page on or off, and see the reactions. */
export function ViewerControl({ live, onToggle, photos, onTogglePhotos, done, onToggleDone, cards, onToggleCards, activity, inline = false }) {
  const { feed } = useLiveFeed(2000);
  const [showActivity, setShowActivity] = useState(false);
  const got = live ? EMOJIS.filter((e) => feed?.reactions?.[e]) : [];
  return (
    <>
      <div className={inline ? 'flex flex-wrap items-center gap-2' : 'fixed bottom-3 left-3 z-40 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-2'}>
        <button onClick={onToggle} aria-label={live ? 'Viewers: ON (tap to hide)' : 'Viewers: OFF (tap to show)'} title={live ? 'Tap to hide' : 'Tap to show'} className={`min-h-11 cursor-pointer rounded-full px-4 text-sm font-bold text-white shadow-lg ${live ? 'bg-win' : 'bg-lose'}`}>
          {inline ? `Viewers: ${live ? 'ON' : 'OFF'}` : live ? 'Viewers: ON (tap to hide)' : 'Viewers: OFF (tap to show)'}
        </button>
        <button onClick={onTogglePhotos} aria-label={photos ? 'Photos: ON (tap to hide)' : 'Photos: OFF (tap to show)'} title={photos ? 'Tap to hide' : 'Tap to show'} aria-pressed={photos} className={`min-h-11 cursor-pointer rounded-full px-4 text-sm font-bold text-white shadow-lg ${photos ? 'bg-win' : 'bg-lose'}`}>
          {inline ? `Photos: ${photos ? 'ON' : 'OFF'}` : photos ? 'Photos: ON (tap to hide)' : 'Photos: OFF (tap to show)'}
        </button>
        <button onClick={onToggleCards} aria-label={cards ? 'Image maker: ON (tap to switch off)' : 'Image maker: OFF (tap to switch on)'} title={cards ? 'Viewers can create their image. Tap to switch off' : 'Tap to let viewers create their image'} aria-pressed={cards} className={`min-h-11 cursor-pointer rounded-full px-4 text-sm font-bold text-white shadow-lg ${cards ? 'bg-win' : 'bg-lose'}`}>
          {inline ? `Image maker: ${cards ? 'ON' : 'OFF'}` : cards ? 'Image maker: ON (tap to switch off)' : 'Image maker: OFF (tap to switch on)'}
        </button>
        <button onClick={onToggleDone} aria-pressed={done} title={done ? 'Tap to remove the announcement' : 'Tell viewers the auction is over'} className={`min-h-11 cursor-pointer rounded-full px-4 text-sm font-bold text-white shadow-lg ${done ? 'bg-win' : 'bg-navy'}`}>
          {done ? 'Auction completed: announced ✓' : 'Announce auction completed'}
        </button>
        {activity && <button onClick={() => setShowActivity(true)} className="min-h-11 cursor-pointer rounded-full bg-navy px-4 text-sm font-bold text-white shadow-lg">Viewer activity</button>}
        {got.length > 0 && (
          <span className="card flex gap-3 rounded-full px-4 py-2 text-xl" role="status">
            {got.map((e) => <span key={e}>{e} <b className="num text-sm text-navy">{feed.reactions[e]}</b></span>)}
          </span>
        )}
      </div>
      {showActivity && <ViewerActivity {...activity} onClose={() => setShowActivity(false)} />}
    </>
  );
}
