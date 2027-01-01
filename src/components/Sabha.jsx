/** Sabha attendance of a player, from the master data. Shows nothing if the file had neither field. */
export default function Sabha({ player, className = '', big = false }) {
  const { sabhaCount, lastSabha } = player;
  if (!sabhaCount && !lastSabha) return null;
  const count = String(sabhaCount).includes('/') ? sabhaCount : `${sabhaCount}/9`;
  if (big)
    return (
      <dl className={`flex flex-wrap gap-3 text-left ${className}`}>
        {sabhaCount && <BigFact label="Sabha attended (Nov-Dec)" value={count} />}
        {lastSabha && <BigFact label="Last attended" value={lastSabha} />}
      </dl>
    );
  return (
    <span className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 text-muted ${className}`}>
      {sabhaCount && <span>Sabha (Nov-Dec): <b className="text-navy">{count}</b></span>}
      {lastSabha && <span>Last attended: <b className="text-navy">{lastSabha}</b></span>}
    </span>
  );
}

function BigFact({ label, value }) {
  return (
    <div className="flex-1 basis-52 rounded-2xl border-2 border-orange/50 bg-orange/10 px-4 py-2">
      <dt className="text-sm font-bold uppercase tracking-widest text-muted">{label}</dt>
      <dd className="font-display num whitespace-nowrap text-[clamp(1.75rem,4vh,2.5rem)] font-extrabold leading-tight text-navy2">{value}</dd>
    </div>
  );
}
