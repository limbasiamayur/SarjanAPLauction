import { PlayerAvatar } from './Avatar.jsx';

/** Captain and retained players of a team, decided before the auction. */
export default function TeamMembers({ team }) {
  const members = [...(team.captain ? [[team.captain, 'Captain']] : []), ...(team.retained || []).map((n) => [n, 'Retained'])];
  return members.map(([name, role]) => (
    <span key={name} className="mt-1 flex items-center gap-2 text-sm text-muted">
      <PlayerAvatar src={team.photos?.[name]} name={name} category={role === 'Captain' ? 'captain' : ''} size={32} />
      <span className="leading-tight">{role}: <b className="text-navy">{name}</b></span>
    </span>
  ));
}
