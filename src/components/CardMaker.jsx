import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Download, ImagePlus, Search, Share2 } from 'lucide-react';
import { Modal } from './Modal.jsx';
import { ShowPhotos } from './Avatar.jsx';
import { BACKGROUNDS, cardPeople, drawPlayerCard } from '../lib/playerCard.js';
import { track } from '../lib/track.js';

const pill = (on) => `min-h-11 cursor-pointer rounded-xl border-2 px-3 text-sm font-semibold ${on ? 'border-navy bg-navy text-white' : 'border-line text-navy hover:bg-paper'}`;

/** Viewers find their name, style their card and share it. Their own photo never leaves the phone. */
export default function CardMaker({ state, onClose, counted = true }) {
  const made = useRef(new Set()); // each player and style is counted as created only once
  const record = (action) => { if (counted) track({ type: 'card', action, style: options.background, player: person.key }); };
  const showPhotos = useContext(ShowPhotos);
  const people = useMemo(() => cardPeople(state), [state]);
  const [query, setQuery] = useState('');
  const [key, setKey] = useState(null);
  const person = people.find((p) => p.key === key);
  const [options, setOptions] = useState({ size: 'status', background: 'league', colour: '#0F766E', photo: '', backdrop: '', font: 'classic', zoom: 1, shift: 0, showPoints: true, showTeam: true });
  const set = (change) => setOptions((o) => ({ ...o, ...change }));
  const [card, setCard] = useState(null); // { file, url }
  const [note, setNote] = useState('');

  // The picture is made ahead of time: phones only allow sharing straight from the tap.
  useEffect(() => {
    if (!person) return;
    let stop = false;
    const t = setTimeout(async () => {
      try {
        const canvas = await drawPlayerCard(person, { ...options, showPhotos });
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (stop || !blob) return;
        const file = new File([blob], `Atmiya Premier League Season 10 - ${person.name}.png`, { type: 'image/png' });
        setCard({ file, url: URL.createObjectURL(blob) });
        const what = `${person.key}|${options.background}`;
        if (!made.current.has(what)) { made.current.add(what); record('created'); }
      } catch {
        if (!stop) setNote('The picture could not be made. Try another photo.');
      }
    }, 100);
    return () => { stop = true; clearTimeout(t); };
  }, [person?.key, person?.price, options, showPhotos]);
  useEffect(() => () => card && URL.revokeObjectURL(card.url), [card]);

  const pickPicture = (done) => (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => done(reader.result);
    reader.readAsDataURL(file);
  };

  const download = () => {
    const a = document.createElement('a');
    a.href = card.url;
    a.download = card.file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    record('downloaded');
    setNote('Saved to your phone. Open WhatsApp and add it from your gallery or downloads.');
  };
  const share = async () => {
    if (!navigator.canShare?.({ files: [card.file] })) return download();
    try {
      await navigator.share({ files: [card.file] });
      record('shared');
    } catch (e) {
      if (e.name !== 'AbortError') download();
    }
  };

  const found = people.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <Modal title="My player card" onClose={onClose} wide>
      {!person ? (
        <>
          <label className="flex items-center gap-2 rounded-xl border-2 border-line px-3">
            <Search size={20} className="text-muted" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type your name" aria-label="Type your name" className="min-h-12 w-full bg-transparent text-lg outline-none" />
          </label>
          <ul className="mt-3 max-h-[50dvh] space-y-1 overflow-auto">
            {found.map((p) => (
              <li key={p.key}>
                <button onClick={() => { setKey(p.key); setCard(null); setNote(''); set({ photo: '', backdrop: '' }); }} className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-paper">
                  <span className="text-lg font-semibold text-navy">{p.name}</span>
                  <span className="text-sm font-semibold" style={{ color: p.color }}>{p.team}</span>
                </button>
              </li>
            ))}
            {!found.length && <li className="px-3 py-4 text-muted">No player with this name in any team yet.</li>}
          </ul>
        </>
      ) : (
        <div className="flex flex-col gap-5 sm:flex-row">
          {/* Stays on screen while the choices below are scrolled, so every change is seen at once. */}
          <div className="sticky -top-5 z-10 -mx-5 space-y-2 self-start bg-white px-5 py-2 shadow-md sm:-top-7 sm:mx-0 sm:w-1/2 sm:px-0 sm:shadow-none">
            {card ? <img src={card.url} alt={`Card of ${person.name}`} className="mx-auto max-h-[42dvh] rounded-2xl shadow-xl sm:max-h-[62dvh]" /> : <p className="py-24 text-center text-muted">Making your card…</p>}
            <div className="flex flex-wrap justify-center gap-2">
              <label className={`${pill(false)} flex items-center gap-2`}>
                <ImagePlus size={18} /> {options.photo ? 'Change photo' : 'Use my own photo'}
                <input type="file" accept="image/*" onChange={pickPicture((photo) => set({ photo, zoom: 1, shift: 0 }))} className="sr-only" />
              </label>
              {options.photo && <button onClick={() => set({ photo: '' })} className={pill(false)}>Remove my photo</button>}
            </div>
            {options.photo && (
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-center text-sm font-bold text-navy">Zoom<input type="range" min="1" max="3" step="0.05" value={options.zoom} onChange={(e) => set({ zoom: Number(e.target.value) })} className="h-8 w-full" /></label>
                <label className="block text-center text-sm font-bold text-navy">Move up / down<input type="range" min="-0.15" max="0.85" step="0.05" value={options.shift} onChange={(e) => set({ shift: Number(e.target.value) })} className="h-8 w-full" /></label>
              </div>
            )}
          </div>
          <div className="space-y-4 sm:w-1/2">
            <button onClick={() => { setKey(null); setQuery(''); }} className="cursor-pointer text-sm font-semibold text-navy underline">Not {person.name}? Search again</button>
            <div className="flex gap-2">
              <button onClick={share} disabled={!card} className="flex min-h-14 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0E7A3F] text-lg font-bold text-white disabled:opacity-50">
                <Share2 size={22} /> Share to WhatsApp
              </button>
              <button onClick={download} disabled={!card} aria-label="Download picture" title="Download picture" className="grid min-h-14 w-14 cursor-pointer place-items-center rounded-xl border-2 border-line text-navy disabled:opacity-50">
                <Download size={22} />
              </button>
            </div>
            <p className="text-sm text-muted">Tap Share, choose WhatsApp, then pick a group or <b>My status</b>.</p>
            {note && <p className="rounded-xl bg-paper px-3 py-2 text-sm font-semibold text-navy" role="status">{note}</p>}

            <div className="flex flex-wrap gap-2">
              <button onClick={() => set({ size: 'status' })} className={pill(options.size === 'status')}>For status</button>
              <button onClick={() => set({ size: 'profile' })} className={pill(options.size === 'profile')}>For profile photo</button>
            </div>
            <div>
              <div className="mb-1 text-sm font-bold text-navy">Background</div>
              <div className="flex flex-wrap gap-2">
                {BACKGROUNDS.map((b) => <button key={b.id} onClick={() => set({ background: b.id })} className={pill(options.background === b.id)}>{b.label}</button>)}
                {options.background === 'mine' && (
                  <label className={`${pill(false)} flex items-center gap-2`}>
                    <ImagePlus size={18} /> {options.backdrop ? 'Change background' : 'Upload background'}
                    <input type="file" accept="image/*" onChange={pickPicture((backdrop) => set({ backdrop }))} className="sr-only" />
                  </label>
                )}
                {options.background === 'custom' && <input type="color" value={options.colour} onChange={(e) => set({ colour: e.target.value })} aria-label="Pick my colour" className="h-11 w-14 cursor-pointer rounded-xl" />}
              </div>
            </div>
            {!['notebook', 'polaroid'].includes(options.background) && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-navy">Lettering</span>
                <button onClick={() => set({ font: 'classic' })} className={pill(options.font === 'classic')}>Classic</button>
                <button onClick={() => set({ font: 'hand' })} className={pill(options.font === 'hand')}>Handwritten</button>
              </div>
            )}
            {options.size === 'status' && !['sold', 'selected', 'card', 'polaroid'].includes(options.background) && (
              <>
                <label className="flex items-center gap-2 text-sm font-semibold text-navy"><input type="checkbox" checked={options.showTeam} onChange={(e) => set({ showTeam: e.target.checked })} className="h-5 w-5" /> Show my team members</label>
              </>
            )}
            {person.price && !['selected', 'polaroid'].includes(options.background) && <label className="flex items-center gap-2 text-sm font-semibold text-navy"><input type="checkbox" checked={options.showPoints} onChange={(e) => set({ showPoints: e.target.checked })} className="h-5 w-5" /> Show my points</label>}
          </div>
        </div>
      )}
    </Modal>
  );
}
