import { Modal } from './Modal.jsx';
import DataTable from './DataTable.jsx';
import { teamStats, teamPurse } from '../lib/auction.js';
import { pts, teamColor } from '../lib/theme.js';

/** Every team's money at a glance, for the auctioneer and the viewers. */
export default function PurseBoard({ state, onClose }) {
  const rows = state.teams.map((t) => {
    const st = teamStats(state, t.id);
    return { id: t.id, name: t.name, captain: t.captain, purse: teamPurse(state, t.id), spent: st.spent, left: st.purse, bought: st.bought.length };
  });
  const money = (key) => ({ value: (r) => r[key], cell: (r) => pts(r[key]) });
  return (
    <Modal title="Purse left" onClose={onClose} wide>
      <DataTable
        label="Purse left by team"
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { label: 'Team', value: (r) => r.name, cell: (r) => <span className="team-ink" style={{ '--team': teamColor(state, r.id) }}>{r.name}</span> },
          { label: 'Captain', value: (r) => r.captain },
          { label: 'Purse', ...money('purse') },
          { label: 'Spent', ...money('spent') },
          { label: 'Left', value: (r) => r.left, cell: (r) => <b className="text-xl text-navy2">{pts(r.left)}</b> },
          { label: 'Bought', value: (r) => r.bought },
        ]}
      />
    </Modal>
  );
}
