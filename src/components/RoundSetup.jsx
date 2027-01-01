import { ArrowLeft, BookOpen, Play } from 'lucide-react';
import ThemeToggle from './ThemeToggle.jsx';
import { RULES, checkData, rulesFor, sortRounds } from '../lib/auction.js';
import { pts } from '../lib/theme.js';
import Logo from './Logo.jsx';
import { RuleList } from './RuleBook.jsx';

/** Second setup step: base price and bid step for every round found in the player master. */
export default function RoundSetup({ data, onChange, onPurse, onSquadSize, onBack, onStart }) {
  const rounds = sortRounds(data.players.map((p) => p.round));
  const { problems } = checkData(data);

  const set = (round, field, value) => {
    const rule = { ...data.roundRules?.[round] };
    if (value === '') delete rule[field];
    else rule[field] = Number(value);
    onChange({ ...data.roundRules, [round]: rule });
  };

  const input = (round, field, placeholder, label) => (
    <input
      type="number"
      min="1"
      inputMode="numeric"
      aria-label={`${round} ${label}`}
      value={data.roundRules?.[round]?.[field] ?? ''}
      placeholder={placeholder}
      onChange={(e) => set(round, field, e.target.value)}
      onWheel={(e) => e.target.blur()} // scrolling must not change a price by accident
      className="num h-12 w-full rounded-xl border-2 border-line bg-white px-3 text-lg font-semibold text-navy2 outline-none focus:border-blue"
    />
  );

  return (
    <main className="min-h-dvh pb-10">
      <ThemeToggle className="absolute left-3 top-4 z-10" />
      <section className="relative overflow-hidden bg-white py-6">
        <div className="streak absolute inset-x-0 top-0 h-2" />
        <div className="mx-auto flex max-w-3xl flex-col items-center px-4 text-center">
          <Logo size="md" />
          <h1 className="font-display mt-4 text-4xl font-extrabold text-navy2">Round setup</h1>
          <p className="mt-1 text-lg text-muted">Each category is a round: a team buys exactly one player in each.</p>
        </div>
        <div className="streak absolute inset-x-0 bottom-0 h-1" />
      </section>

      <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6">
        <section className="card grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
          <label className="block">
            <span className="font-display text-xl font-bold text-navy2">Purse for every team</span>
            <input
              type="number"
              min="1"
              inputMode="numeric"
              value={data.purse ?? ''}
              placeholder={String(RULES.PURSE)}
              onChange={(e) => onPurse(e.target.value === '' ? undefined : Number(e.target.value))}
              onWheel={(e) => e.target.blur()}
              className="num mt-2 h-12 w-full rounded-xl border-2 border-line bg-white px-3 text-lg font-semibold text-navy2 outline-none focus:border-blue"
            />
          </label>
          <label className="block">
            <span className="font-display text-xl font-bold text-navy2">Max players per team</span>
            <input
              type="number"
              min="1"
              inputMode="numeric"
              value={data.squadSize ?? ''}
              placeholder={String(RULES.SQUAD_MAX)}
              onChange={(e) => onSquadSize(e.target.value === '' ? undefined : Number(e.target.value))}
              onWheel={(e) => e.target.blur()}
              className="num mt-2 h-12 w-full rounded-xl border-2 border-line bg-white px-3 text-lg font-semibold text-navy2 outline-none focus:border-blue"
            />
          </label>
        </section>

        <section className="card p-4 sm:p-6">
          <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-3 gap-y-3">
            <span className="text-sm font-semibold text-muted">Round (category)</span>
            <span className="text-sm font-semibold text-muted">Base price</span>
            <span className="text-sm font-semibold text-muted">Bid step</span>
            {rounds.map((r) => (
              <div key={r} className="contents">
                <span className="leading-tight">
                  <span className="font-display block text-xl font-bold text-navy2">{r}</span>
                  <span className="text-sm text-muted">{data.players.filter((p) => p.round === r).length} players</span>
                </span>
                {input(r, 'base', String(RULES.BASE_PRICE), 'base price')}
                {input(r, 'step', 'Standard', 'bid step')}
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-muted">
            Blank base price = {pts(RULES.BASE_PRICE)}. Blank bid step = standard steps (+100 below 2,000, +250 below 5,000, then +500).
          </p>
        </section>

        <section className="card p-4 sm:p-6">
          <h2 className="font-display mb-1 flex items-center gap-2 text-2xl font-bold text-navy2">
            <BookOpen size={26} className="text-orange" /> Rule Book
          </h2>
          <p className="mb-4 text-muted">The website follows these rules automatically.</p>
          <RuleList rules={rulesFor(data)} rounds={rounds} state={data} />
        </section>

        {problems.map((p) => (
          <div key={p} className="text-center font-semibold text-lose">{p}</div>
        ))}

        <div className="flex flex-wrap gap-3">
          <button onClick={onBack} className="flex min-h-16 items-center gap-2 rounded-2xl border-2 border-line bg-white px-6 text-lg font-semibold text-navy hover:bg-paper">
            <ArrowLeft size={22} /> Back
          </button>
          <button
            disabled={problems.length > 0}
            onClick={onStart}
            className="font-display flex min-h-16 flex-1 items-center justify-center gap-3 rounded-2xl bg-gradient-to-b from-[#C2570A] to-[#A94A06] px-4 text-3xl font-extrabold tracking-wide text-white shadow-[0_12px_30px_rgba(245,130,31,0.35)] transition hover:brightness-105 disabled:opacity-40"
          >
            <Play size={30} /> START AUCTION
          </button>
        </div>
      </div>
    </main>
  );
}
