import { roundCounts } from '../lib/auction.js';

/** How the live round stands. */
export default function RoundCounts({ state, className = '' }) {
  const c = roundCounts(state);
  const items = [
    ['Sold', c.sold, 'bg-win/10 text-win'],
    ['Unsold', c.unsold, 'bg-lose/10 text-lose'],
    ['To auction', c.waiting, 'bg-paper text-navy'],
  ];
  return (
    <ul aria-label="This round" className={`flex flex-wrap gap-2 ${className}`}>
      {items.map(([label, n, look]) => (
        <li key={label} className={`flex items-baseline gap-1.5 rounded-xl px-3 py-1 ${look}`}>
          <span className="font-display num text-2xl font-extrabold">{n}</span>
          <span className="text-sm font-semibold">{label}</span>
        </li>
      ))}
    </ul>
  );
}
