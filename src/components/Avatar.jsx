import { createContext, useContext, useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { hash, initials } from '../lib/theme.js';

/** Unique, URL-safe id per rendered SVG (shared ids make one SVG borrow another's colours). */
const useSvgId = (p) => p + useId().replace(/[^a-zA-Z0-9_-]/g, '');

const SKIN = ['#F1C27D', '#E0AC69', '#C68642', '#A5714A', '#8D5524'];
const HAIR = ['#1F1A17', '#2B1E16', '#3B2A1E', '#111111'];
const NEUTRAL_JERSEY = ['#5F6B8C', '#4A5578', '#56627F', '#3F4B6E'];

/** On the viewer page a photo is downloaded only after it is tapped. */
export const PhotoOnClick = createContext(false);

/** Photos are loaded only after the auctioneer switches them on; until then everyone sees cartoons. */
export const ShowPhotos = createContext(false);

/**
 * Cartoon cricketer avatar generated from the player's name.
 * Batsmen / keepers wear a helmet, everyone else a cap. Jersey = team colour once sold.
 */
export function PlayerAvatar({ src, square = false, ...props }) {
  const [failed, setFailed] = useState(''); // a missing photo falls back to the cartoon
  const onClickOnly = useContext(PhotoOnClick);
  const [open, setOpen] = useState(false);
  const show = useContext(ShowPhotos);
  if (!show || !src || failed === src) return <Cartoon {...props} />;
  const { name, jersey, size = 64, className = '' } = props;
  const box = size === '100%' ? { width: '100%', height: '100%' } : { width: size, height: size };
  return (
    <>
      <button type="button" onClick={(e) => { e.stopPropagation(); setOpen(true); }} aria-label={`View photo of ${name}`} className="flex shrink-0 cursor-pointer" style={box}>
        {/* On the viewer page the photo itself is not downloaded before the tap. */}
        {onClickOnly ? <Cartoon {...props} /> : (
          <img
            src={src}
            referrerPolicy="no-referrer"
            alt={name}
            onError={() => setFailed(src)}
            style={{ borderColor: jersey || 'transparent' }}
            className={`h-full w-full ${square ? 'rounded-3xl' : 'rounded-full'} border-2 object-cover ${className}`}
          />
        )}
      </button>
      {open && <FullPhoto src={src} name={name} onClose={() => setOpen(false)} onError={() => { setFailed(src); setOpen(false); }} />}
    </>
  );
}

/** The whole picture, as large as the screen allows. Tap or press Esc to close. */
export function FullPhoto({ src, name, onClose, onError }) {
  useEffect(() => {
    // Caught before a dialog underneath sees it, so Esc closes only the photo.
    const onKey = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  // Google Drive sends the size asked for: ask for a bigger one than the small pictures use.
  const large = src.replace(/(drive\.google\.com\/thumbnail\?id=[\w-]+&sz=)w800$/, '$1w2000');
  return createPortal(
    <div onClick={(e) => { e.stopPropagation(); onClose(); }} role="dialog" aria-label={`Photo of ${name}`} className="fixed inset-0 z-[80] flex cursor-pointer flex-col items-center justify-center gap-2 bg-black/90 p-3 text-white">
      <img src={large} alt={name} referrerPolicy="no-referrer" onError={onError} className="min-h-0 w-full flex-1 object-contain" />
      <b className="text-xl">{name}</b>
      <span className="text-sm">Tap to close</span>
    </div>, document.body);
}

/** plain: only the figure, with no round background (for the large picture on a player card). */
export function Cartoon({ name, category = '', jersey, size = 64, className = '', plain = false }) {
  const h = hash(name);
  const skin = SKIN[h % SKIN.length];
  const hair = HAIR[(h >> 3) % HAIR.length];
  const shirt = jersey || NEUTRAL_JERSEY[(h >> 5) % NEUTRAL_JERSEY.length];
  const helmet = /bat|keep|wk|wicket|captain/i.test(category);
  const smile = (h >> 7) % 3;
  const id = useSvgId('av');
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={`shrink-0 ${className}`} role="img" aria-label={name}>
      <defs>
        <radialGradient id={`${id}bg`} cx="50%" cy="35%" r="75%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor={shirt} stopOpacity="0.35" />
        </radialGradient>
        <clipPath id={`${id}c`}><circle cx="50" cy="50" r="50" /></clipPath>
      </defs>
      <g clipPath={plain ? undefined : `url(#${id}c)`}>
        {!plain && <rect width="100" height="100" fill={`url(#${id}bg)`} />}
        {/* jersey */}
        <path d="M10 104 Q12 74 50 70 Q88 74 90 104 Z" fill={shirt} />
        <path d="M40 71 L50 84 L60 71" fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth="3" strokeLinejoin="round" />
        <path d="M22 84 Q30 78 34 92" fill="none" stroke="#000" strokeOpacity="0.15" strokeWidth="3" />
        <path d="M78 84 Q70 78 66 92" fill="none" stroke="#000" strokeOpacity="0.15" strokeWidth="3" />
        {!plain && <text x="50" y="99" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff" fillOpacity="0.9" fontFamily="'Saira Semi Condensed', sans-serif">
          {initials(name)}
        </text>}
        {/* neck + head */}
        <rect x="44" y="58" width="12" height="14" rx="5" fill={skin} />
        <circle cx="50" cy="45" r="18" fill={skin} />
        <circle cx="32.5" cy="47" r="3.5" fill={skin} />
        <circle cx="67.5" cy="47" r="3.5" fill={skin} />
        {/* face */}
        <circle cx="43.5" cy="46" r="2.2" fill="#1B1B1B" />
        <circle cx="56.5" cy="46" r="2.2" fill="#1B1B1B" />
        {smile === 0 && <path d="M43 54 Q50 60 57 54" fill="none" stroke="#5A2E1A" strokeWidth="2.2" strokeLinecap="round" />}
        {smile === 1 && <path d="M44 54 Q50 58 56 54 Z" fill="#7A2E1F" />}
        {smile === 2 && <path d="M44.5 55 Q50 57.5 55.5 55" fill="none" stroke="#5A2E1A" strokeWidth="2.2" strokeLinecap="round" />}
        {helmet ? (
          <>
            {/* helmet with grille */}
            <path d="M29 44 Q29 20 50 20 Q71 20 71 44 L71 47 L29 47 Z" fill="#1E3A8A" />
            <path d="M29 44 Q29 20 50 20 Q71 20 71 44" fill="none" stroke="#fff" strokeOpacity="0.25" strokeWidth="2" />
            <rect x="26" y="41" width="48" height="5" rx="2.5" fill="#172554" />
            <g stroke="#CBD5E1" strokeWidth="1.6" fill="none" opacity="0.9">
              <path d="M33 50 Q50 54 67 50" />
              <path d="M34 56 Q50 61 66 56" />
              <path d="M38 47 L39 60 M50 47 L50 61 M62 47 L61 60" />
            </g>
          </>
        ) : (
          <>
            {/* hair + cap */}
            <path d="M32 40 Q33 30 40 32 L60 32 Q67 30 68 40 L66 36 L34 36 Z" fill={hair} />
            <path d="M31 38 Q31 22 50 22 Q69 22 69 38 Z" fill={shirt} />
            <path d="M31 38 Q31 22 50 22 Q69 22 69 38" fill="none" stroke="#000" strokeOpacity="0.2" strokeWidth="1.5" />
            <path d="M48 37 L80 37 Q78 42 70 42 L48 42 Z" fill={shirt} stroke="#000" strokeOpacity="0.25" strokeWidth="1" />
            <circle cx="50" cy="23" r="2" fill="#fff" fillOpacity="0.7" />
          </>
        )}
      </g>
      <circle cx="50" cy="50" r="48.5" fill="none" stroke={shirt} strokeOpacity="0.35" strokeWidth="3" />
    </svg>
  );
}

/** Shield crest for a team, in the team colour, with its initials. */
export function TeamBadge({ name, color, size = 44, className = '' }) {
  const id = useSvgId('tb');
  return (
    <svg viewBox="0 0 100 112" width={size} height={size * 1.12} className={`shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} />
          <stop offset="100%" stopColor={color} stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <path d="M50 4 L94 18 L90 62 Q86 92 50 108 Q14 92 10 62 L6 18 Z" fill={`url(#${id})`} stroke="#fff" strokeOpacity="0.5" strokeWidth="3" />
      <path d="M50 14 L84 25 L81 60 Q78 84 50 97 Q22 84 19 60 L16 25 Z" fill="none" stroke="#000" strokeOpacity="0.2" strokeWidth="2" />
      {/* crossed bats */}
      <g opacity="0.22" fill="#fff">
        <rect x="47" y="20" width="6" height="74" rx="3" transform="rotate(35 50 57)" />
        <rect x="47" y="20" width="6" height="74" rx="3" transform="rotate(-35 50 57)" />
      </g>
      <text x="50" y="69" textAnchor="middle" fontSize="36" fontWeight="700" fill="#fff" fontFamily="'Saira Semi Condensed', sans-serif">
        {initials(name)}
      </text>
    </svg>
  );
}

/** Red cricket ball with a seam. */
export function CricketBall({ size = 40, className = '' }) {
  const id = useSvgId('ball');
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} aria-hidden="true">
      <defs>
        <radialGradient id={id} cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#F87171" />
          <stop offset="60%" stopColor="#B91C1C" />
          <stop offset="100%" stopColor="#7F1D1D" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill={`url(#${id})`} />
      {/* seam: a band of stitching across the ball */}
      <path d="M40 5 Q50 50 40 95" fill="none" stroke="#FEF3C7" strokeOpacity="0.85" strokeWidth="2" />
      <path d="M60 5 Q70 50 60 95" fill="none" stroke="#FEF3C7" strokeOpacity="0.85" strokeWidth="2" />
      <path d="M44 6 Q54 50 44 94" fill="none" stroke="#FEF3C7" strokeWidth="5" strokeDasharray="1.2 4.5" />
      <path d="M56 6 Q66 50 56 94" fill="none" stroke="#FEF3C7" strokeWidth="5" strokeDasharray="1.2 4.5" />
      <ellipse cx="36" cy="30" rx="12" ry="7" fill="#fff" opacity="0.18" transform="rotate(-30 36 30)" />
    </svg>
  );
}
