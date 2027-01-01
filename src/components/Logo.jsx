import { useState } from 'react';

/**
 * APL logo. Uses public/apl-logo.png when it exists; otherwise a text wordmark in the brand colours.
 */
export default function Logo({ size = 'md', className = '' }) {
  const [missing, setMissing] = useState(false);
  const h = { sm: 'h-14', header: 'h-20 sm:h-24', md: 'h-24', lg: 'h-48 sm:h-64', xl: 'w-[min(90vw,60vh,36rem)]' }[size];
  if (!missing)
    return <img src="/apl-logo.png" alt="Atmiya Premier League" className={`${h} ${size === 'xl' ? 'h-auto' : 'w-auto'} object-contain ${className}`} onError={() => setMissing(true)} />;
  const big = size === 'lg' || size === 'xl';
  return (
    <div className={`flex flex-col leading-none ${big ? 'items-center' : ''} ${className}`} aria-label="Atmiya Premier League">
      <span className={`font-display font-extrabold tracking-wide text-navy ${big ? 'text-6xl sm:text-8xl' : size === 'md' ? 'text-3xl' : 'text-2xl'}`}>ATMIYA</span>
      <span className={`font-display font-bold tracking-[0.18em] text-navy ${big ? 'mt-1 text-xl sm:text-3xl' : 'text-[0.7rem]'}`}>PREMIER LEAGUE</span>
      <span className={`streak mt-1.5 block rounded-full ${big ? 'h-2 w-full' : 'h-1 w-full'}`} />
    </div>
  );
}
