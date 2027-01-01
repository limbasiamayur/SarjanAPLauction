/** Captain and retained players of a team, decided before the auction. */
export default function TeamMembers({ team }) {
  return (
    <>
      {team.captain && <span className="block text-sm text-muted">Captain: <b className="text-navy">{team.captain}</b></span>}
      {team.retained?.length > 0 && <span className="block text-sm text-muted">Retained: <b className="text-navy">{team.retained.join(', ')}</b></span>}
    </>
  );
}
