import { useToast } from '../../context/ToastContext';
import { matchApi } from '../../api/endpoints';

/**
 * Phase 1 view: just shows the prep info and a single "Move to toss"
 * button. Edits are handled at the parent level.
 */
export default function PhaseSetup({ match, refresh }) {
  const toast = useToast();

  const toToss = async () => {
    // We just need the toss API to flip the status; admin enters toss details
    // on the next screen. We default decision to BAT, winner to teamA — they
    // can change both immediately.
    try {
      await matchApi.toss(match.id, {
        winnerTeamId: match.teamA.teamId,
        decision: 'BAT',
      });
      toast.success('Moved to toss phase');
      refresh();
    } catch (e) { toast.error(e.message); }
  };

  return (
    <>
      <div className="card">
        <h3>Match details</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 20, marginTop: 14 }}>
          <Info label="Team A" value={`${match.teamA.name} (${match.teamA.squad.length} in squad)`} />
          <Info label="Team B" value={`${match.teamB.name} (${match.teamB.squad.length} in squad)`} />
          <Info label="Format" value={`${match.format} · ${match.oversPerInnings} overs`} />
          <Info label="Tournament" value={match.tournamentName || 'One-off'} />
        </div>
      </div>

      <div className="card">
        <h3>Ready to start?</h3>
        <p style={{ color: 'var(--text-2)', marginTop: 6, marginBottom: 14 }}>
          Once the coin toss happens, move to the next phase. You'll then enter the toss result
          and lock the playing XI for both teams.
        </p>
        <button className="btn btn-primary" onClick={toToss}>Move to toss phase →</button>
      </div>
    </>
  );
}

function Info({ label, value }) {
  return (
    <div>
      <div className="eyebrow">{label}</div>
      <div style={{ fontWeight: 600, color: 'var(--text-0)', marginTop: 4 }}>{value}</div>
    </div>
  );
}
