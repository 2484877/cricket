import { useEffect, useState } from 'react';
import { matchApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';

/**
 * Phase 2 view: record the toss outcome and lock the playing XI for both
 * teams. The XIs are subsets of each team's squad — 11 picks per side.
 */
export default function PhaseToss({ match, refresh }) {
  const toast = useToast();
  const [winnerTeamId, setWinnerTeamId] = useState(match.toss?.winnerTeamId || match.teamA.teamId);
  const [decision, setDecision] = useState(match.toss?.decision || 'BAT');
  const [xiA, setXiA] = useState(new Set(match.teamA.playingXi || []));
  const [xiB, setXiB] = useState(new Set(match.teamB.playingXi || []));
  const [busy, setBusy] = useState(false);

  // Refresh local state when match updates from parent polling.
  useEffect(() => {
    setWinnerTeamId(match.toss?.winnerTeamId || match.teamA.teamId);
    setDecision(match.toss?.decision || 'BAT');
    setXiA(new Set(match.teamA.playingXi || []));
    setXiB(new Set(match.teamB.playingXi || []));
  }, [match]);

  const saveToss = async () => {
    setBusy(true);
    try {
      await matchApi.toss(match.id, { winnerTeamId, decision });
      toast.success('Toss recorded');
      refresh();
    } catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  const lockXi = async (which) => {
    const ids = which === 'A' ? [...xiA] : [...xiB];
    const teamId = which === 'A' ? match.teamA.teamId : match.teamB.teamId;
    if (ids.length !== 11) return toast.error('Pick exactly 11 players');
    try {
      await matchApi.playingXi(match.id, { teamId, playerIds: ids });
      toast.success(`${which === 'A' ? match.teamA.name : match.teamB.name} XI locked`);
      refresh();
    } catch (e) { toast.error(e.message); }
  };

  const start = async () => {
    try {
      await matchApi.start(match.id);
      toast.success('Match started');
      refresh();
    } catch (e) { toast.error(e.message); }
  };

  const battingFirstName = whoBatsFirst(match, winnerTeamId, decision);

  const xiAReady = match.teamA.playingXi?.length === 11;
  const xiBReady = match.teamB.playingXi?.length === 11;
  const tossReady = !!match.toss;
  const allReady = tossReady && xiAReady && xiBReady;

  return (
    <>
      {/* Toss card */}
      <div className="card">
        <h3>Toss</h3>
        <div className="form-grid" style={{ marginTop: 14 }}>
          <div className="form-row">
            <label>Won by</label>
            <select value={winnerTeamId} onChange={(e) => setWinnerTeamId(e.target.value)}>
              <option value={match.teamA.teamId}>{match.teamA.name}</option>
              <option value={match.teamB.teamId}>{match.teamB.name}</option>
            </select>
          </div>
          <div className="form-row">
            <label>Chose to</label>
            <select value={decision} onChange={(e) => setDecision(e.target.value)}>
              <option value="BAT">Bat</option>
              <option value="BOWL">Bowl</option>
            </select>
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <p style={{ color: 'var(--text-2)', fontSize: '0.88rem' }}>
            <strong style={{ color: 'var(--text-0)' }}>{battingFirstName}</strong> will bat first.
          </p>
          <button className="btn btn-primary" onClick={saveToss} disabled={busy}>Save toss</button>
        </div>
      </div>

      {/* Playing XI for each team */}
      <div className="card">
        <SquadPicker
          team={match.teamA}
          selected={xiA}
          setSelected={setXiA}
          onLock={() => lockXi('A')}
          locked={xiAReady}
        />
      </div>

      <div className="card">
        <SquadPicker
          team={match.teamB}
          selected={xiB}
          setSelected={setXiB}
          onLock={() => lockXi('B')}
          locked={xiBReady}
        />
      </div>

      {/* Start match */}
      <div className="card" style={{ borderColor: allReady ? 'var(--green)' : 'var(--border)' }}>
        <h3 style={{ color: allReady ? 'var(--green)' : 'var(--text-0)' }}>
          {allReady ? '✓ Ready to start' : 'Not ready yet'}
        </h3>
        <p style={{ color: 'var(--text-2)', marginTop: 6, marginBottom: 14 }}>
          {!tossReady && '• Toss not recorded. '}
          {!xiAReady && `• ${match.teamA.name} XI not locked (${match.teamA.playingXi?.length || 0}/11). `}
          {!xiBReady && `• ${match.teamB.name} XI not locked (${match.teamB.playingXi?.length || 0}/11). `}
          {allReady && 'You can start the match now, or it will auto-start at the scheduled time.'}
        </p>
        <button className="btn btn-primary btn-lg" onClick={start} disabled={!allReady}>
          Start match →
        </button>
      </div>
    </>
  );
}

function whoBatsFirst(match, winnerTeamId, decision) {
  const winnerIsA = winnerTeamId === match.teamA.teamId;
  const winnerBats = decision === 'BAT';
  return winnerIsA === winnerBats ? match.teamA.name : match.teamB.name;
}

/**
 * Pick 11 of N. Maintains a Set of selected playerIds.
 */
function SquadPicker({ team, selected, setSelected, onLock, locked }) {
  const toggle = (pid) => {
    const next = new Set(selected);
    if (next.has(pid)) next.delete(pid);
    else {
      if (next.size >= 11) return;
      next.add(pid);
    }
    setSelected(next);
  };

  /**
   * Convenience for the common case: a squad of exactly 11 (or where the
   * admin wants the first 11). Picks the first 11 in current squad order,
   * preserving captain/wicket-keeper positioning if the squad already
   * sorts that way.
   */
  const selectFirst11 = () => {
    const ids = team.squad.slice(0, 11).map((p) => p.playerId);
    setSelected(new Set(ids));
  };

  const clearAll = () => setSelected(new Set());

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12, gap: 10, flexWrap: 'wrap' }}>
        <h3>{team.name} — Playing XI</h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="eyebrow">{selected.size}/11</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={selectFirst11}
                  disabled={team.squad.length < 11}>
            Pick first 11
          </button>
          {selected.size > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearAll}>
              Clear
            </button>
          )}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 6, maxHeight: 320, overflowY: 'auto', marginBottom: 14 }}>
        {team.squad.map((p) => {
          const isSel = selected.has(p.playerId);
          return (
            <label key={p.playerId} style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '8px 10px', borderRadius: 'var(--r-sm)',
              border: '1px solid', borderColor: isSel ? 'var(--hot)' : 'var(--border)',
              background: isSel ? 'var(--hot-soft)' : 'var(--surface-0)',
              cursor: 'pointer', margin: 0,
            }}>
              <input type="checkbox" checked={isSel} onChange={() => toggle(p.playerId)} />
              <span style={{ flex: 1, fontSize: '0.88rem' }}>
                <strong>{p.name}</strong>
                {p.captain && <span style={{ marginLeft: 6, color: 'var(--amber)' }}>C</span>}
                {p.wicketKeeper && <span style={{ marginLeft: 4, color: 'var(--blue)' }}>WK</span>}
                <div style={{ color: 'var(--text-3)', fontSize: '0.74rem' }}>{p.role}</div>
              </span>
            </label>
          );
        })}
      </div>
      <button className="btn btn-secondary" onClick={onLock} disabled={selected.size !== 11}>
        {locked ? 'Update XI' : 'Lock XI'}
      </button>
    </>
  );
}
