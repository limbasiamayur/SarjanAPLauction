import { Users, Wallet, UserCheck, Gavel, TrendingUp, ShieldAlert, ListOrdered, Trophy } from 'lucide-react';
import { RULES as DEFAULTS, roundRule, rulesFor } from '../lib/auction.js';
import { pts } from '../lib/theme.js';
import { Modal } from './Modal.jsx';

const rulesList = (RULES, rounds, state) => [
  {
    icon: Users,
    title: 'Teams',
    text: <>{RULES.TEAMS} teams. Each team has its <b>captain, retained players and any mentor free</b> and buys <b>{RULES.PLAYERS_TO_BUY} players</b> in the auction.</>,
  },
  {
    icon: Wallet,
    title: 'Purse',
    text: (
      <>
        {state.teams.map((t) => <span key={t.name} className="block">{t.name}: <b>{pts(t.purse ?? DEFAULTS.PURSE)} points</b></span>)}
        A team can never spend more than its purse.
      </>
    ),
  },
  {
    icon: Gavel,
    title: 'Base price and bid step',
    text: (
      <>
        {rounds.map((r) => {
          const { base, step } = roundRule(state, r);
          return <span key={r} className="block">{r}: base <b>{pts(base)}</b>, step <b>{step ? `+${pts(step)}` : 'standard'}</b></span>;
        })}
      </>
    ),
  },
  ...(rounds.some((r) => !roundRule(state, r).step)
    ? [{ icon: TrendingUp, title: 'Standard steps', text: <>+100 below 2,000, +250 below 5,000, then +500.</> }]
    : []),
  {
    icon: ShieldAlert,
    title: 'Max bid',
    text: <>Purse left minus the base price of every other round still to be bought.</>,
  },
  {
    icon: ListOrdered,
    title: 'Rounds',
    text: <>{rounds.join(', ')}, in any order the auctioneer picks. Each team buys <b>exactly 1 player in every round</b>. A player can be marked unsold; the unsold players of a round can be auctioned again.</>,
  },
  {
    icon: UserCheck,
    title: 'Last player of a round',
    text: <>Only one team is left, so that team gets him, starting at the <b>base price</b> of the round.</>,
  },
  {
    icon: Trophy,
    title: 'End',
    text: <>After all rounds every team has bought {RULES.PLAYERS_TO_BUY} players. The final squads can be downloaded as Excel.</>,
  },
];

export function RuleList({ rules, rounds, state, compact = false }) {
  return (
    <ol className={`grid gap-3 ${compact ? '' : 'sm:grid-cols-2'}`}>
      {rulesList(rules, rounds, state).map(({ icon: Icon, title, text }, i) => (
        <li key={title} className="flex gap-3 rounded-2xl bg-paper p-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-navy text-white">
            <Icon size={22} />
          </span>
          <div className="leading-snug text-navy2">
            <div className="font-display text-lg font-bold text-navy">
              <span className="text-[#B4560C]">{i + 1}.</span> {title}
            </div>
            <div className="text-[0.98rem]">{text}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function RuleBookDialog({ state, onClose }) {
  return (
    <Modal title="Atmiya Premier League Season 10 Rule Book" onClose={onClose} wide>
      <RuleList rules={rulesFor(state)} rounds={state.rounds} state={state} />
    </Modal>
  );
}
