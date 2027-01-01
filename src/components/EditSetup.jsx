import { useState } from 'react';
import { Modal } from './Modal.jsx';
import { roundRule, sortRounds, teamPurse } from '../lib/auction.js';

const box = 'num h-12 w-full rounded-xl border-2 border-line bg-white px-3 text-lg font-semibold text-navy2 outline-none focus:border-blue';
const number = (v) => (v === '' ? undefined : Number(v));

/** Round setup while the auction is running. Sales already made keep their price. */
export default function EditSetupDialog({ state, onSave, onClose }) {
  const rounds = sortRounds(state.players.map((p) => p.round));
  const [purse, setPurse] = useState(String(teamPurse(state, state.teams[0]?.id)));
  const [rules, setRules] = useState(() =>
    Object.fromEntries(rounds.map((r) => {
      const { base, step } = roundRule(state, r);
      return [r, { base: String(base), step: step ? String(step) : '' }];
    })),
  );
  const [error, setError] = useState('');

  const set = (round, field, value) => {
    setRules({ ...rules, [round]: { ...rules[round], [field]: value } });
    setError('');
  };
  const submit = (e) => {
    e.preventDefault();
    const roundRules = Object.fromEntries(rounds.map((r) => {
      const base = number(rules[r].base);
      const step = number(rules[r].step);
      return [r, { ...(base !== undefined && { base }), ...(step !== undefined && { step }) }];
    }));
    const problem = onSave({ roundRules, purse: number(purse) });
    if (problem) setError(problem);
  };
  const input = (label, value, onChange, placeholder) => (
    <input
      type="number"
      min="1"
      inputMode="numeric"
      aria-label={label}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onWheel={(e) => e.target.blur()}
      className={box}
    />
  );

  return (
    <Modal title="Round setup" onClose={onClose} wide>
      <form onSubmit={submit} noValidate>
        <p className="mb-4 text-muted">Changes apply from now on. Players already sold keep their price.</p>
        <label className="mb-4 block">
          <span className="mb-1 block font-semibold text-navy2">Purse for every team</span>
          {input('Purse for every team', purse, (v) => { setPurse(v); setError(''); })}
        </label>
        <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-3 gap-y-3">
          <span className="text-sm font-semibold text-muted">Round (category)</span>
          <span className="text-sm font-semibold text-muted">Base price</span>
          <span className="text-sm font-semibold text-muted">Bid step</span>
          {rounds.map((r) => (
            <div key={r} className="contents">
              <span className="font-display text-xl font-bold leading-tight text-navy2">{r}</span>
              {input(`${r} base price`, rules[r].base, (v) => set(r, 'base', v), '500')}
              {input(`${r} bid step`, rules[r].step, (v) => set(r, 'step', v), 'Standard')}
            </div>
          ))}
        </div>
        <p className="my-3 min-h-6 font-semibold text-lose" role="alert">{error}</p>
        <div className="flex flex-col-reverse gap-3 sm:flex-row">
          <button type="button" onClick={onClose} className="font-display min-h-14 flex-1 rounded-xl border-2 border-line text-xl font-bold text-navy hover:bg-paper">
            CANCEL
          </button>
          <button type="submit" className="font-display min-h-14 flex-1 rounded-xl bg-navy text-xl font-bold text-white">
            SAVE
          </button>
        </div>
      </form>
    </Modal>
  );
}
