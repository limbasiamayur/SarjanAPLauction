import { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { PlayerAvatar, TeamBadge, CricketBall } from './Avatar.jsx';
import { pts } from '../lib/theme.js';

const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Confetti burst from both sides in the given colours. */
export function burst(colors, big = false) {
  if (reduceMotion()) return;
  const opts = { particleCount: big ? 140 : 90, spread: 75, startVelocity: 55, colors, ticks: 220, zIndex: 60 };
  confetti({ ...opts, angle: 60, origin: { x: 0, y: 0.75 } });
  confetti({ ...opts, angle: 120, origin: { x: 1, y: 0.75 } });
  setTimeout(() => confetti({ ...opts, particleCount: 60, angle: 90, spread: 120, origin: { x: 0.5, y: 0.35 } }), 350);
}

/** Number that counts smoothly from its previous value to the new one. */
export function AnimatedNumber({ value, format = pts, duration = 900 }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value || reduceMotion()) { from.current = value; setShown(value); return; }
    const t0 = performance.now();
    let raf;
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(start + (value - start) * eased));
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); from.current = value; };
  }, [value, duration]);
  return <>{format(shown)}</>;
}

/** Full-screen "SOLD!" moment. Closes by itself, or on click / any key. */
export function SoldCelebration({ sale, onClose }) {
  const { player, team, price, color } = sale;
  const close = useRef(onClose);
  close.current = onClose;
  // Runs once per sale (keyed by the parent), so re-renders never repeat the confetti.
  const fired = useRef(false);
  useEffect(() => {
    if (!fired.current) burst([color, '#4CC3DE', '#E9488A', '#F5821F', '#FFFFFF']);
    fired.current = true;
    const t = setTimeout(() => close.current(), 3600);
    const key = () => close.current();
    window.addEventListener('keydown', key);
    return () => { clearTimeout(t); window.removeEventListener('keydown', key); };
  }, [color]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-navy3/90" onClick={onClose} role="dialog" aria-label="Player sold">
      {/* light rays in team colour */}
      <div
        className="absolute left-1/2 top-1/2 h-[220vmax] w-[220vmax] -translate-x-1/2 -translate-y-1/2 animate-rays opacity-25"
        style={{ background: `repeating-conic-gradient(from 0deg, ${color} 0deg 7deg, transparent 7deg 18deg, #4CC3DE 18deg 21deg, transparent 21deg 30deg, #F5821F 30deg 33deg, transparent 33deg 40deg)` }}
      />
      <div className="absolute inset-0" style={{ background: `radial-gradient(circle at 50% 45%, ${color}55, transparent 55%)` }} />

      <div className="relative flex flex-col items-center px-6 text-center">
        <div className="aspect-square w-[min(220px,42vw)] animate-pop rounded-full bg-white p-2 shadow-2xl" style={{ boxShadow: `0 0 0 6px ${color}, 0 20px 60px rgba(0,0,0,0.5)` }}>
          <PlayerAvatar src={player.photo} name={player.name} category={player.category} jersey={color} size="100%" />
        </div>
        <div
          className="font-display -mt-8 animate-stamp rounded-2xl border-[6px] border-white bg-gradient-to-r from-pink to-orange px-8 py-0 text-7xl font-extrabold tracking-wider text-white shadow-2xl sm:px-10 sm:text-9xl"
          style={{ animationDelay: '0.25s' }}
        >
          SOLD!
        </div>
        <div className="font-display mt-6 max-w-[90vw] animate-rise text-4xl font-extrabold leading-tight text-balance text-white sm:text-6xl" style={{ animationDelay: '0.5s' }}>
          {player.name}
        </div>
        <div className="mt-4 flex animate-rise items-center gap-4" style={{ animationDelay: '0.7s' }}>
          <TeamBadge name={team.name} color={color} size={64} />
          <div className="text-left">
            <div className="text-lg text-white/70">joins</div>
            <div className="font-display text-3xl font-extrabold text-white sm:text-4xl">{team.name}</div>
          </div>
        </div>
        <div className="font-display num mt-5 animate-rise text-6xl font-extrabold text-white sm:text-7xl" style={{ animationDelay: '0.9s' }}>
          <AnimatedNumber value={price} duration={1200} /> <span className="text-2xl font-semibold text-white/70">points</span>
        </div>
        <div className="mt-8 text-base text-white/40">Click anywhere to continue</div>
      </div>
    </div>
  );
}

/** "ROUND 2" strip with a cricket ball rolling across. Does not block clicks. */
export function RoundBanner({ text, onDone }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => done.current(), 1900);
    return () => clearTimeout(t);
  }, [text]);
  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center">
      <div className="relative w-full animate-banner bg-white py-7 text-center shadow-2xl">
        <div className="streak absolute inset-x-0 top-0 h-2" />
        <div className="text-lg font-semibold text-muted">Next up</div>
        <div className="font-display text-6xl font-extrabold text-navy2 sm:text-8xl">{text}</div>
        <div className="streak absolute inset-x-0 bottom-0 h-2" />
        <div className="mt-2 flex justify-center">
          <div className="animate-roll"><CricketBall size={56} /></div>
        </div>
      </div>
    </div>
  );
}
